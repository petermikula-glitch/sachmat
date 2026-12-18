// Rozbor celé partie trenérem (po skončení – i pro online partie).
import { Chess } from 'chess.js';
import { engine, type Analysis } from './engine';
import { reviewMove, type MoveReview } from './coach';
import { parseUci } from './chessutil';

export async function reviewGame(
  startFen: string,
  moves: string[],
  color: 'w' | 'b',
  onProgress: (done: number, total: number) => void,
): Promise<(MoveReview | null)[]> {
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
  let done = 0;
  for (const i of list) {
    const pos = new Chess(fens[i]);
    analyses.set(
      i,
      pos.isGameOver()
        ? { fen: fens[i], bestmove: null, lines: [] }
        : await engine.analyse(fens[i], { depth: 12, movetime: 900 }),
    );
    onProgress(++done, list.length);
  }
  return moves.map((u, i) =>
    fens[i].split(' ')[1] === color ? reviewMove(i + 1, fens[i], u, analyses.get(i)!, analyses.get(i + 1)!) : null,
  );
}
