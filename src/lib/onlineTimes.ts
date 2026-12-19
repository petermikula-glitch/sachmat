// Časy nad vlastními tahy v online partiích na hodiny (jen v tomto zařízení; po rozboru jdou do archivu partie).
import { persist } from './store.svelte';
import { MAX_MOVE_MS } from './tempo';

type Store = Record<string, (number | null)[]>;
const KEY = 'sachmat.onlineTimes';
const KEEP = 8;

function read(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Zapíše čas (ms) nad tahem na půltahu `ply` (počítáno od 0). */
export function recordOnlineTime(gameId: string, ply: number, ms: number) {
  if (!(ms >= 0)) return;
  const all = read();
  const t = all[gameId] ?? [];
  while (t.length < ply) t.push(null);
  t[ply] = Math.min(Math.round(ms), MAX_MOVE_MS);
  delete all[gameId];
  all[gameId] = t;
  const ids = Object.keys(all);
  for (const id of ids.slice(0, Math.max(0, ids.length - KEEP))) delete all[id];
  persist(KEY, all);
}

export function onlineTimes(gameId: string): (number | null)[] | undefined {
  return read()[gameId];
}
