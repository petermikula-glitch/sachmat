// Uložený stav cvičení „Je tu vůbec něco?“, „Varianta naráz“, „Rychlý sken“ a „Jak to skončí?“ (rekordy a součty).
import { persist } from './store.svelte';
import { EMPTY_JETU, type JetuStats } from './tacticornot';
import { EMPTY_FULLLINE, type FullLineStats } from './fullline';
import { EMPTY_SCAN, type ScanStats } from './scan';
import { EMPTY_LINEEND, type LineEndStats } from './lineend';

export const JETU_KEY = 'sachmat.jetu';
export const FULLLINE_KEY = 'sachmat.fullline';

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
