// Řízený trénink („Spustit dnešní trénink“): čistý výpočet toho, kde hráč je a kam dál.
// Používá ho lišta tréninku i obrazovky cvičení (hlavní tlačítko „Další krok →“ po splnění kroku).
import type { PlanStep } from './plan';

/** Kde řízený trénink právě je: aktuální krok, jestli je splněný, kam dál a jestli je hráč na obrazovce kroku. */
export interface SessionView {
  steps: PlanStep[];
  idx: number;
  cur: PlanStep | undefined;
  curDone: boolean;
  /** další nesplněný krok (nejdřív ty za aktuálním, pak přeskočené před ním) */
  next: PlanStep | undefined;
  allDone: boolean;
  /** hráč je na obrazovce aktuálního kroku (parametry za „?“ se neporovnávají) */
  here: boolean;
}

/** Čistý výpočet stavu tréninku z kroků plánu, aktuálního kroku a adresy (`route.path`). */
export function sessionView(steps: PlanStep[], stepId: string, path: string): SessionView {
  const idx = Math.max(0, steps.findIndex((s) => s.id === stepId));
  const cur = steps[idx];
  const open = (s: PlanStep, i: number) => i !== idx && s.done < s.goal;
  return {
    steps,
    idx,
    cur,
    curDone: !!cur && cur.done >= cur.goal,
    next: steps.find((s, i) => open(s, i) && i > idx) ?? steps.find(open),
    allDone: steps.length > 0 && steps.every((s) => s.done >= s.goal),
    here: !!cur && ('#' + path).split('?')[0] === cur.href.split('?')[0],
  };
}
