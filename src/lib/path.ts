// Cesta: co je na kterém stupni hotové a na kterém stupni hráč je. Čistá logika; obrazovka je views/Path.svelte.
import { PATH, PATH_GOALS, type PathItem, type PathStage } from '../content/path';

export interface PathState {
  /** splněné lekce kurzu (id) */
  lessonsPassed: Set<string>;
  /** přečtené kapitoly knížky (id) */
  chaptersRead: Set<string>;
  /** koncovky zvládnuté aspoň jednou (id) */
  endgamesSolved: Set<string>;
  /** výkonové cíle stupně 5: id cíle → kolik má hráč splněno (content/path PATH_GOALS) */
  goals?: Record<string, number>;
  /** dokončené okruhy Prvních kroků (písmeno figury nebo id okruhu pravidel) */
  stepsDone?: Set<string>;
  /**
   * Hráč je úplný začátečník (zvolil to při prvním spuštění, nebo má První kroky rozdělané). Kdo začátečník není,
   * má stupeň 0 za splněný – nikdo, kdo hrát umí, nemá být posílán učit se tahy figur.
   */
  novice?: boolean;
}

export function itemDone(it: PathItem, s: PathState): boolean {
  if (it.kind === 'step') return !!s.stepsDone?.has(it.id);
  if (it.kind === 'goal') return (s.goals?.[it.id] ?? 0) >= (PATH_GOALS[it.id]?.need ?? Infinity);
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
      // stupeň 0 (První kroky) chce všechny okruhy; kdo není začátečník, má ho splněný
      complete: stage.n === 0 ? done === stage.items.length || !s.novice : !lessonsLeft && done >= Math.ceil(stage.items.length * STAGE_DONE_SHARE),
      next: order.find((it) => !itemDone(it, s)) ?? null,
    };
  });
}

/** Stupeň, na kterém hráč pracuje: první nehotový (po posledním hotovém zůstává poslední). */
export function currentStage(progress: StageProgress[]): StageProgress {
  return progress.find((p) => !p.complete) ?? progress[progress.length - 1];
}

/**
 * Stupeň, který odpovídá odhadu síly (Lichess rapid); null, když síla není známá. Může se lišit od stupně,
 * na kterém hráč pracuje – silnější hráč může nižší stupně projít rychle, nebo je přeskočit.
 */
export function stageByStrength(strength: number | null, path: PathStage[] = PATH): PathStage | null {
  if (strength === null) return null;
  // stupeň 0 se podle síly nepřiřazuje – slabý odhad neznamená, že hráč neumí táhnout
  const rated = path.filter((st) => st.n > 0);
  return [...rated].reverse().find((st) => strength >= st.range[0]) ?? rated[0];
}

/**
 * Stupeň Cesty, do kterého lekce kurzu patří (undefined = lekce na cestě není). Kurz má tři části, Cesta pět
 * stupňů; aby hráč neviděl dvě různá číslování „stupňů“, kurz u lekce ukazuje stupeň Cesty a svým oddílům říká části.
 */
export function stageOfLesson(lessonId: string, path: PathStage[] = PATH): PathStage | undefined {
  return path.find((st) => st.items.some((it) => it.kind === 'lesson' && it.id === lessonId));
}

