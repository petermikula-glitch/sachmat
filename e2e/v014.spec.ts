// Verze 0.14: čas na tah, rada k přestávce, uspěchané chyby v profilu, kontrolní test,
// týdenní zpráva trenéra (AI nahrazená pevnou odpovědí) a hlášení problému.
import { test, expect, seed, open, boardReady, game, playAndWaitReply, editOptions } from './helpers';

const now = Date.now();
const day = (n: number) => {
  const d = new Date(now - n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const rec = (n: number, minAgo: number, outcome: string, timedErr: number, fastErr: number, key: string) => ({
  date: day(n),
  at: now - n * 86_400_000 - minAgo * 60_000,
  source: 'hra',
  accuracy: 72,
  blunders: 2,
  mistakes: 1,
  inaccuracies: 2,
  moves: 28,
  outcome,
  key,
  mode: 'real',
  timedErr,
  fastErr,
  avgMs: 5000,
});
// den 7 zpět je vždy v minulém týdnu (zpráva se píše za minulý týden, ať je dnes kterýkoli den)
const HISTORY = [rec(7, 60, 'win', 2, 2, 'a'), rec(7, 0, 'loss', 4, 3, 'b'), rec(0, 25, 'loss', 2, 1, 'c'), rec(0, 5, 'loss', 3, 2, 'd')];
const DAYS = Object.fromEntries([0, 7, 8, 9, 10, 11].map((n) => [day(n), { games: 1, puzzles: 6 }]));
const diag = (d: string, rating: number, ok: number) => ({ date: d, rating, level: 1, areas: { pozornost: { ok, n: 3 }, dvojity: { ok: 1, n: 3 } }, eval: { ok: 3, n: 6 } });
const DATA = {
  'sachmat.settings': { onboarded: true, aiCode: 'testovaci-kod' },
  'sachmat.history': HISTORY,
  'sachmat.stats': { games: 4, losses: 3, wins: 1, accuracySum: 300, accuracyGames: 4, puzzleRating: 1250, puzzlesSolved: 40, puzzlesFailed: 20, days: DAYS },
  'sachmat.course': { lessons: {}, diagnosis: diag(day(30), 1150, 2), diagHistory: [diag(day(65), 1050, 1), diag(day(30), 1150, 2)] },
  // medaile (výhra naostro před týdnem) už hráč zná – jinak by upozornění na ni předběhlo kontrolní test
  'sachmat.milestonesSeen': ['test-zlepseni', 'vyhra-naostro'],
};

test('týdenní zpráva trenéra se napíše sama a jen jednou; profil ukáže uspěchané chyby; kontrolní test je na řadě', async ({ page }) => {
  let coach = 0;
  let context = '';
  await page.route('**/api/player', (r) => r.fulfill({ status: 201, json: { id: 'p1', name: 'Hráč', token: 'a'.repeat(64) } }));
  await page.route('**/api/coach', async (r) => {
    coach++;
    const body = r.request().postDataJSON();
    context = body.context;
    expect(body.kind).toBe('week');
    await r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', headers: { 'x-ai-left': '29' }, body: 'Minulý týden jsi trénoval čtyři dny.\n\n- Úkol jedna: Strážce třikrát\n- Úkol dva: dvacet úloh na pozornost' });
  });
  await seed(page, DATA);
  await open(page);
  await expect(page.locator('section.report')).toContainText('Úkol jedna: Strážce třikrát', { timeout: 15_000 });
  expect(context).toContain('Tento týden:');
  expect(context).toContain('zahráno do 5 vteřin');
  await expect(page.locator('a.card[href="#/kurz/test"]')).toContainText('Čas na kontrolní test');

  await open(page, 'profil');
  await expect(page.locator('section.report')).toContainText('Úkol dva');
  // uspěchané chyby jsou v Podrobnostech
  await open(page, 'pokrok');
  await expect(page.locator('.haste')).toContainText('Uspěchané chyby: 73 %');
  await expect(page.locator('.haste')).toContainText('8 z 11 chyb');
  expect(coach, 'zpráva se nepíše znovu při každém otevření').toBe(1);

  await open(page, 'kurz/test');
  await expect(page.locator('main')).toContainText('je čas na kontrolní test');
  await expect(page.locator('figure.chart')).toHaveCount(1);
});

test('po dvou prohrách poradí přestávku; partie ukládá čas nad každým tahem', async ({ page }) => {
  test.slow();
  // brána „nejdřív krátký rozbor“ by se po těch prohrách otevřela před partií (zkouší ji precheck-tilt.spec.ts)
  await seed(page, { ...DATA, 'sachmat.settings': { ...DATA['sachmat.settings'], tiltGate: false } });
  await open(page, 'hra');
  await expect(page.locator('.tired')).toContainText('Dvě prohry za sebou');
  await page.locator('label.mode', { hasText: 'Naostro' }).click();
  await editOptions(page);
  await page.locator('label', { hasText: 'Tréninková' }).click();
  await page.locator('.seg label', { hasText: 'Bílé' }).click();
  await page.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  await page.waitForTimeout(1200);
  await playAndWaitReply(page, 'e2', 'e4');
  await page.waitForTimeout(600);
  await playAndWaitReply(page, 'd2', 'd3');
  const g = await game(page);
  expect(g.times[0], 'čas nad prvním tahem (ms)').toBeGreaterThan(800);
  expect(g.times[1], 'soupeřův tah se neměří').toBeNull();
  expect(g.times[2]).toBeGreaterThan(300);
  expect(g.times[2]).toBeLessThan(60_000);
});

test('nahlásit problém: odešle popis, obrazovku, verzi a pozici; žádný kód ani jméno', async ({ page }) => {
  let sent: any = null;
  await page.route('**/api/report', async (r) => {
    sent = r.request().postDataJSON();
    await r.fulfill({ status: 201, json: { ok: true, id: '1' } });
  });
  await seed(page, { ...DATA, 'sachmat.settings': { onboarded: true, aiCode: 'testovaci-kod', playerName: 'Tajné Jméno' }, 'sachmat.game': { startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5'], myColor: 'w', level: 2, reviews: [null, null], result: null, tips: [], counted: false, mode: 'real' } });
  await open(page, 'trenink/koncovky');
  await expect(page.locator('h1')).toBeVisible();
  await open(page, 'nastaveni');
  await page.getByRole('link', { name: /Nahlásit problém/ }).click();
  await expect(page.locator('h1')).toHaveText('Nahlásit problém');
  await expect(page.getByRole('button', { name: 'Odeslat hlášení' })).toBeDisabled();
  await page.locator('#report-text').fill('V koncovkách nejde táhnout králem.');
  // koncept přežije odchod
  await open(page, 'trenink');
  await open(page, 'problem');
  await expect(page.locator('#report-text')).toHaveValue('V koncovkách nejde táhnout králem.');
  await page.getByRole('button', { name: 'Odeslat hlášení' }).click();
  await expect(page.locator('main')).toContainText('hlášení dorazilo');
  expect(sent.message).toBe('V koncovkách nejde táhnout králem.');
  expect(sent.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(sent.detail.screens).toContain('trenink/koncovky');
  expect(sent.detail.game.moves).toBe('e2e4 e7e5');
  const raw = JSON.stringify(sent);
  expect(raw).not.toContain('testovaci-kod');
  expect(raw).not.toContain('Tajné Jméno');
  expect(await page.evaluate(() => localStorage.getItem('sachmat.reportDraft'))).toBeNull();
});
