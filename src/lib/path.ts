// Cesta: co je na kterém stupni hotové a na kterém stupni hráč je. Čistá logika; obrazovka je views/Path.svelte.
import { PATH, type PathItem, type PathStage } from '../content/path';

export interface PathState {
  /** splněné lekce kurzu (id) */
  lessonsPassed: Set<string>;
  /** přečtené kapitoly knížky (id) */
  chaptersRead: Set<string>;
  /** koncovky zvládnuté aspoň jednou (id) */
  endgamesSolved: Set<string>;
}

export function itemDone(it: PathItem, s: PathState): boolean {
  return it.kind === 'lesson' ? s.lessonsPassed.has(it.id) : it.kind === 'chapter' ? s.chaptersRead.has(it.id) : s.endgamesSolved.has(it.id);
}

export interface StageProgress {
  stage: PathStage;
  done: number;
  total: number;
  /** stupeň je hotový, když je splněno aspoň tolik položek (všechny lekce se počítají povinně) */
  complete: boolean;
  /** první nehotová položka – kam jít dál */
  next: PathItem | null;
}

/** podíl položek, který stačí ke splnění stupně (lekce musí být splněné všechny) */
export const STAGE_DONE_SHARE = 0.8;

export function pathProgress(s: PathState, path: PathStage[] = PATH): StageProgress[] {
  return path.map((stage) => {
    const done = stage.items.filter((it) => itemDone(it, s)).length;
    const lessonsLeft = stage.items.some((it) => it.kind === 'lesson' && !itemDone(it, s));
    // nejdřív lekce (jdou po sobě), potom čtení a koncovky
    const order = [...stage.items.filter((it) => it.kind === 'lesson'), ...stage.items.filter((it) => it.kind !== 'lesson')];
    return {
      stage,
      done,
      total: stage.items.length,
      complete: !lessonsLeft && done >= Math.ceil(stage.items.length * STAGE_DONE_SHARE),
      next: order.find((it) => !itemDone(it, s)) ?? null,
    };
  });
}

/** Stupeň, na kterém hráč pracuje: první nehotový (po čtvrtém hotovém zůstává čtvrtý). */
export function currentStage(progress: StageProgress[]): StageProgress {
  return progress.find((p) => !p.complete) ?? progress[progress.length - 1];
}

/**
 * Stupeň, který odpovídá odhadu síly (Lichess rapid); null, když síla není známá. Může se lišit od stupně,
 * na kterém hráč pracuje – silnější hráč může nižší stupně projít rychle, nebo je přeskočit.
 */
export function stageByStrength(strength: number | null, path: PathStage[] = PATH): PathStage | null {
  if (strength === null) return null;
  return [...path].reverse().find((st) => strength >= st.range[0]) ?? path[0];
}
