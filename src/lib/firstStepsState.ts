// První kroky: přehled postupu pro Cestu a denní plán (které okruhy jsou hotové, co je na řadě).
// Čistá logika nad úlohami z firstSteps (tahy figur) a firstRules (pravidla).
import { STEP_UNITS, type StepProgress } from './firstSteps';
import { RULE_UNITS, SPECIAL_UNITS, NOTATION_UNITS } from './firstRules';

/** všechny okruhy Prvních kroků v pořadí: id okruhu, název a id jeho úloh */
export const FIRST_UNITS: { id: string; title: string; tasks: string[] }[] = [
  ...STEP_UNITS.map((u) => ({ id: u.piece as string, title: u.title, tasks: u.tasks.map((t) => t.id) })),
  ...[...RULE_UNITS, ...SPECIAL_UNITS, ...NOTATION_UNITS].map((u) => ({ id: u.id, title: u.title, tasks: u.tasks.map((t) => t.id) })),
];
export const FIRST_TASK_IDS = FIRST_UNITS.flatMap((u) => u.tasks);

/** hotové okruhy (všechny úlohy okruhu splněné) */
export function firstUnitsDone(p: StepProgress): Set<string> {
  return new Set(FIRST_UNITS.filter((u) => u.tasks.every((t) => (p[t] ?? 0) > 0)).map((u) => u.id));
}

/** první nesplněná úloha a okruh, do kterého patří; null = všechno hotovo */
export function firstNext(p: StepProgress): { id: string; unit: string } | null {
  for (const u of FIRST_UNITS) {
    const t = u.tasks.find((x) => !((p[x] ?? 0) > 0));
    if (t) return { id: t, unit: u.title };
  }
  return null;
}

/**
 * Je hráč úplný začátečník? Zvolil to při prvním spuštění (nejlehčí úlohy, žádná odehraná partie ani splněná
 * lekce), nebo má První kroky rozdělané.
 */
export function isNovice(p: StepProgress, s: { puzzleRating: number; games: number; lessonsPassed: number; puzzlesDone: number }): boolean {
  const done = FIRST_TASK_IDS.filter((id) => (p[id] ?? 0) > 0).length;
  if (done >= FIRST_TASK_IDS.length) return false;
  if (done > 0) return true;
  return s.puzzleRating <= 600 && s.games === 0 && s.lessonsPassed === 0 && s.puzzlesDone === 0;
}
