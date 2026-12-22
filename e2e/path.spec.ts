// Cesta: čtyři stupně z lekcí kurzu, kapitol knížky a koncovek; co je hotové a co je na řadě.
import { test, expect, seed, open, hash } from './helpers';

test('nový hráč je na stupni 1 a na řadě je první lekce; z Tréninku vede odkaz', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink');
  const link = page.getByTestId('path-link');
  await expect(link).toContainText('Moje cesta: stupeň 1 – Nepřehlížej');
  await link.click();
  await expect.poll(() => hash(page)).toBe('/cesta');
  const now = page.getByTestId('path-now');
  await expect(now).toContainText('Stupeň 1: Nepřehlížej');
  await expect(now).toContainText('Hotovo 0 z 9');
  await expect(now.getByRole('link', { name: /Na řadě: Myšlenkový postup před tahem/ })).toHaveAttribute('href', '#/kurz/myslenkovy-postup');
  // čtyři stupně, otevřený je ten, na kterém hráč pracuje
  await expect(page.locator('details.stage')).toHaveCount(4);
  await expect(page.locator('details.stage[open] summary')).toContainText('Stupeň 1: Nepřehlížej');
  // lekce, kterou kurz ještě nepustí, je označená
  await expect(page.locator('details.stage[open] a.locked').first()).toContainText('zatím zamčená');
});

test('hotový stupeň 1 posune hráče na stupeň 2; cesta řekne, když odhad síly míří jinam', async ({ page }) => {
  const passed = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { status: 'passed', practice: 3, tries: 2, passedAt: '2026-12-01' }]));
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.course': { lessons: passed(['myslenkovy-postup', 'visici-figury', 'mat-jednim-tahem', 'vidlicka']), diagnosis: { date: '2026-11-20', rating: 1000, level: 1, areas: {}, eval: { ok: 0, n: 0 } } },
    // rating úloh 2000 z 300 úloh (síla kolem 1700) a starší vstupní test 1000 → odhad kolem 1430, tedy stupeň 3
    'sachmat.stats': { puzzleRating: 2000, puzzlesSolved: 200, puzzlesFailed: 100, chaptersRead: ['pozornost', 'zahajeni'], gameRatingBasis: 'naostro' },
    'sachmat.endgames': { 'mat-damou': { solved: 1, tries: 1 }, 'mat-dvema-vezemi': { solved: 2, tries: 2 } },
  });
  await open(page, 'cesta');
  const now = page.getByTestId('path-now');
  await expect(now).toContainText('Stupeň 2: Základní taktika');
  await expect(now.getByRole('link', { name: /Na řadě: Vazba/ })).toBeVisible();
  await expect(page.getByTestId('path-strength')).toContainText('patříš spíš na stupeň 3');
  // stupeň 1 je hotový (8 z 9), i když jedna koncovka chybí
  const first = page.locator('details.stage').first();
  await expect(first.locator('summary')).toContainText('8 / 9');
  await expect(first.locator('.num.done')).toHaveText('✓');
});
