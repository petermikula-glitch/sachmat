// Výsledky úloh „Plány mistrů“ (`sachmat.masterPlans`): čištění, zápis pokusu a sloučení mezi zařízeními.
// Samostatně bez dalších importů, aby je synchronizace mohla použít bez načtení obsahu úloh.

export interface PlanResult {
  /** kolikrát hráč úlohu zkoušel (každé nové otevření, ve kterém vybral plán) */
  tries: number;
  /** aspoň jednou trefil správný plán napoprvé */
  first: boolean;
  /** úlohu dořešil (správný plán vybral, i když třeba až na druhý pokus) */
  done: boolean;
}
export type PlanResults = Record<string, PlanResult>;

/** Uložená data → platná podoba (staré nebo poškozené záznamy se zahodí). */
export function cleanResults(raw: unknown): PlanResults {
  const out: PlanResults = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    out[id] = { tries: Math.max(0, Math.floor(Number(r.tries) || 0)), first: r.first === true, done: r.done === true || r.first === true };
  }
  return out;
}

/** Zápis jednoho pokusu: `firstPickCorrect` = správný plán hned napoprvé. */
export function recordAttempt(results: PlanResults, id: string, firstPickCorrect: boolean): PlanResults {
  const prev = results[id] ?? { tries: 0, first: false, done: false };
  return { ...results, [id]: { tries: prev.tries + 1, first: prev.first || firstPickCorrect, done: true } };
}

/** Sloučení výsledků ze dvou zařízení: u každé úlohy víc pokusů a „vyřešeno“ z kteréhokoli. */
export function mergeResults(a: unknown, b: unknown): PlanResults {
  const x = cleanResults(a);
  const y = cleanResults(b);
  const out: PlanResults = { ...x };
  for (const [id, r] of Object.entries(y)) {
    const p = out[id];
    out[id] = p ? { tries: Math.max(p.tries, r.tries), first: p.first || r.first, done: p.done || r.done } : r;
  }
  return out;
}
