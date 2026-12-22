// Zkušební soupeř Maia (neuronová síť v prohlížeči): partie proti Maie a náhradní soupeř, když se model nenačte.
import { Chess } from 'chess.js';
import type { Page } from '@playwright/test';
import { test, expect, seed, open, text, game, boardReady, clickMove, waitForMoves, editOptions } from './helpers';

const SETTINGS = { onboarded: true, coachPopup: false, color: 'w' };

interface MaiaTrace {
  state: { status: string; cached: boolean; error: string | null };
  picks: { fen: string; uci: string; p: number; elo: number; ms: number }[];
  failures: string[];
}

/** Ladicí stopa soupeře Maia (src/lib/maia.ts); null, dokud se kód Maii vůbec nenačetl. */
function maia(page: Page): Promise<MaiaTrace> {
  return page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as { __sachmatMaia?: MaiaTrace }).__sachmatMaia ?? null)));
}

/** Zahraje první tah ze seznamu, který pozice dovolí, a počká na odpověď soupeře. */
async function playOneOf(page: Page, candidates: [string, string][]) {
  const before = (await game(page)).moves.length;
  for (const [from, to] of candidates) {
    await clickMove(page, from, to);
    const accepted = await expect
      .poll(async () => (await game(page)).moves.length, { timeout: 1500 })
      .toBeGreaterThan(before)
      .then(() => true)
      .catch(() => false);
    if (accepted) {
      await waitForMoves(page, before + 2);
      return;
    }
  }
  throw new Error('žádný z připravených tahů nešel zahrát');
}

/** Přehraje uloženou partii a ověří, že každý tah je legální. Vrací pozice (FEN) před každým tahem. */
function replay(startFen: string, moves: string[]): string[] {
  const chess = new Chess(startFen);
  const before: string[] = [];
  for (const uci of moves) {
    before.push(chess.fen());
    // nelegální tah → chess.js vyhodí výjimku a test spadne
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  return before;
}

/** Nová partie naostro bez hodin proti soupeři „Maia (zkušební)“; počká, až dialog ukáže zadaný stav. */
async function startAgainstMaia(page: Page, status: RegExp) {
  await open(page, 'hra');
  await page.locator('label.mode', { hasText: 'Naostro' }).click();
  await editOptions(page);
  await page.locator('label', { hasText: 'Tréninková' }).click();
  await page.locator('label', { hasText: 'Bez hodin' }).click();
  // dokud si hráč Maiu nevybere, nenačte se ani její kód, natož model
  expect(await maia(page)).toBeNull();
  await page.locator('label', { hasText: 'Maia (zkušební)' }).click();
  await expect(page.locator('.dialog')).toContainText('jednorázově stáhne');
  // poctivý popis síly: které úrovni „Počítače“ Maia na zvolené úrovni odpovídá
  await expect(page.getByTestId('maia-like')).toContainText(/na úrovni \d hraje zhruba jako „Počítač“ – Úroveň [1-4]/);
  await expect(page.locator('.maia-status')).toContainText(status, { timeout: 60_000 });
  await page.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  expect((await game(page)).style).toBe('maia');
}

const PLAN: [string, string][][] = [
  [['e2', 'e4']],
  [['g1', 'f3'], ['d2', 'd3']],
  [['f1', 'c4'], ['f1', 'e2'], ['b1', 'c3'], ['d2', 'd3']],
  [['d2', 'd3'], ['b1', 'c3'], ['e1', 'g1'], ['a2', 'a3'], ['h2', 'h3']],
];

test('partie proti Maie: tři odpovědi jsou legální a zahrála je síť; po obnovení se model vezme z mezipaměti', async ({ page, context }) => {
  test.slow();
  const modelRequests: string[] = [];
  page.on('request', (r) => {
    if (/\/maia\/|ort-wasm/.test(r.url())) modelRequests.push(r.url());
  });
  await seed(page, { 'sachmat.settings': SETTINGS });
  await open(page, 'hra');
  await editOptions(page);
  await expect(page.locator('label', { hasText: 'Maia (zkušební)' })).toBeVisible();
  expect(modelRequests).toEqual([]);
  await startAgainstMaia(page, /Připraveno/);
  // model i běhové prostředí se stáhly ze stejné domény (stránka je izolovaná: COEP require-corp)
  expect(modelRequests.length).toBe(2);
  for (const url of modelRequests) expect(new URL(url).origin).toBe(new URL(page.url()).origin);

  for (const candidates of PLAN.slice(0, 3)) await playOneOf(page, candidates);

  const g = await game(page);
  expect(g.moves.length).toBe(6);
  const before = replay(g.startFen, g.moves);
  const trace = await maia(page);
  expect(trace.failures).toEqual([]);
  expect(trace.picks.length).toBe(3);
  trace.picks.forEach((pick, k) => {
    // k-tá odpověď soupeře je přesně tah, který vybrala síť, v pozici, která na šachovnici opravdu byla
    expect(pick.uci).toBe(g.moves[2 * k + 1]);
    expect(pick.fen).toBe(before[2 * k + 1]);
    expect(pick.p).toBeGreaterThan(0);
    expect(pick.p).toBeLessThanOrEqual(1);
    expect(pick.elo).toBeGreaterThanOrEqual(600);
  });
  expect(await text(page)).not.toContain('není k dispozici');

  // Model a běhové prostředí jsou v Cache Storage (ne v precache service workeru) → příště bez sítě.
  const cached = await page.evaluate(async () => (await (await caches.open('maia-v1')).keys()).map((r) => new URL(r.url).pathname));
  expect(cached.length).toBe(2);
  expect(cached.some((p) => p.endsWith('.onnx'))).toBe(true);
  expect(cached.some((p) => p.endsWith('.wasm'))).toBe(true);

  await context.route(/\/maia\/|ort-wasm/, (r) => r.abort('internetdisconnected'));
  await page.reload();
  await boardReady(page);
  // rozehraná partie proti Maie si model načte sama hned po otevření – a bez sítě ho má odkud vzít
  await expect.poll(async () => (await maia(page))?.state.status, { timeout: 60_000 }).toBe('ready');
  await playOneOf(page, PLAN[3]);
  const after = await maia(page);
  expect(after.failures).toEqual([]);
  expect(after.picks.length).toBe(1);
  expect(after.state.cached).toBe(true);
  const g2 = await game(page);
  expect(g2.moves.length).toBe(8);
  expect(after.picks[0].uci).toBe(g2.moves[7]);
  replay(g2.startFen, g2.moves);
});

test('když se model nepodaří stáhnout, hraje dál běžný soupeř a hráč dostane jednu poznámku', async ({ page, context }) => {
  test.slow();
  await context.route('**/maia/**', (r) => r.abort('failed'));
  await seed(page, { 'sachmat.settings': SETTINGS });
  await startAgainstMaia(page, /Nepodařilo se stáhnout \(jsi připojený\?\)/);

  for (const candidates of PLAN.slice(0, 2)) await playOneOf(page, candidates);

  const g = await game(page);
  expect(g.moves.length).toBe(4);
  replay(g.startFen, g.moves);
  const trace = await maia(page);
  expect(trace.picks).toEqual([]);
  expect(trace.state.status).toBe('failed');
  expect(trace.failures.length).toBeGreaterThan(0);
  // poznámka je v zápisu trenéra právě jednou, i když náhradní soupeř táhl dvakrát
  await expect(page.locator('main')).toContainText('Maia teď není k dispozici');
  const notes = (await text(page)).split('Maia teď není k dispozici').length - 1;
  expect(notes).toBe(1);
});

// iPhone a iPad: Safari odmítne sdílenou paměť WebAssembly větší než asi 2 GB („RangeError: Out of memory“),
// běhové prostředí Maii si přitom říká o 4 GB. Napodobíme to ve workeru Maii a ověříme, že se Maia přesto spustí.
test('na „iPhonu“ (sdílená paměť nad 2 GB zakázaná) se Maia spustí se sníženým stropem paměti', async ({ page, context }) => {
  test.slow();
  const IOS_LIMIT = `(() => {
    const Orig = WebAssembly.Memory;
    function IosMemory(d) {
      if (d && d.shared && (d.maximum ?? 0) > 32768) throw new RangeError('Out of memory');
      return new Orig(d);
    }
    IosMemory.prototype = Orig.prototype;
    WebAssembly.Memory = IosMemory;
  })();\n`;
  let patched = 0;
  await context.route(/\/assets\/maia\.worker-[^/]*\.js/, async (route) => {
    const res = await route.fetch();
    patched++;
    await route.fulfill({ response: res, body: IOS_LIMIT + (await res.text()) });
  });
  await seed(page, { 'sachmat.settings': SETTINGS });
  await open(page, 'hra');
  await startAgainstMaia(page, /Připraveno/);
  expect(patched).toBe(1);
  await playOneOf(page, PLAN[0]);
  const trace = await maia(page);
  expect(trace.failures).toEqual([]);
  expect(trace.picks.length).toBe(1);
  expect(trace.state.status).toBe('ready');
});
