// Čisté pomocné funkce cvičení (bez stavu) – testovatelné bez prohlížeče.

/** Body za odhad tahu: přesná shoda 3, téměř stejně dobrý 2, hratelný 1, chyba 0. */
export function guessPoints(exact: boolean, lossPct: number | null): number {
  if (exact) return 3;
  if (lossPct === null) return 0;
  if (lossPct <= 3) return 2;
  if (lossPct <= 10) return 1;
  return 0;
}

/** Deterministický generátor (mulberry32) – stejná sada při stejném semínku. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Vybere pevnou sadu úloh v okně obtížnosti kolem ratingu hráče. */
export function pickWoodpeckerSet<T extends { id: string; rating: number }>(all: T[], rating: number, size: number, seed = 1): string[] {
  let lo = rating - 250;
  let hi = rating + 100;
  let pool = all.filter((p) => p.rating >= lo && p.rating <= hi);
  while (pool.length < size && (lo > 400 || hi < 3000)) {
    lo -= 100;
    hi += 100;
    pool = all.filter((p) => p.rating >= lo && p.rating <= hi);
  }
  const rnd = seeded(seed);
  const copy = [...pool].sort((a, b) => (a.id < b.id ? -1 : 1));
  const out: T[] = [];
  while (out.length < size && copy.length) out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  // od lehčích k těžším, aby se začátek cyklu dobře rozjel
  return out.sort((a, b) => a.rating - b.rating).map((p) => p.id);
}

/** Cílový čas dalšího cyklu: polovina předchozího (Woodpecker metoda), nejméně 1 minuta. */
export function nextTarget(cycles: { ms: number; finished?: string }[]): number | null {
  const done = cycles.filter((c) => c.finished);
  if (!done.length) return null;
  return Math.max(60_000, Math.round(done[done.length - 1].ms / 2));
}

export function formatMs(ms: number): string {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h} h ${m} min` : m ? `${m} min ${sec.toString().padStart(2, '0')} s` : `${sec} s`;
}
