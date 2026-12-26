// Tah soupeře v partii s počítačem podle zvoleného stylu:
//  - „počítač“: Stockfish s omezenou silou,
//  - „jako člověk“: zahájení podle partií lidí té síly, pak lidský výběr z kandidátů enginu,
//  - Maia (zkušební neuronová síť, lib/maia.ts); když hrát nemůže, zahraje tah „lidský“ soupeř.
import { engine, LEVELS } from './engine';
import { bookBand, bookMove, chooseHumanMove, humanDepth, loadBook } from './human';
import type { SavedGame } from './game';

// Maia se načte, až když je potřeba (model i kód jsou velké).
const maia = () => import('./maia');

/** Rozehraná partie proti Maie: model se načítá (z mezipaměti) hned, ne až při prvním tahu soupeře. */
export function preloadMaia() {
  void maia()
    .then((m) => m.loadMaia())
    .catch(() => {});
}

/**
 * Rozbor, ze kterého soupeř „jako člověk“ vybírá tah. O síle rozhoduje strop hloubky; čas je jen pojistka pro
 * pomalá zařízení (dřív 700 ms: úrovně 7–8 na hloubku 14 se šesti variantami nestačily a jejich síla závisela
 * na zařízení – při měření 27–30 % useknutých rozborů, `docs/kalibrace/`). Mimo partii naostro se před
 * rozborem maže paměť motoru, jinak by soupeř četl trenérův hlubší rozbor téže pozice.
 */
export function humanSearch(rating: number, mode?: SavedGame['mode']): { depth: number; movetime: number; multipv: number; clearHash?: boolean } {
  const depth = humanDepth(rating);
  return { depth, movetime: depth >= 16 ? 4500 : depth >= 14 ? 2500 : 1500, multipv: 6, ...(mode === 'real' ? {} : { clearHash: true }) };
}

/**
 * Tah soupeře v pozici `fenNow`.
 *  - game: partie, pro kterou se tah hledá – přečte se hned při zavolání. Než doběhne čekání (kniha zahájení,
 *    síť, engine), může už hráč hrát jinou partii; tah se proto vybírá z toho, co platilo na začátku, a volající
 *    výsledek zahodí, když se partie mezitím změnila.
 *  - onMaiaDown: Maia tento tah hrát nemůže (stahuje se, chyba); dostane vysvětlení pro hráče
 */
export async function opponentMove(
  game: Pick<SavedGame, 'style' | 'level' | 'startFen' | 'moves'> & Pick<Partial<SavedGame>, 'mode'>,
  fenNow: string,
  onMaiaDown: (note: string) => void,
): Promise<{ bestmove: string | null }> {
  const { style, level, startFen } = game;
  const moves = [...game.moves];
  if (style === 'maia') {
    // když Maia hrát nemůže (stahuje se, chyba), zahraje tento tah „lidský“ soupeř níže
    const m = await maia()
      .then((x) => x.maiaGameMove(startFen, moves, LEVELS[level].rating))
      .catch(() => ({ uci: null, note: 'Maia teď není k dispozici – hraje běžný „lidský“ soupeř.' }));
    if (m.uci) return { bestmove: m.uci };
    onMaiaDown(m.note);
  } else if (style !== 'human') return engine.play(fenNow, LEVELS[level].strength);
  const rating = LEVELS[level].rating;
  // 1) zahájení podle partií lidí té síly (Lichess)
  if (moves.length < 16) {
    const book = await loadBook(bookBand(rating));
    const m = book ? bookMove(book, startFen, moves) : null;
    if (m) return { bestmove: m };
  }
  // 2) výběr z kandidátů enginu jako člověk
  const a = await engine.analyse(fenNow, humanSearch(rating, game.mode));
  const last = moves.at(-1);
  const turn = fenNow.split(' ')[1] as 'w' | 'b';
  return { bestmove: chooseHumanMove(fenNow, a.lines, turn, rating, last?.slice(2, 4)) ?? a.bestmove };
}
