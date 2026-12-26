// Partie s trenérem (obrazovka Hra): chování, které dosud žádný test nehlídal – vracení tahů, nápověda,
// Strážce pozornosti, „Co hrozí?“ a „Proč tento tah?“, vzdání, nová partie přes rozehranou, sebereflexe,
// klávesnice, vyskakovací rady a pokračování po obnovení stránky. Testy popisují stávající chování (pojistka
// pro úpravy obrazovky), proto hlídají i tvar uložené partie (sachmat.game).
import { test, expect, seed, open, ls, state, text, game, boardReady, boardInView, clickMove, squareCenter, pieceAt, arrows, flipped, waitForMoves, waitForResult, START_FEN, editOptions } from './helpers';
import type { Page } from '@playwright/test';

/**
 * rady ve feedu pod šachovnicí (bez vyskakovacích oken), strážce a otázky vypnuté – každý test si zapne, co zkouší;
 * brána „nejdřív krátký rozbor“ po prohře taky (zkouší ji precheck-tilt.spec.ts) – jinak by nová partie hned po vzdání
 * začala až po dvou pozicích
 */
const QUIET = { onboarded: true, color: 'w', coachPopup: false, guard: 'off', askWhy: false, threatPrompt: false, reflect: false, tiltGate: false };

const saved = (moves: string[], extra: Record<string, unknown> = {}) => ({
  startFen: START_FEN, moves, myColor: 'w', level: 2, reviews: moves.map(() => null), result: null, tips: [], counted: false, mode: 'coach', style: 'engine',
  ...extra,
});

// 1.e4 e5 2.Jf3 Jc6 3.Sc4 Sc5 4.d3 d6 – klidná pozice, bílý na tahu
const QUIET_MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'd7d6'];
// 1.e4 e5 2.Dh5 Jc6 3.Sc4 g6 – bílý na tahu; 4.Dxe5+?? ztrácí dámu za pěšce
const BLUNDER_MOVES = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g7g6'];
// Pozice s vynucenou odpovědí soupeře: po Jf7+ má černý jediný tah Kg8 a hrozí Kxf7 (jezdec nemá krytí).
const FORCED_FEN = '1r5k/6pp/8/4N3/8/7P/1PP2PP1/6K1 w - - 0 1';
const FORCED_MOVES = ['g1h2', 'b8a8', 'h2g1', 'a8b8', 'g1h2', 'b8a8', 'e5f7'];

// 1.e4 e5 2.Jf3 Jc6 3.Sc4 Sc5 4.d3 d6 5.Jc3 Jf6 6.Sg5 h6 7.Sh4 Se6 8.Sb3 a6 9.Dd2 Dd7 10.h3 Vd8
const LONG_MOVES = [...QUIET_MOVES, 'b1c3', 'g8f6', 'c1g5', 'h7h6', 'g5h4', 'c8e6', 'c4b3', 'a7a6', 'd1d2', 'd8d7', 'h2h3', 'a8d8'];

/** hodnocení vlastního tahu tak, jak ho ukládá partie (jen to, co obrazovka potřebuje) */
const review = (ply: number, uci: string, san: string, cls = 'best') => ({
  ply, uci, san, fenBefore: START_FEN, fenAfter: START_FEN, cls, drop: 0, accuracy: 98, bestUci: uci, bestSan: san, bestLine: [san], title: 'Nejlepší tah', lines: ['Paráda.'], arrows: [],
});

const feed = (page: Page) => page.locator('.feed');
const status = (page: Page) => page.locator('.status');
const tool = (page: Page, name: string | RegExp) => page.locator('.toolbar').getByRole('button', { name });
/** označená pole na šachovnici (nepoužité prvky chessground jen schovává, proto jen viditelná) */
const marked = (page: Page) => page.locator('cg-board square.marked:visible');

/**
 * Zdrží knihu zahájení, ze které „lidský“ soupeř vybírá tah: soupeř netáhne, dokud test knihu nepustí
 * (vrácenou funkcí). Volej před otevřením stránky.
 */
async function holdBook(page: Page): Promise<() => void> {
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/data/book/*.json', async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

/** Ťukne na pole šachovnice (odpověď na otázku trenéra). */
async function tap(page: Page, square: string) {
  const [x, y] = await squareCenter(page, square);
  await page.mouse.click(x, y);
}

test('nová partie s trenérem: úvodní rada, hodnocení tahu, tvar uložené partie a pokračování po obnovení', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, level: 2 } });
  await open(page, 'hra');
  // bez uložené partie se rovnou nabídne nová a nejde zrušit
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Zrušit' })).toHaveCount(0);
  await expect(dialog.locator('label.mode.sel')).toContainText('S trenérem');
  await editOptions(page);
  await expect(dialog.locator('select')).toHaveValue('off');
  await expect(dialog).not.toContainText('Hodiny');
  // síla soupeře je jen „Úroveň N“ – na rating zatím přepočtená není, tak se číslo neukazuje
  await expect(dialog).toContainText('Síla soupeře: Úroveň 3');
  await expect(dialog).toContainText('Síla soupeřů zatím není přepočtená na rating – vyber úroveň, se kterou hraješ vyrovnaně.');
  await expect(dialog).not.toContainText('≈');
  await dialog.locator('label', { hasText: 'Počítač' }).click();
  await expect(dialog).toContainText('Stockfish s omezenou silou');
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(dialog).toHaveCount(0);
  await boardReady(page);

  let g = await game(page);
  expect(Object.keys(g).sort()).toEqual(['at', 'counted', 'level', 'mode', 'moves', 'myColor', 'result', 'reviews', 'startFen', 'style', 'tips']);
  expect(g).toMatchObject({ startFen: START_FEN, moves: [], myColor: 'w', level: 2, style: 'engine', mode: 'coach', reviews: [], result: null, tips: [], counted: false });
  expect(await state.settings(page)).toMatchObject({ color: 'w', level: 2, opponentStyle: 'engine', gameMode: 'coach', realClock: '15+10' });
  await expect(feed(page).locator('.msg.coach h3')).toHaveText('Partie s trenérem');
  await expect(feed(page)).toContainText('Hraješ bílými proti soupeři: Úroveň 3.');
  await expect(feed(page)).toContainText('Strážce pozornosti je vypnutý');
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  await expect(page.locator('.toolbar button')).toHaveCount(6);
  await expect(page.locator('.clocks')).toHaveCount(0);
  await expect(tool(page, 'Zpět')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Vzdát' })).toHaveCount(0);

  await page.waitForTimeout(600);
  await clickMove(page, 'e2', 'e4');
  g = await waitForMoves(page, 2);
  expect(Object.keys(g).sort()).toEqual(['at', 'counted', 'level', 'mode', 'moves', 'myColor', 'result', 'reviews', 'startFen', 'style', 'times', 'tips']);
  expect(g.moves[0]).toBe('e2e4');
  expect(g.reviews).toHaveLength(2);
  expect(g.reviews[1]).toBeNull();
  expect(g.reviews[0]).toMatchObject({ ply: 1, uci: 'e2e4', san: 'e4', fenBefore: START_FEN });
  for (const k of ['cls', 'accuracy', 'title', 'lines', 'arrows', 'bestUci', 'bestSan', 'bestLine', 'fenAfter']) expect(g.reviews[0]).toHaveProperty(k);
  expect(g.times).toHaveLength(1);
  expect(g.times[0]).toBeGreaterThan(400);
  await expect(page.locator('.moves .mv')).toHaveCount(2);
  await expect(status(page)).toContainText('Jsi na tahu (bílý).', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Vzdát' })).toBeVisible();

  // obnovení stránky: partie pokračuje, rady z feedu se neukládají
  await page.reload();
  await boardReady(page);
  await expect(page.getByRole('dialog', { name: 'Nová partie' })).toHaveCount(0);
  await expect(page.locator('.moves .mv')).toHaveCount(2);
  await expect(feed(page).locator('.msg')).toHaveCount(0);
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  await expect.poll(() => pieceAt(page, 'e4')).toContain('white pawn');
  await clickMove(page, 'd2', 'd3');
  g = await waitForMoves(page, 4);
  expect(g.reviews[2]).toMatchObject({ ply: 3, uci: 'd2d3' });
  expect(g.times).toHaveLength(3);
  expect(g.times[1]).toBeNull();
  expect(typeof g.times[2]).toBe('number');
  // rozehraná partie se do statistik ani do historie nepočítá
  expect((await state.stats(page))?.games ?? 0).toBe(0);
  expect(await state.history(page)).toHaveLength(0);
});

test('vrácení tahu: tlačítkem i klávesou U, vždy až po vlastní tah', async ({ page }) => {
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(QUIET_MOVES.slice(0, 4)) });
  await open(page, 'hra');
  await boardReady(page);
  await expect(page.locator('.moves .mv')).toHaveCount(4);
  await tool(page, 'Zpět').click();
  await expect(page.locator('.moves .mv')).toHaveCount(2);
  let g = await game(page);
  expect(g.moves).toEqual(['e2e4', 'e7e5']);
  expect(g.reviews).toEqual([null, null]);
  expect(g.result).toBeNull();
  await expect(feed(page).locator('.msg').first()).toContainText('Tah vrácen. Zkus to znovu.');
  await expect.poll(() => pieceAt(page, 'g1')).toContain('white knight');

  await page.keyboard.press('u');
  await expect(page.locator('.moves')).toHaveCount(0);
  g = await game(page);
  expect(g.moves).toEqual([]);
  await expect(feed(page).locator('.msg')).toHaveCount(2);
  await expect(tool(page, 'Zpět')).toBeDisabled();
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
});

test('vrácení tahu, když hraju černými: zůstane první tah soupeře', async ({ page }) => {
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(['e2e4', 'e7e5', 'g1f3'], { myColor: 'b' }) });
  await open(page, 'hra');
  await boardReady(page);
  expect(await flipped(page)).toBe(true);
  // na tahu jsem já (černý) – vrací se můj poslední tah i odpověď soupeře
  await tool(page, 'Zpět').click();
  await expect.poll(async () => (await game(page)).moves).toEqual(['e2e4']);
  await expect(status(page)).toContainText('Jsi na tahu (černý).');
  // dál už není co vracet: první tah partie zahrál soupeř
  await tool(page, 'Zpět').click();
  expect((await game(page)).moves).toEqual(['e2e4']);
  await expect(feed(page).locator('.msg')).toHaveCount(1);
});

test('nápověda ve dvou stupních: nejdřív myšlenka a figura, pak tah šipkou; po tahu se vynuluje', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(QUIET_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await expect(tool(page, 'Nápověda')).toBeEnabled();
  await tool(page, 'Nápověda').click();
  const first = feed(page).locator('.msg').first();
  await expect(first.locator('h3')).toHaveText('Nápověda', { timeout: 30_000 });
  await expect(first).toContainText('Táhni figurou na');
  await expect(marked(page)).toHaveCount(1);
  await expect.poll(() => arrows(page)).toHaveLength(0);
  await expect(tool(page, 'Ukaž tah')).toBeVisible();

  await tool(page, 'Ukaž tah').click();
  await expect(first.locator('h3')).toHaveText('Nejlepší tah');
  await expect(first).toContainText('Nejlepší tah:');
  await expect(marked(page)).toHaveCount(0);
  await expect.poll(async () => (await arrows(page, 'green')).length).toBe(1);
  const green = await arrows(page, 'green');
  await expect(feed(page).locator('.msg')).toHaveCount(2);

  // zahraju doporučený tah: šipka zmizí, tlačítko je zase „Nápověda“
  await boardInView(page);
  await clickMove(page, green[0].orig, green[0].dest!);
  const g = await waitForMoves(page, QUIET_MOVES.length + 2);
  expect(g.moves[QUIET_MOVES.length]).toBe(green[0].orig + green[0].dest);
  await expect(tool(page, 'Nápověda')).toBeVisible();
  await expect.poll(() => arrows(page, 'green')).toHaveLength(0);
});

test('nápověda otázkami („Naveď mě“): panel pod šachovnicí, zavření a ukázání tahu', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, socraticHints: true }, 'sachmat.game': saved(QUIET_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await tool(page, 'Nápověda').click();
  const sheet = page.getByRole('region', { name: 'Naveď mě' });
  await expect(sheet).toBeVisible({ timeout: 30_000 });
  await expect(sheet.locator('.socratic .q')).toContainText('1/');
  await expect(feed(page).locator('.msg')).toHaveCount(0);
  // během otázek se netáhne: ťuknutí na pole je odpověď
  await tap(page, 'e4');
  await expect(sheet).toContainText('Vybráno: e4');
  await expect(marked(page)).toHaveCount(1);
  expect((await game(page)).moves).toHaveLength(QUIET_MOVES.length);
  await sheet.getByRole('button', { name: 'Zavřít' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(marked(page)).toHaveCount(0);
  await expect(tool(page, 'Nápověda')).toBeVisible();

  // znovu a projít až k tahu: „Nevím“ → další otázka … → „Ukaž tah“ nakreslí zelenou šipku
  await tool(page, 'Nápověda').click();
  await expect(sheet).toBeVisible();
  for (let k = 0; k < 8; k++) {
    await sheet.getByRole('button', { name: 'Nevím' }).click();
    const show = sheet.getByRole('button', { name: 'Ukaž tah' });
    if (await show.isVisible().catch(() => false)) {
      await show.click();
      break;
    }
    await sheet.getByRole('button', { name: 'Další otázka' }).click();
  }
  await expect.poll(async () => (await arrows(page, 'green')).length).toBe(1);
  await expect(tool(page, 'Ukaž tah')).toBeVisible();
});

test('Strážce pozornosti: zastaví hrubou chybu, tah jde vrátit, nebo zahrát přesto', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, guard: 'blunder' }, 'sachmat.game': saved(BLUNDER_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await clickMove(page, 'h5', 'e5');
  const dialog = page.getByRole('dialog', { name: /Zastav se/ });
  await expect(dialog).toBeVisible({ timeout: 45_000 });
  await expect(dialog).toContainText('Tah Dxe5+ je hrubá chyba.');
  await expect(dialog).toContainText('Podívej se na pozici očima soupeře');
  // tah na šachovnici stojí, ale uložený ještě není; chyba už je v Mých chybách
  await expect.poll(() => pieceAt(page, 'e5')).toContain('white queen');
  expect((await game(page)).moves).toHaveLength(BLUNDER_MOVES.length);
  expect(await state.mistakes(page)).toHaveLength(1);
  // panel šachovnici nepřekrývá a dokud hráč hledá sám, na šachovnici žádná šipka není
  const overlap = async () => {
    const [b, d] = await Promise.all([page.locator('.board-box').boundingBox(), dialog.boundingBox()]);
    return !!b && !!d && b.x < d.x + d.width && d.x < b.x + b.width && b.y < d.y + d.height && d.y < b.y + b.height;
  };
  expect(await overlap()).toBe(false);
  const arrows = page.locator('.board-box svg.cg-shapes g line');
  await expect(arrows).toHaveCount(0);
  await dialog.getByRole('button', { name: /Nevidím to/ }).click();
  // po „ukaž proč“: vysvětlení v panelu a šipky na šachovnici (soupeřova odpověď, lepší tah)
  await expect(arrows).not.toHaveCount(0);
  await expect(page.getByTestId('guard-legend')).toContainText('co teď hrozí');
  expect(await overlap()).toBe(false);
  await expect(dialog).not.toContainText('Podívej se na pozici očima soupeře');
  await expect(dialog.locator('p')).not.toHaveCount(1);
  // klávesové zkratky jsou během okna Strážce vypnuté
  await page.keyboard.press('f');
  expect(await flipped(page)).toBe(false);

  await dialog.getByRole('button', { name: 'Vrátit tah a přemýšlet' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => pieceAt(page, 'h5')).toContain('white queen');
  await expect(feed(page).locator('.msg').first()).toContainText('Tah vrácen');
  await expect(feed(page).locator('.msg').first()).toContainText('Dobře, že ses zastavil');
  let g = await game(page);
  expect(g.moves).toEqual(BLUNDER_MOVES);
  expect((await state.stats(page)).blundersSaved).toBe(1);
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');

  // podruhé stejný tah → „Hrát přesto“: tah platí, je ohodnocený a soupeř odpoví
  await boardInView(page);
  await clickMove(page, 'h5', 'e5');
  await expect(dialog).toBeVisible({ timeout: 45_000 });
  await dialog.getByRole('button', { name: 'Hrát přesto' }).click();
  await expect(dialog).toHaveCount(0);
  g = await waitForMoves(page, BLUNDER_MOVES.length + 2);
  expect(g.moves[BLUNDER_MOVES.length]).toBe('h5e5');
  expect(g.reviews[BLUNDER_MOVES.length]).toMatchObject({ cls: 'blunder', san: 'Dxe5+' });
  await expect(page.locator('.moves .mv.blunder')).toHaveCount(1);
  await expect(feed(page).locator('.msg.warn h3').first()).toContainText('Dxe5+ –');
  expect((await state.stats(page)).blundersSaved).toBe(1);
  expect(await state.mistakes(page)).toHaveLength(1);
});

test('Strážce vypnutý: hrubá chyba projde a trenér ji okomentuje; ve stavovém řádku je poslední verdikt', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(BLUNDER_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await clickMove(page, 'h5', 'e5');
  const g = await waitForMoves(page, BLUNDER_MOVES.length + 2);
  expect(g.reviews[BLUNDER_MOVES.length].cls).toBe('blunder');
  await expect(page.getByRole('dialog', { name: /Zastav se/ })).toHaveCount(0);
  await expect(feed(page).locator('.msg.warn h3').first()).toContainText('Dxe5+ –');
  // „Ukázat na šachovnici“ skočí na pozici po tahu, „Zpět do hry“ zpátky
  const verdict = status(page).locator('button.verdict');
  await expect(verdict).toContainText('Dxe5+', { timeout: 20_000 });
  await feed(page).locator('.msg.warn').first().getByRole('button', { name: 'Ukázat na šachovnici' }).click();
  await expect(status(page)).toContainText(`Prohlížíš tah ${BLUNDER_MOVES.length + 1}.`);
  await expect(page.locator('.moves .mv.active')).toContainText('Dxe5+');
  // při prohlížení tahu je vidět jeho rozbor s nabídkou zahrát pozici znovu
  await expect(page.locator('.side > article.msg.warn')).toContainText('Zahrát si tuto pozici znovu');
  await status(page).getByRole('button', { name: 'Zpět do hry' }).click();
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  await verdict.click();
  await expect(status(page)).toContainText(`Prohlížíš tah ${BLUNDER_MOVES.length + 1}.`);
});

test('„Co hrozí?“: tlačítko ukáže hrozbu šipkou a slovy', async ({ page }) => {
  test.slow();
  const moves = [...FORCED_MOVES, 'h8g8'];
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(moves, { startFen: FORCED_FEN }) });
  await open(page, 'hra');
  await boardReady(page);
  await expect(tool(page, 'Co hrozí?')).toBeEnabled();
  await expect(tool(page, 'Co hrozí?')).not.toHaveClass(/pulse/);
  await tool(page, 'Co hrozí?').click();
  const first = feed(page).locator('.msg').first();
  await expect(first.locator('h3')).toHaveText('Co hrozí', { timeout: 30_000 });
  await expect(first).toHaveClass(/warn/);
  await expect.poll(() => arrows(page)).toEqual([{ orig: 'g8', dest: 'f7', brush: 'red' }]);
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
});

test('upozornění „Pozor, dívej se!“ po tahu soupeře: tlačítko Co hrozí? bliká a odpověď je připravená', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, threatPrompt: true }, 'sachmat.game': saved(FORCED_MOVES, { startFen: FORCED_FEN }) });
  await open(page, 'hra');
  await boardReady(page);
  // soupeř má jediný tah (Kg8); po něm trenér upozorní, že něco hrozí
  const g = await waitForMoves(page, FORCED_MOVES.length + 1);
  expect(g.moves.at(-1)).toBe('h8g8');
  const first = feed(page).locator('.msg').first();
  await expect(first.locator('h3')).toHaveText('Pozor, dívej se!', { timeout: 30_000 });
  await expect(first).toContainText('Soupeř něco chystá.');
  await expect(tool(page, 'Co hrozí?')).toHaveClass(/pulse/);
  await expect.poll(() => arrows(page)).toHaveLength(0);
  await tool(page, 'Co hrozí?').click();
  await expect(first.locator('h3')).toHaveText('Co hrozí');
  await expect(tool(page, 'Co hrozí?')).not.toHaveClass(/pulse/);
  await expect.poll(() => arrows(page)).toEqual([{ orig: 'g8', dest: 'f7', brush: 'red' }]);
});

test('otázky trenéra v kritické chvíli: „Co ti hrozí?“ ťuknutím na pole a po tahu „Proč tento tah?“', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, askWhy: true }, 'sachmat.game': saved(FORCED_MOVES, { startFen: FORCED_FEN }) });
  await open(page, 'hra');
  await boardReady(page);
  const threat = page.getByRole('region', { name: 'Co ti hrozí?' });
  await expect(threat).toBeVisible({ timeout: 45_000 });
  await expect(threat).toContainText('Soupeř zahrál Kg8. Co ti teď hrozí?');
  expect((await game(page)).moves.at(-1)).toBe('h8g8');
  // ťuknutí na ohroženého jezdce je správná odpověď; hrozba se nakreslí červeně
  await tap(page, 'f7');
  await expect(threat.locator('.good-text')).toContainText('Správně, vidíš to! Soupeř hrozí sebrat jezdce na f7.');
  await expect.poll(() => arrows(page, 'red')).toEqual([{ orig: 'g8', dest: 'f7', brush: 'red' }]);
  expect(await ls(page, 'sachmat.thinking')).toMatchObject({ threatAsked: 1, threatOk: 1 });
  await threat.getByRole('button', { name: 'Jdu táhnout' }).click();
  await expect(threat).toHaveCount(0);
  await expect.poll(() => arrows(page)).toHaveLength(0);

  // po tahu v kritické chvíli se trenér zeptá proč; soupeř mezitím táhne dál
  await boardInView(page);
  await clickMove(page, 'f7', 'd6');
  const why = page.getByRole('region', { name: 'Proč tento tah?' });
  await expect(why).toBeVisible({ timeout: 45_000 });
  await expect(why).toContainText('Kritická chvíle. Proč jsi zahrál Jd6?');
  await expect(why.locator('.reasons button')).toHaveCount(5);
  await waitForMoves(page, FORCED_MOVES.length + 3);
  await expect(status(page)).toContainText('Odpověz trenérovi pod šachovnicí.');
  await why.locator('.reasons button', { hasText: 'Bráním se' }).click();
  await expect(why.locator('.good-text, .bad-text')).toBeVisible();
  await expect(why.locator('.reasons')).toHaveCount(0);
  expect(await ls(page, 'sachmat.thinking')).toMatchObject({ threatAsked: 1, whyAsked: 1 });
  await why.getByRole('button', { name: 'Pokračovat' }).click();
  await expect(why).toHaveCount(0);
  await expect(status(page)).toContainText('Jsi na tahu (bílý).', { timeout: 20_000 });
});

test('„Co ti hrozí?“ – špatná odpověď: trenér hrozbu ukáže a tah se dá zahrát i bez zavření panelu', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, askWhy: true }, 'sachmat.game': saved(FORCED_MOVES, { startFen: FORCED_FEN }) });
  await open(page, 'hra');
  await boardReady(page);
  const threat = page.getByRole('region', { name: 'Co ti hrozí?' });
  await expect(threat).toBeVisible({ timeout: 45_000 });
  // dokud není odpověď, netáhne se: ťuknutí na pole je odpověď (tady špatná)
  await tap(page, 'b2');
  await expect(threat.locator('.bad-text')).toHaveText('Tohle to není. Soupeř hrozí sebrat jezdce na f7.');
  await expect.poll(() => arrows(page, 'red')).toEqual([{ orig: 'g8', dest: 'f7', brush: 'red' }]);
  // další ťuknutí už odpověď nemění
  await tap(page, 'f7');
  await expect(threat.locator('.bad-text')).toBeVisible();
  await tap(page, 'f7');
  expect((await game(page)).moves).toHaveLength(FORCED_MOVES.length + 1);
  expect(await ls(page, 'sachmat.thinking')).toMatchObject({ threatAsked: 1, threatOk: 0 });
  // po odpovědi se táhne normálně – panel se tahem zavře sám
  await boardInView(page);
  await clickMove(page, 'f7', 'd6');
  await expect(threat).toHaveCount(0);
  const g = await waitForMoves(page, FORCED_MOVES.length + 3);
  expect(g.moves[FORCED_MOVES.length + 1]).toBe('f7d6');
});

test('vzdání partie s trenérem: výsledek, statistiky, archiv, hodnocení; nová partie přes dohranou', async ({ page }) => {
  test.slow();
  // 10 půltahů: kratší partie se do archivu neukládají; pět ohodnocených vlastních tahů: od tolika se počítá přesnost
  const moves = [...QUIET_MOVES, 'b1c3', 'g8f6'];
  const sans = ['e4', 'Jf3', 'Sc4', 'd3', 'Jc3'];
  const reviews = moves.map((uci, i) => (i % 2 === 0 ? review(i + 1, uci, sans[i / 2]) : null));
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(moves, { reviews }) });
  await open(page, 'hra');
  await boardReady(page);
  await page.getByRole('button', { name: 'Vzdát' }).click();
  expect(await waitForResult(page, 5000)).toBe('Vzdal ses.');
  await expect(status(page)).toContainText('Vzdal ses.');
  await expect(page.getByRole('button', { name: 'Vzdát' })).toHaveCount(0);
  const first = feed(page).locator('.msg').first();
  await expect(first.locator('h3')).toHaveText('Konec partie');
  await expect(first).toContainText('Hodnocení partie najdeš pod šachovnicí');
  await expect(page.locator('.report h2')).toHaveText('Hodnocení partie');
  let g = await game(page);
  expect(g).toMatchObject({ result: 'Vzdal ses.', outcome: 'loss', counted: true, recorded: true });
  expect(g.reviewed).toBeUndefined();
  expect(await state.stats(page)).toMatchObject({ games: 1, losses: 1, wins: 0, draws: 0, accuracyGames: 1, accuracySum: 98 });
  const history = await state.history(page);
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ source: 'hra', mode: 'coach', outcome: 'loss', accuracy: 98, moves: 5, label: 'Úroveň 3' });
  // krátká partie (méně než 10 tahů každého) odhad ratingu nemění
  expect((await state.stats(page)).gameRating).toBe(1000);
  const archive = await state.archive(page);
  expect(archive).toHaveLength(1);
  expect(archive[0]).toMatchObject({ source: 'hra', mode: 'coach', myColor: 'w', result: 'Vzdal ses.', outcome: 'loss', moves, accuracy: 98 });
  expect(archive[0].opponent).toMatch(/^Počítač · /);
  // graf partie se dopočítá a uloží k partii
  await expect.poll(async () => ((await game(page)).evals ?? []).filter((v: unknown) => typeof v === 'number').length, { timeout: 60_000 }).toBe(moves.length + 1);
  await expect(page.locator('.side svg').first()).toBeVisible();
  // po dohrané partii je vracení tahu pořád možné (partie se tím znovu otevře)
  await expect(tool(page, 'Zpět')).toBeEnabled();

  // průchod partií s trenérem a jeho ukončení
  await page.locator('.report button', { hasText: 'Projít partii' }).click();
  await expect(page.locator('.walk').first()).toContainText(`tah 0 / ${moves.length}`);
  await expect(page.locator('.report')).toHaveCount(0);
  await page.locator('.walk').getByRole('button', { name: 'Ukončit' }).click();
  await expect(page.locator('.report')).toBeVisible();

  // nová partie: okno jde zrušit (tlačítkem i klávesou Esc), dohraná partie zůstává
  await page.getByRole('button', { name: 'Nová partie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await dialog.getByRole('button', { name: 'Zrušit' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect((await game(page)).result).toBe('Vzdal ses.');

  // černými: soupeř táhne první, šachovnice je otočená, statistiky se nezmění
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await editOptions(page);
  await dialog.locator('.seg label', { hasText: 'Černé' }).click();
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(dialog).toHaveCount(0);
  g = await waitForMoves(page, 1);
  // styl soupeře se bere z nastavení (výchozí „jako člověk“), ne z minulé partie
  expect(g).toMatchObject({ myColor: 'b', result: null, counted: false, mode: 'coach', style: 'human' });
  expect(g.outcome).toBeUndefined();
  expect(g.recorded).toBeUndefined();
  expect(await flipped(page)).toBe(true);
  await expect(page.locator('.report')).toHaveCount(0);
  await expect(feed(page).locator('.msg').last()).toContainText('Hraješ černými proti soupeři:');
  await expect(status(page)).toContainText('Jsi na tahu (černý).', { timeout: 20_000 });
  expect(await state.stats(page)).toMatchObject({ games: 1, losses: 1, accuracyGames: 1 });
  expect(await state.archive(page)).toHaveLength(1);
  expect(await state.history(page)).toHaveLength(1);
  expect(await state.settings(page)).toMatchObject({ color: 'b' });
});

/** dohraná partie s hodnocením vlastních tahů; tahy na indexech 4, 10 a 16 jsou hrubé chyby */
const reviewedGame = (moves: string[], outcome: string, result: string) => {
  const blunders = [4, 10, 16];
  return {
    ...saved(moves, { result, outcome, counted: true, recorded: true }),
    reviews: moves.map((u, i) => (i % 2 ? null : { ...review(i + 1, u, u, blunders.includes(i) ? 'blunder' : 'best'), accuracy: blunders.includes(i) ? 70 : 100 })),
  };
};

test('hodnocení partie: verdikt se řídí výsledkem a hrubými chybami, ne průměrnou přesností', async ({ page }) => {
  // 10 vlastních tahů, z toho 3 hrubé chyby; průměrná přesnost 91 % (dřív „Výborně odehraná partie“)
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': reviewedGame(LONG_MOVES, 'loss', 'Vzdal jsi partii.') });
  await open(page, 'hra');
  const report = page.locator('.report');
  await expect(report.locator('h2')).toHaveText('Hodnocení partie');
  await expect(report.locator('.verdict')).toHaveText('Partii rozhodly 3 hrubé chyby. Zbytek jsi hrál přesně – 91 %.');
  await expect(report).not.toContainText('Výborně odehraná');
  await expect(report).toContainText('Tvých tahů: 10.');
  // ťuknutí na přesnost vysvětlí, co číslo znamená, a značky u tahů
  await expect(report.locator('#acc-help')).toHaveCount(0);
  await report.getByRole('button', { name: /Přesnost 91 procent/ }).click();
  await expect(report.locator('#acc-help')).toContainText('Jedna hrubá chyba ji sníží jen málo');
  await expect(report.locator('#acc-help')).toContainText('?! nepřesnost · ? chyba · ?? hrubá chyba');
  await report.getByRole('button', { name: /Přesnost 91 procent/ }).click();
  await expect(report.locator('#acc-help')).toHaveCount(0);
});

test('hodnocení krátké partie (tři vlastní tahy): jen fakta, žádná věta o partii', async ({ page }) => {
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': reviewedGame(QUIET_MOVES.slice(0, 6), 'win', 'Vyhrál jsi – soupeř se vzdal.') });
  await open(page, 'hra');
  const report = page.locator('.report');
  await expect(report.locator('h2')).toHaveText('Hodnocení partie');
  await expect(report.locator('.acc')).toContainText('90');
  await expect(report).toContainText('Tvých tahů: 3.');
  await expect(report.locator('.verdict')).toHaveCount(0);
});

test('vzdání bez jediného ohodnoceného tahu: karta hodnocení řekne, že není co hodnotit', async ({ page }) => {
  // rozehraná partie bez rozborů (uložená tak, jak zůstane, když trenér žádný tah ohodnotit nestihl)
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(QUIET_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await page.getByRole('button', { name: 'Vzdát' }).click();
  expect(await waitForResult(page, 5000)).toBe('Vzdal ses.');
  const report = page.locator('.report');
  await expect(report.locator('h2')).toHaveText('Hodnocení partie');
  await expect(report).toContainText('Není co hodnotit');
  // žádná přesnost, řádky kategorií ani průchod s trenérem – není z čeho
  await expect(report.locator('.acc')).toHaveCount(0);
  await expect(report.locator('.rows')).toHaveCount(0);
  await expect(report.getByRole('button')).toHaveCount(0);
  // závěrečná rada neodkazuje na hodnocení, které není
  const last = feed(page).locator('.msg').first();
  await expect(last.locator('h3')).toHaveText('Konec partie');
  await expect(last).toContainText('Vzdal ses.');
  await expect(last).not.toContainText('Hodnocení partie najdeš');
  // partie se i tak započítá; přesnost se bez ohodnocených tahů nepočítá
  expect(await state.stats(page)).toMatchObject({ games: 1, losses: 1, accuracyGames: 0 });
});

test('nová partie přes rozehranou: rozehraná se zahodí bez zápisu do statistik', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { ...QUIET, guard: 'blunder' }, 'sachmat.game': saved(QUIET_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await page.getByRole('button', { name: 'Nová partie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await expect(dialog.getByRole('button', { name: 'Zrušit' })).toBeVisible();
  // volby okna: styl soupeře mění popisek, naostro nabídne hodiny a skryje Strážce
  await editOptions(page);
  await expect(dialog.locator('select')).toHaveValue('blunder');
  await dialog.locator('label', { hasText: 'Jako člověk' }).click();
  await expect(dialog).toContainText('chybuje jako člověk');
  await dialog.locator('label.mode', { hasText: 'Naostro' }).click();
  await dialog.locator('label', { hasText: 'Tréninková' }).click();
  await expect(dialog).toContainText('Hodiny');
  await expect(dialog.locator('select')).toHaveCount(0);
  await dialog.locator('label.mode').first().click();
  await expect(dialog).not.toContainText('Hodiny');
  await dialog.locator('select').selectOption('mistake');
  expect((await state.settings(page)).guard).toBe('mistake');
  await dialog.locator('input[type=range]').fill('4');
  // zrušení okna volby nezahodí – při dalším otevření jsou tam, uložené nastavení se ale nemění
  await dialog.getByRole('button', { name: 'Zrušit' }).click();
  expect((await state.settings(page)).level ?? 2).not.toBe(4);
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await editOptions(page);
  await expect(dialog.locator('input[type=range]')).toHaveValue('4');
  await expect(dialog.locator('label', { hasText: 'Jako člověk' }).locator('input')).toBeChecked();
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(dialog).toHaveCount(0);
  const g = await game(page);
  expect(g).toMatchObject({ moves: [], myColor: 'w', level: 4, style: 'human', mode: 'coach', result: null, counted: false });
  await expect(page.locator('.moves')).toHaveCount(0);
  await expect(feed(page).locator('.msg')).toHaveCount(1);
  await expect(feed(page)).toContainText(', hraje jako člověk.');
  await expect(feed(page)).toContainText('Strážce pozornosti je zapnutý');
  expect(await state.settings(page)).toMatchObject({ level: 4, opponentStyle: 'human', gameMode: 'coach', guard: 'mistake' });
  expect((await state.stats(page))?.games ?? 0).toBe(0);
  expect(await state.archive(page)).toHaveLength(0);
});

test('jedna partie naostro nepřepíše výchozí režim; odkaz s ?rezim= ho v okně nové partie předvolí', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { ...QUIET, level: 2 } });
  await open(page, 'hra');
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  const selected = dialog.locator('label.mode.sel');
  await expect(selected).toContainText('S trenérem');
  // jedna partie naostro (s hodinami – a vysvětlením, že soupeřův čas ubývá jen naoko)
  await dialog.locator('label.mode', { hasText: 'Naostro' }).click();
  await editOptions(page);
  await dialog.locator('label', { hasText: 'Tréninková' }).click();
  await expect(dialog).toContainText('Tvůj čas běží, jen když jsi na tahu');
  await expect(dialog).toContainText('na čas neprohraje');
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(dialog).toHaveCount(0);
  await boardReady(page);
  expect(await game(page)).toMatchObject({ mode: 'real', moves: [] });
  // výchozí režim (Nastavení → „Jak hrát novou partii“) zůstává; hodiny, síla a styl si pamatují poslední volbu
  // (síla: nový hráč dostane v měřené partii navrženého opatrně slabšího soupeře; přepnutí na „Naostro“ ji srovnalo do jeho mezí)
  expect(await state.settings(page)).toMatchObject({ gameMode: 'coach', realClock: '15+10', level: 1 });
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await expect(selected).toContainText('S trenérem');
  await dialog.getByRole('button', { name: 'Zrušit' }).click();

  // odkaz, který režim jmenuje („Hrát naostro“), ho předvolí – výchozí se tím nemění
  await page.evaluate(() => (location.hash = '#/hra?rezim=naostro'));
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await expect(selected).toContainText('Naostro');
  await dialog.getByRole('button', { name: 'Zrušit' }).click();
  expect((await state.settings(page)).gameMode).toBe('coach');
});

test('krok plánu „Partie s trenérem“ otevře okno s trenérem, i když je výchozí režim naostro', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { ...QUIET, gameMode: 'real' } });
  await open(page, 'hra?rezim=trener');
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await expect(dialog.locator('label.mode.sel')).toContainText('S trenérem');
  await expect(dialog).not.toContainText('Hodiny');
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(dialog).toHaveCount(0);
  await boardReady(page);
  expect((await game(page)).mode).toBe('coach');
  expect((await state.settings(page)).gameMode).toBe('real');
  // bez režimu v adrese platí zase výchozí z Nastavení
  await page.evaluate(() => (location.hash = '#/hra'));
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await expect(dialog.locator('label.mode.sel')).toContainText('Naostro');
});

test('rozehraná partie naostro se při nové partii počítá jako prohra (i do ratingu)', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { ...QUIET, adaptive: true }, 'sachmat.game': saved(LONG_MOVES, { mode: 'real' }) });
  await open(page, 'hra');
  await boardReady(page);
  await page.getByRole('button', { name: 'Nová partie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  // potvrzovací dotaz (pomůcka testů ho potvrdí sama) varuje, že se rozehraná partie počítá jako prohra
  let asked = '';
  page.once('dialog', (d) => (asked = d.message()));
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect.poll(() => asked).toContain('rozehraná se počítá jako prohra');
  await expect(dialog).toHaveCount(0);
  // prohra s úrovní 3 (vnitřní síla 1100) při odhadu 1000: −22; síla soupeře zůstane, jak si ji hráč vybral
  expect(await state.stats(page)).toMatchObject({ games: 1, losses: 1, gameRating: 978, ratedGames: 1 });
  expect((await state.settings(page)).level).toBe(2);
  expect(await game(page)).toMatchObject({ moves: [], result: null });
});

test('nová partie, zatímco soupeř vybírá tah: rozběhnuté hledání do nové partie netáhne', async ({ page }) => {
  test.slow();
  const release = await holdBook(page);
  await seed(page, { 'sachmat.settings': { ...QUIET, color: 'b', opponentStyle: 'human' } });
  await open(page, 'hra');
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  // 1. partie černými: soupeř (bílý) hledá první tah v knize zahájení, která se „stahuje“
  const searching = page.waitForRequest('**/data/book/*.json');
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await searching;
  await expect(status(page)).toContainText('Soupeř přemýšlí');
  // 2. partie bílými ze stejné (výchozí) pozice: na tahu jsem já
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await editOptions(page);
  await dialog.getByRole('radio', { name: 'Bílé' }).check();
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  // hledání z první partie doběhne až teď – jeho tah (za bílého!) se musí zahodit
  const loaded = page.waitForResponse('**/data/book/*.json');
  release();
  await (await loaded).finished();
  await page.waitForTimeout(700);
  expect(await game(page)).toMatchObject({ myColor: 'w', moves: [], result: null });
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  expect(await pieceAt(page, 'e2')).toContain('white pawn');
  // nová partie běží normálně dál: můj tah a odpověď soupeře
  await clickMove(page, 'e2', 'e4');
  const g = await waitForMoves(page, 2);
  expect(g.moves[0]).toBe('e2e4');
  expect(g.moves).toHaveLength(2);
  expect(g.reviews[0]).toMatchObject({ uci: 'e2e4' });
  await expect(status(page)).toContainText('Jsi na tahu (bílý).', { timeout: 20_000 });
});

test('partie s trenérem se do ratingu nepočítá, přizpůsobení soupeře ale platí', async ({ page }) => {
  // dost dlouhá partie od začátku (20 půltahů) – naostro by se započítala
  await seed(page, { 'sachmat.settings': { ...QUIET, adaptive: true }, 'sachmat.game': saved(LONG_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await page.getByRole('button', { name: 'Vzdát' }).click();
  expect(await waitForResult(page, 5000)).toBe('Vzdal ses.');
  await expect(feed(page).locator('.msg').first()).toContainText(
    'Partie s trenérem se do ratingu nepočítá – rating se mění jen v měřených partiích naostro. Příští soupeř: Úroveň 2.',
  );
  const st = await state.stats(page);
  expect(st).toMatchObject({ games: 1, losses: 1, gameRating: 1000 });
  expect(st.ratedGames ?? 0).toBe(0);
  expect((await state.settings(page)).level).toBe(1);
});

test('měřená partie: los barvy, hodiny a soupeř kolem navrženého; počítá se od druhého tahu, tréninková vůbec', async ({ page }) => {
  // hráč s ratingem z partií 1320 (12 partií) → navržený soupeř stylu „Počítač“ je Úroveň 4 (změřená síla 1320)
  const stats = { gameRating: 1320, ratedGames: 12, games: 12, gameRatingBasis: 'naostro' };
  await seed(page, {
    'sachmat.settings': { ...QUIET, opponentStyle: 'engine', level: 7, realClock: 'none', gameMode: 'real' },
    'sachmat.stats': stats,
    // čtyři půltahy = dva tahy hráče: vzdání už je prohra do ratingu
    'sachmat.game': saved(QUIET_MOVES.slice(0, 4), { mode: 'real', measured: true }),
  });
  await open(page, 'hra');
  await boardReady(page);
  await page.getByRole('button', { name: 'Vzdát' }).click();
  expect(await waitForResult(page, 5000)).toBe('Vzdal ses.');
  // prohra s úrovní 3 stylu „Počítač“ (změřená síla 1090) při ratingu 1320, třináctá partie (K = 30): −24
  await expect.poll(async () => (await state.stats(page)).ratedGames).toBe(13);
  expect((await state.stats(page)).gameRating).toBe(1297);
  const log = await ls(page, 'sachmat.ratedLog');
  expect(log.games).toMatchObject([{ lvl: 2, st: 'engine', o: 'l', n: 4 }]);

  // okno nové partie: měřená je výchozí, barva se nevolí, „Bez hodin“ chybí, soupeř jen kolem navrženého
  await page.getByRole('button', { name: 'Nová partie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await editOptions(page);
  await expect(dialog.getByRole('radio', { name: 'Měřená partie' })).toBeChecked();
  await expect(dialog).toContainText('Barva: vylosuju ji při startu.');
  await expect(dialog.getByRole('radio', { name: 'Bílé' })).toHaveCount(0);
  await expect(dialog.locator('label', { hasText: 'Bez hodin' })).toHaveCount(0);
  const range = dialog.locator('input[type=range]');
  await expect(range).toHaveAttribute('min', '2');
  await expect(range).toHaveAttribute('max', '4');
  // úroveň 8 z nastavení se srovnala do povoleného rozmezí, hodiny na výchozí
  await expect(range).toHaveValue('4');
  await expect(dialog.getByRole('radio', { name: '15 + 10' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(dialog).toHaveCount(0);
  await boardReady(page);
  const g = await game(page);
  expect(g).toMatchObject({ mode: 'real', measured: true, level: 4 });
  expect(g.clock.label).toBe('15 + 10');

  // tréninková partie naostro: volby jsou volné a do ratingu se nepočítá
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await editOptions(page);
  await dialog.locator('label', { hasText: 'Tréninková' }).click();
  await expect(dialog.getByRole('radio', { name: 'Bílé' })).toBeVisible();
  await expect(dialog.locator('label', { hasText: 'Bez hodin' })).toBeVisible();
  // tréninková partie: všech deset úrovní (9 a 10 přibyly pro pokročilé)
  await expect(range).toHaveAttribute('max', '9');
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await boardReady(page);
  expect(await game(page)).toMatchObject({ mode: 'real', measured: false });
  expect((await state.stats(page)).ratedGames).toBe(13);
});

test('sebereflexe po partii naostro: odhad zlomu, poznámka do deníku a porovnání s rozborem', async ({ page }) => {
  test.slow();
  // 20 půltahů: od 8 vlastních tahů se trenér ptá na zlom, od 10 tahů se partie počítá do odhadu ratingu
  const moves = LONG_MOVES;
  await seed(page, { 'sachmat.settings': { ...QUIET, reflect: true, adaptive: true }, 'sachmat.game': saved(moves, { mode: 'real' }) });
  await open(page, 'hra');
  await boardReady(page);
  await expect(status(page).locator('.real-chip')).toHaveText('naostro');
  await expect(page.locator('.toolbar button')).toHaveCount(3);
  await page.getByRole('button', { name: 'Vzdát' }).click();
  expect(await waitForResult(page, 5000)).toBe('Vzdal ses.');
  await expect(feed(page).locator('.msg').first()).toContainText('Teď partii rozeberu tah po tahu');
  // prohra s úrovní 3 (vnitřní síla 1100) při odhadu 1000: −22; přizpůsobení síly sníží příštího soupeře o úroveň
  await expect(feed(page).locator('.msg').first()).toContainText('Měřená partie – rating z partií: 978 (-22). Příští soupeř: Úroveň 2.');
  expect(await state.stats(page)).toMatchObject({ games: 1, losses: 1, gameRating: 978, ratedGames: 1 });
  expect((await state.settings(page)).level).toBe(1);
  const dialog = page.getByRole('dialog', { name: 'Nejdřív ty, pak motor' });
  await expect(dialog).toBeVisible({ timeout: 120_000 });
  const g = await game(page);
  expect(g).toMatchObject({ reviewed: true, recorded: true, counted: true, outcome: 'loss' });
  expect(g.reviews.filter((r: unknown) => r)).toHaveLength(10);
  expect(g.level).toBe(2);
  expect(g.evals).toHaveLength(moves.length + 1);
  // nabídka tahů: deset vlastních + „Žádný zlom“; bez výběru nejde porovnat
  const picks = dialog.locator('.moves-pick button');
  await expect(picks).toHaveCount(11);
  await expect(picks.first()).toHaveText('1. e4');
  await expect(picks.nth(7)).toHaveText('8. Sb3');
  const compare = dialog.getByRole('button', { name: 'Porovnat s rozborem' });
  await expect(compare).toBeDisabled();
  // během sebereflexe klávesové zkratky nefungují
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.moves .mv.active')).toHaveText(/Vd8/);
  await picks.nth(2).click();
  await expect(picks.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Žádný zlom' }).click();
  await expect(picks.nth(2)).toHaveAttribute('aria-pressed', 'false');
  await dialog.locator('.pick:not(.moves-pick) button').first().click();
  await dialog.locator('textarea').fill('Příště si dám pozor na čas.');
  await compare.click();
  await expect(dialog.locator('textarea')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Zavřít' })).toBeVisible();
  const journal = await state.journal(page);
  expect(journal).toHaveLength(1);
  expect(journal[0]).toMatchObject({ text: 'Příště si dám pozor na čas.', source: 'partie' });
  expect(await ls(page, 'sachmat.thinking')).toMatchObject({ reflections: 1 });
  await dialog.getByRole('button', { name: 'Zavřít' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(feed(page).locator('.msg').first().locator('h3')).toHaveText('Tvůj rozbor vs. motor');
  // v okně nové partie je už snížená síla soupeře
  await page.getByRole('button', { name: 'Nová partie' }).click();
  await editOptions(page);
  await expect(page.getByRole('dialog', { name: 'Nová partie' }).locator('input[type=range]')).toHaveValue('1');
  // po obnovení stránky se sebereflexe znovu nenabízí a partie se nezapočítá podruhé
  await page.reload();
  await expect(page.locator('.report h2', { hasText: 'Hodnocení partie' })).toBeVisible({ timeout: 30_000 });
  await expect(dialog).toHaveCount(0);
  expect(await state.stats(page)).toMatchObject({ games: 1, losses: 1, gameRating: 978, ratedGames: 1, accuracyGames: 1 });
  expect(await state.history(page)).toHaveLength(1);
  expect(await state.archive(page)).toHaveLength(1);
});

test('sebereflexi jde přeskočit', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, reflect: true }, 'sachmat.game': saved(LONG_MOVES, { mode: 'real', result: 'Vzdal ses.', outcome: 'loss', counted: true }) });
  await open(page, 'hra');
  // dohraná, ale nerozebraná partie naostro: rozbor se po otevření dokončí sám
  const dialog = page.getByRole('dialog', { name: 'Nejdřív ty, pak motor' });
  await expect(dialog).toBeVisible({ timeout: 120_000 });
  await dialog.getByRole('button', { name: 'Přeskočit' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await state.journal(page)).toHaveLength(0);
  expect(await ls(page, 'sachmat.thinking')).toBeNull();
  await expect(page.locator('.report h2', { hasText: 'Hodnocení partie' })).toBeVisible();
  expect(await state.history(page)).toHaveLength(1);
});

test('klávesnice: šipky, Home/End, Esc, otočení, nápověda, hrozba a vrácení tahu', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': QUIET, 'sachmat.game': saved(QUIET_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  const n = QUIET_MOVES.length;
  await page.keyboard.press('ArrowLeft');
  await expect(status(page)).toContainText(`Prohlížíš tah ${n - 1}.`);
  await expect(page.locator('.moves .mv.active')).toHaveText(/d3/);
  // při prohlížení se netáhne a nápověda je vypnutá
  await expect(tool(page, 'Nápověda')).toBeDisabled();
  await clickMove(page, 'b1', 'c3');
  expect((await game(page)).moves).toHaveLength(n);
  await page.keyboard.press('ArrowRight');
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  await expect(page.locator('.moves .mv.active')).toHaveText(/d6/);
  await page.keyboard.press('ArrowRight');
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  await page.keyboard.press('Home');
  await expect(status(page)).toContainText('Prohlížíš tah 0.');
  await expect(page.locator('.moves .mv.active')).toHaveCount(0);
  await expect.poll(() => pieceAt(page, 'e2')).toContain('white pawn');
  await page.keyboard.press('End');
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  await page.keyboard.press('Home');
  await page.keyboard.press('Escape');
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  // tlačítka ◀ ▶ dělají totéž co šipky
  await page.getByRole('button', { name: 'Předchozí tah' }).click();
  await expect(status(page)).toContainText(`Prohlížíš tah ${n - 1}.`);
  await page.getByRole('button', { name: 'Další tah' }).click();
  await expect(status(page)).toContainText('Jsi na tahu (bílý).');
  // ťuknutí na tah v zápisu
  await page.locator('.moves .mv').nth(2).click();
  await expect(status(page)).toContainText('Prohlížíš tah 3.');
  await page.keyboard.press('End');

  await page.keyboard.press('f');
  expect(await flipped(page)).toBe(true);
  await page.keyboard.press('F');
  expect(await flipped(page)).toBe(false);
  await tool(page, 'Otočit').click();
  expect(await flipped(page)).toBe(true);
  await tool(page, 'Otočit').click();

  await page.keyboard.press('h');
  await expect(feed(page).locator('.msg').first().locator('h3')).toHaveText('Nápověda', { timeout: 30_000 });
  await page.keyboard.press('t');
  await expect(feed(page).locator('.msg').first().locator('h3')).toHaveText('Co hrozí', { timeout: 30_000 });
  await page.keyboard.press('u');
  await expect.poll(async () => (await game(page)).moves.length).toBe(n - 2);
  await expect(feed(page).locator('.msg').first()).toContainText('Tah vrácen.');
});

test('vyskakovací rady na telefonu: úvodní rada, hodnocení chyby s „Ukázat tah“ a zavření', async ({ page }) => {
  test.slow();
  // ukazatel hodnocení zapnutý = plná pomoc; od „menší pomoci“ výš trenér tipy k zahájení nedává (tišší trenér)
  await seed(page, { 'sachmat.settings': { ...QUIET, coachPopup: true, evalBar: true, threatPrompt: true }, 'sachmat.game': saved(BLUNDER_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  const pop = page.locator('.coach-pop');
  await expect(pop).toHaveCount(0);
  await clickMove(page, 'h5', 'e5');
  await expect(pop).toBeVisible({ timeout: 45_000 });
  await expect(pop).toHaveClass(/warn/);
  await expect(pop.locator('h3')).toContainText('Dxe5+ –');
  // za tah přišly dvě rady: hodnocení a tip k zahájení (dáma táhla podruhé)
  await expect(pop.locator('.count')).toHaveText('1/2');
  // „Ukázat tah“ přepne šachovnici na pozici po tahu a zpět (tady až po odpovědi soupeře; před ní viz další test)
  await waitForMoves(page, BLUNDER_MOVES.length + 2);
  const show = pop.getByRole('button', { name: 'Ukázat tah' });
  await show.click();
  await expect(status(page)).toContainText(`Prohlížíš tah ${BLUNDER_MOVES.length + 1}.`);
  const back = pop.getByRole('button', { name: 'Zpět do hry' });
  await expect(back).toHaveAttribute('aria-pressed', 'true');
  await back.click();
  await expect(status(page)).not.toContainText('Prohlížíš tah');
  await show.click();
  // další rada při zobrazeném tahu vrátí šachovnici do hry; rady zůstávají ve feedu
  await pop.getByRole('button', { name: 'Další rada' }).click();
  await expect(status(page)).not.toContainText('Prohlížíš tah');
  await expect(pop).toHaveClass(/tip/);
  await expect(pop.locator('h3')).toContainText('Tip trenéra');
  await expect(pop.locator('.count')).toHaveText('2/2');
  await expect(pop.getByRole('button', { name: 'Ukázat tah' })).toHaveCount(0);
  await pop.getByRole('button', { name: 'Rozumím' }).click();
  await expect(pop).toHaveCount(0);
  expect((await game(page)).tips).toEqual(['twice']);
  await expect(feed(page).locator('.msg.warn h3').first()).toContainText('Dxe5+ –');

  // nová partie: úvodní rada vyskočí až po zavření okna nové partie; Esc ji zavře
  await page.getByRole('button', { name: 'Nová partie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await dialog.getByRole('button', { name: 'Začít' }).click();
  await expect(pop).toBeVisible();
  await expect(pop.locator('h3')).toContainText('Partie s trenérem');
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await expect(feed(page).locator('.msg')).toHaveCount(1);
});

test('vyskakovací rada: „Ukázat tah“ ukáže tah i dřív, než soupeř odpoví', async ({ page }) => {
  test.slow();
  const release = await holdBook(page);
  await seed(page, { 'sachmat.settings': { ...QUIET, coachPopup: true }, 'sachmat.game': saved(BLUNDER_MOVES, { style: 'human' }) });
  await open(page, 'hra');
  await boardReady(page);
  const n = BLUNDER_MOVES.length + 1;
  const pop = page.locator('.coach-pop');
  await clickMove(page, 'h5', 'e5');
  await expect(pop.locator('h3')).toContainText('Dxe5+ –', { timeout: 45_000 });
  // soupeř ještě neodpověděl (kniha zahájení se „stahuje“): rada patří k poslednímu tahu partie
  expect((await game(page)).moves).toHaveLength(n);
  await pop.getByRole('button', { name: 'Ukázat tah' }).click();
  await expect(pop.getByRole('button', { name: 'Zpět do hry' })).toHaveAttribute('aria-pressed', 'true');
  // šachovnice se přepne na prohlížení tahu: stavový řádek, šipky z rozboru a rozbor vedle šachovnice
  await expect(status(page)).toContainText(`Prohlížíš tah ${n}.`);
  await expect.poll(async () => (await arrows(page)).length).toBeGreaterThan(0);
  await expect(page.locator('.side > article.msg.warn')).toContainText('Dxe5+');
  // odpověď soupeře prohlížení neruší – zpět do hry vrací až tlačítko
  release();
  await waitForMoves(page, n + 1);
  await expect(status(page)).toContainText(`Prohlížíš tah ${n}.`);
  expect(await pieceAt(page, 'e5')).toContain('white queen');
  await pop.getByRole('button', { name: 'Zpět do hry' }).click();
  await expect(status(page)).not.toContainText('Prohlížíš tah');
  await expect(pop.getByRole('button', { name: 'Ukázat tah' })).toHaveAttribute('aria-pressed', 'false');
});

test('vyskakovací upozornění „Pozor, dívej se!“ má tlačítko „Co hrozí?“', async ({ page }) => {
  test.slow();
  await seed(page, { 'sachmat.settings': { ...QUIET, coachPopup: true, threatPrompt: true }, 'sachmat.game': saved(FORCED_MOVES, { startFen: FORCED_FEN }) });
  await open(page, 'hra');
  await boardReady(page);
  const pop = page.locator('.coach-pop');
  await expect(pop.locator('h3')).toContainText('Pozor, dívej se!', { timeout: 45_000 });
  await expect(pop).toHaveClass(/info/);
  await pop.getByRole('button', { name: 'Co hrozí?' }).click();
  await expect(pop.locator('h3')).toContainText('Co hrozí');
  await expect(pop).toHaveClass(/warn/);
  await expect(pop.getByRole('button', { name: 'Co hrozí?' })).toHaveCount(0);
  await expect(pop.locator('.count')).toHaveCount(0);
  await expect.poll(() => arrows(page)).toEqual([{ orig: 'g8', dest: 'f7', brush: 'red' }]);
  await pop.getByRole('button', { name: 'Rozumím' }).click();
  await expect(pop).toHaveCount(0);
  await expect(feed(page).locator('.msg')).toHaveCount(2);
});

test('„Zahrát si tuto pozici znovu“ z prohlížení tahu: nová partie s trenérem z dané pozice, výchozí nastavení se nemění', async ({ page }) => {
  test.slow();
  // výchozí pro nové partie: bílé, naostro s hodinami – partie z pozice na to nesmí sáhnout
  const defaults = { color: 'w', level: 2, opponentStyle: 'engine', gameMode: 'real', realClock: '5+3' };
  await seed(page, { 'sachmat.settings': { ...QUIET, ...defaults }, 'sachmat.game': saved(BLUNDER_MOVES) });
  await open(page, 'hra');
  await boardReady(page);
  await clickMove(page, 'h5', 'e5');
  await waitForMoves(page, BLUNDER_MOVES.length + 2);
  await page.locator('.moves .mv.blunder').click();
  await page.locator('.side > article.msg').getByRole('button', { name: 'Zahrát si tuto pozici znovu' }).click();
  // pozice po mém tahu: na tahu je černý → hraju za něj, soupeř (bílý) čeká
  await expect.poll(async () => (await game(page)).moves.length).toBe(0);
  const g = await game(page);
  expect(g.startFen).toContain(' b ');
  // vždy s trenérem (bez hodin), i když je v okně nové partie zvoleno „naostro“
  expect(g).toMatchObject({ myColor: 'b', mode: 'coach', result: null, moves: [] });
  expect(g.clock).toBeUndefined();
  expect(await flipped(page)).toBe(true);
  await expect(status(page)).toContainText('Jsi na tahu (černý).');
  await expect(page.locator('.clocks')).toHaveCount(0);
  await expect(page.locator('.toolbar button')).toHaveCount(6);
  await expect(feed(page).locator('.msg')).toHaveCount(1);
  await expect(feed(page).locator('.msg h3')).toHaveText('Partie s trenérem');
  // uložené výchozí nastavení zůstává, jak bylo…
  expect(await state.settings(page)).toMatchObject(defaults);
  // …a okno nové partie dál nabízí výchozí volby, ne barvu a režim partie z pozice
  await page.getByRole('button', { name: 'Nová partie' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await expect(dialog.locator('label.mode.sel')).toContainText('Naostro');
  // měřená partie barvu losuje; u tréninkové platí barva z nastavení
  await editOptions(page);
  await dialog.locator('label', { hasText: 'Tréninková' }).click();
  await expect(dialog.getByRole('radio', { name: 'Bílé' })).toBeChecked();
});

test('pozice odjinud (Editor): rozehranou partii nepřepíše bez potvrzení a hraje se s trenérem', async ({ page }) => {
  await seed(page, { 'sachmat.settings': { ...QUIET, gameMode: 'real' }, 'sachmat.game': saved(QUIET_MOVES, { mode: 'real' }) });
  await open(page, 'trenink/editor');
  await page.getByRole('button', { name: 'Zahrát s trenérem' }).click();
  await boardReady(page);
  // potvrzení (confirm) testy přijímají automaticky → nová partie z pozice editoru, vždy s trenérem
  // (šachovnici má i Editor, proto se čeká až na zápis nové partie, ne jen na desku)
  await expect.poll(async () => (await game(page)).mode).toBe('coach');
  const g = await game(page);
  expect(g.mode).toBe('coach');
  expect(g.moves.length).toBeLessThanOrEqual(1);
  expect(g.result).toBeNull();
  // výchozí režim v nastavení zůstává „naostro“
  expect((await state.settings(page)).gameMode).toBe('real');
  expect((await state.settings(page)).color).toBe('w');
  await expect(page.locator('.toolbar button')).toHaveCount(6);
  expect(await text(page, '.feed')).toContain('Partie s trenérem');
});

test('naostro: čas, kdy aplikace není vidět, se nepočítá – hodiny stojí a čas nad tahem se neprodlouží', async ({ page }) => {
  test.slow();
  await seed(page, {
    'sachmat.settings': QUIET,
    'sachmat.game': saved(['e2e4', 'e7e5'], { mode: 'real', clock: { me: 300_000, opp: 300_000, inc: 3000, label: '5 + 3' } }),
  });
  await open(page, 'hra');
  await boardReady(page);
  const started = Date.now();
  const myClock = async () => (await text(page, '.clocks')).match(/Ty (\d+:\d\d)/)![1];
  await expect.poll(myClock, { message: 'hodiny mají běžet' }).not.toBe('5:00');

  // aplikace jde do pozadí (jiná záložka, telefonát)
  const setHidden = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  await page.waitForTimeout(400);
  const frozen = await myClock();
  const HIDDEN_MS = 4000;
  await page.waitForTimeout(HIDDEN_MS);
  expect(await myClock(), 'na pozadí hodiny stojí').toBe(frozen);
  await setHidden(false);
  await expect.poll(myClock, { message: 'po návratu hodiny zase běží' }).not.toBe(frozen);

  await clickMove(page, 'g1', 'f3');
  const g = await waitForMoves(page, 4);
  const elapsed = Date.now() - started;
  // čas nad tahem i úbytek na hodinách jsou bez doby na pozadí (s rezervou na pomalý stroj)
  expect(g.times[2]).toBeGreaterThan(0);
  expect(g.times[2]).toBeLessThan(elapsed - HIDDEN_MS + 1500);
  expect(g.clock.me).toBeGreaterThan(300_000 + 3000 - (elapsed - HIDDEN_MS + 1500));
  expect(g.clock.me).toBeLessThan(300_000 + 3000);
  expect(g.clock.opp).toBeLessThan(300_000 + 3000);
  expect(g.clock.opp).toBeGreaterThanOrEqual(15_000 + 3000);
});

test('měřená partie nového hráče: opatrně slabší soupeř a nabídka stylu, který začíná níž', async ({ page }) => {
  // začátečník bez jediné partie a úlohy, styl „Jako člověk“ (jeho nejslabší soupeř je znatelně nad začátečníkem)
  await seed(page, { 'sachmat.settings': { ...QUIET, level: 0, opponentStyle: 'human' } });
  await open(page, 'hra?rezim=naostro');
  const dialog = page.getByRole('dialog', { name: 'Nová partie' });
  await editOptions(page);
  await expect(dialog).toContainText('Navrhuju Úroveň 1');
  const tip = dialog.getByTestId('easier-style');
  await expect(tip).toContainText('je na tebe zatím silný');
  await tip.getByRole('button', { name: /Zkus styl „Maia“/ }).click();
  await expect(dialog.locator('input[type=radio][value=maia]')).toBeChecked();
  // Maia začíná nejníž – rada zmizí
  await expect(tip).toHaveCount(0);
});
