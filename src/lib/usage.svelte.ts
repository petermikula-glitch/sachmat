// Uložené použití cvičení (`sachmat.usage`: den → cvičení → počet; synchronizuje se jako počítadla – ze dvou
// zařízení se sečte) a měsíční zpráva, kterou hráč už viděl (`sachmat.monthSeen`: „YYYY-MM“, platí pozdější).
import { kv } from './kv';
import { persist, today } from './store.svelte';
import { addUse, everUsed, type UsageLog } from './usage';

export const USAGE_KEY = 'sachmat.usage';
export const MONTH_SEEN_KEY = 'sachmat.monthSeen';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = kv.getItem(key);
    const v = raw ? JSON.parse(raw) : null;
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function loadUsage(): UsageLog {
  const v = load<unknown>(USAGE_KEY, {});
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as UsageLog) : {};
}

export const usage = $state<UsageLog>(loadUsage());

/**
 * Zapíše dokončené kolo / úlohu / pokus cvičení (id z `EXERCISES` v ./exercises). Volá se z obrazovky cvičení
 * ve chvíli, kdy hráč něco dokončil – ne při otevření.
 */
export function recordUse(id: string, n = 1) {
  addUse(usage, today(), id, n);
  persist(USAGE_KEY, usage);
}

/** Dnes už cvičení proběhlo? */
export const usedToday = (id: string) => (usage[today()]?.[id] ?? 0) > 0;

/**
 * Cvičení použitá před zavedením záznamu (verze do 0.18): poznají se podle jejich vlastních uložených
 * výsledků. Bez toho by se po aktualizaci schovala i cvičení, která hráč dělá.
 */
const LEGACY: Record<string, () => boolean> = {};
const nonEmpty = (v: unknown) => (Array.isArray(v) ? v.length > 0 : !!v && typeof v === 'object' && Object.keys(v).length > 0);
const LEGACY_KEYS: Record<string, [string, (v: unknown) => boolean]> = {
  strazce: ['sachmat.drill', (v) => nonEmpty((v as { days?: unknown })?.days)],
  jetu: ['sachmat.jetu', (v) => ((v as { sessions?: number })?.sessions ?? 0) > 0 || ((v as { total?: number })?.total ?? 0) > 0],
  zmena: ['sachmat.changed', nonEmpty],
  sken: ['sachmat.scan', (v) => nonEmpty((v as { log?: unknown })?.log)],
  varianta: ['sachmat.fullline', (v) => ((v as { best?: number })?.best ?? 0) > 0 || ((v as { sessions?: number })?.sessions ?? 0) > 0],
  konec: ['sachmat.lineend', (v) => nonEmpty((v as { log?: unknown })?.log)],
  datel: ['sachmat.woodpecker', (v) => !!(v as { set?: unknown })?.set],
  plany: ['sachmat.plans', nonEmpty],
  'najdi-plan': ['sachmat.masterPlans', nonEmpty],
  hodnoceni: ['sachmat.evalStats', (v) => ((v as { total?: number })?.total ?? 0) > 0],
  typicke: ['sachmat.typicalDone', nonEmpty],
  hadej: ['sachmat.guess', nonEmpty],
  repertoar: ['sachmat.rep', nonEmpty],
  koncovky: ['sachmat.endgames', nonEmpty],
  technika: ['sachmat.technique', (v) => ((v as { win?: { tries?: number } })?.win?.tries ?? 0) + ((v as { hold?: { tries?: number } })?.hold?.tries ?? 0) > 0],
  obrana: ['sachmat.defend', (v) => ((v as { tries?: number })?.tries ?? 0) > 0],
  kurz: ['sachmat.course', (v) => !!(v as { diagnosis?: unknown })?.diagnosis || nonEmpty((v as { lessons?: unknown })?.lessons)],
};
for (const [id, [key, test]] of Object.entries(LEGACY_KEYS)) LEGACY[id] = () => test(load<unknown>(key, null));
// ze statistik (sachmat.stats)
const stats = () => load<Record<string, unknown>>('sachmat.stats', {});
LEGACY.ulohy = () => Number(stats().puzzlesSolved ?? 0) + Number(stats().puzzlesFailed ?? 0) > 0;
LEGACY.bourka = () => Number(stats().stormBest ?? 0) > 0;
LEGACY.propocet = () => nonEmpty(stats().drillBest);
LEGACY.chyby = () => Object.values((stats().days as Record<string, { mistakes?: number }>) ?? {}).some((d) => (d?.mistakes ?? 0) > 0);

const legacyCache = new Map<string, boolean>();
/** Použil hráč cvičení někdy (podle záznamu, nebo podle starších uložených výsledků)? */
export function hasUsed(id: string): boolean {
  if (everUsed(usage, id)) return true;
  if (!legacyCache.has(id)) {
    let v = false;
    try {
      v = LEGACY[id]?.() ?? false;
    } catch {
      v = false;
    }
    legacyCache.set(id, v);
  }
  return legacyCache.get(id)!;
}

// ---------- měsíční zpráva ----------

export const monthSeen = $state<{ month: string }>({ month: typeof load<unknown>(MONTH_SEEN_KEY, '') === 'string' ? load<string>(MONTH_SEEN_KEY, '') : '' });

/** Zprávu za měsíc hráč viděl (otevřel) – upozornění na úvodní obrazovce zmizí. */
export function markMonthSeen(month: string) {
  if (month <= monthSeen.month) return;
  monthSeen.month = month;
  persist(MONTH_SEEN_KEY, month);
}
