// Účet (jméno + heslo): založení, přihlášení na jiném zařízení s daty účtu, obnova hesla záchranným kódem,
// odhlášení s vymazáním dat a volba „přidat / nahradit“ – přes skutečné API, viz e2e/README.md.
import { test, expect, seed, open, state, serverSql } from './helpers';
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
/** první zařízení: hráč, který už aplikaci nějakou dobu používá (bez účtu) */
const USED = { 'sachmat.settings': { onboarded: true, playerName: 'Anna', appTheme: 'dark' }, 'sachmat.mistakes': MISTAKES, 'sachmat.stats': STATS };
/** jiné zařízení s vlastními daty jiného hráče */
const OTHER = {
  'sachmat.settings': { onboarded: true, playerName: 'Cizí', appTheme: 'light' },
  'sachmat.mistakes': [mistake('c1', '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', day(1))],
  'sachmat.stats': { games: 1, wins: 0, puzzleRating: 900, puzzlesSolved: 2, puzzlesFailed: 1 },
};
const PASSWORD = 'moje-tajne-heslo';

/** Jedinečné jméno účtu (databáze testovacího serveru je společná pro všechny testy). */
const uniqueLogin = (base: string) => `${base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Karta Účet v Nastavení. */
async function accountCard(page: Page) {
  await open(page, 'nastaveni');
  const card = page.locator('.card.account');
  await expect(card).toBeVisible();
  return card;
}

type Marked = { __e2eOld?: boolean };
const mark = (page: Page) => page.evaluate(() => void ((window as Marked).__e2eOld = true));
/** Počká, až se aplikace sama znovu načte (po přihlášení a stažení dat). */
async function reloaded(page: Page) {
  await page.waitForFunction(() => !(window as Marked).__e2eOld, null, { timeout: 30_000 });
  await expect(page.locator('main h1').first()).toBeVisible();
}

/** „Synchronizovat teď“, dokud se data neustálí (stejně jako v sync.spec.ts). Vrací, jestli přišla cizí data. */
async function sync(page: Page): Promise<boolean> {
  let pulled = false;
  for (let round = 0; round < 4; round++) {
    await open(page, 'nastaveni');
    const group = page.locator('details.group', { hasText: 'Data a zařízení' });
    const card = page.locator('.card.sync');
    const button = card.getByRole('button', { name: 'Synchronizovat teď' });
    // aplikace se po startu může ještě jednou sama načíst (dotažení dat ze serveru) – pak se skupina zase zavře
    await expect(async () => {
      if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
      await expect(button).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    await mark(page);
    await button.click();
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

/** Založí účet v Nastavení a vrátí záchranný kód (dialog se zavře tlačítkem „Mám ho uložený“). */
async function createAccount(page: Page, login: string): Promise<string> {
  const card = await accountCard(page);
  await expect(card).toContainText('S účtem si data otevřeš na jakémkoli zařízení');
  await card.getByRole('button', { name: 'Založit účet' }).click();
  const form = card.getByRole('form', { name: 'Založit účet' });
  await form.getByLabel('Jméno').fill(login);
  await form.getByLabel('Heslo (aspoň 8 znaků)').fill(PASSWORD);
  await form.getByLabel('Heslo znovu').fill(PASSWORD);
  await form.getByRole('button', { name: 'Založit účet' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tvůj záchranný kód' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Nikde jinde uložený není');
  const code = (await dialog.locator('.rc-code').innerText()).trim();
  expect(code).toMatch(/^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$/);
  await dialog.getByRole('button', { name: 'Mám ho uložený' }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toContainText(`Jsi přihlášený jako ${login.toLowerCase()}`);
  return code;
}

/** Přihlásí se z karty Účet v Nastavení (bez čekání na výsledek). */
async function loginFromSettings(page: Page, login: string, password = PASSWORD) {
  const card = await accountCard(page);
  await card.getByRole('button', { name: 'Přihlásit se' }).click();
  const form = card.getByRole('form', { name: 'Přihlásit se' });
  await form.getByLabel('Jméno účtu').fill(login);
  await form.getByLabel('Heslo', { exact: true }).fill(password);
  await mark(page);
  await form.getByRole('button', { name: 'Přihlásit se' }).click();
  return card;
}

/** Odpověď serveru na token (200 = platí, 401 = neplatí). */
const tokenStatus = (page: Page, token: string) =>
  page.evaluate(async (t) => (await fetch('/api/account', { headers: { authorization: `Bearer ${t}` } })).status, token);

test('účet: založení, přihlášení na druhém zařízení z úvodu, obnova hesla, synchronizace a odhlášení', async ({ page: phone, newDevice }) => {
  test.slow();
  const login = uniqueLogin('Anna');
  await seed(phone, USED);

  // telefon: hráč bez účtu si něco udělá (kvíz kapitoly) a založí účet
  await open(phone, 'knizka/jak-trenovat');
  const quizzes = phone.locator('.quiz-h ~ .quiz');
  await expect(quizzes.first()).toBeAttached();
  for (let i = 0, n = await quizzes.count(); i < n; i++) {
    const opt = quizzes.nth(i).locator('.opt:not([disabled])').first();
    const show = quizzes.nth(i).locator('button.link', { hasText: 'Ukázat řešení' });
    if (await opt.count()) await opt.click();
    else if (await show.count()) await show.click();
  }
  await expect(phone.locator('main')).toContainText('Kvíz hotový');
  const code = await createAccount(phone, login);
  let me = (await state.identity(phone))!;
  expect(me.login).toBe(login.toLowerCase());
  // jméno účtu není online přezdívka (hráč vznikl s obvyklou přezdívkou „Hráč“)
  expect(me.name).toBe('Hráč');
  await expect(phone.locator('.card.account')).toContainText('Online hraješ pod přezdívkou „Hráč“');
  expect((await state.sync(phone)).enabled).toBe(true);
  // v databázi jen otisk hesla
  const [row] = await serverSql(phone, 'SELECT login, pw_hash FROM players WHERE id = $1', [me.id]);
  expect(row.login).toBe(login.toLowerCase());
  expect(row.pw_hash).toMatch(/^scrypt\$/);
  // karta propojení kódem u přihlášeného zařízení nevybízí k účtu a synchronizaci nejde vypnout
  await open(phone, 'nastaveni');
  await phone.locator('details.group summary', { hasText: 'Data a zařízení' }).click();
  await expect(phone.locator('.card.sync')).toContainText('synchronizace zapnutá vždy');
  // data už jsou v účtu (nejen v telefonu)
  await expect.poll(async () => (await serverSql(phone, "SELECT key FROM player_data WHERE player_id = $1 AND key = 'sachmat.stats'", [me.id])).length).toBe(1);

  // nový počítač: prázdné úložiště → úvodní průvodce → „Už mám účet“
  const pc = await newDevice({});
  await open(pc);
  const intro = pc.getByRole('dialog', { name: 'Vítej v Šachmatu!' });
  await expect(intro).toBeVisible();
  await intro.getByRole('button', { name: 'Už mám účet – přihlásit se' }).click();
  const box = pc.getByRole('dialog', { name: 'Přihlášení k účtu' });
  const form = box.getByRole('form', { name: 'Přihlásit se' });
  // špatné heslo
  await form.getByLabel('Jméno účtu').fill(login);
  await form.getByLabel('Heslo', { exact: true }).fill('spatne-heslo');
  await form.getByRole('button', { name: 'Přihlásit se' }).click();
  await expect(box.getByRole('alert')).toHaveText('Špatné jméno nebo heslo.');
  expect(await state.identity(pc)).toBeNull();
  // heslo se dá ukázat
  await form.getByRole('button', { name: 'Ukázat heslo' }).click();
  await expect(form.getByLabel('Heslo', { exact: true })).toHaveAttribute('type', 'text');

  // „Zapomněl jsem heslo“: záchranný kód (opsaný malými písmeny a s mezerami) a nové heslo
  await box.getByRole('button', { name: 'Zapomněl jsem heslo' }).click();
  const rec = box.getByRole('form', { name: 'Obnovit heslo' });
  await rec.getByLabel('Jméno účtu').fill(` ${login.toUpperCase()} `);
  await rec.getByLabel('Záchranný kód').fill(code.toLowerCase().replace(/-/g, ' '));
  await rec.getByLabel('Nové heslo', { exact: true }).fill('nove-heslo-123');
  await rec.getByLabel('Nové heslo znovu').fill('nove-heslo-123');
  await rec.getByRole('button', { name: 'Nastavit nové heslo' }).click();
  const codeDialog = pc.getByRole('dialog', { name: 'Tvůj záchranný kód' });
  await expect(codeDialog).toBeVisible();
  const newCode = (await codeDialog.locator('.rc-code').innerText()).trim();
  expect(newCode).not.toBe(code);
  await mark(pc);
  await codeDialog.getByRole('button', { name: 'Mám ho uložený' }).click();
  // prázdné zařízení se na nic neptá: načte data účtu a aplikace se znovu načte
  await reloaded(pc);
  await expect(pc.getByRole('dialog', { name: 'Vítej v Šachmatu!' })).toHaveCount(0);
  await expect(pc.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await state.stats(pc)).toMatchObject(STATS);
  expect((await state.stats(pc)).quizzesDone).toEqual(['jak-trenovat']);
  const pcMe = (await state.identity(pc))!;
  expect(pcMe).toMatchObject({ id: me.id, login: login.toLowerCase() });
  expect(pcMe.token).not.toBe(me.token);
  await open(pc);
  await expect(pc.locator('.hero h1')).toContainText('Anna');
  await open(pc, 'trenink/chyby');
  await expect(pc.locator('main')).toContainText('Na řadě je 2');
  await open(pc, 'knizka');
  await expect(pc.locator('a[href="#/knizka/jak-trenovat"]')).toContainText('✓ kvíz');
  const pcCard = await accountCard(pc);
  await expect(pcCard).toContainText(`Jsi přihlášený jako ${login.toLowerCase()}`);
  // staré heslo už neplatí, nové ano (přes API, ať se nemění stav zařízení)
  const tryLogin = (password: string) =>
    pc.evaluate(
      async ([l, p]) => (await fetch('/api/account/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: l, password: p }) })).status,
      [login, password],
    );
  expect(await tryLogin(PASSWORD)).toBe(401);
  expect(await tryLogin('nove-heslo-123')).toBe(200);

  // obnova hesla odhlásila všechna dosavadní zařízení: telefon to pozná a přihlásí se znovu (stejný účet → data zůstanou)
  expect(await tokenStatus(phone, me.token)).toBe(401);
  await phone.reload();
  const phoneCard = await accountCard(phone);
  await expect(phoneCard).toContainText('Toto zařízení je odhlášené z účtu');
  await phoneCard.getByLabel('Jméno účtu').fill(login);
  await phoneCard.getByLabel('Heslo', { exact: true }).fill('nove-heslo-123');
  await mark(phone);
  await phoneCard.getByRole('button', { name: 'Přihlásit se' }).click();
  await reloaded(phone);
  me = (await state.identity(phone))!;
  expect(me).toMatchObject({ id: pcMe.id, login: login.toLowerCase() });
  expect(await state.stats(phone)).toMatchObject(STATS);

  // změna na počítači doputuje na telefon
  await open(pc, 'nastaveni');
  await pc.locator('select').first().selectOption('light');
  await expect(pc.locator('html')).toHaveAttribute('data-theme', 'light');
  await sync(pc);
  expect(await sync(phone)).toBe(true);
  await expect(phone.locator('html')).toHaveAttribute('data-theme', 'light');

  // odhlášení z půjčeného počítače: data z něj zmizí, aplikace začne načisto
  const card = await accountCard(pc);
  await card.getByRole('button', { name: 'Odhlásit se z tohoto zařízení' }).click();
  await expect(card).toContainText('smažou všechna data aplikace');
  await mark(pc);
  await card.getByRole('button', { name: 'Odhlásit a smazat data z tohoto zařízení' }).click();
  await reloaded(pc).catch(async () => {
    // čerstvá aplikace začíná úvodním průvodcem (main h1 může být pod ním)
    await pc.waitForFunction(() => !(window as Marked).__e2eOld);
  });
  await expect(pc.getByRole('dialog', { name: 'Vítej v Šachmatu!' })).toBeVisible();
  expect(await state.identity(pc)).toBeNull();
  expect(await state.mistakes(pc)).toEqual([]);
  expect(await state.history(pc)).toEqual([]);
  // zůstane jen to, co si čerstvá aplikace hned po spuštění sama založí
  const left = await pc.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sachmat.')));
  for (const k of ['sachmat.online', 'sachmat.sync', 'sachmat.syncBase', 'sachmat.mistakes', 'sachmat.history']) expect(left).not.toContain(k);
  expect((await state.settings(pc))?.playerName).toBeUndefined();
  expect((await state.stats(pc))?.puzzlesSolved ?? 0).toBe(0);
  // token počítače na serveru neplatí; telefon přihlášený zůstal
  expect(await tokenStatus(pc, pcMe.token)).toBe(401);
  expect(await tokenStatus(phone, me.token)).toBe(200);
});

test('přihlášení na zařízení s jinými daty: přidat do účtu, nebo nahradit daty z účtu', async ({ page: phone, newDevice }) => {
  test.slow();
  const login = uniqueLogin('bara');
  await seed(phone, USED);
  await createAccount(phone, login);
  const me = (await state.identity(phone))!;
  await expect.poll(async () => (await serverSql(phone, "SELECT key FROM player_data WHERE player_id = $1 AND key = 'sachmat.mistakes'", [me.id])).length).toBe(1);

  // tablet s daty jiného hráče: „Přidat do účtu“ → data se sloučí
  const tablet = await newDevice(OTHER);
  let card = await loginFromSettings(tablet, login);
  await expect(card).toContainText('Na tomto zařízení už jsou nějaká data.');
  await expect(card).toContainText('Přidat je do účtu, nebo je nahradit daty z účtu?');
  await expect(card).toContainText('se k účtu přičtou');
  await card.getByRole('button', { name: 'Přidat do účtu' }).click();
  await reloaded(tablet);
  expect((await state.identity(tablet))!.id).toBe(me.id);
  expect((await state.mistakes(tablet)).map((m) => m.id).sort()).toEqual(['a1', 'a2', 'c1']);
  // počty z tabletu se k účtu přičtou (3 + 1 partie, 7 + 2 úlohy); rating úloh je ze zařízení s víc úlohami
  expect(await state.stats(tablet)).toMatchObject({ games: 4, wins: 2, puzzlesSolved: 9, puzzlesFailed: 4, puzzleRating: 1234 });
  // sloučená data odejdou do účtu a telefon je dostane
  await sync(tablet);
  await sync(phone);
  expect((await state.mistakes(phone)).map((m) => m.id).sort()).toEqual(['a1', 'a2', 'c1']);

  // počítač s daty jiného hráče: „Nahradit daty z účtu“ → zůstane jen to, co je v účtu
  const pc = await newDevice(OTHER);
  card = await loginFromSettings(pc, login);
  await card.getByRole('button', { name: 'Nahradit daty z účtu' }).click();
  await reloaded(pc);
  expect((await state.mistakes(pc)).map((m) => m.id).sort()).toEqual(['a1', 'a2', 'c1']);
  expect((await state.settings(pc)).playerName).toBe('Anna');

  // telefon odhlásí všechna ostatní zařízení (s heslem); počítač to pozná a nabídne nové přihlášení bez otázky na data
  const phoneCard = await accountCard(phone);
  await phoneCard.getByRole('button', { name: 'Odhlásit všechna ostatní zařízení' }).click();
  const othersForm = phoneCard.getByRole('form', { name: 'Odhlásit ostatní zařízení' });
  await othersForm.getByLabel('Heslo', { exact: true }).fill('spatne-heslo');
  await othersForm.getByRole('button', { name: 'Odhlásit ostatní zařízení' }).click();
  await expect(phoneCard.getByRole('alert')).toHaveText('Heslo nesouhlasí.');
  await othersForm.getByLabel('Heslo', { exact: true }).fill(PASSWORD);
  await othersForm.getByRole('button', { name: 'Odhlásit ostatní zařízení' }).click();
  await expect(phoneCard.getByRole('status')).toContainText('Ostatní zařízení jsou odhlášená');
  expect(await tokenStatus(phone, (await state.identity(pc))!.token)).toBe(401);
  expect(await tokenStatus(phone, me.token)).toBe(200);
  card = await accountCard(pc);
  await expect(card).toContainText('Toto zařízení je odhlášené z účtu');
  await card.getByLabel('Jméno účtu').fill(login);
  await card.getByLabel('Heslo', { exact: true }).fill(PASSWORD);
  await mark(pc);
  await card.getByRole('button', { name: 'Přihlásit se' }).click();
  await reloaded(pc);
  await expect(await accountCard(pc)).toContainText(`Jsi přihlášený jako ${login.toLowerCase()}`);
  expect((await state.mistakes(pc)).map((m) => m.id).sort()).toEqual(['a1', 'a2', 'c1']);

  // „Zrušit přihlášení“ nechá zařízení být a token ze serveru zase zmizí
  const other = await newDevice(OTHER);
  card = await loginFromSettings(other, login);
  await expect(card.getByRole('button', { name: 'Zrušit přihlášení' })).toBeVisible();
  const tokens = async () => (await serverSql(other, 'SELECT COUNT(*)::int AS n FROM player_tokens WHERE player_id = $1', [me.id]))[0].n;
  const before = await tokens();
  await card.getByRole('button', { name: 'Zrušit přihlášení' }).click();
  await expect(card.getByRole('button', { name: 'Přihlásit se' }).first()).toBeVisible();
  await expect.poll(tokens).toBe(before - 1);
  expect(await state.identity(other)).toBeNull();
  expect((await state.mistakes(other)).map((m) => m.id)).toEqual(['c1']);

  // odhlášení bez spojení se synchronizací: varování, že by se neodeslané změny ztratily, a potvrzení
  const tabletMe = (await state.identity(tablet))!;
  await tablet.route('**/api/sync**', (r) => r.abort('connectionrefused'));
  card = await accountCard(tablet);
  await card.getByRole('button', { name: 'Odhlásit se z tohoto zařízení' }).click();
  await card.getByRole('button', { name: 'Odhlásit a smazat data z tohoto zařízení' }).click();
  await expect(card.getByRole('alert')).toContainText('o tyto změny přijdeš');
  expect((await state.identity(tablet))!.id).toBe(me.id);
  await mark(tablet);
  await card.getByRole('button', { name: 'Přesto odhlásit' }).click();
  await tablet.waitForFunction(() => !(window as Marked).__e2eOld, null, { timeout: 30_000 });
  await expect(tablet.getByRole('dialog', { name: 'Vítej v Šachmatu!' })).toBeVisible();
  expect(await state.identity(tablet)).toBeNull();
  expect(await state.mistakes(tablet)).toEqual([]);
  expect(await tokenStatus(phone, tabletMe.token)).toBe(401);
});

test('účet: hráč bez účtu, data jiného účtu, změna hesla a propojení kódem', async ({ page: phone, newDevice }) => {
  test.slow();
  const login = uniqueLogin('cyril');
  await seed(phone, USED);
  await createAccount(phone, login);

  // zařízení s online hráčem bez účtu: varování, že jeho online partie a rating se do účtu nepřenesou
  const anon = await newDevice(OTHER);
  await open(anon);
  await anon.evaluate(async () => {
    const r = await fetch('/api/player', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Cizí hráč' }) });
    localStorage.setItem('sachmat.online', JSON.stringify(await r.json()));
  });
  let card = await loginFromSettings(anon, login);
  await expect(card).toContainText('Na tomto zařízení hraješ bez účtu jako „Cizí hráč“');
  await expect(card).toContainText('Online partie, rating, přátelé a turnaje');
  await expect(card.getByRole('button', { name: 'Přidat do účtu' })).toBeVisible();
  await card.getByRole('button', { name: 'Zrušit přihlášení' }).click();
  expect((await state.identity(anon))!.name).toBe('Cizí hráč');

  // tablet se přihlásí (nahradí svá data daty účtu)
  const tablet = await newDevice(OTHER);
  card = await loginFromSettings(tablet, login);
  await card.getByRole('button', { name: 'Nahradit daty z účtu' }).click();
  await reloaded(tablet);
  const tabletMe = (await state.identity(tablet))!;

  // změna hesla na telefonu: „Odhlásit ostatní zařízení“ je zaškrtnuté → tablet se odhlásí
  const phoneCard = await accountCard(phone);
  await phoneCard.getByRole('button', { name: 'Změnit heslo' }).click();
  const pwForm = phoneCard.getByRole('form', { name: 'Změnit heslo' });
  await expect(pwForm.getByLabel('Odhlásit ostatní zařízení')).toBeChecked();
  await pwForm.getByLabel('Současné heslo').fill(PASSWORD);
  await pwForm.getByLabel('Nové heslo', { exact: true }).fill('heslo123');
  await pwForm.getByLabel('Nové heslo znovu').fill('heslo123');
  await pwForm.getByRole('button', { name: 'Uložit nové heslo' }).click();
  await expect(phoneCard.getByRole('alert')).toHaveText('Tohle heslo je moc běžné, zvol jiné.');
  await pwForm.getByLabel('Nové heslo', { exact: true }).fill('druhe-tajne-heslo');
  await pwForm.getByLabel('Nové heslo znovu').fill('druhe-tajne-heslo');
  await pwForm.getByRole('button', { name: 'Uložit nové heslo' }).click();
  await expect(phoneCard.getByRole('status')).toContainText('Ostatní zařízení jsou odhlášená');
  expect(await tokenStatus(phone, tabletMe.token)).toBe(401);

  // tablet (odhlášený odjinud) a přihlášení k JINÉMU účtu: data předchozího účtu se nesmí přidat, jen nahradit
  const other = uniqueLogin('dana');
  await tablet.evaluate(async (l) => {
    const json = { 'content-type': 'application/json' };
    const p = await (await fetch('/api/player', { method: 'POST', headers: json, body: JSON.stringify({ name: 'Dana' }) })).json();
    await fetch('/api/account/register', { method: 'POST', headers: { ...json, authorization: `Bearer ${p.token}` }, body: JSON.stringify({ login: l, password: 'danino-heslo-1' }) });
  }, other);
  card = await accountCard(tablet);
  await expect(card).toContainText('Toto zařízení je odhlášené z účtu');
  await card.getByLabel('Jméno účtu').fill(other);
  await card.getByLabel('Heslo', { exact: true }).fill('danino-heslo-1');
  await card.getByRole('button', { name: 'Přihlásit se' }).click();
  await expect(card).toContainText(`Na tomto zařízení jsou data jiného účtu („${login.toLowerCase()}“)`);
  await expect(card.getByRole('button', { name: 'Přidat do účtu' })).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Nahradit daty z účtu' })).toBeVisible();
  await card.getByRole('button', { name: 'Zrušit přihlášení' }).click();
  // cizí počítač: data předchozího uživatele jde smazat
  await card.getByRole('button', { name: 'Smazat data z tohoto zařízení' }).first().click();
  await mark(tablet);
  await card.getByRole('group', { name: 'Smazat data z tohoto zařízení' }).getByRole('button', { name: 'Smazat data z tohoto zařízení' }).click();
  await tablet.waitForFunction(() => !(window as Marked).__e2eOld, null, { timeout: 30_000 });
  await expect(tablet.getByRole('dialog', { name: 'Vítej v Šachmatu!' })).toBeVisible();
  expect(await state.identity(tablet)).toBeNull();
  expect(await state.mistakes(tablet)).toEqual([]);

  // kód pro propojení dalšího zařízení chce u účtu heslo
  await open(phone, 'nastaveni');
  await phone.locator('details.group summary', { hasText: 'Data a zařízení' }).click();
  const sync = phone.locator('.card.sync');
  await sync.getByRole('button', { name: 'Propojit další zařízení' }).click();
  const linkForm = sync.getByRole('form', { name: 'Heslo pro propojení' });
  await linkForm.getByLabel('Heslo', { exact: true }).fill(PASSWORD);
  await linkForm.getByRole('button', { name: 'Vytvořit kód' }).click();
  await expect(sync.getByRole('alert')).toHaveText('Heslo nesouhlasí.');
  await linkForm.getByLabel('Heslo', { exact: true }).fill('druhe-tajne-heslo');
  await linkForm.getByRole('button', { name: 'Vytvořit kód' }).click();
  await expect(sync.locator('.code')).toHaveText(/^[A-Z0-9]{6}$/);
});
