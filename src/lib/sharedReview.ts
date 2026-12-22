// Společné shrnutí online partie (0.56, online.md D2 + B9). Rozbor běží na zařízení každého hráče a hodnotí jen
// jeho tahy; tady se z něj udělá krátké shrnutí, které se pošle na server, aby ho viděl i soupeř: přesnost,
// počty chyb a pár klíčových momentů. Průhlednost mezi přáteli – oba vidí obě strany.
import type { MoveReview } from './coach';

export type MomentClass = 'blunder' | 'mistake' | 'inaccuracy';

export interface SharedMoment {
  /** pozice po tahu (1 = po prvním půltahu) – stejné číslování jako procházení partie */
  ply: number;
  cls: MomentClass;
  /** zahraný tah a lepší tah trenéra (SAN) */
  san: string;
  best: string | null;
}

export interface SharedReview {
  /** průměrná přesnost hráčových tahů (0–100) */
  acc: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  /** nejvýš MAX_MOMENTS největších chyb, seřazené podle pořadí v partii */
  moments: SharedMoment[];
}

export const MAX_MOMENTS = 5;
const WEIGHT: Record<MomentClass, number> = { blunder: 3, mistake: 2, inaccuracy: 1 };
const isMoment = (c: string): c is MomentClass => c === 'blunder' || c === 'mistake' || c === 'inaccuracy';

/** Shrnutí rozboru jednoho hráče; null, když není co shrnout. */
export function shareOf(reviews: (MoveReview | null)[]): SharedReview | null {
  const mine = reviews.filter((r): r is MoveReview => !!r);
  if (!mine.length) return null;
  const errs = mine.filter((r) => isMoment(r.cls));
  // nejdřív nejtěžší chyby (hrubá > chyba > nepřesnost, uvnitř podle ztráty), pak zpět do pořadí partie
  const top = [...errs]
    .sort((a, b) => WEIGHT[b.cls as MomentClass] - WEIGHT[a.cls as MomentClass] || b.drop - a.drop)
    .slice(0, MAX_MOMENTS)
    .sort((a, b) => a.ply - b.ply);
  return {
    acc: Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length),
    blunders: mine.filter((r) => r.cls === 'blunder').length,
    mistakes: mine.filter((r) => r.cls === 'mistake').length,
    inaccuracies: mine.filter((r) => r.cls === 'inaccuracy').length,
    moments: top.map((r) => ({ ply: r.ply, cls: r.cls as MomentClass, san: r.san, best: r.bestSan })),
  };
}

/** Bezpečně přečte shrnutí ze serveru (nebo cokoli jiného) – neznámý tvar = null. */
export function parseShared(v: unknown): SharedReview | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.round(x)) : null);
  const acc = n(o.acc);
  if (acc === null) return null;
  const moments = (Array.isArray(o.moments) ? o.moments : [])
    .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
    .map((m) => ({ ply: n(m.ply) ?? 0, cls: String(m.cls), san: String(m.san ?? '').slice(0, 10), best: m.best ? String(m.best).slice(0, 10) : null }))
    .filter((m): m is SharedMoment => m.ply > 0 && isMoment(m.cls))
    .slice(0, MAX_MOMENTS);
  return { acc: Math.min(100, acc), blunders: n(o.blunders) ?? 0, mistakes: n(o.mistakes) ?? 0, inaccuracies: n(o.inaccuracies) ?? 0, moments };
}

export const MOMENT_LABEL: Record<MomentClass, string> = { blunder: 'hrubá chyba', mistake: 'chyba', inaccuracy: 'nepřesnost' };

/** „12. Jf3“ / „12… Jf6“ pro pozici po tahu `ply` (partie začínající tahem bílého nebo černého). */
export function moveLabel(ply: number, san: string, whiteStarts = true, firstMoveNo = 1): string {
  const idx = ply - 1 + (whiteStarts ? 0 : 1);
  return `${firstMoveNo + Math.floor(idx / 2)}${idx % 2 === 0 ? '.' : '…'} ${san}`;
}

// ---------- čas na tah (ze serveru) ----------

export interface TimeSummary {
  /** počet tahů hráče se známým časem */
  n: number;
  /** medián času na tah (ms) – průměr by u partie bez spěchu přebil jeden tah přes noc */
  median: number;
  /** nejdelší přemýšlení: pozice po tom tahu a čas */
  longest: { ply: number; ms: number } | null;
  /** tahy zahrané do 3 vteřin (jen partie na hodiny dává smysl hodnotit jako spěch) */
  fast: number;
}

/** Shrnutí času jednoho hráče. `times[i]` = čas půltahu i (0 = první tah partie), -1 = neznámý. */
export function timeSummary(times: number[], color: 'w' | 'b', whiteStarts = true): TimeSummary | null {
  const mine = times
    .map((ms, i) => ({ ms, ply: i + 1, mover: ((i % 2 === 0) === whiteStarts ? 'w' : 'b') as 'w' | 'b' }))
    .filter((t) => t.mover === color && t.ms >= 0);
  if (mine.length < 3) return null;
  const sorted = mine.map((t) => t.ms).sort((a, b) => a - b);
  const longest = mine.reduce((a, t) => (t.ms > a.ms ? t : a));
  return { n: mine.length, median: sorted[Math.floor(sorted.length / 2)], longest: { ply: longest.ply, ms: longest.ms }, fast: mine.filter((t) => t.ms < 3000).length };
}

/** „8 s“, „2 min 5 s“, „3 h 20 min“, „2 dny“ */
export function spanText(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
  const d = Math.round(h / 24);
  return `${d} ${d < 5 ? 'dny' : 'dní'}`;
}

