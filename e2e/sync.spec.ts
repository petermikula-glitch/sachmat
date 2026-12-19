// Synchronizace mezi zařízeními: propojení kódem a přenos dat přes skutečné API – viz e2e/README.md.
// „Zařízení“ jsou samostatné prohlížeče s vlastním úložištěm; synchronizaci spouští tlačítko v Nastavení.
import { test, expect, seed, open, state, boardReady, serverSql } from './helpers';
import type { Page } from '@playwright/test';

test.use({ api: true });

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const mistake = (id: string, fen: string, added: string) => ({
  id, fen, played: 'g8e7', playedSan: 'Je7', best: 'g8f6', bestSan: 'Jf6', bestLine: ['Jf6'], cls: 'mistake', title: 'Chyba', lines: ['x'],
  source: 'hra', from: 'partie', added, box: 0, due: day(0), ok: 0, fail: 0,
});
const MISTAKES = [
  mistake('a1', 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', day(3)),
  mistake('a2', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', day(2)),
];
const STATS = { games: 3, wins: 2, puzzleRating: 1234, puzzlesSolved: 7, puzzlesFailed: 3 };
/** první zařízení: hráč, který už aplikaci nějakou dobu používá */
const USED = { 'sachmat.settings': { onboarded: true, playerName: 'Anna', appTheme: 'dark' }, 'sachmat.mistakes': MISTAKES, 'sachmat.stats': STATS };

/** Karta synchronizace v Nastavení (část „Data a zařízení“). */
async function syncCard(page: Page) {
  await open(page, 'nastaveni');
  const group = page.locator('details.group', { hasText: 'Data a zařízení' });
  if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
  return page.locator('.card.sync');
}
type Marked = { __e2eOld?: boolean };
/** Označí načtenou stránku, aby šlo poznat, že ji aplikace mezitím sama obnovila. */
const mark = (page: Page) => page.evaluate(() => void ((window as Marked).__e2eOld = true));
/** Počká na obnovení stránky od posledního `mark` (aplikace to dělá po stažení dat z jiného zařízení). */
async function reloaded(page: Page) {
  await page.waitForFunction(() => !(window as Marked).__e2eOld);
  await expect(page.locator('main h1').first()).toBeVisible();
}

/**
 * „Synchronizovat teď“ tolikrát, až je hotovo: stažení cizích změn končí obnovením stránky a vlastní
 * (sloučené) změny odejdou až potom. Vrací, jestli přišla data z jiného zařízení.
 */
async function sync(page: Page): Promise<boolean> {
  let pulled = false;
  for (let round = 0; round < 4; round++) {
    const card = await syncCard(page);
    await mark(page);
    await card.getByRole('button', { name: 'Synchronizovat teď' }).click();
    // výsledek: „Vše je synchronizované.“, nebo „Načtena data…“ a obnovení stránky (hláška s ní zmizí), nebo chyba
    const result = await page.waitForFunction(() => {
      if (!(window as Marked).__e2eOld) return 'reloaded';
      const card = document.querySelector('.card.sync');
      const error = card?.querySelector('p[role=alert]')?.textContent;
      if (error) return `error: ${error}`;
      return card?.querySelector('p[role=status]')?.textContent?.includes('Vše je synchronizované') ? 'done' : null;
    });
    const outcome = await result.jsonValue();
    if (outcome === 'done') return pulled;
    expect(outcome, 'synchronizace má projít bez chyby').toBe('reloaded');
    await expect(page.locator('main h1').first()).toBeVisible();
    pulled = true;
  }
  throw new Error('synchronizace se neustálila');
}

/** První zařízení zapne synchronizaci a vytvoří kód; druhé ho zadá. Obě pak mají stejného hráče. */
async function link(first: Page, second: Page): Promise<string> {
  const a = await syncCard(first);
  await a.getByRole('button', { name: /Propojit s jiným zařízením/ }).click();
  const code = (await a.locator('.code').innerText()).trim();
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  await expect(a).toContainText('Synchronizace je zapnutá');

  const b = await syncCard(second);
  await b.getByRole('button', { name: 'Mám kód z jiného zařízení' }).click();
  await b.getByLabel('Kód z jiného zařízení').fill(code);
  await mark(second);
  await b.getByRole('button', { name: 'Propojit', exact: true }).click();
  await reloaded(second);
  // po obnovení druhé zařízení odešle, co má navíc (sloučená data)
  await sync(second);
  return code;
}

/** Co má server uložené pod daným klíčem (rozparsovaný JSON). */
async function onServer(page: Page, key: string) {
  const me = (await state.identity(page))!;
  const rows = await serverSql(page, 'SELECT value FROM player_data WHERE player_id = $1 AND key = $2', [me.id, key]);
  return rows.length ? JSON.parse(rows[0].value) : null;
}

test('propojení kódem: data z prvního zařízení jsou na druhém, změna putuje zpět a kód jde použít jen jednou', async ({ page: phone, newDevice }) => {
  await seed(phone, USED);
  const tablet = await newDevice();
  const code = await link(phone, tablet);

  // tablet má data z telefonu: vzhled, jméno, Moje chyby, statistiky
  await expect(tablet.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await state.settings(tablet)).toMatchObject({ playerName: 'Anna', appTheme: 'dark' });
  expect(await state.stats(tablet)).toMatchObject(STATS);
  await open(tablet);
  await expect(tablet.locator('.hero h1')).toContainText('Anna');
  await open(tablet, 'trenink/chyby');
  await expect(tablet.locator('main')).toContainText('Na řadě je 2');

  // obě zařízení jsou tentýž hráč, každé s vlastním klíčem; klíč ani stav synchronizace se na server neposílají
  const [me, other] = [(await state.identity(phone))!, (await state.identity(tablet))!];
  expect(other.id).toBe(me.id);
  expect(other.token).not.toBe(me.token);
  expect((await state.sync(tablet)).enabled).toBe(true);
  const keys = (await serverSql(phone, 'SELECT key FROM player_data WHERE player_id = $1', [me.id])).map((r) => r.key);
  expect(keys).toEqual(expect.arrayContaining(['sachmat.settings', 'sachmat.mistakes', 'sachmat.stats']));
  expect(keys).not.toContain('sachmat.online');
  expect(keys).not.toContain('sachmat.sync');

  // změna na tabletu doputuje na telefon
  await open(tablet, 'nastaveni');
  await tablet.locator('select').first().selectOption('light');
  await expect(tablet.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await sync(tablet)).toBe(false);
  await expect(phone.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await sync(phone)).toBe(true);
  await expect(phone.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await state.settings(phone)).toMatchObject({ playerName: 'Anna', appTheme: 'light' });
  // a nic dalšího už k přenesení není
  expect(await sync(tablet)).toBe(false);
  expect(await sync(phone)).toBe(false);

  // kód je jednorázový: třetí zařízení s ním neuspěje a jeho data zůstanou netknutá
  const stranger = await newDevice({ 'sachmat.settings': { onboarded: true, playerName: 'Cizí' } });
  const card = await syncCard(stranger);
  await card.getByRole('button', { name: 'Mám kód z jiného zařízení' }).click();
  await card.getByLabel('Kód z jiného zařízení').fill(code);
  await card.getByRole('button', { name: 'Propojit', exact: true }).click();
  await expect(card.getByRole('alert')).toHaveText('Kód neplatí. Vytvoř na druhém zařízení nový.');
  expect(await state.identity(stranger)).toBeNull();
  expect(await state.settings(stranger)).toMatchObject({ playerName: 'Cizí' });
});

test('odstraněná chyba se nevrátí, ani když ji druhé zařízení mezitím procvičilo', async ({ page: phone, newDevice }) => {
  await seed(phone, USED);
  const tablet = await newDevice();
  await link(phone, tablet);
  const practise = async (page: Page) => {
    await open(page, 'trenink/chyby');
    await expect(page.locator('main')).toContainText('Na řadě je 2');
    await page.getByRole('button', { name: 'Začít opakování' }).click();
    await boardReady(page);
    await page.getByRole('button', { name: /Nevím/ }).click();
  };

  // tablet pozici procvičí (neúspěšně) – jeho seznam chyb se tím změní
  await practise(tablet);
  await expect.poll(async () => (await state.mistakes(tablet)).filter((m) => m.fail === 1).length).toBe(1);
  const practised = (await state.mistakes(tablet)).find((m) => m.fail === 1).id;

  // telefon tutéž pozici mezitím odstraní
  await practise(phone);
  await phone.locator('button.link', { hasText: 'Odstranit' }).click(); // potvrzovací dialog se přijme sám
  await expect.poll(async () => (await state.mistakes(phone)).length).toBe(1);
  const kept = (await state.mistakes(phone))[0].id;
  expect(kept).not.toBe(practised);
  expect(Object.keys(await state.mistakesRemoved(phone))).toHaveLength(1);

  // telefon odešle odstranění; tablet má vlastní změnu téhož seznamu → sloučení, ale odstraněná pozice se nevrátí
  expect(await sync(phone)).toBe(false);
  expect(await sync(tablet)).toBe(true);
  expect((await state.mistakes(tablet)).map((m) => m.id)).toEqual([kept]);
  expect(Object.keys(await state.mistakesRemoved(tablet))).toHaveLength(1);
  await open(tablet, 'trenink/chyby');
  await expect(tablet.locator('main')).toContainText(/Na řadě je 1|Uložena 1 pozice/);

  // ani zpátky na telefon se nevrátí – a na serveru taky není
  await sync(phone);
  expect((await state.mistakes(phone)).map((m) => m.id)).toEqual([kept]);
  await open(phone, 'trenink/chyby');
  await expect(phone.locator('main')).toContainText(/Na řadě je 1|Uložena 1 pozice/);
  expect(((await onServer(phone, 'sachmat.mistakes')) as { id: string }[]).map((m) => m.id)).toEqual([kept]);
  expect(await sync(tablet)).toBe(false);
});

test('změny téže položky na obou zařízeních se sloučí, žádná strana nepřepíše druhou', async ({ page: phone, newDevice }) => {
  await seed(phone, USED);
  const tablet = await newDevice();
  await link(phone, tablet);

  /** Dokončí kvíz kapitoly knížky (výsledek se ukládá do statistik). */
  const finishQuiz = async (page: Page, chapter: string) => {
    await open(page, `knizka/${chapter}`);
    const quizzes = page.locator('.quiz-h ~ .quiz');
    await expect(quizzes.first()).toBeAttached();
    for (let i = 0, n = await quizzes.count(); i < n; i++) {
      const opt = quizzes.nth(i).locator('.opt:not([disabled])').first();
      const show = quizzes.nth(i).locator('button.link', { hasText: 'Ukázat řešení' });
      if (await opt.count()) await opt.click();
      else if (await show.count()) await show.click();
    }
    await expect(page.locator('main')).toContainText('Kvíz hotový');
  };
  const done = async (page: Page) => [...((await state.stats(page)).quizzesDone ?? [])].sort();
  const chapter = (page: Page, id: string) => page.locator(`a[href="#/knizka/${id}"]`);

  // každé zařízení udělá jiný kvíz – obě tím změní stejnou položku (statistiky)
  await finishQuiz(phone, 'jak-trenovat');
  await finishQuiz(tablet, 'taktika');
  expect(await done(phone)).toEqual(['jak-trenovat']);
  expect(await done(tablet)).toEqual(['taktika']);

  // telefon odešle, tablet stáhne a sloučí, telefon převezme sloučený stav
  expect(await sync(phone)).toBe(false);
  expect(await sync(tablet)).toBe(true);
  expect(await sync(phone)).toBe(true);
  for (const page of [phone, tablet]) {
    const stats = await state.stats(page);
    expect([...stats.quizzesDone].sort()).toEqual(['jak-trenovat', 'taktika']);
    expect(Object.keys(stats.quizBest).sort()).toEqual(['jak-trenovat', 'taktika']);
    // co se neměnilo, zůstalo (a rating úloh se při sloučení nesčítá ani nenuluje)
    expect(stats).toMatchObject(STATS);
    await open(page, 'knizka');
    await expect(chapter(page, 'jak-trenovat')).toContainText('✓ kvíz');
    await expect(chapter(page, 'taktika')).toContainText('✓ kvíz');
  }
  const server = await onServer(phone, 'sachmat.stats');
  expect([...server.quizzesDone].sort()).toEqual(['jak-trenovat', 'taktika']);
});
