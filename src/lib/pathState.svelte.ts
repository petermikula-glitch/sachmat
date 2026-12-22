// Stav hráče pro Cestu (co má hotové) z úložišť aplikace – společné pro obrazovku Cesta a přehled Tréninku.
import { cleanResults } from './masterPlanResults';
import { guessStats } from './drills.svelte';
import { rated } from './ratedLog.svelte';
import { course } from './course.svelte';
import { stats } from './store.svelte';
import { endgameProgress } from './training.svelte';
import { kv } from './kv';
import type { PathState } from './path';
import type { StepProgress } from './firstSteps';
import { firstUnitsDone, isNovice } from './firstStepsState';

function readJson(key: string): unknown {
  try {
    return JSON.parse(kv.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function firstStepsProgress(): StepProgress {
  try {
    return JSON.parse(kv.getItem('sachmat.firstSteps') ?? '{}');
  } catch {
    return {};
  }
}

/** Volej uvnitř $derived – čte reaktivní úložiště (První kroky se čtou při volání). */
export function pathStateNow(): PathState {
  const steps = firstStepsProgress();
  const lessonsPassed = new Set(Object.entries(course.lessons).filter(([, s]) => s.status === 'passed').map(([id]) => id));
  return {
    lessonsPassed,
    chaptersRead: new Set(stats.chaptersRead),
    endgamesSolved: new Set(Object.entries(endgameProgress).filter(([, e]) => e.solved > 0).map(([id]) => id)),
    stepsDone: firstUnitsDone(steps),
    goals: {
      'najdi-plan': Object.values(cleanResults(readJson('sachmat.masterPlans'))).filter((r) => r.done).length,
      'hadej-tah': Object.keys(guessStats).length,
      'tezke-ulohy': rated.log.puzzles.filter((p) => p.w === 1 && p.r >= 2000).length,
      'merene-partie': rated.log.games.length,
    },
    novice: isNovice(steps, { puzzleRating: stats.puzzleRating, games: stats.games, lessonsPassed: lessonsPassed.size, puzzlesDone: stats.puzzlesSolved + stats.puzzlesFailed }),
  };
}
