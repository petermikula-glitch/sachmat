// První pokusy u strategických úloh „Nejlepší plán“ (0.60). Záznam `sachmat.plans` si pamatuje jen „vyřešeno“,
// a to i když se to povedlo až napodruhé; pro měření strategie je potřeba vědět, jak dopadl první pokus.
import { kv } from './kv';
import { persist } from './store.svelte';

export type PlanFirst = Record<string, { ok: 0 | 1; at: number }>;
const KEY = 'sachmat.plansFirst';

export function readPlanFirst(): PlanFirst {
  try {
    const v = JSON.parse(kv.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** Zapíše první pokus úlohy; další pokusy téže úlohy už nic nemění. Vrací true, když šlo o první pokus. */
export function recordPlanFirst(id: string, ok: boolean, now = Date.now()): boolean {
  const all = readPlanFirst();
  if (all[id]) return false;
  persist(KEY, { ...all, [id]: { ok: ok ? 1 : 0, at: now } });
  return true;
}
