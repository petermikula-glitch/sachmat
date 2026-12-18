// Export partie do PGN a odkaz do analýzy na Lichess.
import { Chess } from 'chess.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface PgnGame {
  startFen: string;
  moves: string[];
  white: string;
  black: string;
  /** '1-0' | '0-1' | '1/2-1/2' | '*' */
  result?: string | null;
  event?: string;
  date?: Date;
}

function replay(g: PgnGame): Chess {
  const c = new Chess(g.startFen);
  for (const u of g.moves) {
    try {
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    } catch {
      break;
    }
  }
  return c;
}

/** Standardní PGN (anglická notace, aby ho přečetl každý šachový program). */
export function toPgn(g: PgnGame): string {
  const c = replay(g);
  const d = g.date ?? new Date();
  const res = g.result && ['1-0', '0-1', '1/2-1/2'].includes(g.result) ? g.result : '*';
  c.setHeader('Event', g.event ?? 'Šachmat – můj trenér');
  c.setHeader('Site', 'https://sachmat-trener.netlify.app');
  c.setHeader('Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`);
  c.setHeader('White', g.white);
  c.setHeader('Black', g.black);
  c.setHeader('Result', res);
  if (g.startFen !== START) {
    c.setHeader('SetUp', '1');
    c.setHeader('FEN', g.startFen);
  }
  let pgn = c.pgn();
  if (!pgn.trim().endsWith(res)) pgn = `${pgn.trim()} ${res}`;
  return pgn + '\n';
}

/** Odkaz do analýzy na Lichess (tahy v adrese, nic se nenahrává). */
export function lichessAnalysisUrl(g: PgnGame): string {
  if (g.startFen !== START || !g.moves.length) {
    const fen = replay(g).fen();
    return `https://lichess.org/analysis/standard/${fen.replace(/ /g, '_')}`;
  }
  const c = new Chess(g.startFen);
  const sans: string[] = [];
  for (const u of g.moves) {
    try {
      sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san);
    } catch {
      break;
    }
  }
  return `https://lichess.org/analysis/pgn/${sans.map(encodeURIComponent).join('_')}`;
}

/** Výsledek z textu aplikace („1-0“, „Vyhrál jsi (mat)“ …) převede na PGN značku. */
export function pgnResult(raw: string | null | undefined, myColor: 'w' | 'b'): string {
  if (!raw) return '*';
  if (/^(1-0|0-1|1\/2-1\/2)/.test(raw)) return raw.match(/^(1-0|0-1|1\/2-1\/2)/)![1];
  if (/remíz|pat/i.test(raw)) return '1/2-1/2';
  if (/vyhrál jsi|výhra|vyhrál\(a\) jsi/i.test(raw)) return myColor === 'w' ? '1-0' : '0-1';
  if (/prohrál|prohra|vzdal jsi|vzdal ses/i.test(raw)) return myColor === 'w' ? '0-1' : '1-0';
  return '*';
}
