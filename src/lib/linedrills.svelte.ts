// Uložený stav cvičení „Je tu vůbec něco?“ a „Varianta naráz“ (rekordy a součty).
import { persist } from './store.svelte';
import { EMPTY_JETU, type JetuStats } from './tacticornot';
import { EMPTY_FULLLINE, type FullLineStats } from './fullline';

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
