// Čistá logika kurzu (odemykání, výběr úloh, diagnostika) – testovatelná bez prohlížeče.
import { seeded } from './drillutil';
import type { Puzzle } from '../content/puzzles';

export type Area = 'pozornost' | 'dvojity' | 'mat' | 'kombinace' | 'propocet' | 'koncovka';

export interface Diagnosis {
  date: string;
  rating: number;
  level: 1 | 2 | 3;
  areas: Partial<Record<Area, { ok: number; n: number }>>;
  eval: { ok: number; n: number };
}

export interface LessonState {
  status: 'started' | 'passed';
  /** vyřešené úlohy v procvičování */
  practice: number;
  tries: number;
  best?: number;
  passedAt?: string;
}

export interface CourseState {
  lessons: Record<string, LessonState>;
  /** den poslední aktivity v kurzu (procvičování, test, diagnostika) */
  active?: string;
  diagnosis?: Diagnosis;
}

export interface LessonLike {
  id: string;
  level: 1 | 2 | 3;
}

/** Index první lekce, od které hráč podle diagnostiky začíná (lekce před ní jsou přeskočené). */
export function startIndex(lessons: LessonLike[], s: CourseState): number {
  const lvl = s.diagnosis?.level ?? 1;
  const i = lessons.findIndex((l) => l.level >= lvl);
  return i < 0 ? 0 : i;
}

/** Lekce je otevřená: první, přeskočená diagnostikou, už rozpracovaná, nebo je předchozí splněná. */
export function isUnlocked(lessons: LessonLike[], id: string, s: CourseState): boolean {
  const i = lessons.findIndex((l) => l.id === id);
  if (i < 0) return false;
  if (i <= startIndex(lessons, s)) return true;
  if (s.lessons[id]) return true;
  return s.lessons[lessons[i - 1].id]?.status === 'passed';
}

export function isSkipped(lessons: LessonLike[], id: string, s: CourseState): boolean {
  const i = lessons.findIndex((l) => l.id === id);
  return i >= 0 && i < startIndex(lessons, s) && s.lessons[id]?.status !== 'passed';
}

/** Lekce, na které hráč právě je: první otevřená a nesplněná od místa startu. */
export function currentLesson<T extends LessonLike>(lessons: T[], s: CourseState): T | undefined {
  const from = startIndex(lessons, s);
  return lessons.slice(from).find((l) => s.lessons[l.id]?.status !== 'passed' && isUnlocked(lessons, l.id, s));
}

export function courseProgress(lessons: LessonLike[], s: CourseState): { passed: number; total: number } {
  return { passed: lessons.filter((l) => s.lessons[l.id]?.status === 'passed').length, total: lessons.length };
}

/**
 * Výběr úloh k lekci: podle témat a pásma ratingu, deterministicky podle semínka
 * (stejný pokus = stejné úlohy, další pokus = jiné). Když je pásmo prázdné, rozšíří se.
 */
export function selectPuzzles(all: Puzzle[], themes: string[], band: [number, number], count: number, seed: number, exclude: Set<string> = new Set()): Puzzle[] {
  const fit = all.filter((p) => p.source !== 'vlastni' && !exclude.has(p.id) && (!themes.length || p.tags.some((t) => themes.includes(t))));
  let [lo, hi] = band;
  let pool = fit.filter((p) => p.rating >= lo && p.rating <= hi);
  while (pool.length < count * 2 && (lo > 400 || hi < 3200)) {
    lo -= 150;
    hi += 150;
    pool = fit.filter((p) => p.rating >= lo && p.rating <= hi);
  }
  const rnd = seeded(seed);
  const copy = [...pool].sort((a, b) => (a.id < b.id ? -1 : 1));
  const out: Puzzle[] = [];
  while (out.length < count && copy.length) out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  return out.sort((a, b) => a.rating - b.rating);
}

// ---------- vstupní diagnostika ----------
export const AREAS: { id: Area; label: string; themes: string[] }[] = [
  { id: 'pozornost', label: 'Pozornost (visící figury, mat 1 tahem)', themes: ['hangingPiece', 'mateIn1'] },
  { id: 'dvojity', label: 'Dvojitý útok, vazba, průvlek', themes: ['fork', 'pin', 'skewer', 'discoveredAttack'] },
  { id: 'mat', label: 'Matové útoky', themes: ['mateIn2', 'backRankMate', 'mateIn3'] },
  { id: 'kombinace', label: 'Kombinace a oběti', themes: ['sacrifice', 'deflection', 'attraction', 'capturingDefender'] },
  { id: 'propocet', label: 'Propočet (mezitah, tichý tah)', themes: ['intermezzo', 'quietMove', 'xRayAttack', 'defensiveMove'] },
  { id: 'koncovka', label: 'Koncovky', themes: ['pawnEndgame', 'rookEndgame', 'endgame'] },
];
export const DIAG_RATINGS = [900, 1300, 1700];

/** Pevná sada diagnostiky: 6 oblastí × 3 obtížnosti (seřazeno od lehčích). */
export function diagnosticPuzzles(all: Puzzle[], seed = 2026): { area: Area; puzzle: Puzzle }[] {
  const used = new Set<string>();
  const out: { area: Area; puzzle: Puzzle; r: number }[] = [];
  for (const a of AREAS) {
    DIAG_RATINGS.forEach((r, i) => {
      const [p] = selectPuzzles(all, a.themes, [r - 100, r + 100], 1, seed + i * 31 + a.id.length, used);
      if (p) {
        used.add(p.id);
        out.push({ area: a.id, puzzle: p, r });
      }
    });
  }
  return out.sort((x, y) => x.r - y.r).map(({ area, puzzle }) => ({ area, puzzle }));
}

/** Odhad síly a zařazení z výsledků diagnostiky. */
export function diagnose(results: { area: Area; rating: number; ok: boolean }[], evalOk: number, evalN: number, date: string): Diagnosis {
  const areas: Diagnosis['areas'] = {};
  for (const r of results) {
    const a = (areas[r.area] ??= { ok: 0, n: 0 });
    a.n++;
    if (r.ok) a.ok++;
  }
  // výkonnostní rating: průměr obtížností ± 400 × (podíl úspěchu − 0,5), jako u turnajového výkonu
  const n = results.length || 1;
  const avg = results.reduce((s, r) => s + r.rating, 0) / n;
  const share = results.filter((r) => r.ok).length / n;
  const evalBonus = evalN ? (evalOk / evalN - 0.5) * 100 : 0;
  const rating = Math.round(Math.max(600, Math.min(2200, avg + 800 * (share - 0.5) + evalBonus)) / 10) * 10;
  const level: 1 | 2 | 3 = rating < 1150 ? 1 : rating < 1550 ? 2 : 3;
  return { date, rating, level, areas, eval: { ok: evalOk, n: evalN } };
}

export function weakestAreas(d: Diagnosis): Area[] {
  return (Object.entries(d.areas) as [Area, { ok: number; n: number }][])
    .filter(([, v]) => v.n && v.ok / v.n < 0.5)
    .sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n)
    .map(([k]) => k);
}
