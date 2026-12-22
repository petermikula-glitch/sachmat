// Koncovky z vlastních partií: prohledání archivu podle databáze koncovek (napodobené – odpovídá skutečnými
// odpověďmi z tests/fixtures/tablebase-kpk.json), karta s nálezem a cvičení v trenažéru koncovek.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, seed, open, hash, ls, boardReady, boardInView, clickMove, pieceAt, arrows, ONBOARDED } from './helpers';

const REAL: Record<string, unknown> = JSON.parse(readFileSync('tests/fixtures/tablebase-kpk.json', 'utf8'));

/** Král a pěšec proti králi: bílý (hráč) stojí na výhru, tahem 42. e4? ji pustí, partie končí patem. */
const GAME = {
  id: 'gkpk17',
  date: '2026-12-12',
  at: Date.UTC(2026, 11, 12, 18),
  source: 'hra',
  mode: 'real',
  startFen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 41',
  moves: 'e4d4 e6d6 e2e4 d6e6 e4e5 e6e7 d4d5 e7d7 e5e6 d7e7 d5e5 e7e8 e5d6 e8d8 e6e7 d8e8 d6e6'.split(' '),
  myColor: 'w',
  result: 'Remíza – pat.',
  outcome: 'draw',
  opponent: 'Počítač · Začátečník',
  accuracy: null,
  blunders: 0,
  mistakes: 0,
  reviews: [],
};

/** Napodobí databázi koncovek. Vrací seznam pozic, na které se aplikace zeptala. */
async function mockTablebase(page: Page, mode: () => 'ok' | 'down' = () => 'ok'): Promise<string[]> {
  const asked: string[] = [];
  await page.route('https://tablebase.lichess.ovh/**', async (route) => {
    const fen = (new URL(route.request().url()).searchParams.get('fen') ?? '').replace(/_/g, ' ');
    asked.push(fen);
    if (mode() === 'down') return route.abort();
    // pozice z partie: skutečná odpověď; pozice z cvičení: hráč (bílý) pořád vyhrává
    const json = REAL[fen] ?? { category: fen.split(' ')[1] === 'b' ? 'loss' : 'win', dtz: null, dtm: null, moves: [] };
    await route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
  });
  return asked;
}

test('koncovky z vlastních partií: nález v archivu, karta a cvičení v trenažéru', async ({ page }) => {
  test.slow();
  const asked = await mockTablebase(page);
  await seed(page, { ...ONBOARDED, 'sachmat.archive': [GAME] });
  await open(page, 'trenink/koncovky');
  const own = page.locator('section.own');
  await expect(own.getByRole('heading', { name: 'Z tvých partií' })).toBeVisible();

  // prohledání běží potichu samo; tlačítkem si hráč nechá ukázat průběh a výsledek
  await own.getByRole('button', { name: 'Prohledat mé partie' }).click();
  const card = own.locator('a.card');
  await expect(card).toHaveCount(1, { timeout: 30_000 });
  await expect(card).toContainText('Výhra → remíza po 42. e4?');
  await expect(card).toContainText('12. 12. 2026');
  await expect(card).toContainText('nové');
  await expect(own).toContainText('Našel jsem 1 novou koncovku', { timeout: 30_000 });
  await expect(own).toContainText('Čeká tu 1 koncovka z tvých partií');
  // jeden dotaz na každý hráčův tah v koncovce, po jednom
  expect(asked).toHaveLength(9);

  // prohledaná partie se po obnovení stránky znovu neptá a nález zůstává
  await page.reload();
  await expect(card).toHaveCount(1);
  await page.waitForTimeout(1500);
  expect(asked).toHaveLength(9);
  const stored = await ls(page, 'sachmat.ownEndgames');
  expect(stored.scanned).toEqual({ gkpk17: 9999 });
  expect(stored.items[0]).toMatchObject({ id: 'gkpk17-2', from: 'win', to: 'draw', played: 'e2e4', keep: 'e2e3', tries: 0 });

  // cvičení začíná v pozici před chybným tahem
  await card.click();
  expect(await hash(page)).toBe('/trenink/koncovky/moje-gkpk17-2');
  await boardReady(page);
  expect(await pieceAt(page, 'd4')).toContain('white king');
  expect(await pieceAt(page, 'e2')).toContain('white pawn');
  expect(await pieceAt(page, 'd6')).toContain('black king');
  const side = page.locator('.side');
  await expect(side).toContainText('42. e4?');
  await expect(side).toContainText('Udrž výhru 10 tahů');
  await side.locator('summary').click();
  await expect(side).toContainText('Výhru tu drží 42. e3');
  await expect(side.getByRole('link', { name: /Otevřít celou partii/ })).toHaveAttribute('href', '#/partie/gkpk17');

  // první nápověda je tah z databáze (e3), další radí motor; deset tahů s nápovědou výhru udrží
  const hintBtn = page.getByRole('button', { name: /Nápověda/ });
  let sawExact = false;
  for (let i = 1; i <= 10; i++) {
    await expect(hintBtn).toBeEnabled({ timeout: 30_000 });
    await boardInView(page);
    await hintBtn.click();
    let arrow: { orig: string; dest?: string } | undefined;
    await expect.poll(async () => (arrow = (await arrows(page, 'green')).pop()) ?? null, { timeout: 20_000 }).not.toBeNull();
    if (i === 1) expect(arrow).toMatchObject({ orig: 'e2', dest: 'e3' });
    await clickMove(page, arrow!.orig, arrow!.dest!);
    await expect(side).toContainText(new RegExp(`tvoje tahy: ${i}\\b`), { timeout: 20_000 });
    // značka se ukazuje podle posledního tahu; na vytíženém stroji může jeden dotaz na databázi vypršet
    // (pak tah posoudí motor), proto stačí, že se během cvičení objevila
    sawExact ||= (await side.innerText()).includes('ověřeno databází koncovek');
    if (await page.locator('.good-text, .bad-text').count()) break;
  }
  await expect(page.locator('.good-text')).toBeVisible({ timeout: 30_000 });
  sawExact ||= (await side.innerText()).includes('ověřeno databází koncovek');
  expect(sawExact, 'aspoň jeden tah posoudila databáze koncovek').toBe(true);
  await expect(page.locator('.warn')).toHaveCount(0);

  // pokus je zapsaný, karta je splněná – i po obnovení stránky
  await open(page, 'trenink/koncovky');
  await expect(card.locator('.state.done')).toBeVisible();
  await expect(card).toContainText('pokusů 1');
  await page.reload();
  await expect(card.locator('.state.done')).toBeVisible();
  expect((await ls(page, 'sachmat.ownEndgames')).items[0]).toMatchObject({ tries: 1, solved: 1 });
});

test('koncovky z vlastních partií: prázdný archiv a nedostupná databáze', async ({ page }) => {
  let down = true;
  const asked = await mockTablebase(page, () => (down ? 'down' : 'ok'));
  await seed(page);
  await open(page, 'trenink/koncovky');
  const own = page.locator('section.own');
  const button = own.getByRole('button', { name: 'Prohledat mé partie' });
  await button.click();
  await expect(own).toContainText('Zatím tu nemáš žádnou dohranou partii');
  expect(asked).toHaveLength(0);

  // partie v archivu, ale databáze neodpovídá: po prvním nezdaru se přestane a nic se neoznačí jako hotové
  await page.evaluate((g) => localStorage.setItem('sachmat.archive', JSON.stringify([g])), GAME);
  await page.reload();
  await button.click();
  await expect(own).toContainText('Databáze koncovek teď neodpovídá', { timeout: 20_000 });
  await expect(own.locator('a.card')).toHaveCount(0);
  expect(asked.length).toBeLessThanOrEqual(2);
  expect((await ls(page, 'sachmat.ownEndgames'))?.scanned ?? {}).toEqual({});

  // jakmile databáze zase odpovídá, tlačítko prohledání dokončí
  down = false;
  await button.click();
  await expect(own.locator('a.card')).toHaveCount(1, { timeout: 30_000 });
  await expect(own).toContainText('Našel jsem 1 novou koncovku', { timeout: 30_000 });
});

test('strategické úlohy: výběr tématu a postup v tématech', async ({ page }) => {
  await seed(page, { ...ONBOARDED, 'sachmat.plans': { 'izolovany-pesec-blokada': true } });
  await open(page, 'trenink/plany');
  const side = page.locator('.side');
  const title = side.locator('.card h2');
  await expect(side).toContainText('Téma: Mix · vyřešeno 1 z 48');
  // Mix se míchá podle dne – obnovení stránky nabídne stejnou úlohu
  const first = await title.innerText();
  await page.reload();
  await expect(title).toHaveText(first);

  await side.getByRole('button', { name: 'Změnit téma' }).click();
  const themes = page.locator('.themes a');
  await expect(themes).toHaveCount(10);
  await expect(themes.first()).toContainText('1 / 48');
  const weak = themes.filter({ hasText: 'Slabí pěšci' });
  await expect(weak).toContainText('1 / 5');
  await weak.click();
  expect(await hash(page)).toBe('/trenink/plany/pesci');
  await expect(side).toContainText('Téma: Slabí pěšci · vyřešeno 1 z 5');
  // první neřešená úloha tématu (od lehčích); vyřešená „Blokáda izolovaného pěšce“ se přeskočí
  await expect(title).toHaveText('Izolovaný pěšec v koncovce');
  await side.locator('.opt').first().click();
  await side.getByRole('button', { name: /Další úloha/ }).click();
  await expect(title).toHaveText('Opožděný pěšec: nejdřív zablokovat');
  const stored = await ls(page, 'sachmat.plans');
  expect(stored['izolovany-pesec-blokada']).toBe(true);
  expect(typeof stored['izolovany-pesec-koncovka']).toBe('boolean');

  // téma platí i po obnovení stránky; neznámé téma v adrese je Mix
  await page.reload();
  await expect(side).toContainText('Téma: Slabí pěšci');
  await open(page, 'trenink/plany/nesmysl');
  await expect(side).toContainText('Téma: Mix');
});
