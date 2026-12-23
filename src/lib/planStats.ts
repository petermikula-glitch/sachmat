// Změřená obtížnost strategických úloh (0.66): odeslání prvního pokusu na server a stažení součtů.
// Posílá se jen id úlohy, správně / špatně a pásmo síly – žádná pozice, žádný text. Jen hráčům s online účtem.
import { identity, api } from './online';
import { kv } from './kv';
import type { PlanStat } from './skills';

const KEY = 'sachmat.planStats';
const WEEK = 7 * 86_400_000;

export interface PlanStatsCache {
  at: number;
  /** id úlohy → součty po pásmech */
  stats: Record<string, PlanStat[]>;
}

export function readPlanStats(): PlanStatsCache {
  try {
    const v = JSON.parse(kv.getItem(KEY) ?? 'null');
    if (v && typeof v === 'object' && v.stats) return v;
  } catch {
    /* poškozený záznam */
  }
  return { at: 0, stats: {} };
}

/** Pošle první pokus úlohy (když má hráč online účet a odhad síly). Chyba sítě nevadí. */
export function sendPlanResult(id: string, ok: boolean, strength: number | undefined) {
  if (!identity() || !strength || !navigator.onLine) return;
  api.planResult(id, ok, strength).catch(() => {});
}

/** Jednou týdně stáhne součty; vrací uložená data. */
export async function refreshPlanStats(now = Date.now()): Promise<PlanStatsCache> {
  const cur = readPlanStats();
  if (!identity() || now - cur.at < WEEK || !navigator.onLine) return cur;
  try {
    const rows = (await api.planStats()).stats;
    const stats: Record<string, PlanStat[]> = {};
    for (const r of rows) (stats[r.id] ??= []).push({ band: r.band, ok: r.ok, total: r.total });
    const next = { at: now, stats };
    kv.setItem(KEY, JSON.stringify(next));
    return next;
  } catch {
    return cur;
  }
}
