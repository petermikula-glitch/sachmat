// Milníky (medaile) a obrázky v profilu: zpětně získané medaile po aktualizaci (ohlásí se jen jedna nedávná),
// karta Milníky v profilu, odznak úrovně a obrázky typů chyb.
// Snímky obrazovky (světlý i tmavý vzhled): SHOT_DIR=/cesta npx playwright test milestones
import { test, expect, seed, open, ls } from './helpers';
import type { Page } from '@playwright/test';

const NOW = new Date('2026-12-21T10:00:00');

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** n dní po sobě končících včerejškem (série 33 dní: třicátý den 17. 12. – v posledním týdnu) */
const streakDays = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(NOW);
    d.setDate(d.getDate() - 1 - i);
    return iso(d);
  });

const game = (date: string, i: number, extra: Record<string, unknown> = {}) => ({
  date,
  source: 'hra',
  mode: 'coach',
  accuracy: 75,
  blunders: 1,
  mistakes: 1,
  inaccuracies: 2,
  moves: 30,
  outcome: 'loss',
  key: `${date}-${i}`,
  at: Date.parse(date + 'T18:00:00'),
  timedErr: 4,
  fastErr: 2,
  ...extra,
});

function data(theme: 'light' | 'dark' = 'light') {
  const days: Record<string, { puzzles: number; games: number }> = {};
  for (const d of streakDays(33)) days[d] = { puzzles: 5, games: 0 };
  // osm partií v každém období: míň pravidlo „je ta změna skutečná?“ (lib/significance) nesrovnává
  const before = ['2026-10-25', '2026-10-28', '2026-10-30', '2026-11-02', '2026-11-05', '2026-11-08', '2026-11-11', '2026-11-14'].map((d, i) => game(d, i));
  const now = ['2026-11-25', '2026-11-28', '2026-12-02', '2026-12-05', '2026-12-09', '2026-12-12', '2026-12-14', '2026-12-16'].map((d, i) => game(d, i + 10));
  // výhra naostro dávno: medaile se zpětně získá, ale neohlásí
  const win = game('2026-09-12', 99, { mode: 'real', outcome: 'win' });
  const kindDays: Record<string, Record<string, number>> = {};
  for (const g of before) kindDays[g.date] = { visici: 2, vidlicka: 1 };
  for (const g of now) kindDays[g.date] = { visici: 1, sach: 1 };
  const diag = (date: string, rating: number) => ({ date, rating, level: 1, areas: {}, eval: { ok: 3, n: 6 } });
  return {
    'sachmat.settings': { onboarded: true, appTheme: theme },
    'sachmat.history': [win, ...before, ...now],
    'sachmat.stats': { games: 9, wins: 1, losses: 8, accuracySum: 675, accuracyGames: 9, puzzleRating: 1350, puzzlesSolved: 150, puzzlesFailed: 30, days },
    'sachmat.kinds': { '2026-10': { visici: 4, vidlicka: 2 }, '2026-11': { visici: 5, vidlicka: 2, sach: 1 }, '2026-12': { visici: 3, sach: 3 } },
    'sachmat.kindDays': kindDays,
    'sachmat.course': { lessons: {}, diagnosis: diag('2026-11-20', 1250), diagHistory: [diag('2026-10-15', 1150), diag('2026-11-20', 1250)] },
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
  test(`medaile za milníky a obrázky v profilu (${theme === 'light' ? 'světlý' : 'tmavý'} vzhled)`, async ({ page }) => {
    if (theme === 'dark' && !process.env.SHOT_DIR) test.skip();
    await page.clock.setFixedTime(NOW);
    await seed(page, data(theme));

    // úvod: ohlásí se jen jedna medaile – nedávná série 30 dní; starší (výhra naostro, test, úlohy, 7 dní) potichu
    await open(page);
    const notice = page.locator('.medal-notice');
    await expect(notice).toContainText('Nová medaile: 30 dní v řadě');
    await expect(notice.locator('img')).toHaveAttribute('src', /milnik-serie-30-64\.webp$/);
    await expect(page.locator('a.lvl img')).toHaveAttribute('src', /uroven-\d-64\.webp$/);
    expect((await ls<string[]>(page, 'sachmat.milestonesSeen'))?.sort()).toEqual(['serie-7', 'test-zlepseni', 'ulohy-100', 'vyhra-naostro']);
    await shot(page, `milestones-home-${theme}`);

    // „Rozumím“: upozornění zmizí a po znovunačtení se nevrátí
    await notice.getByRole('button', { name: 'Rozumím' }).click();
    await expect(notice).toHaveCount(0);
    expect(await ls<string[]>(page, 'sachmat.milestonesSeen')).toContain('serie-30');
    await page.reload();
    await expect(page.locator('.card.plan')).toBeVisible();
    await expect(page.locator('.medal-notice')).toHaveCount(0);

    // profil: odznak úrovně, karta Milníky (5 z 8), nezískané šedé s postupem, ťuknutí ukáže, jak medaili získat
    await open(page, 'profil');
    await expect(page.locator('.card.level img')).toHaveAttribute('src', /uroven-\d-64\.webp$/);
    const card = page.locator('.milestones');
    await expect(card.locator('h2')).toContainText('Milníky');
    await expect(card.locator('h2')).toContainText('5 z 8');
    await expect(card.locator('.medal:not(.locked)')).toHaveCount(5);
    await expect(card.locator('.medal.locked')).toHaveCount(3);
    await expect(card.locator('.medal', { hasText: '100 dní v řadě' })).toContainText('33 / 100 dní');
    await expect(card.locator('.medal', { hasText: '1000 vyřešených úloh' })).toContainText('150 / 1000');
    await expect(card.locator('.medal', { hasText: '7 dní v řadě' })).toContainText('24. 11. 2026');
    await card.locator('.medal', { hasText: 'Splněný měsíční plán' }).click();
    await expect(card.locator('.detail')).toContainText('kontrolním testem');
    // typy chyb s obrázky: „Projevuje se trénink v partiích?“ a uspěchané chyby – v Podrobnostech
    await open(page, 'pokrok');
    await expect(page.locator('table img[src*="chyba-visici"]')).toHaveCount(1);
    await expect(page.locator('.haste img[src*="chyba-spech"]')).toHaveCount(1);
    await shot(page, `milestones-profile-${theme}`);
  });
}

test('nová medaile po aktualizaci: „Zobrazit v profilu“ ji označí jako viděnou', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  // hráč, který už medaile zná (série 7 dní), dnes vyřešil stou úlohu
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.stats': { puzzlesSolved: 100, days: { '2026-12-21': { puzzles: 10, games: 0 } } },
    'sachmat.milestonesSeen': [],
  });
  await open(page);
  const notice = page.locator('.medal-notice');
  await expect(notice).toContainText('Nová medaile: 100 vyřešených úloh');
  await notice.getByRole('link', { name: 'Zobrazit v profilu' }).click();
  await expect(page).toHaveURL(/#\/profil$/);
  await expect(page.locator('.milestones .medal:not(.locked)')).toContainText('100 vyřešených úloh');
  expect(await ls<string[]>(page, 'sachmat.milestonesSeen')).toEqual(['ulohy-100']);
  await open(page);
  await expect(page.locator('.card.plan')).toBeVisible();
  await expect(page.locator('.medal-notice')).toHaveCount(0);
});
