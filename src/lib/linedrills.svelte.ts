// Uložený stav cvičení „Taktika, nebo klid?“, „Celá varianta zpaměti“, „Rychlý sken“, „Jak to skončí?“,
// úloh se zapsanou variantou a „Ubraň horší pozici“ (rekordy, součty, pokusy).
import { persist } from './store.svelte';
import { EMPTY_JETU, type JetuStats } from './tacticornot';
import { EMPTY_FULLLINE, type FullLineStats } from './fullline';
import { EMPTY_SCAN, type ScanStats } from './scan';
import { EMPTY_LINEEND, type LineEndStats } from './lineend';
import { EMPTY_LINECALC, type LineCalcStats } from './lineCalc';
import { EMPTY_DEFEND, type DefendStats } from './defend';

export const JETU_KEY = 'sachmat.jetu';
export const FULLLINE_KEY = 'sachmat.fullline';
export const LINECALC_KEY = 'sachmat.lineCalc';
export const DEFEND_KEY = 'sachmat.defend';

function load<T extends object>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' && !Array.isArray(v) ? { ...fallback, ...v } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

export const jetuStats = $state<JetuStats>(load(JETU_KEY, EMPTY_JETU));
export const fullLineStats = $state<FullLineStats>(load(FULLLINE_KEY, EMPTY_FULLLINE));
export const lineCalcStats = $state<LineCalcStats>(load(LINECALC_KEY, EMPTY_LINECALC));
const defendRaw = load(DEFEND_KEY, EMPTY_DEFEND);
export const defendStats = $state<DefendStats>({
  ...defendRaw,
  seen: Array.isArray(defendRaw.seen) ? defendRaw.seen : [],
  attempts: Array.isArray(defendRaw.attempts) ? defendRaw.attempts : [],
});

export function saveJetu(next: JetuStats) {
  Object.assign(jetuStats, next);
  persist(JETU_KEY, jetuStats);
}

export function saveFullLine(next: FullLineStats) {
  Object.assign(fullLineStats, next);
  persist(FULLLINE_KEY, fullLineStats);
}

// ---------- „Rychlý sken“ a „Jak to skončí?“ ----------

export const SCAN_KEY = 'sachmat.scan';
export const LINEEND_KEY = 'sachmat.lineend';

/** Pole v uložené hodnotě musí být pole (data z jiného zařízení nebo staré verze). */
function arrays<T extends object>(v: T, keys: (keyof T)[]): T {
  for (const k of keys) if (!Array.isArray(v[k])) (v as Record<keyof T, unknown>)[k] = [];
  return v;
}

export const scanStats = $state<ScanStats>(arrays(load(SCAN_KEY, EMPTY_SCAN), ['seen', 'log']));
export const lineEndStats = $state<LineEndStats>(arrays(load(LINEEND_KEY, EMPTY_LINEEND), ['seen', 'log']));

export function saveScan(next: ScanStats) {
  Object.assign(scanStats, next);
  persist(SCAN_KEY, scanStats);
}

export function saveLineEnd(next: LineEndStats) {
  Object.assign(lineEndStats, next);
  persist(LINEEND_KEY, lineEndStats);
}

export function saveLineCalc(next: LineCalcStats) {
  Object.assign(lineCalcStats, next);
  persist(LINECALC_KEY, lineCalcStats);
}

export function saveDefend(next: DefendStats) {
  Object.assign(defendStats, next);
  persist(DEFEND_KEY, defendStats);
}
