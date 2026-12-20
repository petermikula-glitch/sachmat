// Pokusy „Přehraj si zlom znovu“ (synchronizovaný klíč `sachmat.replays`; logika v replay.ts).
import { kv } from './kv';
import { persist, today, bumpDay } from './store.svelte';
import { addAttempt, type Replays } from './replay';

const KEY = 'sachmat.replays';

function read(): Replays {
  try {
    const v = JSON.parse(kv.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export const replays = $state<Replays>(read());

/** Zapíše pokus o moment; splněný pokus se počítá jako dnešní cvičení. */
export function recordReplay(key: string, solved: boolean) {
  addAttempt(replays, key, solved, today());
  persist(KEY, replays);
  if (solved) bumpDay('drills');
}
