// „Plány mistrů“: pozice z mistrovských partií, výběr plánu a přehrání pokračování. Čistá logika bez úložiště
// (obrazovka je views/MasterPlans.svelte, výsledky v `sachmat.masterPlans`).
import { Chess } from 'chess.js';
import { FAMOUS_GAMES, type FamousGame } from '../content/games';
import { MASTER_PLANS, type MasterPlanExercise } from '../content/masterPlans';
import { PLAN_GAMES, type PlanGame } from '../content/planGames';
import { STRUCTURE_IDS, type StructureId } from './structures';

/** partie úlohy: vzorová partie z knížky (s komentářem) nebo partie z databáze mistrovských partií */
export type PlanSourceGame = FamousGame | PlanGame;
export const PLAN_SOURCE_GAMES: PlanSourceGame[] = [...FAMOUS_GAMES, ...PLAN_GAMES];
/** partie je v knížce (má komentář a vlastní stránku) */
export const isBookGame = (g: PlanSourceGame): g is FamousGame => 'notes' in g;

export interface PlanLine {
  game: PlanSourceGame;
  /** výchozí pozice úlohy */
  fen: string;
  /** strana na tahu (za tu hráč vybírá plán) */
  side: 'w' | 'b';
  /** pozice po každém tahu pokračování (fens[0] = výchozí) */
  fens: string[];
  /** tahy pokračování v anglické SAN */
  sans: string[];
  /** poslední tah k vyznačení na desce (pro fens[i]) */
  lasts: ([string, string] | null)[];
  /** číslo tahu prvního tahu pokračování (např. 11 pro „11.Vab1“) */
  firstMoveNo: number;
}

/**
 * Pozice a pokračování úlohy z tahů partie. Nelegální tah (chyba v datech) vyhodí výjimku – test ji
 * zachytí dřív, než se úloha dostane k hráči.
 */
export function planLine(ex: MasterPlanExercise, games: PlanSourceGame[] = PLAN_SOURCE_GAMES): PlanLine {
  const game = games.find((g) => g.id === ex.game);
  if (!game) throw new Error(`Úloha ${ex.id}: partie ${ex.game} neexistuje`);
  if (ex.ply + ex.length > game.moves.length) throw new Error(`Úloha ${ex.id}: pokračování je delší než partie`);
  const c = new Chess();
  let last: [string, string] | null = null;
  for (let i = 0; i < ex.ply; i++) {
    const m = c.move(game.moves[i]);
    last = [m.from, m.to];
  }
  const fen = c.fen();
  const fens = [fen];
  const sans: string[] = [];
  const lasts: ([string, string] | null)[] = [last];
  for (let i = ex.ply; i < ex.ply + ex.length; i++) {
    const m = c.move(game.moves[i]);
    sans.push(m.san);
    fens.push(c.fen());
    lasts.push([m.from, m.to]);
  }
  return { game, fen, side: fen.split(' ')[1] as 'w' | 'b', fens, sans, lasts, firstMoveNo: Math.floor(ex.ply / 2) + 1 };
}

/** Popisek tahu pokračování: „11. Vab1“ nebo „11… Jg6“ (san už v české notaci). */
export function moveLabel(ply: number, san: string): string {
  return `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '…'} ${san}`;
}

export { cleanResults, recordAttempt, mergeResults, type PlanResult, type PlanResults } from './masterPlanResults';
import type { PlanResults } from './masterPlanResults';

// ---------- výběr úloh ----------

/** Filtr z adresy (#/trenink/najdi-plan/<struktura>); neznámá hodnota = všechny úlohy. */
export function parseStructure(s: string | undefined | null): StructureId | null {
  return STRUCTURE_IDS.includes(s as StructureId) ? (s as StructureId) : null;
}

/** Úlohy (volitelně jen jedné struktury) od lehčích; v rámci úrovně v pořadí ze seznamu. */
export function planQueue(list: MasterPlanExercise[] = MASTER_PLANS, structure: StructureId | null = null): MasterPlanExercise[] {
  return list
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !structure || p.structure === structure)
    .sort((x, y) => x.p.level - y.p.level || x.i - y.i)
    .map(({ p }) => p);
}

/**
 * Která úloha je na řadě po úloze na místě `after`: nejdřív nedořešené, potom ty, které hráč netrefil
 * napoprvé, nakonec další v pořadí (opakování). Prázdná fronta → -1.
 */
export function pickNext(queue: MasterPlanExercise[], results: PlanResults, after = -1): number {
  if (!queue.length) return -1;
  const order = queue.map((_, i) => (after + 1 + i) % queue.length);
  return order.find((i) => !results[queue[i].id]?.done) ?? order.find((i) => !results[queue[i].id]?.first) ?? order[0];
}

export interface PlanProgress {
  total: number;
  /** dořešené */
  done: number;
  /** trefené napoprvé */
  first: number;
}

export function planProgress(queue: MasterPlanExercise[], results: PlanResults): PlanProgress {
  return {
    total: queue.length,
    done: queue.filter((p) => results[p.id]?.done).length,
    first: queue.filter((p) => results[p.id]?.first).length,
  };
}
