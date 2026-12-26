// Čistá logika kurzu (odemykání, výběr úloh, diagnostika) – testovatelná bez prohlížeče.
import { seeded } from './drillutil';
import type { Puzzle } from '../content/puzzles';

export type Area = 'pozornost' | 'dvojity' | 'mat' | 'kombinace' | 'propocet' | 'koncovka';

/** od této síly (na stupnici ratingu úloh) začíná hráč částí 4 kurzu – pro pokročilé (0.98) */
export const LEVEL_4 = 2000;

export interface Diagnosis {
  date: string;
  rating: number;
  level: 1 | 2 | 3 | 4;
  areas: Partial<Record<Area, { ok: number; n: number }>>;
  eval: { ok: number; n: number };
  /**
   * Přizpůsobivý test (od 0.31): `rating` je odhad na stupnici ratingu úloh, `se` jeho směrodatná chyba
   * a `lo`–`hi` rozsah (90 %). Starší testy tyhle údaje nemají a jejich `rating` je hrubé skóre 850–1750.
   */
  se?: number;
  lo?: number;
  hi?: number;
}

export interface LessonState {
  status: 'started' | 'passed';
  /** vyřešené úlohy v procvičování */
  practice: number;
  tries: number;
  best?: number;
  passedAt?: string;
  /** dny úspěšných opakování lekce (3, 10 a 30 dní po splnění) */
  reviews?: string[];
  /** den posledního neúspěšného opakování */
  reviewFail?: string;
  /**
   * den prvního úspěšného testu (od 0.41). Lekce je splněná až druhým úspěšným testem v jiný den – jeden
   * úspěch z šesti úloh je často náhoda (content.md 2.2). Další lekce se otevře už po prvním.
   */
  firstOk?: string;
}

export type TestOutcome = 'passed' | 'first' | 'fail';

/**
 * Zapíše výsledek testu lekce do jejího stavu. Vrací 'first' po prvním úspěchu (lekce čeká na potvrzení jindy),
 * 'passed', když je lekce splněná (druhý úspěch v jiný den, nebo už splněná byla), jinak 'fail'.
 */
export function applyTest(st: LessonState, score: number, pass: number, today: string): TestOutcome {
  st.tries++;
  st.best = Math.max(st.best ?? 0, score);
  if (score < pass) return 'fail';
  if (st.status === 'passed') return 'passed';
  if (st.firstOk && st.firstOk !== today) {
    st.status = 'passed';
    st.passedAt = today;
    return 'passed';
  }
  st.firstOk ??= today;
  return 'first';
}

/** Lekce s jedním úspěšným testem, které čekají na potvrzení; `today` omezí na ty, které jde potvrdit už dnes. */
export function awaitingConfirm<T extends LessonLike>(lessons: T[], s: CourseState, today?: string): T[] {
  return lessons.filter((l) => {
    const st = s.lessons[l.id];
    return !!st?.firstOk && st.status !== 'passed' && (today === undefined || st.firstOk < today);
  });
}

export interface CourseState {
  lessons: Record<string, LessonState>;
  /** den poslední aktivity v kurzu (procvičování, test, diagnostika) */
  active?: string;
  diagnosis?: Diagnosis;
  /** všechny dokončené testy (nejstarší první, nejvýš 12) – ať je vidět vývoj */
  diagHistory?: Diagnosis[];
  /** kolik testů hráč dokončil (historie drží jen 12 posledních a jeden na den) – podle toho se losuje další sada */
  diagCount?: number;
  /** úlohy a pozice, které už hráč v testech viděl – další test je nepoužije */
  diagUsed?: DiagUsed;
}

/** Co už bylo v testech: id úloh a indexy pozic k ohodnocení (nejstarší první). */
export interface DiagUsed {
  puzzles: string[];
  evals: number[];
}

/** kolik minut vstupní / kontrolní test zabere (18 úloh na jeden pokus + 6 pozic) – stejné číslo v plánu i v textech */
export const DIAG_MINUTES = 15;
/** po kolika dnech má smysl test zopakovat */
export const RETEST_DAYS = 28;
const MAX_DIAG = 12;

/** Všechny testy podle data; starší data (jen poslední test) se doplní. */
export function diagHistoryOf(c: Pick<CourseState, 'diagnosis' | 'diagHistory'>): Diagnosis[] {
  const byDate = new Map<string, Diagnosis>();
  for (const d of c.diagHistory ?? []) if (d?.date) byDate.set(d.date, d);
  if (c.diagnosis?.date) byDate.set(c.diagnosis.date, c.diagnosis);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Počet dokončených testů (starší data bez počítadla: délka historie). */
export function diagCountOf(c: Pick<CourseState, 'diagnosis' | 'diagHistory' | 'diagCount'>): number {
  return Math.max(c.diagCount ?? 0, diagHistoryOf(c).length);
}

/** Přidá výsledek testu do historie (jeden test na den, nejvýš 12 posledních). */
export function addDiagnosis(c: CourseState, d: Diagnosis): void {
  c.diagCount = diagCountOf(c) + 1;
  const list = diagHistoryOf(c).filter((x) => x.date !== d.date);
  list.push(d);
  c.diagHistory = list.sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_DIAG);
  c.diagnosis = d;
}

/** Kolik dní uplynulo od posledního testu; null, když žádný není. */
export function daysSinceDiagnosis(c: Pick<CourseState, 'diagnosis'>, today: string): number | null {
  if (!c.diagnosis?.date) return null;
  const ms = new Date(today + 'T12:00:00').getTime() - new Date(c.diagnosis.date + 'T12:00:00').getTime();
  return Math.max(0, Math.round(ms / 86_400_000));
}

export function retestDue(c: Pick<CourseState, 'diagnosis'>, today: string): boolean {
  const d = daysSinceDiagnosis(c, today);
  return d !== null && d >= RETEST_DAYS;
}

export interface DiagChange {
  id: string;
  label: string;
  /** úspěšnost v procentech minule a teď */
  before: number;
  now: number;
  dir: 1 | 0 | -1;
}

/** Porovnání dvou testů po oblastech (jen oblasti, které jsou v obou). */
export function compareDiagnoses(prev: Diagnosis, cur: Diagnosis, labels: { id: Area; label: string }[]): DiagChange[] {
  type R = { ok: number; n: number } | undefined;
  const pct = (r: R) => (r && r.n ? Math.round((r.ok / r.n) * 100) : null);
  // jedna úloha ze tří je 33 bodů: šipku dostane jen rozdíl aspoň o dvě úlohy ze tří (nebo o polovinu u víc úloh)
  // Přizpůsobivý test dává každému úlohy na jeho úrovni, takže úspěšnost v oblasti se drží kolem poloviny a mezi
  // dvěma testy se nedá porovnat – šipky by tu byly náhoda (druhá kontrola, S3). Šipku dostanou jen starší testy.
  const adaptive = cur.se !== undefined || prev.se !== undefined;
  const dir = (x: R, y: R, b: number, n: number): 1 | 0 | -1 => (!adaptive && Math.min(x?.n ?? 0, y?.n ?? 0) >= 3 && Math.abs(n - b) >= 50 ? (n > b ? 1 : -1) : 0);
  const out: DiagChange[] = [];
  for (const a of labels) {
    const b = pct(prev.areas[a.id]);
    const n = pct(cur.areas[a.id]);
    if (b === null || n === null) continue;
    out.push({ id: a.id, label: a.label.split(' (')[0], before: b, now: n, dir: dir(prev.areas[a.id], cur.areas[a.id], b, n) });
  }
  const eb = pct(prev.eval);
  const en = pct(cur.eval);
  if (eb !== null && en !== null) out.push({ id: 'eval', label: 'Hodnocení pozice', before: eb, now: en, dir: dir(prev.eval, cur.eval, eb, en) });
  return out;
}

export interface LessonLike {
  id: string;
  level: 1 | 2 | 3 | 4;
}

/** Index první lekce, od které hráč podle diagnostiky začíná (lekce před ní jsou přeskočené). */
export function startIndex(lessons: LessonLike[], s: CourseState): number {
  const lvl = s.diagnosis?.level ?? 1;
  const i = lessons.findIndex((l) => l.level >= lvl);
  return i < 0 ? 0 : i;
}

/** část kurzu pro pokročilé: samostatná témata, otevřená komukoli bez ohledu na postup částmi 1–3 */
export const OPEN_LEVEL = 4;

/** Lekce je otevřená: první, přeskočená diagnostikou, už rozpracovaná, předchozí je splněná, nebo patří do části 4. */
export function isUnlocked(lessons: LessonLike[], id: string, s: CourseState): boolean {
  const i = lessons.findIndex((l) => l.id === id);
  if (i < 0) return false;
  if (i <= startIndex(lessons, s)) return true;
  if (s.lessons[id]) return true;
  // pokročilý hráč nemusí projít 24 lekcí pro začínající, aby se dostal k těžké látce
  if (lessons[i].level === OPEN_LEVEL) return true;
  const prev = s.lessons[lessons[i - 1].id];
  // dál se smí už po prvním úspěšném testu (potvrzení přijde jindy) – hráč nemá čekat den na další lekci
  return prev?.status === 'passed' || !!prev?.firstOk;
}

export function isSkipped(lessons: LessonLike[], id: string, s: CourseState): boolean {
  const i = lessons.findIndex((l) => l.id === id);
  return i >= 0 && i < startIndex(lessons, s) && s.lessons[id]?.status !== 'passed';
}

/** Lekce, na které hráč právě je: první otevřená a nesplněná od místa startu. */
export function currentLesson<T extends LessonLike>(lessons: T[], s: CourseState): T | undefined {
  const from = startIndex(lessons, s);
  const open = lessons.slice(from).filter((l) => s.lessons[l.id]?.status !== 'passed' && isUnlocked(lessons, l.id, s));
  // lekce, která jen čeká na potvrzení testu, hráče nezdržuje: na řadě je první bez úspěšného testu
  return open.find((l) => !s.lessons[l.id]?.firstOk) ?? open[0];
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
  { id: 'dvojity', label: 'Dvojí úder, vazba, obrácená vazba', themes: ['fork', 'pin', 'skewer', 'discoveredAttack'] },
  { id: 'mat', label: 'Matové útoky', themes: ['mateIn2', 'backRankMate', 'mateIn3'] },
  { id: 'kombinace', label: 'Kombinace a oběti', themes: ['sacrifice', 'deflection', 'attraction', 'capturingDefender'] },
  { id: 'propocet', label: 'Propočet (mezitah, tichý tah)', themes: ['intermezzo', 'quietMove', 'xRayAttack', 'defensiveMove'] },
  { id: 'koncovka', label: 'Koncovky', themes: ['pawnEndgame', 'rookEndgame', 'endgame'] },
];
export const DIAG_RATINGS = [900, 1300, 1700];

/** Sada úloh diagnostiky: 6 oblastí × 3 obtížnosti (seřazeno od lehčích), bez úloh z `exclude`. */
export function diagnosticPuzzles(all: Puzzle[], seed = DIAG_SEED, exclude: Iterable<string> = []): { area: Area; puzzle: Puzzle }[] {
  const used = new Set<string>(exclude);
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

// ---------- každý test jiný ----------
/** semínka prvního testu (první test je stejný jako před zavedením střídání) */
const DIAG_SEED = 2026;
const DIAG_EVAL_SEED = 7;
/** kolik pozic k ohodnocení je v jednom testu */
export const DIAG_EVALS = 6;
/** kolik použitých úloh a pozic si kurz pamatuje (přes 20 testů; pak se smí vrátit ty nejstarší) */
const MAX_USED_PUZZLES = 400;
const MAX_USED_EVALS = 240;

/** Vylosuje `n` indexů z `total` mimo `exclude` (když jich tolik nových není, bere ze všech). */
export function pickIndexes(total: number, exclude: Set<number>, n: number, rnd: () => number): number[] {
  const all = Array.from({ length: total }, (_, i) => i);
  const fresh = all.filter((i) => !exclude.has(i));
  const pool = fresh.length >= n ? fresh : all;
  const out: number[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

/**
 * Co hráč v dosavadních testech viděl. Starší data to neukládala: všechny tehdejší testy byly
 * stejná sada (semínko prvního testu), takže se dá dopočítat.
 */
export function diagUsedOf(c: Pick<CourseState, 'diagnosis' | 'diagHistory' | 'diagCount' | 'diagUsed'>, all: Puzzle[], evalTotal: number): DiagUsed {
  if (c.diagUsed) return { puzzles: [...(c.diagUsed.puzzles ?? [])], evals: [...(c.diagUsed.evals ?? [])] };
  if (!diagCountOf(c)) return { puzzles: [], evals: [] };
  return {
    puzzles: diagnosticPuzzles(all, DIAG_SEED).map((x) => x.puzzle.id),
    evals: pickIndexes(evalTotal, new Set(), DIAG_EVALS, seeded(DIAG_EVAL_SEED)),
  };
}

/**
 * Sada pro další test: losuje se podle počtu dokončených testů a vynechá všechno, co už v testech bylo
 * (a úlohy z `seen`, které hráč zná z tréninku). Stejný stav kurzu = stejná sada.
 */
export function drawDiagnostic(
  c: Pick<CourseState, 'diagnosis' | 'diagHistory' | 'diagCount' | 'diagUsed'>,
  all: Puzzle[],
  evalTotal: number,
  seen: Iterable<string> = [],
): { puzzles: { area: Area; puzzle: Puzzle }[]; evals: number[] } {
  const n = diagCountOf(c);
  const used = diagUsedOf(c, all, evalTotal);
  return {
    puzzles: diagnosticPuzzles(all, DIAG_SEED + n * 101, [...used.puzzles, ...seen]),
    evals: pickIndexes(evalTotal, new Set(used.evals), DIAG_EVALS, seeded(DIAG_EVAL_SEED + n * 13)),
  };
}

/** Zapíše úlohy a pozice, které hráč v testu viděl (bez duplicit, nejstarší se časem zapomenou). */
export function markDiagnosticUsed(c: CourseState, puzzles: string[], evals: number[]): void {
  const prev = c.diagUsed ?? { puzzles: [], evals: [] };
  c.diagUsed = {
    puzzles: [...new Set([...(prev.puzzles ?? []), ...puzzles])].slice(-MAX_USED_PUZZLES),
    evals: [...new Set([...(prev.evals ?? []), ...evals])].slice(-MAX_USED_EVALS),
  };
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
  const level: 1 | 2 | 3 | 4 = rating < 1150 ? 1 : rating < 1550 ? 2 : rating < LEVEL_4 ? 3 : 4;
  return { date, rating, level, areas, eval: { ok: evalOk, n: evalN } };
}

export function weakestAreas(d: Diagnosis): Area[] {
  return (Object.entries(d.areas) as [Area, { ok: number; n: number }][])
    .filter(([, v]) => v.n && v.ok / v.n < 0.5)
    .sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n)
    .map(([k]) => k);
}
