// Verze 0.16 „Učitel“: opakování lekcí, Moje zásady, ubírání pomoci, přenos tréninku do partií, měsíční plán.
import { test, expect, seed, open, ls, boardReady, revealAndWait, START_FEN } from './helpers';

/** Den v místním čase posunutý o n dní (YYYY-MM-DD) – stejně jako `today()` v aplikaci. */
function day(n = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const game = (date: string, blunders = 0, extra: Record<string, unknown> = {}) => ({
  date, source: 'hra', mode: 'coach', accuracy: 85, blunders, mistakes: 0, inaccuracies: 1, moves: 30, key: `g-${date}-${Math.random()}`, ...extra,
});

test('opakování lekce: krok v plánu, tři úlohy bez nápověd a výsledek', async ({ page }) => {
  test.slow();
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.course': {
      lessons: { 'visici-figury': { status: 'passed', practice: 5, tries: 1, best: 6, passedAt: day(-4) } },
      diagnosis: { date: day(-4), rating: 1100, level: 1, areas: {}, eval: { ok: 0, n: 0 } },
    },
  });
  await open(page);
  const step = page.locator('.steps li', { hasText: 'Zopakuj lekci' });
  await expect(step).toBeVisible();
  await step.locator('a').first().click();

  // odkaz z plánu spustí opakování rovnou
  const next = page.locator('.side button.primary', { hasText: /Další|Vyhodnotit/ });
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.side')).toContainText(`Opakování lekce · ${i + 1} / 3`);
    await boardReady(page);
    await revealAndWait(page, next);
    await next.click();
  }
  // ukázané řešení se nepočítá – opakování nevyšlo a lekce se připomene za tři dny
  await expect(page.locator('.result')).toContainText('Tohle už trochu uteklo');
  const course = await ls(page, 'sachmat.course');
  expect(course.lessons['visici-figury'].reviewFail).toBe(day());

  await open(page);
  await expect(page.locator('.steps li.done', { hasText: 'Zopakuj lekci' })).toBeVisible();
});

test('Moje zásady: výběr nejvýš tří, připomenutí před partií a kontrola po partii', async ({ page }) => {
  await seed(page);
  await open(page, 'trenink');
  await page.getByRole('link', { name: /Moje zásady/ }).click();
  await expect(page.locator('h1')).toHaveText('Moje zásady');

  const boxes = page.locator('label.rule input[type=checkbox]');
  await page.locator('details.card > summary', { hasText: 'Další zásady' }).click();
  for (let i = 0; i < 3; i++) await boxes.nth(i).check();
  // čtvrtou už vybrat nejde
  await expect(boxes.nth(3)).toBeDisabled();
  await page.locator('input[type=text]').fill('Nehraju na mat, dokud nemám vyvinuté figury.');
  await page.locator('input[type=text]').blur();
  const rules = await ls(page, 'sachmat.rules');
  expect(rules.active).toHaveLength(3);
  expect(rules.custom).toContain('vyvinuté');

  await open(page, 'hra');
  const dialog = page.locator('[role=dialog]');
  await expect(dialog).toContainText('Moje zásady pro tuhle partii');
  await expect(dialog.locator('.rules li')).toHaveCount(4);
});

test('hodnocení partie ukáže, které zásady partie porušila', async ({ page }) => {
  const r = (ply: number, cls: string, kind?: string) => ({
    ply, uci: 'e2e4', san: 'e4', fenBefore: START_FEN, fenAfter: START_FEN, cls, drop: cls === 'blunder' ? 300 : 0, accuracy: cls === 'blunder' ? 20 : 95,
    bestUci: 'e2e4', bestSan: 'e4', bestLine: ['e4'], title: 'x', lines: ['x'], arrows: [], ...(kind ? { kind } : {}),
  });
  await seed(page, {
    'sachmat.settings': { onboarded: true, coachPopup: false },
    // zásady se od partie změnily – hodnotí se ty, které platily při jejím začátku
    'sachmat.rules': { active: ['plan'], custom: '', at: '2026-01-01T00:00:00Z' },
    'sachmat.game': {
      startFen: START_FEN, moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'], myColor: 'w', level: 2,
      reviews: [r(1, 'good'), null, r(3, 'blunder', 'visici'), null, r(5, 'good'), null],
      result: 'Vzdal ses.', outcome: 'loss', tips: [], counted: true, recorded: true, mode: 'coach',
      rules: ['krytí', 'sachy'],
    },
  });
  await open(page, 'hra');
  await boardReady(page);
  const box = page.locator('.rules-check');
  await expect(box).toContainText('Tvoje zásady a tahle partie');
  await expect(box.locator('li.bad')).toHaveCount(1);
  await expect(box.locator('li.bad')).toContainText('kontrola nekrytých figur');
  await expect(box.locator('li:not(.bad)')).toContainText('soupeřovy šachy');
  await expect(box.locator('li')).toHaveCount(2);
});

test('míra pomoci: po pěti partiích bez hrubých chyb učitel pomoc ubere a jde to vrátit', async ({ page }) => {
  await seed(page, {
    'sachmat.settings': { onboarded: true, guard: 'blunder', threatPrompt: true, evalBar: false },
    'sachmat.help': { auto: true, since: day(-10), notice: null },
    'sachmat.history': [1, 2, 3, 4, 5].map((n) => game(day(-n))),
  });
  await open(page);
  const notice = page.locator('.help-notice');
  await expect(notice).toContainText('Ubral jsem ti pomoc: menší pomoc');
  expect((await ls(page, 'sachmat.settings')).threatPrompt).toBe(false);

  await open(page, 'nastaveni');
  await page.locator('details', { hasText: 'Míra pomoci' }).locator('summary').first().click();
  await expect(page.locator('.help-level select')).toHaveValue('2');

  await open(page);
  await notice.getByRole('button', { name: 'Vrátit zpět' }).click();
  await expect(notice).toHaveCount(0);
  const s = await ls(page, 'sachmat.settings');
  expect(s.threatPrompt).toBe(true);
  expect(s.guard).toBe('blunder');
});

test('profil: přenos tréninku do partií a měsíční plán', async ({ page }) => {
  const kindDays: Record<string, Record<string, number>> = {};
  // osm partií v každém období (míň se nesrovnává): 16 vidliček v 8 partiích → 3 v 8, pokles větší než kolísání
  const before = [47, 46, 45, 44, 43, 42, 41, 40];
  const now = [8, 7, 6, 5, 4, 3, 2, 1];
  for (const n of before) kindDays[day(-n)] = { vidlicka: 2 };
  kindDays[day(-3)] = { vidlicka: 3 };
  await seed(page, {
    'sachmat.settings': { onboarded: true },
    'sachmat.history': [...before, ...now].map((n) => game(day(-n))),
    'sachmat.kindDays': kindDays,
    'sachmat.themeDays': { [day(-2)]: { fork: 45 } },
    'sachmat.course': {
      lessons: {},
      diagnosis: { date: day(-1), rating: 1100, level: 1, areas: { pozornost: { ok: 3, n: 3 }, koncovka: { ok: 0, n: 3 } }, eval: { ok: 0, n: 0 } },
    },
  });
  await open(page, 'profil');
  const transfer = page.locator('.card', { hasText: 'Projevuje se trénink v partiích?' });
  const row = transfer.locator('tbody tr', { hasText: 'vidličku' });
  await expect(row).toContainText('2,0');
  await expect(row).toContainText('0,4');
  await expect(row.locator('td.better')).toBeVisible();
  await expect(row).toContainText('45');

  // podle nadpisu – „Splněný měsíční plán“ je i medaile v kartě Milníky
  const plan = page.locator('.card', { has: page.getByRole('heading', { name: 'Měsíční plán', exact: true }) });
  await expect(plan).toContainText('Návrh: Koncovky');
  await plan.getByRole('button', { name: 'Začít měsíční plán' }).click();
  await expect(plan).toContainText('týden 1 ze 4');
  const c = await ls(page, 'sachmat.cycle');
  expect(c.current).toMatchObject({ focus: 'koncovka', start: day(), base: { testPct: 0 } });

  // denní plán dává úlohy na zaměření měsíce
  await open(page);
  await expect(page.locator('.steps a[href="#/ulohy?filtr=koncovka"]')).toBeVisible();
});
