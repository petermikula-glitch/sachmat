// Úlohy „Plány mistrů“ (pozice z velmistrovských partií) v podobě strategické úlohy „Vyber plán“ – aby je uměl
// položit test lekce kurzu stejnou obrazovkou (PlanQuiz). Používají je strategické lekce části 4.
import { PLAN_PUZZLES, type PlanPuzzle } from '../content/plans';
import { MASTER_PLANS, type MasterPlanExercise } from '../content/masterPlans';
import { planLine } from './masterPlans';
import type { StructureId } from './structures';
import { Chess } from 'chess.js';

/** předpona id, aby se úloha z partie nespletla se strategickou úlohou stejného jména */
export const MASTER_PREFIX = 'mistr:';

/** Úloha z partie jako strategická úloha: pozice před plánem, tři plány, poučení; šipka = první tah plánu z partie. */
export function masterAsPlan(ex: MasterPlanExercise): PlanPuzzle {
  const line = planLine(ex);
  const arrows: [string, string][] = [];
  try {
    const m = new Chess(line.fen).move(line.sans[0]);
    arrows.push([m.from, m.to]);
  } catch {
    /* bez šipky */
  }
  return {
    id: MASTER_PREFIX + ex.id,
    fen: line.fen,
    side: line.side,
    title: ex.title,
    question: ex.question,
    options: ex.options.map((o) => ({ text: o.text, correct: o.correct, why: o.why })),
    idea: ex.explanation,
    arrows,
    level: ex.level,
  };
}

/** Úlohy z partií na dané pěšcové struktury. */
export function masterPlansFor(structures: StructureId[]): PlanPuzzle[] {
  return MASTER_PLANS.filter((x) => structures.includes(x.structure)).map(masterAsPlan);
}

/** Úloha podle id – strategická, nebo z partie (pro obnovení rozdělaného testu). */
export function planById(id: string): PlanPuzzle | undefined {
  if (!id.startsWith(MASTER_PREFIX)) return PLAN_PUZZLES.find((x) => x.id === id);
  const ex = MASTER_PLANS.find((x) => x.id === id.slice(MASTER_PREFIX.length));
  return ex ? masterAsPlan(ex) : undefined;
}
