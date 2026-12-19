// Nastavení (vzhled, záloha tam a zpět) a taktika dne.
import { readFileSync } from 'node:fs';
import { test, expect, seed, open, ls, text, boardReady, solveByReveal } from './helpers';

const HISTORY = [
  { date: '2026-01-05', source: 'hra', accuracy: 81, blunders: 1, mistakes: 2, inaccuracies: 3, moves: 24, outcome: 'loss', label: 'Začátečník', mode: 'real' },
];
const STATS = { games: 1, losses: 1, accuracySum: 81, accuracyGames: 1, puzzleRating: 1234, puzzlesSolved: 7, puzzlesFailed: 3 };

test('nastavení: přepnutí vzhledu a záloha do souboru tam a zpět', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true, playerName: 'Tester', aiCode: 'tajny-kod' },
    'sachmat.history': HISTORY,
    'sachmat.stats': STATS,
  });
  await open(page, 'nastaveni');

  // vzhled
  const theme = page.locator('select').first();
  await theme.selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await theme.selectOption('light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect((await ls(page, 'sachmat.settings')).appTheme).toBe('light');

  // záloha
  await page.locator('details.group > summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Stáhnout zálohu/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^sachmat-zaloha-\d{4}-\d\d-\d\d\.json$/);
  const path = await download.path();
  const backup = JSON.parse(readFileSync(path, 'utf8'));
  expect(backup.app).toBe('sachmat');
  expect(JSON.parse(backup.data['sachmat.history'])).toEqual(HISTORY);
  expect(JSON.parse(backup.data['sachmat.stats'])).toMatchObject(STATS);
  // přístupový kód k AI trenérovi do souboru nepatří
  expect(JSON.parse(backup.data['sachmat.settings'])).toMatchObject({ playerName: 'Tester', appTheme: 'light' });
  expect(backup.data['sachmat.settings']).not.toContain('tajny-kod');

  // „jiné zařízení“: data pryč, jiné jméno → nahrání zálohy vše vrátí
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('sachmat.')) localStorage.removeItem(k);
    localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true, playerName: 'Někdo jiný', appTheme: 'dark' }));
  });
  await Promise.all([page.waitForEvent('load'), page.locator('input[type=file]').setInputFiles(path)]);
  await expect.poll(async () => (await ls(page, 'sachmat.settings'))?.playerName).toBe('Tester');
  expect(await ls(page, 'sachmat.history')).toEqual(HISTORY);
  expect(await ls(page, 'sachmat.stats')).toMatchObject(STATS);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await open(page);
  await expect(page.locator('.hero h1')).toContainText('Tester');
});

test('taktika dne se počítá jen jednou za den', async ({ page }) => {
  test.slow();
  await seed(page);
  const solved = async () => {
    const s = await ls(page, 'sachmat.stats');
    return { n: (s?.puzzlesSolved ?? 0) + (s?.puzzlesFailed ?? 0), rating: s?.puzzleRating, daily: s?.dailyDone ?? [] };
  };
  const solve = async () => {
    await boardReady(page);
    const ok = await solveByReveal(page, {
      reveal: page.locator('.side button', { hasText: /Ukaž řešení|Opravdu/ }),
      done: page.locator('.side button.primary', { hasText: 'Další úloha' }),
    });
    expect(ok, 'taktika dne se má dát dořešit').toBe(true);
  };

  await open(page, 'ulohy/dnes');
  await expect(page.locator('.daily')).toContainText('Taktika dne');
  await expect(page.locator('.daily')).not.toContainText('opakování se nepočítá');
  await solve();
  const first = await solved();
  expect(first.n).toBe(1);
  expect(first.daily).toHaveLength(1);

  // podruhé tentýž den: úloha je stejná, ale do statistik se nezapočítá
  await open(page);
  await expect(page.locator('main h1').first()).toBeVisible();
  await open(page, 'ulohy/dnes');
  await expect(page.locator('.daily')).toContainText('dnes už vyřešena, opakování se nepočítá');
  await solve();
  const second = await solved();
  expect(second).toEqual(first);
  expect(await text(page, '.side')).toContain('Hotovo');
});
