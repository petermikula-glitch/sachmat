// Archiv dohraných partií (posledních 200): zápis, výsledek a rozbor tahů, aby se k partii dalo vrátit.
// Celý archiv je jen v zařízení (`sachmat.archiveAll`); mezi zařízeními se synchronizuje jeho nejnovější část,
// která se vejde do limitu jedné položky (`sachmat.archive`) – proč a jak, je popsané v archivesync.ts.
import { kv, hasBigStore, reportStorageProblem } from './kv';
import { Chess } from 'chess.js';
import { persist, today } from './store.svelte';
import { cz, parseUci } from './chessutil';
import type { MoveReview } from './coach';
import { ARCHIVE_MAX, ARCHIVE_MAX_SMALL, gameJsons, syncedJsons, toJsonArray, resolveArchive, markRemovedGame, type RemovedGames } from './archivesync';

/** rozbor tahu bez pozic (ty se při otevření dopočítají ze zápisu – šetří místo) */
export type StoredReview = Omit<MoveReview, 'fenBefore' | 'fenAfter'>;

export interface ArchivedGame {
  id: string;
  date: string;
  /** čas uložení (ms) – řazení a slučování mezi zařízeními */
  at: number;
  /** 'vlastni' = partie hraná jinde, kterou hráč zadal sám (zápis nebo tahy na šachovnici); 'import' = z Lichess / Chess.com */
  source: ArchiveSource;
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
  /** import: odkud partie je („Lichess“, „Chess.com“), odkaz na originál a rating soupeře */
  site?: string;
  url?: string;
  oppRating?: number;
  /** import: čas, kdy se partie hrála (ms) – pořadí partií z jednoho dne */
  playedAt?: number;
}

export type ArchiveSource = 'hra' | 'online' | 'vlastni' | 'import';

/** Kolik partií si zařízení pamatuje. Dřív 30 kvůli místu v localStorage; archiv je teď v IndexedDB. */
export const MAX_ARCHIVE = ARCHIVE_MAX;

const KEY = 'sachmat.archive';
const KEY_ALL = 'sachmat.archiveAll';
const KEY_REMOVED = 'sachmat.archiveRemoved';

/**
 * Partie v seznamu nejsou „hluboce reaktivní“: mění se jen celé (nový záznam nahradí starý), ne po položkách.
 * Záznam s vlastním prototypem Svelte neobaluje – u 200 partií s rozbory (miliony znaků) by obalení každé
 * položky stálo při každém uložení stovky milisekund a desítky MB paměti.
 */
class Stored {
  constructor(g: ArchivedGame) {
    Object.assign(this, g);
  }
}
const stored = (g: ArchivedGame): ArchivedGame => (g instanceof Stored ? g : (new Stored(g) as unknown as ArchivedGame));

function read(key: string): ArchivedGame[] | null {
  try {
    const raw = kv.getItem(key);
    if (raw === null) return null;
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.moves)) : [];
  } catch {
    return [];
  }
}

function readRemoved(): RemovedGames {
  try {
    const v = JSON.parse(kv.getItem(KEY_REMOVED) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** partie odstraněné z archivu (id → čas), aby se při synchronizaci nevracely z jiného zařízení */
let removed = readRemoved();
/** bez IndexedDB je celý archiv v localStorage: jen tolik partií jako dřív (nebo kolik jich přinesla synchronizace) */
let cap = MAX_ARCHIVE;

function write(key: string, json: string) {
  try {
    kv.setItem(key, json);
  } catch (e) {
    console.error('Uložení se nepovedlo', key, e);
    reportStorageProblem('full');
  }
}

/** Uloží celý archiv (jen v zařízení) a jeho synchronizovanou část. */
function save(list: ArchivedGame[], all = true, synced = true): number {
  const jsons = gameJsons(list);
  const head = syncedJsons(list, undefined, jsons);
  if (all && hasBigStore()) write(KEY_ALL, toJsonArray(jsons));
  if (synced) write(KEY, toJsonArray(head));
  return head.length;
}

function load(): { games: ArchivedGame[]; synced: number } {
  const big = hasBigStore();
  const main = read(KEY) ?? [];
  if (!big) cap = Math.max(ARCHIVE_MAX_SMALL, main.length);
  const r = resolveArchive(big ? read(KEY_ALL) : null, main, removed, cap);
  // synchronizace mohla přinést nové partie, nebo naopak kratší seznam – místní kopie i odesílaná část se dorovnají
  if (r.writeAll || r.writeSynced) save(r.games, r.writeAll, r.writeSynced);
  return { games: r.games.map(stored), synced: r.synced };
}

const initial = load();
export const archive = $state<ArchivedGame[]>(initial.games);
/** kolik nejnovějších partií se synchronizuje mezi zařízeními (zbytek archivu zůstává jen tady) */
export const archiveSync = $state({ count: initial.synced });

function saveArchive() {
  archiveSync.count = save(archive);
}

/** Stejná partie (stejný začátek a tahy) má stejné id – neuloží se dvakrát. */
export function gameId(startFen: string, moves: string[]): string {
  let h = 5381;
  const s = `${startFen}|${moves.join(' ')}`;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `g${h.toString(36)}${moves.length}`;
}

export interface ArchiveInput {
  id?: string;
  source: ArchiveSource;
  site?: string;
  url?: string;
  oppRating?: number;
  playedAt?: number;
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
  const entry = stored({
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
    site: g.site,
    url: g.url,
    oppRating: g.oppRating,
    playedAt: g.playedAt,
  });
  const i = archive.findIndex((x) => x.id === id);
  if (i >= 0) {
    // datum a pořadí původního uložení zůstává (hráčem zadané datum platí)
    if (!g.date) entry.date = archive[i].date;
    entry.at = archive[i].at;
    archive[i] = entry;
  } else archive.unshift(entry);
  if (archive.length > cap) archive.splice(cap);
  saveArchive();
}

export function removeArchived(id: string) {
  const i = archive.findIndex((x) => x.id === id);
  if (i < 0) return;
  archive.splice(i, 1);
  removed = markRemovedGame(removed, id, Date.now());
  persist(KEY_REMOVED, removed);
  saveArchive();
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
