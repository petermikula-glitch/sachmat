// Archiv dohraných partií (posledních 30): zápis, výsledek a rozbor tahů, aby se k partii dalo vrátit.
import { kv } from './kv';
import { Chess } from 'chess.js';
import { persist, today } from './store.svelte';
import { cz, parseUci } from './chessutil';
import type { MoveReview } from './coach';

/** rozbor tahu bez pozic (ty se při otevření dopočítají ze zápisu – šetří místo) */
export type StoredReview = Omit<MoveReview, 'fenBefore' | 'fenAfter'>;

export interface ArchivedGame {
  id: string;
  date: string;
  /** čas uložení (ms) – řazení a slučování mezi zařízeními */
  at: number;
  /** 'vlastni' = partie hraná jinde, kterou hráč zadal sám (zápis nebo tahy na šachovnici) */
  source: 'hra' | 'online' | 'vlastni';
  mode?: 'coach' | 'real';
  startFen: string;
  moves: string[];
  myColor: 'w' | 'b';
  /** text výsledku, jak ho hráč viděl („Vyhrál jsi matem!“) */
  result: string;
  outcome: 'win' | 'loss' | 'draw';
  opponent: string;
  opening?: string;
  accuracy: number | null;
  blunders: number;
  mistakes: number;
  reviews: (StoredReview | null)[];
  /** šance bílého (0–100) po každém tahu – graf partie */
  evals?: (number | null)[];
  /** čas nad vlastními tahy (ms, podle půltahu; soupeřovy tahy null) */
  times?: (number | null)[];
}

export const MAX_ARCHIVE = 30;

function load(): ArchivedGame[] {
  try {
    const v = JSON.parse(kv.getItem('sachmat.archive') ?? '[]');
    return Array.isArray(v) ? v.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.moves)) : [];
  } catch {
    return [];
  }
}

export const archive = $state<ArchivedGame[]>(load());

/** Stejná partie (stejný začátek a tahy) má stejné id – neuloží se dvakrát. */
export function gameId(startFen: string, moves: string[]): string {
  let h = 5381;
  const s = `${startFen}|${moves.join(' ')}`;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `g${h.toString(36)}${moves.length}`;
}

export interface ArchiveInput {
  id?: string;
  source: 'hra' | 'online' | 'vlastni';
  /** den partie (výchozí dnes) – u partie zadané dodatečně */
  date?: string;
  mode?: 'coach' | 'real';
  startFen: string;
  moves: string[];
  myColor: 'w' | 'b';
  result: string;
  outcome: 'win' | 'loss' | 'draw';
  opponent: string;
  opening?: string;
  reviews: (MoveReview | null)[];
  evals?: (number | null)[];
  times?: (number | null)[];
}

/** Uloží dohranou partii (aspoň 10 půltahů). Existující záznam téže partie aktualizuje (např. doplněný rozbor). */
export function archiveGame(g: ArchiveInput) {
  if (g.moves.length < 10) return;
  const id = g.id ?? gameId(g.startFen, g.moves);
  const mine = g.reviews.filter((r): r is MoveReview => !!r);
  const entry: ArchivedGame = {
    id,
    date: g.date ?? today(),
    at: Date.now(),
    source: g.source,
    mode: g.mode,
    startFen: g.startFen,
    moves: [...g.moves],
    myColor: g.myColor,
    result: g.result,
    outcome: g.outcome,
    opponent: g.opponent,
    opening: g.opening,
    accuracy: mine.length ? Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length) : null,
    blunders: mine.filter((r) => r.cls === 'blunder').length,
    mistakes: mine.filter((r) => r.cls === 'mistake').length,
    reviews: g.reviews.map((r) => {
      if (!r) return null;
      const { fenBefore: _a, fenAfter: _b, ...rest } = r;
      return rest;
    }),
    evals: g.evals,
    times: g.times,
  };
  const i = archive.findIndex((x) => x.id === id);
  if (i >= 0) {
    // datum a pořadí původního uložení zůstává (hráčem zadané datum platí)
    if (!g.date) entry.date = archive[i].date;
    entry.at = archive[i].at;
    archive[i] = entry;
  } else archive.unshift(entry);
  if (archive.length > MAX_ARCHIVE) archive.splice(MAX_ARCHIVE);
  persist('sachmat.archive', archive);
}

export function removeArchived(id: string) {
  const i = archive.findIndex((x) => x.id === id);
  if (i < 0) return;
  archive.splice(i, 1);
  persist('sachmat.archive', archive);
}

/** Dopočítá ze zápisu pozice, české zápisy tahů a úplné rozbory (s pozicemi před a po tahu). */
export function hydrate(g: ArchivedGame): {
  fens: string[];
  sans: string[];
  lasts: ([string, string] | null)[];
  reviews: (MoveReview | null)[];
} {
  const c = new Chess(g.startFen);
  const fens = [c.fen()];
  const sans: string[] = [];
  const lasts: ([string, string] | null)[] = [null];
  for (const u of g.moves) {
    try {
      const m = c.move(parseUci(u));
      sans.push(cz(m.san));
      lasts.push([m.from, m.to]);
      fens.push(c.fen());
    } catch {
      break;
    }
  }
  const reviews = g.reviews.slice(0, sans.length).map((r, i) => (r ? ({ ...r, fenBefore: fens[i], fenAfter: fens[i + 1] } as MoveReview) : null));
  return { fens, sans, lasts, reviews };
}
