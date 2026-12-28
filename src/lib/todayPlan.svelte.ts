// Dnešní osobní plán (kroky a jejich plnění) + řízený průchod „Spustit dnešní trénink“.
// Sdílí ho úvodní obrazovka a lišta tréninku.
import { levelInput } from './profileData.svelte';
import { firstNext, isNovice } from './firstStepsState';
import { firstStepsProgress } from './pathState.svelte';
import { estimateRating } from './level';
import { provenWeak } from './themePerf';
import { rated } from './ratedLog.svelte';
import { stats, today, settings, route } from './store.svelte';
import { BOOK_INDEX, LESSON_INDEX } from '../content/contentIndex';
import { mistakes, themeStats, drill, kindTotals, kindLog, history } from './training.svelte';
import { provenHaste } from './tempo';
import { dailyPlan, planBudget, gameMinutes, dayMinutes, shiftDay, stepProgress, type DailyPlan, type DayCounters, type PlanStep, type RecentLog, type Budget, type PlanLength } from './plan';
import { planForToday, countsToday, replaceStep, hasPlanToday } from './planDay.svelte';
import { swapStep, stepHint, stepLeft, puzzleMinutes } from './plan';
export { stepHint, stepLeft };
import { course, currentLesson, awaitingConfirm } from './course.svelte';
import { dueReviews, stuckKind, cycleWeek } from './teacher';
import { cycle, transferNow } from './teacher.svelte';
import { helpfulForPlan } from './coachProgress.svelte';
import { usedToday, usage } from './usage.svelte';
import { fullLineStats, lineCalcStats } from './linedrills.svelte';
import type { SessionView } from './sessionView';

export { sessionView, type SessionView } from './sessionView';

/** Lekce k zopakování: první na řadě, nebo ta, která se dnes už opakovala. */
function lessonReviewInput(t: string) {
  const title = (id: string) => LESSON_INDEX.find((x) => x.id === id)?.title ?? id;
  for (const [id, s] of Object.entries(course.lessons)) if (s.reviews?.includes(t) || s.reviewFail === t) return { id, title: title(id), done: true };
  const due = dueReviews(course.lessons, t).find((d) => LESSON_INDEX.some((x) => x.id === d.id));
  return due ? { id: due.id, title: title(due.id), done: false } : undefined;
}

/** Lekce, kterou jde dnes potvrdit druhým úspěšným testem (nebo byla dnes potvrzena). */
function lessonConfirmInput(t: string) {
  const title = (id: string) => LESSON_INDEX.find((x) => x.id === id)?.title ?? id;
  for (const [id, s] of Object.entries(course.lessons)) if (s.passedAt === t && s.firstOk && s.firstOk < t) return { id, title: title(id), done: true };
  const due = awaitingConfirm(LESSON_INDEX, course, t)[0];
  return due ? { id: due.id, title: due.title, done: false } : undefined;
}

/** Cvičení, které vypadá, že pomáhá na nejčastější chybu (Co ti pomáhá). */
function helpfulInput(t: string) {
  const h = helpfulForPlan(t);
  return h ? { id: h.row.id, label: h.row.label, href: h.row.href, numbers: h.numbers, done: usedToday(h.row.id) } : undefined;
}

function stuckInput(t: string) {
  const r = stuckKind(transferNow(t));
  return r ? { kind: r.kind, trained: r.trained } : undefined;
}

/**
 * Posledních `n` dní (bez dneška) jako záznam pro plán: použití cvičení + dny s partií ('partie') a čtením
 * ('cteni'; „Hádej tah“ se do čtení nepočítá, je ve záznamu zvlášť).
 */
function recentLog(t: string, n = 30): RecentLog {
  const out: RecentLog = {};
  const from = shiftDay(t, -n);
  for (const [d, ids] of Object.entries(usage)) if (d >= from && d < t && ids) out[d] = { ...ids };
  for (const [d, s] of Object.entries(stats.days)) {
    if (d < from || d >= t || !s) continue;
    const day = (out[d] ??= {});
    if (s.games) day.partie = s.games;
    const reading = (s.reading ?? 0) - (day.hadej ?? 0);
    if (reading > 0) day.cteni = reading;
  }
  // partie hrané jinde (Lichess, Chess.com) jsou také partie
  for (const h of history) if (h.date >= from && h.date < t && (h.source !== 'import' || h.dated)) (out[h.date] ??= {}).partie ||= 1;
  return out;
}

/** Odhad minut tréninku po dnech (posledních 60 dní, bez dneška) – podklad pro automatickou délku plánu. */
function minutesByDay(t: string, gameMin: number): Record<string, number> {
  const out: Record<string, number> = {};
  const from = shiftDay(t, -60);
  const days = new Set([...Object.keys(usage), ...Object.keys(stats.days)]);
  for (const d of days) if (d >= from && d < t) out[d] = dayMinutes(usage[d], stats.days[d], gameMin);
  return out;
}

/** Dnešní rozpočet minut (podle nastavení, nebo automaticky). */
export function todayBudget(setting: PlanLength = settings.planMinutes ?? 'auto'): Budget {
  const t = today();
  return planBudget(setting, minutesByDay(t, gameMinutes(history)), t);
}

/** Propočet ve cvičeních: celé varianty správně (Zapiš variantu + Celá varianta zpaměti). */
function calcInput() {
  const n = lineCalcStats.total + fullLineStats.total;
  return n ? { rate: (lineCalcStats.ok + fullLineStats.perfect) / n, n } : undefined;
}

/** Dnešní plán (kroky, shrnutí, krok navíc). Volej uvnitř $derived – čte reaktivní úložiště. */
/** dní od poslední měřené partie v záznamu (null = žádná) */
/** Úplný začátečník s nedokončenými Prvními kroky → další úloha jako krok plánu. */
function firstStepsInput() {
  const steps = firstStepsProgress();
  const novice = isNovice(steps, {
    puzzleRating: stats.puzzleRating,
    games: stats.games,
    lessonsPassed: Object.values(course.lessons).filter((s) => s.status === 'passed').length,
    puzzlesDone: stats.puzzlesSolved + stats.puzzlesFailed,
  });
  return novice ? (firstNext(steps) ?? undefined) : undefined;
}

/** odhad síly pro volbu šablony plánu (null, dokud není z čeho odhadovat) */
function strengthNow(): number | null {
  // stejný vstup jako profil – včetně ratingu z Lichess / Chess.com a počtu hodnocených (ne všech) úloh
  const e = estimateRating(levelInput());
  return e.confidence > 0 ? e.rating : null;
}

const daysSince = (at: number | undefined): number | null => (at === undefined ? null : Math.max(0, Math.floor((Date.now() - at) / 86_400_000)));
function daysSinceRated(): number | null {
  return daysSince(rated.log.games.at(-1)?.at);
}

/** Dnešní stav, ze kterého se počítá splnění kroků. Volej uvnitř $derived – čte reaktivní úložiště. */
function dayCounters(t: string): DayCounters {
  const day = stats.days[t];
  const g = drill.days[t];
  const reviewed: string[] = [];
  const confirmed: string[] = [];
  for (const [id, s] of Object.entries(course.lessons)) {
    if (s.reviews?.includes(t) || s.reviewFail === t) reviewed.push(id);
    // potvrzená lekce = splněná lekce (i když ji potvrdilo jiné zařízení nebo dřívější den – krok pak nejde splnit jinak)
    if (s.status === 'passed') confirmed.push(id);
  }
  const from = new Date(t + 'T00:00:00').getTime();
  return {
    counts: countsToday(),
    used: { ...(usage[t] ?? {}) },
    guard: g ? g.ok + g.fail : 0,
    mistakes: day?.mistakes ?? 0,
    mistakesLeft: mistakes.filter((m) => m.due <= t).length,
    games: day?.games ?? 0,
    ratedGames: rated.log.games.filter((x) => x.at >= from && x.at < from + 86_400_000).length,
    diagToday: course.diagnosis?.date === t,
    reviewed,
    confirmed,
    chaptersRead: stats.chaptersRead,
    firstSteps: firstStepsProgress(),
  };
}

/**
 * Dnešní plán. Sestaví se jednou za den (a znovu jen po změně délky plánu) a uloží – přes den se nemění, ať hráč
 * plní to, co ráno viděl. Při každém volání se jen přepočítá, kolik je z kterého kroku hotovo.
 * Volej uvnitř $derived – čte reaktivní úložiště.
 */
export function todayPlan(): DailyPlan {
  const t = today();
  const plan = planForToday(String(settings.planMinutes ?? 'auto'), composePlan);
  const c = dayCounters(t);
  const fill = (s: PlanStep): PlanStep => ({ ...s, done: stepProgress(s, c) });
  return { ...plan, steps: plan.steps.map(fill), extra: plan.extra ? fill(plan.extra) : undefined };
}

/** Kroky už sestaveného dnešního plánu; když plán dnes ještě nevznikl, nic (nesestavuje ho). */
export function peekSteps(): PlanStep[] {
  return hasPlanToday(String(settings.planMinutes ?? 'auto')) ? todayPlan().steps : [];
}

/** Vymění krok za jiné cvičení ze stejné oblasti („dnes se mi do toho nechce“). Vrací false, když není čím. */
export function swapTodayStep(id: string): boolean {
  return replaceStep(id, (plan, turn) => swapStep(plan, id, strengthNow(), turn));
}

/** Jde krok vyměnit? (cvičení a partie s trenérem; chyby, lekce, čtení a hodnocené úlohy ne) */
export function canSwap(plan: DailyPlan, id: string): boolean {
  return !!swapStep(plan, id, strengthNow(), 0);
}

// ---------- průběh právě běžícího cvičení (lišta nahoře ukazuje, kolik z kola je hotovo) ----------

/** kolik z právě běžícího kola je hotovo; `total` 0 = cvičení průběh nehlásí */
export const live = $state<{ path: string; done: number; total: number; unit: string }>({ path: '', done: 0, total: 0, unit: '' });

/**
 * Cvičení hlásí průběh kola (volá se z $effect): kolik pozic / úloh / tahů z kolika. Lišta nahoře ho ukáže u kroků,
 * které se plní jedním kolem – u nich plán sám ví jen „hotovo / nehotovo“.
 */
export function reportLive(done: number, total: number, unit = '') {
  live.path = route.path.split('?')[0];
  live.done = Math.max(0, Math.min(total, done));
  live.total = Math.max(0, total);
  live.unit = unit;
}

/**
 * Shrnutí dne po splněném plánu: co hráč dnes udělal a jak to dopadlo. Jen z toho, co aplikace opravdu ví
 * (hodnocené úlohy, Strážce, partie, zopakované chyby).
 */
export function daySummary(): string[] {
  const t = today();
  const from = new Date(t + 'T00:00:00').getTime();
  const out: string[] = [];
  const pz = rated.log.puzzles.filter((x) => x.at >= from && x.at < from + 86_400_000);
  if (pz.length) {
    const ok = pz.filter((x) => x.w === 1).length;
    out.push(`Hodnocené úlohy: ${ok} z ${pz.length} správně${pz.length >= 5 ? (ok / pz.length >= 0.7 ? ' – dobrý den.' : ok / pz.length < 0.4 ? ' – dnes to drhlo, zítra budou lehčí.' : '.') : '.'}`);
  }
  const g = drill.days[t];
  if (g && g.ok + g.fail > 0) out.push(`Strážce: ${g.ok} z ${g.ok + g.fail} rozhodnutí správně.`);
  const day = stats.days[t];
  if (day?.mistakes) out.push(`Zopakované vlastní chyby: ${day.mistakes}.`);
  const gm = rated.log.games.filter((x) => x.at >= from && x.at < from + 86_400_000);
  if (gm.length) out.push(`Měřené partie: ${gm.map((x) => (x.o === 'w' ? 'výhra' : x.o === 'd' ? 'remíza' : 'prohra')).join(', ')}.`);
  else if (day?.games) out.push(`Odehrané partie: ${day.games}.`);
  const mins = Math.round(dayMinutes(usage[t], day, gameMinutes(history)));
  if (mins > 0) out.push(`Trénoval jsi asi ${mins} minut.`);
  return out;
}

/** Sestaví plán z aktuálního stavu (jednou za den – viz `todayPlan`). */
function composePlan(): DailyPlan {
  void kindLog;
  const t = today();
  const day = stats.days[t] ?? { puzzles: 0, games: 0 };
  const g = drill.days[t];
  const doneToday = course.active === t;
  const l = currentLesson(LESSON_INDEX, course);
  const lesson = !course.diagnosis ? { id: 'test', title: 'Vstupní test', doneToday, diagnostic: true } : l ? { id: l.id, title: l.title, doneToday } : undefined;
  const gameMin = gameMinutes(history);
  const budget = todayBudget();
  return dailyPlan({
    dueMistakes: mistakes.filter((m) => m.due <= t).length,
    themeStats,
    kinds: kindTotals(3),
    today: {
      puzzles: day.puzzles,
      games: day.games,
      drills: day.drills ?? 0,
      reading: day.reading ?? 0,
      guard: g ? g.ok + g.fail : 0,
      mistakesDone: day.mistakes ?? 0,
    },
    nextChapter: BOOK_INDEX.find((c) => !stats.chaptersRead.includes(c.id)),
    puzzleRating: stats.puzzleRating,
    rated: { daysSince: daysSinceRated(), games: stats.games },
    strength: strengthNow(),
    puzzleMin: puzzleMinutes(rated.log.puzzles.map((x) => x.at)),
    firstSteps: firstStepsInput(),
    ratedPuzzles: { daysSince: daysSince(rated.log.puzzles.at(-1)?.at) },
    provenWeak: provenWeak(rated.log.puzzles, stats.puzzleRating),
    lesson,
    haste: provenHaste(history.filter((h) => typeof h.timedErr === 'number').slice(-20)) ?? undefined,
    lessonReview: lessonReviewInput(t),
    lessonConfirm: lessonConfirmInput(t),
    stuck: stuckInput(t),
    helpful: helpfulInput(t),
    cycle: cycle.current && !cycle.current.closed ? { focus: cycle.current.focus, label: cycle.current.label, week: cycleWeek(cycle.current, t) } : undefined,
    dayIndex: Math.floor(new Date(t + 'T12:00:00').getTime() / 86_400_000),
    budget: budget.minutes,
    comeback: budget.comeback,
    gameMin,
    used: { ...(usage[t] ?? {}) },
    recent: recentLog(t),
    date: t,
    calc: calcInput(),
  });
}

/** Kroky dnešního plánu. Volej uvnitř $derived – čte reaktivní úložiště. */
export function todaySteps(): PlanStep[] {
  return todayPlan().steps;
}

/** Řízený trénink: běží, dokud ho hráč neukončí nebo nesplní plán (jen pro dnešek). */
const KEY = 'sachmat.session';
function loadSession(): { day: string; step: string } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return v && v.day === today() ? v : null;
  } catch {
    return null;
  }
}
export const session = $state<{ on: boolean; step: string }>({ on: !!loadSession(), step: loadSession()?.step ?? '' });

function store() {
  try {
    if (session.on) sessionStorage.setItem(KEY, JSON.stringify({ day: today(), step: session.step }));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* soukromý režim */
  }
}

/** Spustí trénink na prvním nesplněném kroku; vrací jeho odkaz. */
export function startSession(steps: PlanStep[]): string | null {
  const next = steps.find((s) => s.done < s.goal);
  if (!next) return null;
  session.on = true;
  session.step = next.id;
  store();
  return next.href;
}

export function gotoStep(id: string) {
  session.step = id;
  store();
}

export function endSession() {
  session.on = false;
  session.step = '';
  store();
}

/** Přejde na další nesplněný krok; když žádný není, trénink ukončí a vrátí se na úvodní obrazovku. */
export function goNextStep(v: SessionView) {
  // cíl si bereme z předaného stavu: po změně kroku by se „další“ přepočítal a ukazoval až o krok dál
  const target = v.next;
  if (!target) {
    endSession();
    location.hash = '/';
    return;
  }
  gotoStep(target.id);
  location.hash = target.href.slice(1);
}
