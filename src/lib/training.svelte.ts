// Tréninková data uložená v zařízení: moje chyby (opakování), historie partií,
// úspěšnost témat úloh, výsledky cvičení Strážce a koncovek.
import type { MoveReview } from './coach';
import { persist, today } from './store.svelte';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// ---------- Moje chyby ----------

export type MistakeSource = 'hra' | 'online' | 'import';

export interface Mistake {
  id: string;
  fen: string;
  played: string;
  playedSan: string;
  best: string;
  bestSan: string;
  bestLine: string[];
  cls: 'mistake' | 'blunder';
  title: string;
  lines: string[];
  source: MistakeSource;
  /** popis původu, např. „proti Petrovi“ */
  from?: string;
  added: string;
  /** krabička Leitnerova systému 0–5 */
  box: number;
  due: string;
  ok: number;
  fail: number;
}

/** za kolik dní se úloha vrátí podle krabičky */
export const INTERVALS = [1, 3, 7, 14, 30, 60];
const MAX_MISTAKES = 400;

export const mistakes = $state<Mistake[]>(load('sachmat.mistakes', []));

function saveMistakes() {
  persist('sachmat.mistakes', mistakes);
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Uloží chybu z rozboru tahu jako budoucí úlohu. Vrátí true, když je nová. */
export function addMistake(r: MoveReview, source: MistakeSource, from?: string): boolean {
  if ((r.cls !== 'mistake' && r.cls !== 'blunder') || !r.bestUci || !r.bestSan) return false;
  // pozice bez ohledu na čísla tahů
  const key = r.fenBefore.split(' ').slice(0, 4).join(' ');
  if (mistakes.some((m) => m.fen.split(' ').slice(0, 4).join(' ') === key)) return false;
  mistakes.unshift({
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    fen: r.fenBefore,
    played: r.uci,
    playedSan: r.san,
    best: r.bestUci,
    bestSan: r.bestSan,
    bestLine: r.bestLine.slice(0, 6),
    cls: r.cls,
    title: r.title,
    lines: r.lines,
    source,
    from,
    added: today(),
    box: 0,
    // první opakování až zítra – dnes by si ji ještě pamatoval
    due: addDays(today(), 1),
    ok: 0,
    fail: 0,
  });
  if (mistakes.length > MAX_MISTAKES) mistakes.splice(MAX_MISTAKES);
  saveMistakes();
  return true;
}

export function addMistakes(reviews: (MoveReview | null)[], source: MistakeSource, from?: string): number {
  let n = 0;
  for (const r of reviews) if (r && addMistake(r, source, from)) n++;
  return n;
}

export function dueMistakes(): Mistake[] {
  const t = today();
  return mistakes.filter((m) => m.due <= t);
}

export function gradeMistake(id: string, success: boolean) {
  const m = mistakes.find((x) => x.id === id);
  if (!m) return;
  if (success) {
    m.ok++;
    m.box = Math.min(m.box + 1, INTERVALS.length - 1);
  } else {
    m.fail++;
    m.box = 0;
  }
  m.due = addDays(today(), INTERVALS[m.box]);
  saveMistakes();
}

export function removeMistake(id: string) {
  const i = mistakes.findIndex((x) => x.id === id);
  if (i >= 0) mistakes.splice(i, 1);
  saveMistakes();
}

// ---------- Historie partií ----------

export interface GameRecord {
  date: string;
  source: 'hra' | 'online' | 'import';
  accuracy: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  moves: number;
  outcome?: 'win' | 'loss' | 'draw';
  label?: string;
  /** aby se stejná partie nezapočítala dvakrát */
  key?: string;
}

export const history = $state<GameRecord[]>(load('sachmat.history', []));

export function addGameRecord(reviews: (MoveReview | null)[], rec: Omit<GameRecord, 'date' | 'accuracy' | 'blunders' | 'mistakes' | 'inaccuracies' | 'moves'>) {
  const mine = reviews.filter((r): r is MoveReview => !!r);
  if (mine.length < 5) return;
  if (rec.key && history.some((h) => h.key === rec.key)) return;
  history.push({
    date: today(),
    accuracy: Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length),
    blunders: mine.filter((r) => r.cls === 'blunder').length,
    mistakes: mine.filter((r) => r.cls === 'mistake').length,
    inaccuracies: mine.filter((r) => r.cls === 'inaccuracy').length,
    moves: mine.length,
    ...rec,
  });
  if (history.length > 300) history.splice(0, history.length - 300);
  persist('sachmat.history', history);
}

// ---------- Témata úloh ----------

export const themeStats = $state<Record<string, { ok: number; fail: number }>>(load('sachmat.themeStats', {}));

export function recordThemes(tags: string[], win: boolean) {
  for (const t of tags) {
    const s = (themeStats[t] ??= { ok: 0, fail: 0 });
    if (win) s.ok++;
    else s.fail++;
  }
  persist('sachmat.themeStats', themeStats);
}

// ---------- Cvičení Strážce a koncovky ----------

export interface DrillDay {
  ok: number;
  fail: number;
  /** součet časů rozhodnutí v ms */
  ms: number;
}

export const drill = $state<{ days: Record<string, DrillDay>; best: number }>(load('sachmat.drill', { days: {}, best: 0 }));

export function recordDrill(ok: boolean, ms: number) {
  const d = (drill.days[today()] ??= { ok: 0, fail: 0, ms: 0 });
  if (ok) d.ok++;
  else d.fail++;
  d.ms += Math.min(ms, 120_000);
  persist('sachmat.drill', drill);
}

export function saveDrill() {
  persist('sachmat.drill', drill);
}

export const endgameProgress = $state<Record<string, { solved: number; tries: number; bestMoves?: number }>>(
  load('sachmat.endgames', {}),
);

export function recordEndgame(id: string, solved: boolean, moves: number) {
  const e = (endgameProgress[id] ??= { solved: 0, tries: 0 });
  e.tries++;
  if (solved) {
    e.solved++;
    e.bestMoves = e.bestMoves ? Math.min(e.bestMoves, moves) : moves;
  }
  persist('sachmat.endgames', endgameProgress);
}
