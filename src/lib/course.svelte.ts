// Stav kurzu: lekce (rozpracovaná / splněná), výsledky testů, vstupní diagnostika a odemykání.
import { persist, today } from './store.svelte';
import { applyReview } from './teacher';
import { applyTest, type CourseState, type TestOutcome } from './courseutil';
export * from './courseutil';

function load(): CourseState {
  try {
    const raw = localStorage.getItem('sachmat.course');
    return raw ? { lessons: {}, ...JSON.parse(raw) } : { lessons: {} };
  } catch {
    return { lessons: {} };
  }
}

export const course = $state<CourseState>(load());

export function saveCourse() {
  persist('sachmat.course', course);
}

export function startLesson(id: string) {
  course.lessons[id] ??= { status: 'started', practice: 0, tries: 0 };
  saveCourse();
}

export function addPractice(id: string) {
  startLesson(id);
  course.lessons[id].practice++;
  course.active = today();
  saveCourse();
}

/** Zapíše výsledek opakování splněné lekce; vrací true, když bylo úspěšné. */
export function recordReview(id: string, solved: number, count: number): boolean {
  const st = course.lessons[id];
  if (!st) return false;
  const ok = applyReview(st, solved, today(), count);
  course.active = today();
  saveCourse();
  return ok;
}

/** Zapíše výsledek testu: 'first' = první úspěch (čeká na potvrzení jindy), 'passed' = lekce splněná, 'fail'. */
export function recordTest(id: string, score: number, pass: number): TestOutcome {
  startLesson(id);
  course.active = today();
  const outcome = applyTest(course.lessons[id], score, pass, today());
  saveCourse();
  return outcome;
}

