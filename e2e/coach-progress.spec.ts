// „Co ti pomáhá“ a měsíční zpráva o pokroku: historie partií přes dva měsíce → upozornění na úvodní obrazovce,
// zpráva s čísly, karta v profilu, Trénink schová nepoužívané cvičení mimo slabiny (a přepínač v Nastavení ho vrátí).
// Snímky obrazovky pro kontrolu rozvržení (světlý i tmavý vzhled): SHOT_DIR=/cesta npx playwright test coach-progress
import { test, expect, seed, open, ls } from './helpers';
import type { Page } from '@playwright/test';

/** „Dnes“ je 3. ledna 2027 – první dny nového měsíce, prosinec 2026 je za námi. */
const NOW = new Date('2027-01-03T10:00:00');

const game = (date: string, blunders: number, accuracy: number, i: number) => ({
  date,
  source: 'hra',
  mode: 'coach',
  accuracy,
  blunders,
  mistakes: 1,
  inaccuracies: 2,
  moves: 30,
  outcome: 'loss',
  key: `${date}-${i}`,
  at: Date.parse(date + 'T18:00:00'),
});

/**
 * Osm partií v listopadu (2 hrubé chyby, nekryté figury 12×) a osm v prosinci (1 hrubá chyba, nekryté figury 4×).
 * Osm je nejmíň, co pravidlo „je ta změna skutečná?“ (lib/significance) na srovnání dvou období bere.
 */
function data(theme: 'light' | 'dark' = 'light') {
  const nov = [10, 11, 12, 13, 14, 15, 16, 17].map((d, i) => game(`2026-11-${d}`, 2, 70, i));
  const dec = [10, 11, 12, 13, 14, 15, 16, 17].map((d, i) => game(`2026-12-${d}`, 1, 79, i));
  const days: Record<string, { puzzles: number; games: number; drills?: number }> = {};
  for (const g of [...nov, ...dec]) days[g.date] = { puzzles: 6, games: 1, drills: 1 };
  // Rychlý sken pět dní v prosinci
  const usage: Record<string, Record<string, number>> = {};
  for (const d of ['2026-12-05', '2026-12-08', '2026-12-11', '2026-12-14', '2026-12-18']) usage[d] = { sken: 2 };
  return {
    'sachmat.settings': { onboarded: true, appTheme: theme },
    'sachmat.history': [...nov, ...dec],
    'sachmat.stats': {
      games: 12, wins: 0, draws: 0, losses: 12, accuracySum: 894, accuracyGames: 12, blundersSaved: 0, blundersPlayed: 18,
      puzzleRating: 1310, puzzlesSolved: 60, puzzlesFailed: 12, puzzleStreak: 0, chaptersRead: [], days, gameRating: 1120,
      stormBest: 0, dailyDone: [], drillBest: {}, quizzesDone: [], gamesStudied: [],
    },
    'sachmat.kinds': { '2026-11': { visici: 12, vidlicka: 1 }, '2026-12': { visici: 4, vidlicka: 1 } },
    'sachmat.kindDays': { '2026-11-12': { visici: 12, vidlicka: 1 }, '2026-12-12': { visici: 4, vidlicka: 1 } },
    'sachmat.usage': usage,
    'sachmat.profileLog': { '2026-11-30': { r: 1150, pr: 1270, gr: 1080, sk: {}, pn: 40, gn: 6 } },
  };
}

async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  // obrázky se načítají líně – na snímku celé stránky mají být všechny
  await page.evaluate(() => document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
}

for (const theme of ['light', 'dark'] as const) {
  test(`měsíční zpráva a „Co ti pomáhá“ (${theme === 'light' ? 'světlý' : 'tmavý'} vzhled)`, async ({ page }) => {
    // tmavý vzhled jen kvůli snímkům obrazovky
    if (theme === 'dark' && !process.env.SHOT_DIR) test.skip();
    await page.clock.setFixedTime(NOW);
    await seed(page, data(theme));

    // úvod: jedno upozornění – měsíční zpráva za prosinec; v plánu je cvičení, které pomáhá
    await open(page);
    const notice = page.locator('a.card.resume.month-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Měsíční zpráva: prosinec 2026');
    await expect(page.locator('a.card.resume')).toHaveCount(1);
    await expect(page.locator('.card.plan')).toContainText('Rychlý sken – jedno kolo');
    await shot(page, `month-home-${theme}`);

    // zpráva s čísly
    await notice.click();
    await expect(page).toHaveURL(/#\/profil\/mesic\/2026-12$/);
    const main = page.locator('main');
    await expect(main.locator('h1')).toHaveText('Měsíční zpráva');
    const blunders = main.locator('table.nums tr', { hasText: 'Hrubé chyby na partii' });
    await expect(blunders.locator('td').nth(0)).toHaveText('2,0');
    await expect(blunders.locator('td').nth(1)).toContainText('1,0');
    await expect(main.locator('table.nums tr', { hasText: 'Přesnost' })).toContainText('79 %');
    await expect(main.locator('table.nums tr', { hasText: 'Partie' }).first()).toContainText('8');
    await expect(main).toContainText('Rating úloh: 1270 → 1310');
    await expect(main.locator('.kinds')).toContainText('Nechal jsem figuru bez ochrany');
    await expect(main.locator('.kinds')).toContainText('ubylo');
    await expect(main.locator('.used')).toContainText('Rychlý sken');
    await expect(main.locator('.used')).toContainText('vypadá to, že pomáhá');
    await expect(main.locator('.recs li')).not.toHaveCount(0);
    await expect(main).not.toContainText('férové srovnání');
    await shot(page, `month-report-${theme}`);
    expect(await ls(page, 'sachmat.monthSeen')).toBe('2026-12');

    // listopad: předchozí měsíc (říjen) nemá partie → poctivě bez srovnání
    await main.locator('select').selectOption('2026-11');
    await expect(page).toHaveURL(/#\/profil\/mesic\/2026-11$/);
    await expect(main).toContainText('Na férové srovnání chyb potřebuju aspoň');
    await shot(page, `month-little-${theme}`);

    // přečtená zpráva už na úvodu nestraší
    await open(page);
    await expect(page.locator('.card.plan')).toBeVisible();
    await expect(page.locator('a.card.resume.month-notice')).toHaveCount(0);

    // profil: karta „Co ti pomáhá“
    await open(page, 'profil');
    const card = page.locator('.helps-card');
    await expect(card.locator('h2')).toHaveText('Co ti pomáhá');
    await expect(card).toContainText('Vypadá to, že pomáhá');
    await expect(card.locator('li.good')).toContainText('Rychlý sken');
    await expect(card.locator('li.good')).toContainText('nekryté figury 1,5 → 0,5 na partii');
    await expect(card).toContainText('souvislost, ne důkaz');
    await expect(card.getByRole('link', { name: /Měsíční zpráva/ })).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    if (process.env.SHOT_DIR) await card.screenshot({ path: `${process.env.SHOT_DIR}/helps-card-${theme}.png` });

    // Trénink: doporučené v Pozornosti je cvičení, které pomáhá – se zdůvodněním
    await open(page, 'trenink');
    const attention = page.locator('nav.tiles[aria-label="Pozornost"]');
    await expect(attention.locator('a.tile').first()).toHaveAttribute('href', '#/trenink/sken');
    await expect(attention.locator('a.tile').first()).toContainText('pomáhá: nekryté figury');
    // „Nejlepší plán“ hráč nedělá a nemíří na jeho chyby → je pod „Další“
    const plans = page.locator('nav.tiles[aria-label="Strategie"] a.tile[href="#/trenink/plany"]');
    await expect(plans).toHaveCount(0);
    const more = page.locator('details.rest', { has: page.locator('[aria-label="Strategie – další cvičení"]') });
    await expect(more.locator('a.tile[href="#/trenink/plany"]')).toBeHidden();
    await more.locator('summary').click();
    await expect(more.locator('a.tile[href="#/trenink/plany"]')).toBeVisible();
    await expect(more).toContainText('nemíří na tvé nejčastější chyby');
    await shot(page, `training-${theme}`);

    // Nastavení: „Ukazovat všechna cvičení“ → vše vidět bez rozbalování
    await open(page, 'nastaveni');
    await page.getByLabel('Ukazovat všechna cvičení').check();
    expect((await ls(page, 'sachmat.settings')).showAllDrills).toBe(true);
    await open(page, 'trenink');
    await expect(page.locator('nav.tiles[aria-label="Strategie"] a.tile[href="#/trenink/plany"]')).toBeVisible();
    await expect(page.locator('details.rest')).toHaveCount(0);
  });
}

test('dokončené cvičení se zapíše do použití a schované cvičení se vrátí mezi hlavní', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await seed(page, { 'sachmat.settings': { onboarded: true }, 'sachmat.kinds': { '2026-12': { visici: 4 } } });
  await open(page, 'trenink');
  const strategy = page.locator('nav.tiles[aria-label="Strategie"]');
  await expect(strategy.locator('a.tile')).toHaveCount(1);
  await expect(strategy.locator('a.tile[href="#/trenink/plany"]')).toHaveCount(0);

  // jedna strategická úloha „Nejlepší plán“
  await open(page, 'trenink/plany');
  await page.locator('button.opt').first().click();
  await expect.poll(async () => (await ls(page, 'sachmat.usage'))?.['2027-01-03']?.plany).toBe(1);

  await open(page, 'trenink');
  await expect(strategy.locator('a.tile[href="#/trenink/plany"]')).toBeVisible();
});

test('bez známých slabin se v Tréninku nic neschovává', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink');
  await expect(page.locator('nav.tiles[aria-label="Strategie"] a.tile')).toHaveCount(2);
  await expect(page.locator('nav.tiles a.tile:visible')).toHaveCount(8);
  await expect(page.locator('.rec-chip')).toHaveCount(1);
  await expect(page.locator('.rec-chip').first()).toContainText('doporučuji');
  await expect(page.locator('.hidden-note')).toHaveCount(0);
});
