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
  await expect(card).toContainText('Měřené partie: 12');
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

test('profil: téma úloh prokazatelně pod průměrem se ukáže s rozdílem v bodech', async ({ page }) => {
  // 120 hodnocených úloh kolem ratingu 1500: vidličky skoro všechny zkažené, ostatní témata napůl
  const tags = ['fork', 'pin', 'mateIn2', 'hangingPiece'];
  const puzzles = Array.from({ length: 120 }, (_, i) => {
    const t = tags[i % 4];
    return { at: 1000 + i, id: `p${i}`, r: 1450 + (i % 5) * 25, w: t === 'fork' ? (i % 20 === 0 ? 1 : 0) : Math.floor(i / 4) % 2, t: [t] };
  });
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 60, puzzlesFailed: 60, gameRatingBasis: 'naostro' },
    'sachmat.ratedLog': { v: 1, gb: { r: 1000, n: 0, at: -1 }, pb: { r: 1500, n: 0, at: 0 }, games: [], puzzles },
  });
  await open(page, 'profil');
  const box = page.getByTestId('theme-perf');
  await expect(box).toContainText('Témata úloh proti tvému průměru');
  const fork = box.locator('li', { hasText: 'Vidličky' });
  await expect(fork).toContainText(/o \d+ ± \d+ bodů pod tvým průměrem · 30 úloh/);
  await expect(fork.locator('a')).toHaveAttribute('href', '#/ulohy?filtr=vidlicka');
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

test('pokročilému hráči se jednou ubere pomoc trenéra, s možností vrátit', async ({ page }) => {
  // rating úloh 2000 z 300 úloh → odhad síly kolem 1700
  await seed(page, {
    'sachmat.settings': { onboarded: true, guard: 'blunder', threatPrompt: true, evalBar: false },
    'sachmat.stats': { puzzleRating: 2000, puzzlesSolved: 200, puzzlesFailed: 100, gameRatingBasis: 'naostro' },
  });
  await open(page);
  const notice = page.locator('.help-notice');
  await expect(notice).toContainText('Ubral jsem ti pomoc: menší pomoc');
  await expect(notice).toContainText('Podle odhadu síly (kolem 1700)');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sachmat.settings')!).threatPrompt)).toBe(false);
  // vrácení platí – podruhé už aplikace pomoc podle síly nemění
  await notice.getByRole('button', { name: 'Vrátit zpět' }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.locator('.help-notice')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sachmat.settings')!).threatPrompt)).toBe(true);
});

test('profil: dovednosti jsou na stupnici úrovně s rozsahem; slabší místo jen prokazatelné', async ({ page }) => {
  // 240 hodnocených úloh: vícetahové skoro všechny zkažené, ostatní napůl
  const puzzles = Array.from({ length: 240 }, (_, i) => {
    const long = i % 2 === 0;
    return { at: 1000 + i, id: `p${i}`, r: 1450 + (i % 5) * 25, w: long ? (i % 20 === 0 ? 1 : 0) : Math.floor(i / 2) % 2, t: [long ? 'long' : 'fork'] };
  });
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 120, puzzlesFailed: 120, gameRatingBasis: 'naostro' },
    'sachmat.ratedLog': { v: 1, gb: { r: 1000, n: 0, at: -1 }, pb: { r: 1500, n: 0, at: 0 }, games: [], puzzles },
  });
  await open(page, 'profil');
  const list = page.getByTestId('skills');
  await expect(list.locator('li')).toHaveCount(6);
  const calc = list.locator('[data-skill="propocet"]');
  await expect(calc).toContainText('slabší místo');
  // podrobnosti (z čeho číslo je) jsou sbalené, dokud si je hráč nerozbalí
  await expect(calc).not.toContainText('Vícetahové úlohy');
  await page.getByTestId('skill-detail-toggle').click();
  await expect(calc).toContainText('Vícetahové úlohy (120 hodnocených)');
  await expect(calc.locator('.rng')).toHaveText(/^\d+–\d+$/);
  // taktika je základ: číslo s rozsahem, bez nálepky
  const tac = list.locator('[data-skill="taktika"]');
  await expect(tac.locator('.rng')).toHaveText(/^\d+–\d+$/);
  await expect(tac).not.toContainText('místo');
  // co se neměří, to o sobě řekne
  await expect(list.locator('[data-skill="strategie"]')).toContainText('ještě 12 úloh');
  await expect(list.locator('[data-skill="pozornost"]')).toContainText('ještě 8 partií');
  await expect(page.locator('main')).not.toContainText('Stupnice 0–100');
  // doporučení vychází ze slabé dovednosti
  await expect(page.getByTestId('focus')).toContainText('Propočet: o');
  // stejné řádky jsou i v přehledu Tréninku
  await open(page, 'trenink');
  const rows = page.getByTestId('skill-rows');
  await expect(rows.locator('li')).toHaveCount(6);
  await expect(rows.locator('[data-skill="propocet"]')).toContainText('slabší místo');
});

test('profil: rating z Lichess je zdroj odhadu síly a vysvětlení ho popisuje', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzleRating: 1500, puzzlesSolved: 70, puzzlesFailed: 30, gameRatingBasis: 'naostro' },
    'sachmat.import': { platform: 'lichess', user: 'nekdo', lastCheck: '2099-01-01', rating: { platform: 'lichess', perf: 'rapid', rating: 1640, rd: 60, games: 120, at: Date.now() } },
  });
  await open(page, 'profil');
  const card = page.locator('.card.level');
  await expect(card).toContainText('Lichess rapid: 120');
  // rozsah je užší než jen z úloh (±250) a leží kolem skutečného ratingu
  const [lo, hi] = (await card.getByTestId('strength-range').innerText()).split('–').map(Number);
  expect(hi - lo).toBeLessThan(250);
  expect(lo).toBeLessThan(1640);
  expect(hi).toBeGreaterThan(1500);
  await open(page, 'profil/vypocet');
  await expect(page.getByTestId('how-outside')).toContainText('Lichess rapid: 120 partií');
});
