// Úložiště: velké seznamy se při startu přestěhují z localStorage do IndexedDB a aplikace je dál vidí;
// před smazáním dat vznikne automatická záloha, ze které se dá vrátit.
import { test, expect, seed, open, ls } from './helpers';

const HISTORY = Array.from({ length: 40 }, (_, i) => ({
  date: `2026-12-${String((i % 18) + 1).padStart(2, '0')}`,
  source: 'hra',
  accuracy: 70 + (i % 20),
  blunders: i % 3,
  mistakes: i % 2,
  inaccuracies: 1,
  moves: 30,
  outcome: i % 2 ? 'win' : 'loss',
  key: `k${i}`,
  mode: 'real',
}));

test('velké seznamy se přestěhují do IndexedDB a přežijí obnovení stránky', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.history': HISTORY });
  await open(page, 'pokrok');
  await expect(page.locator('h1')).toBeVisible();
  // v localStorage už velký klíč není, aplikace ho ale má
  await expect.poll(() => page.evaluate(() => localStorage.getItem('sachmat.history'))).toBeNull();
  expect(await ls(page, 'sachmat.history')).toHaveLength(HISTORY.length);
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();
  expect(await ls(page, 'sachmat.history')).toHaveLength(HISTORY.length);
  expect(await page.evaluate(() => localStorage.getItem('sachmat.history'))).toBeNull();
});

test('smazání dat nechá automatickou zálohu a ta jde obnovit', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.history': HISTORY });
  await open(page, 'nastaveni');
  await page.locator('details.group > summary').click();
  // smazání i obnova končí novým načtením stránky
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Smazat všechna data' }).click()]);
  expect(await ls(page, 'sachmat.history')).toBeNull();
  // po smazání je aplikace jako nová (úvodní průvodce) – zálohu najdeme v Nastavení
  // (nastavení se čte při startu: nejdřív ho zapsat a stránku načíst znovu, teprve pak otevírat Nastavení –
  // dřív test spoléhal na to, že zápis stihne dřív, než aplikace nastartuje)
  await page.evaluate(() => localStorage.setItem('sachmat.settings', JSON.stringify({ onboarded: true })));
  await page.reload();
  await open(page, 'nastaveni');
  await page.locator('details.group > summary').click();
  const restore = page.locator('.snaps button', { hasText: 'Obnovit' }).first();
  await expect(restore).toBeVisible();
  await Promise.all([page.waitForEvent('load'), restore.click()]);
  expect(await ls(page, 'sachmat.history')).toHaveLength(HISTORY.length);
});
