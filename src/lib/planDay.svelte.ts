// Uložený plán dne (sestaví se jednou a přes den se nemění) a jmenovité počty kroků. Logika: ./planDay.ts.
import { kv } from './kv';
import { persist, today } from './store.svelte';
import { PLAN_DAY_KEY, addCount, parsePlanDay, planValid, type PlanDay } from './planDay';
import type { DailyPlan } from './plan';

function load(day: string): PlanDay {
  try {
    return parsePlanDay(JSON.parse(kv.getItem(PLAN_DAY_KEY) ?? 'null'), day);
  } catch {
    return parsePlanDay(null, day);
  }
}

// Plán sám není reaktivní (mění se jednou za den); počty ano – po každé úloze se podle nich překreslí splnění kroků.
let record: PlanDay = load(today());
export const planCounts = $state<{ day: string; counts: Record<string, number> }>({ day: record.day, counts: { ...record.counts } });

/** nový den: plán i počty začínají znovu */
function roll(day: string) {
  if (record.day === day) return;
  record = parsePlanDay(null, day);
}

const save = () => persist(PLAN_DAY_KEY, record);

/**
 * Zapíše, že hráč udělal něco, co patří do konkrétního kroku plánu: `ulohy:<výběr>`, `propocet:<typ>`, `lekce:<id>`.
 * Volá se z obrazovek cvičení ve chvíli, kdy se úloha / kolo / test opravdu počítá.
 */
export function notePlan(key: string, n = 1) {
  const day = today();
  roll(day);
  addCount(record, key, n);
  planCounts.day = day;
  planCounts.counts = { ...record.counts };
  save();
}

/** Dnešní jmenovité počty. Volej uvnitř $derived – čte reaktivní stav. */
export function countsToday(): Record<string, number> {
  return planCounts.day === today() ? planCounts.counts : {};
}

/**
 * Plán na dnešek: uložený, nebo – když ještě není, je z jiného dne nebo pro jinou délku – nově sestavený
 * a hned uložený. `compute` se volá nejvýš jednou za den a délku plánu.
 */
export function planForToday(length: string, compute: () => DailyPlan): DailyPlan {
  const day = today();
  roll(day);
  if (!planValid(record, day, length)) {
    record = { ...record, length, at: Date.now(), plan: compute() };
    // zápis mimo právě běžící výpočet zobrazení (tahle funkce se volá z $derived)
    queueMicrotask(save);
  }
  return record.plan!;
}
