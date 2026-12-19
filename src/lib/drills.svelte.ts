// Stav nových tréninků v0.10: hodnocení pozice, technika, hádej tah, Woodpecker.
import { persist, today } from './store.svelte';
import type { FactorId } from './evaluate';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

// ---------- Hodnocení pozice ----------
export interface EvalStats {
  total: number;
  ok: number;
  points: number;
  /** faktory, které rozhodovaly a hráč je nezvolil */
  missed: Partial<Record<FactorId, number>>;
  /** indexy pozic, které už hráč viděl */
  seen: number[];
}
export const evalStats = $state<EvalStats>(load('sachmat.evalStats', { total: 0, ok: 0, points: 0, missed: {}, seen: [] }));

export function recordEval(index: number, ok: boolean, points: number, missed: FactorId[]) {
  evalStats.total++;
  if (ok) evalStats.ok++;
  evalStats.points += points;
  for (const f of missed) evalStats.missed[f] = (evalStats.missed[f] ?? 0) + 1;
  if (!evalStats.seen.includes(index)) evalStats.seen = [...evalStats.seen, index].slice(-380);
  persist('sachmat.evalStats', evalStats);
}

// ---------- Technika ----------
export interface TechniqueStats {
  win: { tries: number; ok: number };
  hold: { tries: number; ok: number };
  seen: { win: number[]; hold: number[] };
}
export const techniqueStats = $state<TechniqueStats>(
  load('sachmat.technique', { win: { tries: 0, ok: 0 }, hold: { tries: 0, ok: 0 }, seen: { win: [], hold: [] } }),
);

export function recordTechnique(mode: 'win' | 'hold', index: number, ok: boolean) {
  techniqueStats[mode].tries++;
  if (ok) techniqueStats[mode].ok++;
  if (!techniqueStats.seen[mode].includes(index)) techniqueStats.seen[mode] = [...techniqueStats.seen[mode], index];
  persist('sachmat.technique', techniqueStats);
}

// ---------- Hádej tah ----------
export interface GuessRecord {
  date: string;
  points: number;
  max: number;
  exact: number;
  moves: number;
}
export const guessStats = $state<Record<string, GuessRecord>>(load('sachmat.guess', {}));

export function recordGuess(gameId: string, r: Omit<GuessRecord, 'date'>) {
  const prev = guessStats[gameId];
  if (!prev || r.points / Math.max(1, r.max) >= prev.points / Math.max(1, prev.max)) {
    guessStats[gameId] = { ...r, date: today() };
    persist('sachmat.guess', guessStats);
  }
}

// ---------- Woodpecker ----------
export interface WoodpeckerCycle {
  started: string;
  finished?: string;
  /** čas v ms strávený řešením (jen aktivní čas) */
  ms: number;
  /** index další úlohy v sadě */
  pos: number;
  solved: number;
  failed: string[];
}
export interface WoodpeckerState {
  size: number;
  /** id úloh v pevném pořadí */
  ids: string[];
  /** rozšířené sady úloh, ze kterých sada čerpá (starší sady je nemají – dohledají se) */
  chunks?: string[];
  rating: number;
  cycles: WoodpeckerCycle[];
}
export const woodpecker = $state<{ set: WoodpeckerState | null }>(load('sachmat.woodpecker', { set: null }));

export function saveWoodpecker() {
  persist('sachmat.woodpecker', woodpecker);
}

export { guessPoints, seeded, pickWoodpeckerSet, nextTarget, formatMs } from './drillutil';
