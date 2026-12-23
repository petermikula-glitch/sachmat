// „Kontrola před tahem“ v rozhodující chvíli partie s trenérem a brána „Po špatném výsledku nejdřív krátký
// rozbor“ před další partií. Snímky obrazovky pro kontrolu rozvržení: SHOT_DIR=/cesta npx playwright test …
import { test, expect, seed, open, ls, state, game, boardReady, boardInView, clickMove, pieceAt, arrows, waitForMoves, START_FEN } from './helpers';
import type { Page } from '@playwright/test';

/** Bílý na tahu, černá dáma na d5 visí (Dxd5). Cokoli jiného, třeba h3, ztrácí bílou dámu po Dxd1+. */
const QUEENS = '6k1/5ppp/8/3q4/8/8/5PPP/3Q2K1 w - - 0 1';
/** 1.e4 e5 2.Dh5 Jc6 3.Sc4 g6 – bílý na tahu (Dxe5+?? ztrácí dámu) */
const BLUNDER_FEN = 'r1bqkbnr/pppp1p1p/2n3p1/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 4';

/** Strážce zapnutý (míra pomoci „Menší pomoc“ – kontrola se spouští), otázky a vyskakovací rady vypnuté */
const SETTINGS = { onboarded: true, color: 'w', coachPopup: false, guard: 'blunder', askWhy: false, threatPrompt: false, reflect: false, evalBar: false };

const queensGame = () => ({
  startFen: QUEENS, moves: [], myColor: 'w', level: 2, reviews: [], result: null, tips: [], counted: false, mode: 'coach', style: 'engine',
});

const panel = (page: Page) => page.locator('.precheck');

async function shot(page: Page, name: string) {
  if (!process.env.SHOT_DIR) return;
  await page.waitForTimeout(400); // dojezd animace figur
  await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
}

test.describe('Kontrola před tahem', () => {
  test('v rozhodující chvíli: hráč ukáže soupeřovu odpověď, trenér ji potvrdí, hráč vybere jiný tah; statistika v profilu', async ({ page }) => {
    test.slow();
    await seed(page, { 'sachmat.settings': SETTINGS, 'sachmat.game': queensGame() });
    await open(page, 'hra');
    await boardReady(page);
    await clickMove(page, 'h2', 'h3');
    await expect(panel(page)).toContainText('Co tvůj tah dovolí soupeři? Ukaž jeho nejlepší odpověď.', { timeout: 30_000 });
    await expect(panel(page)).toContainText('Kontrola před tahem: h3');
    // tah ještě neplatí: šachovnice ukazuje pozici po něm (soupeř na tahu), partie je beze změny
    expect(await pieceAt(page, 'h3')).toContain('white pawn');
    expect((await game(page)).moves).toEqual([]);
    expect((await game(page)).precheck).toEqual({ n: 1, ply: 0 });
    await expect(page.locator('.status')).toHaveCount(0);
    await shot(page, 'precheck-guess');

    // za soupeře: černá dáma bere bílou se šachem
    await clickMove(page, 'd5', 'd1');
    await expect(panel(page)).toContainText('Správně, tohle je soupeřova nejlepší odpověď.', { timeout: 30_000 });
    await expect(panel(page)).toContainText('hrubá chyba');
    // lepší tah trenér neprozradí – hráč ho má najít sám
    await expect(panel(page)).not.toContainText('Lepší bylo');
    await expect(panel(page)).toHaveClass(/warn/);
    expect(await arrows(page, 'red')).toEqual([expect.objectContaining({ orig: 'd5', dest: 'd1' })]);
    // Strážce se ke stejnému tahu neozve
    await expect(page.getByRole('dialog', { name: /Zastav se/ })).toHaveCount(0);
    await shot(page, 'precheck-result');

    await panel(page).getByRole('button', { name: 'Vybrat jiný tah' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect.poll(() => pieceAt(page, 'h2')).toContain('white pawn');
    expect(await pieceAt(page, 'd1')).toContain('white queen');
    await expect(page.locator('.feed')).toContainText('Vyber jiný tah');
    // jiný tah ve stejné pozici už se znovu nekontroluje
    await boardInView(page);
    await clickMove(page, 'd1', 'd5');
    const g = await waitForMoves(page, 2);
    expect(g.moves[0]).toBe('d1d5');
    expect(g.guarded).toBe(1);
    expect(await ls(page, 'sachmat.precheck')).toEqual({ checks: 1, found: 1, threats: 1, threatsFound: 1, changed: 1 });
    expect((await state.stats(page)).blundersSaved).toBe(1);

    await open(page, 'pokrok');
    await expect(page.locator('main')).toContainText(
      'Kontrola před tahem. Správně jsi odhadl soupeřovu odpověď v 1 z 1 případu. Když tah něco kazil (1×), hrozbu jsi odhalil 1×. Po kontrole jsi tah změnil 1×.',
    );
  });

  test('„Nic nebezpečného“, když hrozba je: trenér ji ukáže; „Zahrát tah“ tah zahraje bez Strážce', async ({ page }) => {
    test.slow();
    await seed(page, { 'sachmat.settings': SETTINGS, 'sachmat.game': queensGame() });
    await open(page, 'hra');
    await boardReady(page);
    await clickMove(page, 'h2', 'h3');
    await expect(panel(page)).toBeVisible({ timeout: 30_000 });
    await panel(page).getByRole('button', { name: 'Nic nebezpečného' }).click();
    await expect(panel(page)).toContainText('Pozor, něco tu je: soupeř odpoví Dxd1+.', { timeout: 30_000 });
    expect(await arrows(page, 'red')).toEqual([expect.objectContaining({ orig: 'd5', dest: 'd1' })]);
    await panel(page).getByRole('button', { name: 'Zahrát tah' }).click();
    await expect(panel(page)).toHaveCount(0);
    const g = await waitForMoves(page, 2);
    expect(g.moves[0]).toBe('h2h3');
    expect(g.reviews[0]).toMatchObject({ cls: 'blunder', san: 'h3' });
    await expect(page.getByRole('dialog', { name: /Zastav se/ })).toHaveCount(0);
    expect(await ls(page, 'sachmat.precheck')).toEqual({ checks: 1, found: 0, threats: 1, threatsFound: 0, changed: 0 });
    expect((await state.stats(page)).blundersSaved ?? 0).toBe(0);
  });

  test('stejný odmítnutý tah zahraný znovu: zachráněná hrubá chyba se nepočítá dvakrát', async ({ page }) => {
    test.slow();
    await seed(page, { 'sachmat.settings': SETTINGS, 'sachmat.game': queensGame() });
    await open(page, 'hra');
    await boardReady(page);
    await clickMove(page, 'h2', 'h3');
    await expect(panel(page)).toBeVisible({ timeout: 30_000 });
    await panel(page).getByRole('button', { name: 'Nic nebezpečného' }).click();
    await expect(panel(page)).toContainText('Pozor, něco tu je', { timeout: 30_000 });
    await panel(page).getByRole('button', { name: 'Vybrat jiný tah' }).click();
    await expect(panel(page)).toHaveCount(0);
    expect((await game(page)).guarded).toBe(1);
    expect((await state.stats(page)).blundersSaved).toBe(1);
    // přesto stejný tah: kontrola se znovu nespustí, zastaví ho Strážce – záchrana se počítá jen jednou
    await boardInView(page);
    await expect.poll(() => pieceAt(page, 'h2')).toContain('white pawn');
    await clickMove(page, 'h2', 'h3');
    await expect(page.getByRole('dialog', { name: /Zastav se/ })).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: 'Vrátit tah a přemýšlet' }).click();
    await expect.poll(async () => (await game(page)).moves).toEqual([]);
    expect((await game(page)).guarded).toBe(1);
    expect((await state.stats(page)).blundersSaved).toBe(1);
  });

  test('obnovení stránky během kontroly: partie zůstane, jak byla, a hraje se dál', async ({ page }) => {
    test.slow();
    await seed(page, { 'sachmat.settings': SETTINGS, 'sachmat.game': queensGame() });
    await open(page, 'hra');
    await boardReady(page);
    await clickMove(page, 'h2', 'h3');
    await expect(panel(page)).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await boardReady(page);
    await expect(panel(page)).toHaveCount(0);
    expect(await pieceAt(page, 'h2')).toContain('white pawn');
    expect(await game(page)).toMatchObject({ moves: [], result: null, precheck: { n: 1, ply: 0 } });
    await clickMove(page, 'd1', 'd5');
    const g = await waitForMoves(page, 2);
    expect(g.moves[0]).toBe('d1d5');
    expect(await ls(page, 'sachmat.precheck')).toBeNull();
  });

  test('vypnutá v nastavení (i na nejvyšší míře pomoci) se nespustí – hrubou chybu zastaví Strážce', async ({ page }) => {
    test.slow();
    await seed(page, { 'sachmat.settings': SETTINGS, 'sachmat.game': queensGame() });
    await open(page, 'nastaveni');
    const group = page.locator('details.more', { hasText: 'Kontrola před tahem' });
    if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
    const box = group.getByRole('checkbox', { name: /Kontrola před tahem/ });
    await expect(box).toBeChecked();
    await box.uncheck();
    expect((await ls(page, 'sachmat.settings')).precheck).toBe(false);

    await open(page, 'hra');
    await boardReady(page);
    await clickMove(page, 'h2', 'h3');
    await expect(page.getByRole('dialog', { name: /Zastav se/ })).toBeVisible({ timeout: 45_000 });
    await expect(panel(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Vrátit tah a přemýšlet' }).click();

    // zapnutá, ale míra pomoci „Bez Strážce“: kontrola se nespouští a tah projde
    await open(page, 'nastaveni');
    if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
    await box.check();
    await group.getByRole('combobox', { name: /Míra pomoci/ }).selectOption('3');
    await expect(group).toContainText('teď je proto vypnutá');
    await open(page, 'hra');
    await boardReady(page);
    await clickMove(page, 'h2', 'h3');
    const g = await waitForMoves(page, 2);
    expect(g.moves[0]).toBe('h2h3');
    await expect(panel(page)).toHaveCount(0);
    expect(await ls(page, 'sachmat.precheck')).toBeNull();
  });
});

// ---------- brána po prohře ----------

const MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'd7d6', 'b1c3', 'g8f6'];
const rev = (ply: number, fenBefore: string, uci: string, san: string, bestUci: string, bestSan: string, drop: number) => ({
  ply, uci, san, fenBefore, fenAfter: fenBefore, cls: 'blunder', drop, accuracy: 20, bestUci, bestSan, bestLine: [bestSan],
  scoreAfter: { cp: -500 }, title: 'Hrubá chyba', lines: ['Ztrácíš dámu.'], arrows: [],
});
const ok = (ply: number, uci: string) => ({
  ply, uci, san: uci, fenBefore: START_FEN, fenAfter: START_FEN, cls: 'good', drop: 1, accuracy: 95, bestUci: uci, bestSan: uci, bestLine: [], title: 'Dobrý tah', lines: [], arrows: [],
});

function lostGame(at: number) {
  const reviews: unknown[] = MOVES.map(() => null);
  reviews[0] = rev(1, BLUNDER_FEN, 'h5e5', 'Dxe5+', 'h5f3', 'Df3', 40);
  reviews[2] = rev(3, QUEENS, 'h2h3', 'h3', 'd1d5', 'Dxd5', 60);
  for (const i of [4, 6, 8]) reviews[i] = ok(i + 1, MOVES[i]);
  return {
    startFen: START_FEN, moves: MOVES, myColor: 'w', level: 2, reviews, result: 'Vzdal ses.', outcome: 'loss', counted: true, recorded: true,
    tips: [], mode: 'coach', style: 'engine', at, endedAt: at,
  };
}
function lossSeed(extraSettings: Record<string, unknown> = {}) {
  const at = Date.now() - 2 * 60_000;
  return {
    'sachmat.settings': { ...SETTINGS, ...extraSettings },
    'sachmat.game': lostGame(at),
    'sachmat.history': [
      { date: '2026-12-21', key: 'k-loss', source: 'hra', mode: 'coach', accuracy: 55, blunders: 2, mistakes: 0, inaccuracies: 0, moves: 5, outcome: 'loss', at },
    ],
  };
}

const gateEl = (page: Page) => page.locator('section.gate');

async function startNewGame(page: Page) {
  await page.getByRole('button', { name: 'Nová partie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('Po prohře nejdřív krátký rozbor', () => {
  test('po prohře: dvě pozice z právě dohrané partie, pak se nová partie spustí sama', async ({ page }) => {
    test.slow();
    await seed(page, lossSeed());
    await open(page, 'hra');
    await boardReady(page);
    const dialog = await startNewGame(page);
    // okno nové partie předem řekne, co přijde (místo samostatné rady k přestávce)
    await expect(dialog).toContainText('Nejdřív krátký rozbor');
    await dialog.getByRole('button', { name: 'Začít' }).click();
    await expect(gateEl(page)).toContainText('Po prohře se chyby sčítají.');
    await expect(gateEl(page)).toContainText('Pozice 1 z 2');
    await expect(gateEl(page)).toContainText('Zahrál jsi tu h3 – najdi lepší tah.');
    await boardReady(page);
    expect((await ls(page, 'sachmat.tiltGate')).open.items).toHaveLength(2);
    expect(await ls(page, 'sachmat.tiltStats')).toEqual({ gates: 1, reviewed: 0, skipped: 0 });
    await expect.poll(() => pieceAt(page, 'd5')).toContain('black queen');
    await shot(page, 'tilt-gate');

    // 1. pozice: správný tah
    await clickMove(page, 'd1', 'd5');
    await expect(gateEl(page)).toContainText('Vyřešeno');
    await gateEl(page).getByRole('button', { name: 'Další pozice →' }).click();
    await expect(gateEl(page)).toContainText('Pozice 2 z 2');
    await expect(gateEl(page)).toContainText('Zahrál jsi tu Dxe5+');
    // 2. pozice: ukázané řešení stačí
    await gateEl(page).getByRole('button', { name: 'Ukaž řešení' }).click();
    await gateEl(page).getByRole('button', { name: 'Začít partii ▶' }).click();
    await expect(gateEl(page)).toHaveCount(0);
    await boardReady(page);
    await expect.poll(async () => (await game(page)).result).toBeNull();
    expect(await game(page)).toMatchObject({ moves: [], myColor: 'w', mode: 'coach' });
    expect(await ls(page, 'sachmat.tiltStats')).toEqual({ gates: 1, reviewed: 1, skipped: 0 });
    const gs = await ls(page, 'sachmat.tiltGate');
    expect(gs.done).toBeGreaterThan(0);
    expect(gs.open).toBeUndefined();

    // kvůli stejné prohře se brána znovu neotevře
    const d2 = await startNewGame(page);
    await expect(d2).not.toContainText('Nejdřív krátký rozbor');
    await d2.getByRole('button', { name: 'Začít' }).click();
    await expect(d2).toHaveCount(0);
    await expect(gateEl(page)).toHaveCount(0);

    await open(page, 'pokrok');
    await expect(page.locator('main')).toContainText('Krátký rozbor po prohře. Po špatné partii (1×) 1× sis nejdřív prošel chyby.');
  });

  test('obnovení stránky bránu neobejde ani nevrátí na začátek; „Přesto hrát hned“ partii spustí a počítá se', async ({ page }) => {
    test.slow();
    await seed(page, lossSeed());
    await open(page, 'hra');
    await boardReady(page);
    await (await startNewGame(page)).getByRole('button', { name: 'Začít' }).click();
    await expect(gateEl(page)).toContainText('Pozice 1 z 2');
    await boardReady(page);
    await clickMove(page, 'd1', 'd5');
    await gateEl(page).getByRole('button', { name: 'Další pozice →' }).click();
    await expect(gateEl(page)).toContainText('Pozice 2 z 2');

    await page.reload();
    await expect(gateEl(page)).toContainText('Pozice 2 z 2');
    expect((await game(page)).result).toBe('Vzdal ses.');
    // zavřít jde, ale další „Začít“ ji otevře znovu na stejném místě (a nepočítá se podruhé)
    await gateEl(page).getByRole('button', { name: 'Zpět k partii' }).click();
    await expect(gateEl(page)).toHaveCount(0);
    await (await startNewGame(page)).getByRole('button', { name: 'Začít' }).click();
    await expect(gateEl(page)).toContainText('Pozice 2 z 2');
    expect((await ls(page, 'sachmat.tiltStats')).gates).toBe(1);

    await gateEl(page).getByRole('button', { name: 'Přesto hrát hned' }).click();
    await expect(gateEl(page)).toHaveCount(0);
    await expect.poll(async () => (await game(page)).result).toBeNull();
    expect((await game(page)).moves).toEqual([]);
    expect(await ls(page, 'sachmat.tiltStats')).toEqual({ gates: 1, reviewed: 0, skipped: 1 });
    await page.reload();
    await boardReady(page);
    await expect(gateEl(page)).toHaveCount(0);
  });

  test('„Zpět k partii“ a pak pozice z partie: brána zmizí a nad rozehranou partií se neotevře', async ({ page }) => {
    test.slow();
    await seed(page, lossSeed());
    await open(page, 'hra');
    await boardReady(page);
    await (await startNewGame(page)).getByRole('button', { name: 'Začít' }).click();
    await expect(gateEl(page)).toContainText('Pozice 1 z 2');
    await gateEl(page).getByRole('button', { name: 'Zpět k partii' }).click();
    await expect(gateEl(page)).toHaveCount(0);
    await page.getByRole('button', { name: /Projít partii s trenérem/ }).click();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await page.getByRole('button', { name: 'Zahrát si tuto pozici znovu' }).click();
    await expect.poll(async () => (await game(page)).result).toBeNull();
    expect((await game(page)).startFen).not.toBe(START_FEN);
    // hra z pozice bránu zruší (jinak by „Začít partii“ tuto partii zahodilo)
    expect((await ls(page, 'sachmat.tiltGate')).open).toBeUndefined();
    await page.reload();
    await boardReady(page);
    await expect(gateEl(page)).toHaveCount(0);
  });

  test('rozdělaná brána se po návratu neotevře nad rozehranou partií; „Nová partie“ ji otevře', async ({ page }) => {
    test.slow();
    const data = lossSeed();
    const at = data['sachmat.history'][0].at;
    const pos = { id: 'g:q', fen: QUEENS, best: 'd1d5', bestSan: 'Dxd5', playedSan: 'h3', from: 'game' };
    const gs = {
      done: 0,
      open: { for: at, items: [{ kind: 'pos', pos }, { kind: 'pos', pos: { ...pos, id: 'g:b', fen: BLUNDER_FEN, best: 'h5f3', bestSan: 'Df3', playedSan: 'Dxe5+' } }], solved: 1, opts: { mode: 'coach', color: 'w', level: 2, style: 'engine', clock: '15+10' } },
    };
    const playing = { startFen: START_FEN, moves: ['e2e4', 'e7e5'], myColor: 'w', level: 2, reviews: [null, null], result: null, tips: [], counted: false, mode: 'coach', style: 'engine', at: Date.now() };
    await seed(page, { ...data, 'sachmat.game': playing, 'sachmat.tiltGate': gs });
    await open(page, 'hra');
    await boardReady(page);
    await expect(gateEl(page)).toHaveCount(0);
    expect((await game(page)).moves).toEqual(['e2e4', 'e7e5']);
    // brána zůstala uložená a „Nová partie“ ji otevře na stejném místě
    expect((await ls(page, 'sachmat.tiltGate')).open.solved).toBe(1);
    await (await startNewGame(page)).getByRole('button', { name: 'Začít' }).click();
    await expect(gateEl(page)).toContainText('Pozice 2 z 2');
  });

  test('vypnutá v nastavení: nová partie začne hned', async ({ page }) => {
    await seed(page, lossSeed());
    await open(page, 'nastaveni');
    const group = page.locator('details.more', { hasText: 'Po prohře nejdřív krátký rozbor' });
    if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
    const box = group.getByRole('checkbox', { name: /Po prohře nejdřív krátký rozbor/ });
    await expect(box).toBeChecked();
    await box.uncheck();
    expect((await ls(page, 'sachmat.settings')).tiltGate).toBe(false);
    await open(page, 'hra');
    await boardReady(page);
    const dialog = await startNewGame(page);
    await expect(dialog).not.toContainText('Nejdřív krátký rozbor');
    await dialog.getByRole('button', { name: 'Začít' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(gateEl(page)).toHaveCount(0);
    await expect.poll(async () => (await game(page)).result).toBeNull();
    expect(await ls(page, 'sachmat.tiltStats')).toBeNull();
  });

  test('po dvou prohrách: rada k přestávce a upozornění na bránu v jednom okénku', async ({ page }) => {
    const data = lossSeed();
    const first = { ...data['sachmat.history'][0], key: 'k-loss-0', at: data['sachmat.history'][0].at - 20 * 60_000 };
    await seed(page, { ...data, 'sachmat.history': [first, ...data['sachmat.history']] });
    await open(page, 'hra');
    await boardReady(page);
    const dialog = await startNewGame(page);
    await expect(dialog.locator('.tired')).toHaveCount(1);
    await expect(dialog.locator('.tired')).toContainText('Dvě prohry za sebou');
    await expect(dialog.locator('.tired')).toContainText('Po „Začít“ si nejdřív projdeš dvě krátké pozice');
    await dialog.getByRole('button', { name: 'Začít' }).click();
    await expect(gateEl(page)).toContainText('Po prohře se chyby sčítají.');
  });

  test('online partie se nezdržují: v Online jen poznámka', async ({ page }) => {
    await seed(page, { ...lossSeed(), 'sachmat.online': { id: 'p1', name: 'Tester', token: 't' } });
    await open(page, 'online');
    await expect(page.locator('.tilt-note')).toContainText('Než vyzveš dalšího soupeře');
  });
});
