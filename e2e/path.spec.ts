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
  // šest stupňů (0–5); nultý je pro hráče, který hrát umí, přeskočený, pátý jsou výkonové cíle
  await expect(page.locator('details.stage')).toHaveCount(6);
  await expect(page.locator('details.stage').last().locator('summary')).toContainText('Stupeň 5: Mistrovská třída');
  await expect(page.locator('details.stage').first().locator('summary')).toContainText('přeskočeno, hrát už umíš');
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
  const first = page.locator('details.stage').nth(1);
  await expect(first.locator('summary')).toContainText('8 / 9');
  await expect(first.locator('.num.done')).toHaveText('✓');
});

test('Trénink: jedna fronta opakování sečte kurz, zahájení a zkažené úlohy', async ({ page }) => {
  const day = (back: number) => {
    const d = new Date(Date.now() - back * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.course': {
      lessons: { 'myslenkovy-postup': { status: 'started', practice: 3, tries: 1, best: 6, firstOk: day(1) } },
      diagnosis: { date: day(5), rating: 1000, level: 1, areas: {}, eval: { ok: 0, n: 0 } },
    },
    'sachmat.rep': { a: { box: 2, due: day(1) }, b: { box: 3, due: day(0) }, c: { box: 4, due: '2099-01-01' } },
    'sachmat.puzzles': { p1: { ok: 0, fail: 1, due: 0 } },
    'sachmat.puzzleCounter': 7,
  });
  await open(page, 'trenink');
  const q = page.getByTestId('review-queue');
  await expect(q.locator('h2')).toContainText('Opakování na dnes');
  await expect(q.locator('h2')).toContainText('4 ·');
  await expect(q.locator('li')).toHaveText([/Potvrdit lekci: Myšlenkový postup před tahem/, /2 varianty zahájení/, /1 zkažená úloha/]);
  await expect(q.locator('li a').first()).toHaveAttribute('href', '#/kurz/myslenkovy-postup');
});

test('Trénink: bez čehokoli k opakování se fronta neukazuje', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink');
  await expect(page.getByTestId('path-link')).toBeVisible();
  await expect(page.getByTestId('review-queue')).toHaveCount(0);
});

test('Cesta: aktuální stupeň má svůj obrázek zastávky', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { onboarded: true } });
  await open(page, 'cesta');
  const img = page.getByTestId('path-scene').locator('img');
  await expect(img).toHaveAttribute('src', /ilustrace\/cesta-\d-\d+\.webp/);
  // obrázek se opravdu načetl (soubor existuje)
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
});

