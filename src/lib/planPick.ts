// Strategické úlohy „Vyber nejlepší plán“: výběr podle tématu nebo „Mix“ ze všech témat.
// Čistá logika (bez úložiště) – pořadí úloh, která úloha je na řadě a postup v tématech.
import { PLAN_THEMES, type PlanPuzzle, type PlanTheme } from '../content/plans';

export type PlanChoice = PlanTheme | 'mix';

/** výsledky úloh tak, jak jsou uložené (sachmat.plans): id → správně napoprvé */
export type PlanDone = Record<string, boolean>;

/** Volba z adresy (#/trenink/plany/<téma>); cokoli neznámého je Mix. */
export function parseChoice(s: string | undefined | null): PlanChoice {
  return PLAN_THEMES.some((t) => t.id === s) ? (s as PlanTheme) : 'mix';
}

/** Malý generátor náhodných čísel se semínkem z textu – stejný text dá vždy stejné pořadí. */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Úlohy vybrané volby v pořadí, v jakém se nabízejí: vždy od lehčích. V tématu zůstává pořadí ze seznamu,
 * Mix témata promíchá – podle dne, takže obnovení stránky pořadí nezmění a zítra je jiné.
 */
export function planQueue(puzzles: PlanPuzzle[], choice: PlanChoice, day: string): PlanPuzzle[] {
  let list = choice === 'mix' ? [...puzzles] : puzzles.filter((p) => p.theme === choice);
  if (choice === 'mix') {
    const rnd = seeded(day);
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  // řazení je stabilní: v rámci úrovně zůstává pořadí z předchozího kroku
  list = list.map((p, i) => ({ p, i })).sort((x, y) => x.p.level - y.p.level || x.i - y.i).map((x) => x.p);
  return list;
}

/**
 * Která úloha z fronty je na řadě (index), když poslední byla na místě `after`: nejdřív dosud neřešené,
 * potom chybně řešené, nakonec prostě další v pořadí (opakování). Prázdná fronta → -1.
 */
export function pickPlan(queue: PlanPuzzle[], done: PlanDone, after = -1): number {
  if (!queue.length) return -1;
  const order = queue.map((_, i) => (after + 1 + i) % queue.length);
  return order.find((i) => !(queue[i].id in done)) ?? order.find((i) => done[queue[i].id] === false) ?? order[0];
}

export interface PlanProgress {
  /** vyřešeno správně */
  solved: number;
  /** zkoušeno (správně i chybně) */
  tried: number;
  total: number;
}

/** Postup v každém tématu a celkem (klíč „mix“). */
export function planProgress(puzzles: PlanPuzzle[], done: PlanDone): Record<PlanChoice, PlanProgress> {
  const out = { mix: { solved: 0, tried: 0, total: 0 } } as Record<PlanChoice, PlanProgress>;
  for (const t of PLAN_THEMES) out[t.id] = { solved: 0, tried: 0, total: 0 };
  for (const p of puzzles) {
    for (const k of p.theme ? ([p.theme, 'mix'] as const) : (['mix'] as const)) {
      out[k].total++;
      if (p.id in done) out[k].tried++;
      if (done[p.id] === true) out[k].solved++;
    }
  }
  return out;
}

/**
 * Možnosti úlohy v pořadí, ve kterém se ukážou. V datech je správný plán vždy první (píše se tak nejsnáz);
 * do 0.99 se tak i zobrazoval a správná odpověď byla pokaždé ta horní. Pořadí je pevné pro danou úlohu
 * (podle jejího id), takže se při opakování nemění, ale mezi úlohami se správná odpověď střídá.
 */
export function shuffleOptions<T extends { id: string; options: unknown[] }>(p: T): T {
  const rnd = seeded('moznosti:' + p.id);
  const keyed = p.options.map((o) => ({ o, r: rnd() })).sort((a, b) => a.r - b.r);
  return { ...p, options: keyed.map((k) => k.o) };
}
