// První vedená partie (0.63): tři zásady zahájení jako živý seznam – odškrtávají se podle toho, co hráč
// opravdu zahrál. Čistá logika nad tahy partie.
import { Chess } from 'chess.js';

export interface OpeningChecks {
  /** pěšec ve středu: vlastní pěšec na d4/e4 (bílý) nebo d5/e5 (černý) */
  centre: boolean;
  /** kolik lehkých figur (jezdců a střelců) už opustilo výchozí pole – cíl jsou aspoň tři */
  developed: number;
  /** rošáda zahraná */
  castled: boolean;
  /** vše splněno */
  done: boolean;
  /** stejnou figurou se v zahájení táhlo dvakrát (kromě pěšců) – jemné upozornění */
  movedTwice: boolean;
}

export const DEVELOP_GOAL = 3;
/** po kolika vlastních tazích seznam zmizí, i když není splněný (zahájení skončilo) */
export const FIRST_GAME_MOVES = 12;

/** Stav tří zásad pro hráče `color` po tazích `moves` (UCI) z výchozí pozice `startFen`. */
export function openingChecks(startFen: string, moves: string[], color: 'w' | 'b'): OpeningChecks {
  const c = new Chess(startFen);
  let castled = false;
  let centre = false;
  const moved = new Map<string, number>(); // pole, na kterém figura teď stojí → kolikrát táhla
  let movedTwice = false;
  for (const u of moves) {
    let m;
    try {
      m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    } catch {
      break;
    }
    if (m.color !== color) continue;
    if (m.flags.includes('k') || m.flags.includes('q')) castled = true;
    if (m.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(m.to) && (color === 'w' ? m.to[1] === '4' : m.to[1] === '5')) centre = true;
    if (m.piece !== 'p' && m.piece !== 'k') {
      const n = (moved.get(m.from) ?? 0) + 1;
      moved.delete(m.from);
      moved.set(m.to, n);
      if (n >= 2 && !m.captured) movedTwice = true;
    }
  }
  const home = color === 'w' ? ['b1', 'g1', 'c1', 'f1'] : ['b8', 'g8', 'c8', 'f8'];
  const developed = home.filter((sq) => {
    const p = c.get(sq as never);
    return !(p && p.color === color && (p.type === 'n' || p.type === 'b'));
  }).length;
  // pěšec ve středu se počítá, i když ho soupeř mezitím vyměnil – zásada byla dodržena
  const dev = Math.min(4, developed);
  return { centre, developed: dev, castled, done: centre && dev >= DEVELOP_GOAL && castled, movedTwice };
}
