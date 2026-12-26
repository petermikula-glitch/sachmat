// „Lidský“ soupeř: místo nepřirozené hry Stockfishe s omezenou silou hraje tahy,
// jaké volí lidé dané síly.
//  1) Zahájení: statistika z otevřené databáze partií Lichess (public/data/book/<pásmo>.json,
//     vytvořeno skriptem scripts/build-human-book.py) – tah se vybírá podle četnosti.
//  2) Dál: engine spočítá několik kandidátů a soupeř si mezi nimi vybírá tak, jak by to
//     udělal člověk – slabší hráč častěji zvolí horší tah, rád bere zpět a dává šachy.
import { Chess, DEFAULT_POSITION } from 'chess.js';
import type { Color } from 'chess.js';
import type { Line } from './engine';
import { parseUci, winPct } from './chessutil';

export type Book = Record<string, [string, number][]>;

export const BANDS = [900, 1200, 1500, 1800] as const;

/** Ratingové pásmo knihy pro sílu soupeře. */
export function bookBand(rating: number): (typeof BANDS)[number] {
  let best: (typeof BANDS)[number] = BANDS[0];
  for (const b of BANDS) if (Math.abs(b - rating) < Math.abs(best - rating)) best = b;
  return best;
}

const books = new Map<number, Promise<Book | null>>();

export function loadBook(band: number): Promise<Book | null> {
  if (!books.has(band))
    books.set(
      band,
      fetch(`/data/book/${band}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<Book>) : null))
        .catch(() => {
          books.delete(band);
          return null;
        }),
    );
  return books.get(band)!;
}

/** Tah z knihy (UCI), nebo null, když pozice v knize není (nebo partie nezačala ze základního postavení). */
export function bookMove(book: Book, startFen: string, moves: string[], rnd = Math.random): string | null {
  if (startFen.split(' ').slice(0, 4).join(' ') !== DEFAULT_POSITION.split(' ').slice(0, 4).join(' ')) return null;
  const c = new Chess();
  const san: string[] = [];
  try {
    for (const u of moves) san.push(c.move(parseUci(u)).san);
  } catch {
    return null;
  }
  const options = book[san.join(' ')];
  if (!options?.length) return null;
  const total = options.reduce((a, [, n]) => a + n, 0);
  let x = rnd() * total;
  for (const [s, n] of options) {
    x -= n;
    if (x <= 0) {
      try {
        const m = c.move(s);
        return m.from + m.to + (m.promotion ?? '');
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** „Teplota“ výběru: o kolik procent šance na výhru je člověk ochoten se splést. */
export function temperature(rating: number): number {
  // 600 → 12, 1200 → 6, 1800 → 2,5, 2500 → 1,3, 2700 → 1, 3000 → 0,7 (do 0.97 byl spodní strop 1; úrovní 1–8 se změna netýká)
  return Math.max(0.5, Math.min(12, 12 * Math.exp(-(rating - 600) / 850)));
}

/** Do jaké hloubky se počítá rozbor, ze kterého „lidský“ soupeř vybírá (o jeho síle rozhoduje hlavně tohle). */
export function humanDepth(rating: number): number {
  return rating >= 2900 ? 18 : rating >= 2600 ? 16 : rating >= 2000 ? 14 : 10;
}

/**
 * Vybere tah z kandidátů enginu (multipv) jako člověk dané síly.
 * @param lines kandidáti (lines[0] je nejlepší)
 * @param color kdo je na tahu
 * @param lastTo pole, kam táhl soupeř (lidé rádi berou zpět)
 */
export function chooseHumanMove(
  fen: string,
  lines: Line[],
  color: Color,
  rating: number,
  lastTo?: string,
  rnd = Math.random,
): string | null {
  const cands = lines.filter((l) => l?.pv?.length);
  if (!cands.length) return null;
  const best = winPct(cands[0].score, color);
  const T = temperature(rating);
  const chess = new Chess(fen);
  const weights = cands.map((l) => {
    const loss = Math.max(0, best - winPct(l.score, color));
    // vynucený mat nikdo nepustí – ani slabší hráč, když ho vidí na jeden tah
    if (cands[0].score.mate !== undefined && l === cands[0] && Math.abs(cands[0].score.mate) <= 1) return 1e6;
    let w = Math.exp(-loss / T);
    const m = parseUci(l.pv[0]);
    const piece = chess.get(m.from);
    const target = chess.get(m.to);
    if (target) w *= 1.25; // braní je „přirozené“
    if (lastTo && m.to === lastTo) w *= 1.4; // braní zpět
    if (piece?.type === 'k' && !target) w *= 0.8; // tahy králem lidé hrají neradi
    return w;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let x = rnd() * sum;
  for (let i = 0; i < cands.length; i++) {
    x -= weights[i];
    if (x <= 0) return cands[i].pv[0];
  }
  return cands[0].pv[0];
}
