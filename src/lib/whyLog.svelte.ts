// Deník přehlédnutí – úložiště (sachmat.whyLog: id chyby → příčina a den). Logika je v ./whyLog.
import { kv } from './kv';
import { persist, today } from './store.svelte';
import type { WhyCause, WhyLog } from './whyLog';

const read = (): WhyLog => {
  try {
    const v = JSON.parse(kv.getItem('sachmat.whyLog') ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

export const whyLog = $state<WhyLog>(read());

export function answerWhy(id: string, cause: WhyCause | 'skip') {
  whyLog[id] = { c: cause, at: today() };
  // deník nemá růst donekonečna: nejstarší odpovědi nad 400 pryč
  const keys = Object.keys(whyLog);
  if (keys.length > 400) for (const k of keys.sort((a, b) => (whyLog[a].at < whyLog[b].at ? -1 : 1)).slice(0, keys.length - 400)) delete whyLog[k];
  persist('sachmat.whyLog', whyLog);
}
