// Pozice s hodnocením Stockfishe z otevřené databáze Lichess (CC0), viz scripts/build-positions.py.
// eval – klidné pozice ze střední hry na cvičení „Hodnocení pozice“ (cp z pohledu bílého),
// win / hold – koncovky na cvičení „Technika“ (cp z pohledu strany na tahu).

import { parseDefend, type DefendPosition } from '../lib/defend';

export interface EvalPosition {
  fen: string;
  cp: number;
  best: string;
  depth: number;
}

export interface PositionSet {
  eval: EvalPosition[];
  win: EvalPosition[];
  hold: EvalPosition[];
}

let cache: Promise<PositionSet> | null = null;

export function loadPositions(): Promise<PositionSet> {
  cache ??= fetch('/data/positions.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d) => ({ eval: d.eval ?? [], win: d.win ?? [], hold: d.hold ?? [] }))
    .catch(() => {
      cache = null;
      return { eval: [], win: [], hold: [] };
    });
  return cache;
}

/** Vybere `n` pozic, které hráč ještě neviděl (podle indexu), pestře napříč hodnocením. */
export function pickFresh<T>(list: T[], seen: Set<number>, n: number, rnd = Math.random): { item: T; index: number }[] {
  const idx = list.map((_, i) => i).filter((i) => !seen.has(i));
  const pool = idx.length >= n ? idx : list.map((_, i) => i);
  const out: number[] = [];
  const copy = [...pool];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  return out.map((i) => ({ item: list[i], index: i }));
}

let defendCache: Promise<DefendPosition[]> | null = null;

/** Pozice pro cvičení „Ubraň horší pozici“ (scripts/build-defend.mjs). Prázdný seznam = nepodařilo se načíst. */
export function loadDefendPositions(): Promise<DefendPosition[]> {
  defendCache ??= fetch('/data/defend.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d) => {
      const list = parseDefend(d);
      if (!list.length) defendCache = null;
      return list;
    })
    .catch(() => {
      defendCache = null;
      return [];
    });
  return defendCache;
}
