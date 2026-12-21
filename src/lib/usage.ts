// Kolik a kdy hráč používá jednotlivá cvičení: den → cvičení → počet (kol, úloh, pozic – podle cvičení).
// Čistá logika bez úložiště; stav je v ./usage.svelte.ts (klíč `sachmat.usage`, synchronizuje se jako počítadla).

/** den (YYYY-MM-DD) → id cvičení → počet dokončených kol / úloh / pokusů */
export type UsageLog = Record<string, Record<string, number>>;

/** jak dlouho se dny drží (měsíční zprávy až rok zpátky) */
export const USAGE_KEEP_DAYS = 400;

const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Přičte použití cvičení v daný den a zahodí dny starší než `USAGE_KEEP_DAYS` (mění `log`). */
export function addUse(log: UsageLog, date: string, id: string, n = 1): UsageLog {
  if (!id || !(n > 0)) return log;
  const day = (log[date] ??= {});
  day[id] = (day[id] ?? 0) + n;
  const old = addDays(date, -USAGE_KEEP_DAYS);
  for (const k of Object.keys(log)) if (k < old) delete log[k];
  return log;
}

/** Počet použití a počet dní s použitím cvičení v rozmezí dní (včetně krajů). */
export function useIn(log: UsageLog, id: string, from: string, to: string): { count: number; days: number } {
  let count = 0;
  let days = 0;
  for (const [d, ids] of Object.entries(log)) {
    if (d < from || d > to) continue;
    const n = typeof ids?.[id] === 'number' ? ids[id] : 0;
    if (n > 0) {
      count += n;
      days++;
    }
  }
  return { count, days };
}

/** Všechna cvičení použitá v rozmezí, od nejpoužívanějšího (podle dní, pak počtu). */
export function usageRanking(log: UsageLog, from: string, to: string): { id: string; count: number; days: number }[] {
  const ids = new Set<string>();
  for (const [d, x] of Object.entries(log)) if (d >= from && d <= to && x && typeof x === 'object') for (const id of Object.keys(x)) ids.add(id);
  return [...ids]
    .map((id) => ({ id, ...useIn(log, id, from, to) }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.days - a.days || b.count - a.count || a.id.localeCompare(b.id));
}

/** Bylo cvičení někdy použité (podle záznamu)? */
export function everUsed(log: UsageLog, id: string): boolean {
  return Object.values(log).some((x) => (x?.[id] ?? 0) > 0);
}
