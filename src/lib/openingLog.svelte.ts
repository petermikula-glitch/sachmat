// Záznam zahájení z vlastních partií (prvních 16 půltahů): podklad pro „repertoár z partií“.
import { kv } from './kv';
import { persist, today } from './store.svelte';
import type { OpeningGame } from './repdev';

const KEY = 'sachmat.openingLog';
const MAX = 150;
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function load(): OpeningGame[] {
  try {
    const v = JSON.parse(kv.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((g) => g && Array.isArray(g.m) && (g.c === 'w' || g.c === 'b')) : [];
  } catch {
    return [];
  }
}

export const openingLog = $state<OpeningGame[]>(load());

/** Zapíše zahájení dohrané partie (jen ze základního postavení, aspoň 8 půltahů, každou partii jednou). */
export function logOpening(startFen: string, moves: string[], color: 'w' | 'b', date = today()) {
  if (startFen !== START || moves.length < 8) return;
  const m = moves.slice(0, 16);
  const sig = `${color}|${m.join(' ')}|${date}`;
  if (openingLog.some((g) => `${g.c}|${g.m.join(' ')}|${g.d}` === sig)) return;
  openingLog.push({ d: date, c: color, m });
  if (openingLog.length > MAX) openingLog.splice(0, openingLog.length - MAX);
  persist(KEY, openingLog);
}
