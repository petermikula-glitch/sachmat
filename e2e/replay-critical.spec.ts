// „Přehraj si zlom znovu“ (cvičení z vlastní chyby v archivované partii) a signál „Tady se rozhoduje“
// v partii s trenérem (jen s trenérem, dá se vypnout, ubývá, když hráč rozhodující chvíle zvládá).
import { test, expect, seed, open, hash, ls, boardReady, boardInView, clickMove, pieceAt, START_FEN, ONBOARDED } from './helpers';

// 1.e4 Jf6 2.e5 Jg4?? 3.Dxg4 d6 4.Dxc8?? Dxc8 5.Jf3 dxe5 6.Jxe5 Df5 – bílý (hráč) je o figuru víc a dámu daruje
const MOVES = 'e2e4 g8f6 e4e5 f6g4 d1g4 d7d6 g4c8 d8c8 g1f3 d6e5 f3e5 c8f5'.split(' ');
const rev = (ply: number, uci: string, san: string, extra: Record<string, unknown> = {}) => ({
  ply, uci, san, cls: 'best', drop: 0, accuracy: 100, bestUci: uci, bestSan: san, bestLine: [san], scoreAfter: { cp: 300 }, title: 'Nejlepší tah', lines: ['Výborně.'], arrows: [],
  ...extra,
});
const GAME = {
  id: 'gzlom12',
  date: '2026-12-18',
  at: Date.UTC(2026, 11, 18, 18),
  source: 'hra',
  mode: 'coach',
  startFen: START_FEN,
  moves: MOVES,
  myColor: 'w',
  result: 'Prohrál jsi.',
  outcome: 'loss',
  opponent: 'Lidský soupeř · Úroveň 3',
  accuracy: 60,
  blunders: 1,
  mistakes: 0,
  reviews: [
    rev(1, 'e2e4', 'e4'), null, rev(3, 'e4e5', 'e5'), null, rev(5, 'd1g4', 'Dxg4'), null,
    rev(7, 'g4c8', 'Dxc8', {
      cls: 'blunder', drop: 60, accuracy: 5, bestUci: 'g1f3', bestSan: 'Jf3', bestLine: ['Jf3', 'dxe5', 'Jxe5'], scoreAfter: { cp: -500 },
      title: 'Hrubá chyba', lines: ['Soupeř vezme dámu.'], kind: 'visici', crit: true,
    }),
    null, rev(9, 'g1f3', 'Jf3'), null, rev(11, 'f3e5', 'Jxe5'), null,
  ],
};

test('přehraj si zlom znovu: z archivu do cvičení před chybou, cíl, verdikt a zapsaný pokus', async ({ page }) => {
  test.slow();
  await seed(page, { ...ONBOARDED, 'sachmat.archive': [GAME] });
  await open(page, 'partie/gzlom12');
  const report = page.locator('section.report');
  await expect(report.getByRole('heading', { name: 'Přehraj si zlom znovu' })).toBeVisible();
  const link = report.getByRole('link', { name: /4\. Dxc8\?\?/ });
  await expect(link).toHaveAttribute('href', '#/partie/gzlom12/zlom/7');
  await link.click();
  expect(await hash(page)).toBe('/partie/gzlom12/zlom/7');

  // pozice před chybou (bílý o jezdce víc, dáma na g4) a cíl podle hodnocení: udržet výhodu
  await boardReady(page);
  const side = page.locator('.side');
  await expect(side.getByRole('heading', { name: 'Udrž výhodu' })).toBeVisible({ timeout: 30_000 });
  await expect(side).toContainText('Zlom z partie · 4. Dxc8');
  await expect(side).toContainText('Soupeř: lidský soupeř · Úroveň 3');
  await expect(side).toContainText('tvoje tahy: 0 / 8');
  expect(await pieceAt(page, 'g4')).toContain('white queen');
  expect(await pieceAt(page, 'c8')).toContain('black bishop');
  expect(await pieceAt(page, 'e5')).toContain('white pawn');
  // řešení se předem neprozrazuje
  await expect(side).not.toContainText('Trenér doporučoval');

  // bezpečný ústup: trenér tah posoudí a soupeř („lidský“, z knihy nebo z kandidátů motoru) odpoví
  await boardInView(page);
  await clickMove(page, 'g4', 'g3');
  await expect(side.locator('.moves')).toHaveText(/^4\. Dg3 \S+$/, { timeout: 45_000 });
  await expect(side).toContainText('tvoje tahy: 1 / 8');
  await expect(side.locator('.good-text, .bad-text')).toHaveCount(0);
  // Začít znovu → zpět do výchozí pozice
  await side.getByRole('button', { name: 'Začít znovu' }).click();
  await expect(side).toContainText('tvoje tahy: 0 / 8');
  await expect.poll(() => pieceAt(page, 'g4')).toContain('white queen');

  // stejná chyba jako v partii → výhoda je pryč, cvičení končí hned
  await boardInView(page);
  await clickMove(page, 'g4', 'c8');
  await expect(side.locator('.bad-text')).toContainText('Výhoda utekla – po tahu Dxc8 už pozice není lepší.', { timeout: 30_000 });
  await expect(side).toContainText('V partii jsi tu zahrál 4. Dxc8 – hrubá chyba. Trenér doporučoval Jf3 (Jf3 dxe5 Jxe5).');
  expect(await ls(page, 'sachmat.replays')).toEqual({ 'gzlom12:7': { tries: 1, solved: 0, last: expect.any(String) } });
  await expect(side).toContainText('pokusů 1');

  // Zkusit znovu: zpět do stejné pozice se stejným cílem
  await side.getByRole('button', { name: 'Zkusit znovu' }).click();
  await expect(side.locator('.bad-text')).toHaveCount(0);
  await expect.poll(() => pieceAt(page, 'g4')).toContain('white queen');
  await expect(side).toContainText('tvoje tahy: 0 / 8');

  // hodnocení partie ukazuje počet pokusů u momentu
  await page.getByRole('link', { name: '← Zpět na partii' }).click();
  await expect(report.locator('.replay li')).toContainText('pokusů 1');
});

test('přehraj si zlom znovu: zvládnutý moment se v hodnocení ukáže jako „zvládnuto 2×“', async ({ page }) => {
  await seed(page, { ...ONBOARDED, 'sachmat.archive': [GAME], 'sachmat.replays': { 'gzlom12:7': { tries: 3, solved: 2, last: '2026-12-19' } } });
  await open(page, 'partie/gzlom12');
  await expect(page.locator('section.report .replay li')).toContainText('zvládnuto 2×');
  // neexistující moment: srozumitelná zpráva místo cvičení
  await open(page, 'partie/gzlom12/zlom/8');
  await expect(page.locator('main')).toContainText('Tenhle moment jsem nenašel');
});

// ---------- signál „Tady se rozhoduje“ ----------

/** 1.f3 e5 2.g4 – černý (hráč) má mat Dh4: rozhodující chvíle */
const FOOL = ['f2f3', 'e7e5', 'g2g4'];
const QUIET = { onboarded: true, coachPopup: false, guard: 'off', askWhy: false, threatPrompt: false, reflect: false, evalBar: true };
const saved = (extra: Record<string, unknown> = {}) => ({
  startFen: START_FEN, moves: FOOL, myColor: 'b', level: 2, reviews: FOOL.map(() => null), result: null, tips: [], counted: false, mode: 'coach', style: 'engine',
  ...extra,
});
const FLAG = '.crit-flag';
/** hodnocení pozice pod šachovnicí: trenér pozici před tahem rozebral (signál se počítá ze stejného rozboru) */
const analysed = (page: import('@playwright/test').Page) => expect(page.locator('.status .score')).toBeVisible({ timeout: 30_000 });

test('signál „Tady se rozhoduje“: svítí v rozhodující pozici partie s trenérem', async ({ page }) => {
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved() });
  await open(page, 'hra');
  await boardReady(page);
  await expect(page.locator(FLAG)).toHaveText('⚑ Tady se rozhoduje – nespěchej', { timeout: 30_000 });
});

test('signál „Tady se rozhoduje“: vypnutý v nastavení se neukáže, po zapnutí ano', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { ...QUIET, critSignal: false }, 'sachmat.game': saved() });
  await open(page, 'hra');
  await analysed(page);
  await expect(page.locator(FLAG)).toHaveCount(0);
  await open(page, 'nastaveni');
  const group = page.locator('details.more', { hasText: 'Tady se rozhoduje' });
  if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
  await group.getByRole('checkbox', { name: /Tady se rozhoduje/ }).check();
  expect((await ls(page, 'sachmat.settings')).critSignal).toBe(true);
  await open(page, 'hra');
  await expect(page.locator(FLAG)).toBeVisible({ timeout: 30_000 });
});

test('signál „Tady se rozhoduje“: hráč, který rozhodující chvíle zvládá, ho už nevidí', async ({ page }) => {
  const rec = (i: number) => ({ date: `2026-12-1${i}`, key: `k${i}`, source: 'hra', accuracy: 90, blunders: 0, mistakes: 0, inaccuracies: 1, moves: 30, critN: 3, critErr: 0 });
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(), 'sachmat.history': [rec(1), rec(2), rec(3)] });
  await open(page, 'hra');
  await analysed(page);
  await expect(page.locator(FLAG)).toHaveCount(0);
});

test('signál „Tady se rozhoduje“: v partii naostro nikdy', async ({ page }) => {
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved({ mode: 'real' }) });
  await open(page, 'hra');
  await boardReady(page);
  // naostro trenér pozici během hry vůbec nerozebírá – po chvíli pořád nic
  await page.waitForTimeout(4000);
  await expect(page.locator(FLAG)).toHaveCount(0);
});
