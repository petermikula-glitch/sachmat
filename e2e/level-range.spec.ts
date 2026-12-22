// Odhad síly: vždy rozsah na stupnici Lichess rapid, zdroje s počty, stránka „Jak se to počítá“.
import { test, expect, seed, open } from './helpers';

test('profil: rozsah místo jednoho čísla, zdroje a vysvětlení výpočtu', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 70, puzzlesFailed: 30, gameRating: 1300, ratedGames: 12, games: 20, gameRatingBasis: 'naostro' },
  });
  await open(page, 'profil');
  const card = page.locator('.card.level');
  await expect(card.getByTestId('strength-range')).toHaveText('990–1450');
  await expect(card).toContainText('nejspíš kolem 1220');
  await expect(card).toContainText('stupnici Lichess (rapid)');
  await expect(card).toContainText('Partie naostro: 12');
  await expect(card).toContainText('Úlohy: 100');
  // rozsah přes dvě úrovně se nevydává za jednu
  await expect(card).toContainText('Hráč pro radost až Pokročilý');
  await card.getByRole('link', { name: /Jak se to počítá/ }).click();
  const main = page.locator('main');
  await expect(main.locator('h1')).toHaveText('Jak se počítá odhad síly');
  await expect(main).toContainText('990–1450');
  await expect(main).toContainText('Odečítám proto 300 bodů');
  // úvodní obrazovka říká totéž co profil
  await open(page);
  await expect(page.locator('a.lvl')).toContainText('Hráč pro radost až Pokročilý');
});

test('bez dat: žádné číslo ani název úrovně, jen výzva k testu', async ({ page }) => {
  await seed(page);
  await open(page, 'profil');
  const card = page.locator('.card.level');
  await expect(card).toContainText('Úroveň zatím neznám');
  await expect(card.getByTestId('strength-range')).toHaveCount(0);
  await expect(card.getByRole('link', { name: 'Udělat vstupní test' })).toBeVisible();
  await open(page);
  await expect(page.locator('a.lvl')).toContainText('Zjisti svou úroveň');
});
