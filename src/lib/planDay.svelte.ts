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
/** obrátka plánu: mění se při výměně kroku, ať se obrazovky překreslí (plán sám reaktivní není) */
export const planRev = $state({ n: 0 });

/** Vymění krok dnešního plánu (hráč si řekl o něco jiného). `make` dostane plán a pořadí výměny a vrátí náhradu, nebo null. */
export function replaceStep(id: string, make: (plan: DailyPlan, turn: number) => DailyPlan['steps'][number] | null): boolean {
  if (!record.plan) return false;
  const turn = record.swaps?.[id] ?? 0;
  const next = make(record.plan, turn);
  if (!next) return false;
  const steps = record.plan.steps.map((s) => (s.id === id ? next : s));
  record = {
    ...record,
    plan: { ...record.plan, steps, total: steps.reduce((a, s) => a + s.minutes, 0) },
    rev: (record.rev ?? 0) + 1,
    swaps: { ...(record.swaps ?? {}), [id]: turn + 1 },
  };
  save();
  planRev.n++;
  return true;
}

/** Je už dnešní plán sestavený? (Lišta nad cvičením ho jen čte – sama ho nesestavuje, to dělá úvodní obrazovka.) */
export function hasPlanToday(length: string): boolean {
  void planRev.n;
  return planValid(record, today(), length);
}

export function planForToday(length: string, compute: () => DailyPlan): DailyPlan {
  void planRev.n;
  const day = today();
  roll(day);
  if (!planValid(record, day, length)) {
    // nový plán nemá žádné úpravy (klíče se neukládají prázdné – sloučení zařízení by je hlásilo jako změnu)
    const { rev: _r, swaps: _s, ...rest } = record;
    record = { ...rest, length, at: Date.now(), plan: compute() };
    // zápis mimo právě běžící výpočet zobrazení (tahle funkce se volá z $derived)
    queueMicrotask(save);
  }
  return record.plan!;
}
