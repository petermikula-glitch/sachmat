// Tah soupeře v partii s počítačem podle zvoleného stylu:
//  - „počítač“: Stockfish s omezenou silou,
//  - „jako člověk“: zahájení podle partií lidí té síly, pak lidský výběr z kandidátů enginu,
//  - Maia (zkušební neuronová síť, lib/maia.ts); když hrát nemůže, zahraje tah „lidský“ soupeř.
import { engine, LEVELS } from './engine';
import { bookBand, bookMove, chooseHumanMove, loadBook } from './human';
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
 * Tah soupeře v pozici `fenNow`.
 *  - current: aktuální partie – čte se i po čekání (kniha zahájení, síť), tedy vždy to, co právě platí
 *  - onMaiaDown: Maia tento tah hrát nemůže (stahuje se, chyba); dostane vysvětlení pro hráče
 */
export async function opponentMove(
  current: () => Pick<SavedGame, 'style' | 'level' | 'startFen' | 'moves'>,
  fenNow: string,
  onMaiaDown: (note: string) => void,
): Promise<{ bestmove: string | null }> {
  if (current().style === 'maia') {
    // když Maia hrát nemůže (stahuje se, chyba), zahraje tento tah „lidský“ soupeř níže
    const m = await maia()
      .then((x) => x.maiaGameMove(current().startFen, [...current().moves], LEVELS[current().level].rating))
      .catch(() => ({ uci: null, note: 'Maia teď není k dispozici – hraje běžný „lidský“ soupeř.' }));
    if (m.uci) return { bestmove: m.uci };
    onMaiaDown(m.note);
  } else if (current().style !== 'human') return engine.play(fenNow, LEVELS[current().level].strength);
  const rating = LEVELS[current().level].rating;
  // 1) zahájení podle partií lidí té síly (Lichess)
  if (current().moves.length < 16) {
    const book = await loadBook(bookBand(rating));
    const m = book ? bookMove(book, current().startFen, current().moves) : null;
    if (m) return { bestmove: m };
  }
  // 2) výběr z kandidátů enginu jako člověk
  const a = await engine.analyse(fenNow, { depth: rating >= 2000 ? 14 : 10, movetime: 700, multipv: 6 });
  const last = current().moves.at(-1);
  const turn = fenNow.split(' ')[1] as 'w' | 'b';
  return { bestmove: chooseHumanMove(fenNow, a.lines, turn, rating, last?.slice(2, 4)) ?? a.bestmove };
}
