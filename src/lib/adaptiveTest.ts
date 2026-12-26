// Přizpůsobivý vstupní a kontrolní test (0.31). Dřív měl test 18 úloh pevných obtížností a uměl vrátit jen
// 850–1750; nováčka od průměrného hráče nerozlišil a silného hráče taky ne (algorithms.md F2.1). Teď se
// obtížnost další úlohy řídí dosavadními odpověďmi a výsledek je odhad s rozsahem.
// Čistá logika: výběr další úlohy, odhad síly a kdy skončit. Obrazovka je views/Diagnostic.svelte.
import type { Puzzle } from '../content/puzzles';
import { AREAS, LEVEL_4, type Area, type Diagnosis } from './courseutil';
import { seeded } from './drillutil';

export interface TestAnswer {
  area: Area;
  /** rating úlohy */
  rating: number;
  ok: boolean;
}

/** nejmíň a nejvíc úloh v testu */
export const TEST_MIN_ITEMS = 12;
export const TEST_MAX_ITEMS = 18;
/** test skončí dřív, když je odhad takhle přesný (směrodatná chyba v bodech) */
export const TEST_STOP_SE = 85;
/** rozsah, ve kterém test hledá */
export const TEST_FLOOR = 400;
export const TEST_CEIL = 2400;
/** slabá výchozí představa o hráči: střed = odkud test začíná, šířka v bodech */
export const PRIOR_SD = 400;
/** kroky „schodiště“ u prvních odpovědí, než je z čeho počítat odhad */
const STAIR = [250, 200, 150];

const K = Math.LN10 / 400;
const clamp = (v: number, lo = TEST_FLOOR, hi = TEST_CEIL) => Math.max(lo, Math.min(hi, v));
const pSolve = (theta: number, rating: number) => 1 / (1 + Math.pow(10, (rating - theta) / 400));

/**
 * Odhad síly na stupnici ratingu úloh: nejpravděpodobnější hodnota podle Elo modelu (šance vyřešit úlohu
 * podle rozdílu ratingů) se slabou výchozí představou kolem `start`. Vrací střed a směrodatnou chybu.
 */
export function estimate(answers: TestAnswer[], start: number): { theta: number; se: number } {
  let theta = start;
  const prior = 1 / PRIOR_SD ** 2;
  for (let it = 0; it < 30; it++) {
    let grad = -(theta - start) * prior;
    let info = prior;
    for (const a of answers) {
      const p = pSolve(theta, a.rating);
      grad += K * ((a.ok ? 1 : 0) - p);
      info += K * K * p * (1 - p);
    }
    const step = grad / info;
    theta += Math.max(-300, Math.min(300, step));
    if (Math.abs(step) < 0.05) break;
  }
  let info = prior;
  for (const a of answers) {
    const p = pSolve(theta, a.rating);
    info += K * K * p * (1 - p);
  }
  return { theta, se: 1 / Math.sqrt(info) };
}

/** Obtížnost další úlohy: první odpovědi po schodech (nahoru po úspěchu, dolů po chybě), pak podle odhadu. */
export function nextTarget(answers: TestAnswer[], start: number): number {
  if (answers.length < STAIR.length) {
    let t = clamp(start);
    answers.forEach((a, i) => (t = clamp(t + (a.ok ? STAIR[i] : -STAIR[i]))));
    return t;
  }
  return clamp(estimate(answers, start).theta);
}

/** Má test skončit? Po nejvyšším počtu úloh, nebo dřív, když je odhad dost přesný. */
export function finished(answers: TestAnswer[], start: number): boolean {
  if (answers.length >= TEST_MAX_ITEMS) return true;
  return answers.length >= TEST_MIN_ITEMS && estimate(answers, start).se <= TEST_STOP_SE;
}

/** Oblast další úlohy: ta, ze které bylo zatím nejmíň úloh (při shodě podle pořadí oblastí, posunutého semínkem). */
export function nextArea(answers: TestAnswer[], seed: number): Area {
  const order = AREAS.map((a, i) => AREAS[(i + seed) % AREAS.length].id);
  const count = (id: Area) => answers.filter((a) => a.area === id).length;
  return order.reduce((best, id) => (count(id) < count(best) ? id : best), order[0]);
}

/**
 * Vybere další úlohu: z oblasti, která je na řadě, co nejblíž cílové obtížnosti, mimo `exclude` (úlohy z dřívějších
 * testů, z tréninku a z tohoto testu). U nejslabších hráčů (cíl pod 750) bere úlohy na pozornost – mat jedním
 * tahem a figura zadarmo jsou jediné, co má smysl dávat někomu, kdo se teprve učí. Stejný stav = stejná úloha.
 */
export function pickPuzzle(all: Puzzle[], answers: TestAnswer[], start: number, exclude: Set<string>, seed: number): { area: Area; puzzle: Puzzle } | null {
  const target = nextTarget(answers, start);
  const area = target < 750 ? 'pozornost' : nextArea(answers, seed);
  const themes = AREAS.find((a) => a.id === area)!.themes;
  const fit = all.filter((p) => p.source !== 'vlastni' && !exclude.has(p.id));
  const inArea = fit.filter((p) => p.tags.some((t) => themes.includes(t)));
  const rnd = seeded(seed * 7919 + answers.length * 104729 + Math.round(target));
  for (const pool of [inArea, fit]) {
    for (const w of [60, 120, 250, 5000]) {
      const near = pool.filter((p) => Math.abs(p.rating - target) <= w).sort((a, b) => (a.id < b.id ? -1 : 1));
      if (near.length) return { area: pool === inArea ? area : areaOf(near[0]), puzzle: near[Math.floor(rnd() * Math.min(near.length, 12))] };
    }
  }
  return null;
}

function areaOf(p: Puzzle): Area {
  return AREAS.find((a) => p.tags.some((t) => a.themes.includes(t)))?.id ?? 'kombinace';
}

/** Výsledek testu: střed, směrodatná chyba a rozsah (90 %), zaokrouhleno na desítky. */
export function testResult(answers: TestAnswer[], start: number): { rating: number; se: number; lo: number; hi: number } {
  const e = estimate(answers, start);
  const r10 = (v: number) => Math.round(v / 10) * 10;
  return { rating: r10(clamp(e.theta, 300, 2600)), se: Math.round(e.se), lo: r10(Math.max(300, e.theta - 1.64 * e.se)), hi: r10(e.theta + 1.64 * e.se) };
}

/** hranice úrovní kurzu na stupnici ratingu úloh (stejné jako u dřívějšího testu) */
const LEVEL_2 = 1150;
const LEVEL_3 = 1550;

/**
 * Výsledek testu pro kurz a profil. Hodnocení pozic se do odhadu síly nepočítá (měří něco jiného než taktiku) –
 * ukazuje se zvlášť.
 */
export function diagnoseAdaptive(answers: TestAnswer[], start: number, evalOk: number, evalN: number, date: string): Diagnosis {
  const areas: Diagnosis['areas'] = {};
  for (const r of answers) {
    const a = (areas[r.area] ??= { ok: 0, n: 0 });
    a.n++;
    if (r.ok) a.ok++;
  }
  const res = testResult(answers, start);
  const level: 1 | 2 | 3 | 4 = res.rating < LEVEL_2 ? 1 : res.rating < LEVEL_3 ? 2 : res.rating < LEVEL_4 ? 3 : 4;
  return { date, rating: res.rating, level, areas, eval: { ok: evalOk, n: evalN }, se: res.se, lo: res.lo, hi: res.hi };
}
