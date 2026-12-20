// Dnešní osobní plán (kroky a jejich plnění) + řízený průchod „Spustit dnešní trénink“.
// Sdílí ho úvodní obrazovka a lišta tréninku.
import { stats, today } from './store.svelte';
import { BOOK } from '../content/book';
import { mistakes, themeStats, drill, kindTotals, kindLog, history } from './training.svelte';
import { fastShare } from './tempo';
import { buildPlan, type PlanStep } from './plan';
import { course, currentLesson } from './course.svelte';
import { LESSONS } from '../content/curriculum';

/** Kroky dnešního plánu. Volej uvnitř $derived – čte reaktivní úložiště. */
export function todaySteps(): PlanStep[] {
  void kindLog;
  const t = today();
  const day = stats.days[t] ?? { puzzles: 0, games: 0 };
  const g = drill.days[t];
  const doneToday = course.active === t;
  const l = currentLesson(LESSONS, course);
  const lesson = !course.diagnosis ? { id: 'test', title: 'Vstupní test', doneToday, diagnostic: true } : l ? { id: l.id, title: l.title, doneToday } : undefined;
  return buildPlan({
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
    nextChapter: BOOK.find((c) => !stats.chaptersRead.includes(c.id)),
    puzzleRating: stats.puzzleRating,
    lesson,
    haste: fastShare(history.filter((h) => typeof h.timedErr === 'number').slice(-20)) ?? undefined,
    dayIndex: Math.floor(new Date(t + 'T12:00:00').getTime() / 86_400_000),
  });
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
