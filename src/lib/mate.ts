// Mat na šachovnici: kdo dostal mat, kde stojí jeho král a jestli se pozice změnila jedním tahem.
import { Chess } from 'chess.js';

export interface MateInfo {
  /** strana, která dostala mat */
  loser: 'w' | 'b';
  /** pole matovaného krále, např. „e8“ */
  king: string;
}

/** Je v pozici mat? Vrací poraženou stranu a pole jejího krále, jinak null (i pro neplatný FEN). */
export function mateInfo(fen: string): MateInfo | null {
  let c: Chess;
  try {
    c = new Chess(fen);
  } catch {
    return null;
  }
  if (!c.isCheckmate()) return null;
  const loser = c.turn();
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === loser) return { loser, king: p.square };
  return null;
}

/** rozepíše rozmístění figur z FEN na 64 znaků (prázdné pole = „.“) */
function cells(fen: string): string {
  return fen
    .split(' ')[0]
    .replace(/\d/g, (d) => '.'.repeat(Number(d)))
    .replace(/\//g, '');
}

/** Kolik polí se mezi dvěma pozicemi liší. Jeden tah změní 2 pole, braní mimochodem 3, rošáda 4. */
export function squaresChanged(a: string, b: string): number {
  const x = cells(a);
  const y = cells(b);
  if (x.length !== 64 || y.length !== 64) return 64;
  let n = 0;
  for (let i = 0; i < 64; i++) if (x[i] !== y[i]) n++;
  return n;
}

/** Vznikla pozice `fen` jedním tahem z pozice `before`? (Načtení rozehrané nebo dohrané partie tak nevypadá.) */
export function oneMoveApart(before: string, fen: string): boolean {
  const n = squaresChanged(before, fen);
  return n >= 2 && n <= 4;
}

/** Sloupec a řada pole na obrazovce (0 = vlevo / nahoře) podle natočení šachovnice. */
export function squareXY(square: string, orientation: 'white' | 'black'): { x: number; y: number } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return orientation === 'white' ? { x: file, y: 7 - rank } : { x: 7 - file, y: rank };
}
