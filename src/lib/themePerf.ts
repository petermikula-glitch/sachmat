// Témata úloh proti hráčovu průměru (0.33) – první krok přestavby dovedností (algorithms.md F1.4).
// Úspěšnost v tématu sama nic neříká: úlohy se vybírají podle hráčova ratingu, takže každému vyjde kolem
// 50–60 %. Tady se u každé hodnocené úlohy (naslepo, napoprvé) porovná výsledek s tím, co by se podle ratingu
// úlohy a hráče čekalo, a rozdíl se převede na body ratingu s nejistotou: „Vidličky: o 110 ± 70 bodů pod
// tvým průměrem“. Slabina je jen rozdíl větší než dvojnásobek nejistoty.
import { FILTERS } from '../content/themes';
import type { RatedPuzzle } from './ratedLog';
import { Z } from './significance';

/** kolik posledních hodnocených úloh se bere (klouzavé okno – starší výkony o dnešku nevypovídají) */
export const THEME_WINDOW = 400;
/** nejmíň úloh na téma */
export const THEME_MIN = 12;

const K = Math.LN10 / 400;
const expected = (theta: number, rating: number) => 1 / (1 + Math.pow(10, (rating - theta) / 400));

export interface ThemePerf {
  id: string;
  label: string;
  /** hodnocených úloh na téma v okně */
  n: number;
  /** o kolik bodů ratingu hráč v tématu hraje jinak než ve všech úlohách dohromady (záporné = slabší) */
  diff: number;
  /** směrodatná chyba rozdílu */
  se: number;
  /** −1 = prokazatelně slabší, 1 = prokazatelně silnější, 0 = nedá se odlišit od průměru */
  verdict: 1 | 0 | -1;
}

/** Výkon nad očekávání v bodech ratingu a jeho směrodatná chyba (Elo model, jeden krok od hráčova ratingu). */
function perf(items: RatedPuzzle[], theta: number): { diff: number; se: number } | null {
  let resid = 0;
  let info = 0;
  for (const p of items) {
    const e = expected(theta, p.r);
    resid += p.w - e;
    info += e * (1 - e);
  }
  if (info <= 0) return null;
  return { diff: resid / (K * info), se: 1 / (K * Math.sqrt(info)) };
}

/**
 * Hranice pro verdikt u jednoho tématu. Témat je kolem šestnácti a testují se naráz: při běžných 2 směrodatných
 * chybách by „prokazatelně slabé“ téma vyšlo asi 30 % hráčů, kteří žádné slabé nemají (druhá kontrola, V4).
 * 2,9 odpovídá zhruba pěti procentům pro celou rodinu.
 */
export const THEME_Z = 2.9;

/**
 * Témata proti průměru hráče. `rating` = rating úloh hráče. Bere jen hodnocené úlohy se zapsanými tématy
 * (od 0.33) z posledních `THEME_WINDOW`. Seřazeno od největšího propadu.
 */
export function themePerformance(puzzles: RatedPuzzle[], rating: number): ThemePerf[] {
  const recent = puzzles.filter((p) => Array.isArray(p.t) && p.t.length).slice(-THEME_WINDOW);
  const all = perf(recent, rating);
  if (!all) return [];
  const out: ThemePerf[] = [];
  for (const f of FILTERS) {
    if (!f.themes.length) continue;
    const mine = recent.filter((p) => p.t!.some((t) => f.themes.includes(t)));
    if (mine.length < THEME_MIN) continue;
    const g = perf(mine, rating);
    const rest = perf(recent.filter((p) => !mine.includes(p)), rating);
    if (!g) continue;
    // proti ostatním úlohám (ne proti nule): když je rating zrovna nadsazený, všechna témata by vyšla „slabá“
    const base = rest ?? all;
    const diff = g.diff - base.diff;
    const se = Math.hypot(g.se, rest ? rest.se : 0);
    out.push({ id: f.id, label: f.label, n: mine.length, diff: Math.round(diff), se: Math.round(se), verdict: Math.abs(diff) >= THEME_Z * se ? (diff > 0 ? 1 : -1) : 0 });
  }
  return out.sort((a, b) => a.diff - b.diff);
}

/**
 * Skupina témat proti ostatním úlohám hráče (pro dovednosti, lib/skills): rozdíl v bodech ratingu, jeho
 * směrodatná chyba a počet úloh. null = méně než `min` úloh ve skupině nebo žádné úlohy na srovnání.
 */
export function groupVsRest(puzzles: RatedPuzzle[], rating: number, groupThemes: string[], min = THEME_MIN): { n: number; diff: number; se: number } | null {
  const recent = puzzles.filter((p) => Array.isArray(p.t) && p.t.length).slice(-THEME_WINDOW);
  const mine = recent.filter((p) => p.t!.some((t) => groupThemes.includes(t)));
  if (mine.length < min) return null;
  const g = perf(mine, rating);
  const rest = perf(recent.filter((p) => !mine.includes(p)), rating);
  if (!g || !rest) return null;
  return { n: mine.length, diff: g.diff - rest.diff, se: Math.hypot(g.se, rest.se) };
}

/** Kolik hodnocených úloh z okna patří do skupiny témat. */
export function groupCount(puzzles: RatedPuzzle[], groupThemes: string[]): number {
  return puzzles.filter((p) => Array.isArray(p.t) && p.t.length).slice(-THEME_WINDOW).filter((p) => p.t!.some((t) => groupThemes.includes(t))).length;
}

/** Největší prokazatelná slabina, nebo null. */
export function weakestProven(perfs: ThemePerf[]): ThemePerf | null {
  return perfs.find((p) => p.verdict === -1) ?? null;
}

/** „o 110 ± 70 bodů pod tvým průměrem“ (rozsah = 90 %) */
export function themePerfText(p: ThemePerf): string {
  const r10 = (v: number) => Math.round(v / 10) * 10;
  return `o ${r10(Math.abs(p.diff))} ± ${r10(1.64 * p.se)} bodů ${p.diff < 0 ? 'pod' : 'nad'} tvým průměrem`;
}

/** Největší prokazatelná slabina ve tvaru pro denní plán a přehled Tréninku, nebo undefined. */
export function provenWeak(puzzles: RatedPuzzle[], rating: number): { id: string; label: string; note: string } | undefined {
  const w = weakestProven(themePerformance(puzzles, rating));
  return w ? { id: w.id, label: w.label, note: themePerfText(w) } : undefined;
}
