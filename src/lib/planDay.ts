// Plán dne, který se přes den nemění, a jmenovité počty toho, co do kroků patří.
//
// Dřív se plán při každém zobrazení sestavoval znovu z aktuálního stavu. Stačilo vyřešit první úlohu z kroku
// „hodnocené úlohy: mix“ a krok se změnil na jiné téma; po splněné lekci nesl název lekce další. Teď se plán
// sestaví jednou (první zobrazení dne, nebo po změně délky plánu) a uloží; přepočítává se jen splnění kroků.
// Čistá logika bez úložiště; stav je v ./planDay.svelte.ts (klíč `sachmat.planDay`, synchronizuje se).
import type { DailyPlan } from './plan';

export const PLAN_DAY_KEY = 'sachmat.planDay';

export interface PlanDay {
  /** den, ke kterému záznam patří (YYYY-MM-DD) */
  day: string;
  /** nastavená délka plánu, pro kterou byl sestaven ('auto' nebo minuty) */
  length: string;
  /** kdy byl plán sestaven (ms); 0 = ještě není */
  at: number;
  plan: DailyPlan | null;
  /** kolikrát hráč dnes plán upravil (výměna kroku) – při sloučení ze dvou zařízení vyhrává vyšší */
  rev?: number;
  /** kolikrát byl který krok dnes vyměněn (id kroku → počet) – další výměna nabídne další možnost */
  swaps?: Record<string, number>;
  /**
   * Jmenovité počty dne, které obecná počítadla nerozliší: `ulohy:<výběr>` (úlohy řešené v tom výběru),
   * `propocet:<typ>` (dokončená kola cvičení propočtu), `lekce:<id>` (dokončený test lekce).
   */
  counts: Record<string, number>;
}

export const emptyPlanDay = (day: string): PlanDay => ({ day, length: '', at: 0, plan: null, counts: {} });

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Načte uložený záznam; cokoli poškozeného nebo z jiného dne = prázdný záznam pro dnešek. */
export function parsePlanDay(raw: unknown, day: string): PlanDay {
  if (!isObj(raw) || raw.day !== day) return emptyPlanDay(day);
  const counts: Record<string, number> = {};
  if (isObj(raw.counts)) for (const [k, v] of Object.entries(raw.counts)) if (typeof v === 'number' && v > 0) counts[k] = Math.floor(v);
  const plan = isObj(raw.plan) && Array.isArray((raw.plan as { steps?: unknown }).steps) ? (raw.plan as unknown as DailyPlan) : null;
  const out: PlanDay = { day, length: typeof raw.length === 'string' ? raw.length : '', at: plan && typeof raw.at === 'number' ? raw.at : 0, plan, counts };
  if (typeof raw.rev === 'number' && raw.rev > 0) out.rev = Math.floor(raw.rev);
  if (isObj(raw.swaps)) out.swaps = Object.fromEntries(Object.entries(raw.swaps).filter(([, v]) => typeof v === 'number' && v > 0)) as Record<string, number>;
  return out;
}

/** Platí uložený plán pro dnešek a pro nastavenou délku? (Jinak se sestaví nový – počty dne zůstávají.) */
export function planValid(pd: PlanDay, day: string, length: string): boolean {
  return pd.day === day && !!pd.plan && pd.plan.steps.length > 0 && pd.length === length;
}

/** Přičte jmenovitý počet (mění záznam). */
export function addCount(pd: PlanDay, key: string, n = 1): PlanDay {
  if (key && n > 0) pd.counts[key] = (pd.counts[key] ?? 0) + n;
  return pd;
}

/**
 * Sloučení záznamů ze dvou zařízení. Pozdější den vyhrává. Ve stejný den platí plán sestavený dřív (obě zařízení
 * pak ukazují tentýž) a u počtů vyšší hodnota: hráč pokračuje na druhém zařízení tam, kde na prvním skončil.
 */
export function mergePlanDay(a: unknown, b: unknown): PlanDay | undefined {
  const da = isObj(a) && typeof a.day === 'string' ? a.day : '';
  const db = isObj(b) && typeof b.day === 'string' ? b.day : '';
  if (!da && !db) return undefined;
  if (da !== db) return da > db ? parsePlanDay(a, da) : parsePlanDay(b, db);
  const x = parsePlanDay(a, da);
  const y = parsePlanDay(b, db);
  // upravený plán (výměna kroku) má přednost před neupraveným; jinak ten sestavený dřív
  const first = !y.plan ? x : !x.plan ? y : (x.rev ?? 0) !== (y.rev ?? 0) ? ((x.rev ?? 0) > (y.rev ?? 0) ? x : y) : x.at <= y.at ? x : y;
  const counts: Record<string, number> = { ...x.counts };
  for (const [k, v] of Object.entries(y.counts)) counts[k] = Math.max(counts[k] ?? 0, v);
  const out: PlanDay = { day: da, length: first.length, at: first.at, plan: first.plan, counts };
  if (first.rev) out.rev = first.rev;
  if (first.swaps) out.swaps = first.swaps;
  return out;
}
