// Rating úloh: počítá se jen první pokus o novou úlohu naslepo; nápověda, ukázané řešení a přeskočení
// se počítají jako nevyřešená (pravidlo Lichess). Téma zvolené předem a režim procvičování rating nemění.
// Úloha je napodobená (page.route) – stejná jako v explain-openings.spec.ts.
import { test, expect, seed, open, boardReady, clickMove, pieceAt, state } from './helpers';

const PUZZLE = ['Jtq2i', '8/8/p7/1pk1b3/4Pp2/1P3Pp1/P5K1/2N5 b - - 1 37', 'c5b4 c1d3 b4a3 d3e5', 1500, 'crushing endgame fork short'];

async function solve(page: import('@playwright/test').Page, hint = false, failed = false) {
  await open(page, 'ulohy/dnes');
  await boardReady(page);
  await expect(page.getByRole('button', { name: /Nápověda/ })).toBeEnabled();
  if (hint) {
    // v hodnocené úloze se nápověda nejdřív zeptá
    await page.getByRole('button', { name: /Nápověda/ }).click();
    const sure = page.getByRole('button', { name: 'Opravdu? Počítá se jako nevyřešená' });
    if (await sure.isVisible().catch(() => false)) await sure.click();
  }
  await clickMove(page, 'c1', 'd3');
  await expect.poll(() => pieceAt(page, 'a3')).toMatch(/black king/);
  await clickMove(page, 'd3', 'e5');
  // po nápovědě v hodnocené úloze je úloha nevyřešená: „Hotovo“ místo „Vyřešeno!“
  await expect(page.locator('main .side h2').first()).toHaveText(failed ? 'Hotovo' : 'Vyřešeno! 🎉', { timeout: 15_000 });
}

test.beforeEach(async ({ page }) => {
  await page.route('**/data/lichess-puzzles.json', (r) => r.fulfill({ json: [PUZZLE] }));
});

test('nová úloha bez nápovědy: rating úloh stoupne', async ({ page }) => {
  await seed(page, { 'sachmat.stats': { puzzleRating: 1200, puzzlesSolved: 40, puzzlesFailed: 10 } });
  await solve(page);
  // Elo proti úloze 1500 při ratingu 1200, K = 20: +17
  expect((await state.stats(page)).puzzleRating).toBe(1217);
  // úloha je zapsaná v záznamu měřených výkonů; výchozím bodem je dosavadní rating
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('sachmat.ratedLog')!));
  expect(log.pb).toMatchObject({ r: 1200, n: 50 });
  expect(log.puzzles).toMatchObject([{ id: 'Jtq2i', r: 1500, w: 1 }]);
  // pravdu má záznam: číslo ve statistikách přepsané odjinud (starší verze na jiném zařízení) se při startu srovná
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('sachmat.stats')!);
    localStorage.setItem('sachmat.stats', JSON.stringify({ ...s, puzzleRating: 999 }));
  });
  await page.reload();
  await expect.poll(async () => (await state.stats(page)).puzzleRating).toBe(1217);
});

test('nápověda v hodnocené úloze: počítá se jako nevyřešená', async ({ page }) => {
  await seed(page, { 'sachmat.stats': { puzzleRating: 1200, puzzlesSolved: 40, puzzlesFailed: 10 } });
  await open(page, 'ulohy/dnes');
  await boardReady(page);
  await expect(page.getByTestId('rated-mode')).toHaveText('hodnocená úloha');
  await solve(page, true, true);
  // Elo proti úloze 1500 při ratingu 1200, K = 20: −3
  expect(await state.stats(page)).toMatchObject({ puzzleRating: 1197, puzzlesSolved: 40, puzzlesFailed: 11 });
});

test('přeskočení rozdělané hodnocené úlohy: nejdřív dotaz, pak nevyřešená', async ({ page }) => {
  await seed(page, { 'sachmat.stats': { puzzleRating: 1200, puzzlesSolved: 40, puzzlesFailed: 10 } });
  await open(page, 'ulohy/dnes');
  await boardReady(page);
  await expect(page.getByRole('button', { name: /Nápověda/ })).toBeEnabled();
  await page.getByRole('button', { name: 'Další úloha →' }).click();
  expect((await state.stats(page)).puzzlesFailed).toBe(10);
  await page.getByRole('button', { name: 'Přeskočit? Počítá se jako nevyřešená' }).click();
  await expect.poll(async () => (await state.stats(page)).puzzlesFailed).toBe(11);
  const s = await state.stats(page);
  expect(s.puzzleRating).toBe(1197);
  // bez jediného tahu se úloha nepočítá do úloh dne (krok plánu „N úloh“)
  expect(Object.values(s.days ?? {}).reduce((n: number, d: any) => n + (d.puzzles ?? 0), 0)).toBe(0);
});

test('procvičování bez hodnocení: nápověda nic nestojí a rating se nemění', async ({ page }) => {
  await seed(page, {
    'sachmat.stats': { puzzleRating: 1200, puzzlesSolved: 40, puzzlesFailed: 10 },
    'sachmat.settings': { onboarded: true, puzzlePractice: true },
  });
  await open(page, 'ulohy/dnes');
  await boardReady(page);
  await expect(page.getByTestId('rated-mode')).toHaveText('procvičování – bez hodnocení');
  await solve(page, true);
  await expect(page.locator('main')).toContainText('procvičování – rating se nemění');
  expect(await state.stats(page)).toMatchObject({ puzzleRating: 1200, puzzlesSolved: 40, puzzlesFailed: 10 });
});

test('zvolené téma: úloha se řeší bez hodnocení', async ({ page }) => {
  await seed(page, { 'sachmat.stats': { puzzleRating: 1200, puzzlesSolved: 40, puzzlesFailed: 10 } });
  await open(page, 'ulohy?filtr=vidlicka');
  await boardReady(page);
  await expect(page.getByTestId('rated-mode')).toHaveText('téma znáš předem – bez hodnocení');
});

test('opakovaná úloha: rating se nemění', async ({ page }) => {
  await seed(page, {
    'sachmat.stats': { puzzleRating: 1200, puzzlesSolved: 40, puzzlesFailed: 10 },
    'sachmat.puzzles': { Jtq2i: { ok: 0, fail: 1, due: 0 } },
  });
  await solve(page);
  await expect(page.locator('main')).toContainText('opakovaná úloha – rating se nemění');
  expect((await state.stats(page)).puzzleRating).toBe(1200);
  // úspěšné zopakování se ale počítá (úloha je zvládnutá)
  expect((await state.stats(page)).puzzlesSolved).toBe(41);
});
