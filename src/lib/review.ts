// Rozbor celé partie trenérem (po skončení – i pro online partie).
import { Chess } from 'chess.js';
import { engine, type Analysis } from './engine';
import { reviewMove, type MoveReview } from './coach';
import { parseUci, winPct } from './chessutil';

export async function reviewGame(
  startFen: string,
  moves: string[],
  color: 'w' | 'b',
  onProgress: (done: number, total: number) => void,
): Promise<(MoveReview | null)[]> {
  return (await reviewGameFull(startFen, moves, color, onProgress)).reviews;
}

/**
 * Kolik vlastních tahů je už rozebraných, když jsou hotové pozice až po `lastPos` (index pozice = počet tahů před ní).
 * Vlastní tah `i` (index v zápisu) je hotový, jakmile je rozebraná pozice před ním i po něm (`i + 1`).
 */
export function ownMovesReviewed(own: number[], lastPos: number): number {
  return own.filter((i) => i + 1 <= lastPos).length;
}

/**
 * Rozbor partie: hodnocení mých tahů a navíc šance bílého (0–100) v každé rozebrané
 * pozici – pro graf partie (null tam, kde se nepočítalo).
 */
export async function reviewGameFull(
  startFen: string,
  moves: string[],
  color: 'w' | 'b',
  onProgress: (done: number, total: number) => void,
  signal?: { cancelled: boolean },
): Promise<{ reviews: (MoveReview | null)[]; evals: (number | null)[] }> {
  const c = new Chess(startFen);
  const fens = [c.fen()];
  for (const u of moves) {
    c.move(parseUci(u));
    fens.push(c.fen());
  }
  // stačí rozebrat pozice před a po mých tazích
  const needed = new Set<number>();
  moves.forEach((_, i) => {
    if (fens[i].split(' ')[1] === color) {
      needed.add(i);
      needed.add(i + 1);
    }
  });
  const list = [...needed].sort((a, b) => a - b);
  const analyses = new Map<number, Analysis>();
  // průběh se hlásí ve vlastních tazích (ne v rozebraných pozicích – těch je zhruba dvakrát víc)
  const own = moves.map((_, i) => i).filter((i) => fens[i].split(' ')[1] === color);
  for (const i of list) {
    if (signal?.cancelled) throw new Error('zrušeno');
    const pos = new Chess(fens[i]);
    analyses.set(
      i,
      pos.isGameOver()
        ? { fen: fens[i], bestmove: null, lines: [] }
        : await engine.analyse(fens[i], { depth: 12, movetime: 900, multipv: 2 }),
    );
    onProgress(ownMovesReviewed(own, i), own.length);
  }
  const reviews = moves.map((u, i) =>
    fens[i].split(' ')[1] === color
      ? reviewMove(i + 1, fens[i], u, analyses.get(i)!, analyses.get(i + 1)!, i > 0 ? { fen: fens[i - 1], uci: moves[i - 1] } : null)
      : null,
  );
  const evals = fens.map((f, i) => {
    const pos = new Chess(f);
    if (pos.isCheckmate()) return pos.turn() === 'w' ? 0 : 100;
    if (pos.isGameOver()) return 50;
    const sc = analyses.get(i)?.lines[0]?.score;
    return sc ? winPct(sc, 'w') : null;
  });
  return { reviews, evals };
}
