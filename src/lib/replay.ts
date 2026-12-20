// „Přehraj si zlom znovu“: hráč si zahraje pozici před svou chybou z partie znovu proti soupeři stejné síly.
// Čistá logika (cíl, posouzení, zápis pokusů, slučování mezi zařízeními) – obrazovka je views/Replay.svelte,
// testy v tests/replay.test.ts.
//
// Cíl podle šance na výhru (winPct z pohledu hráče, hranice z winband.ts) ve výchozí pozici:
//  - aspoň 65 % (jasně lepší)  → „Udrž výhodu“: po žádném vlastním tahu neklesnout pod max(55, min(75, start − 15));
//  - 35–65 % (zhruba vyrovnaná) → „Nepusť soupeře do výhody“: neklesnout pod min(35, start − 10);
//  - pod 35 % (horší)           → „Ubraň se“: neklesnout pod max(3, start − 20).
// Pozice se posuzuje motorem po každém vlastním tahu (soupeř na tahu), stejně jako v trenažéru koncovek.
// Splněno po REPLAY_MOVES vlastních tazích nad hranicí, nebo matem. Remíza pravidly (pat, opakování…) splní
// obranu i vyrovnanou pozici, výhodu ne. Dostat mat = nesplněno.
import { BAND } from './winband';

/** kolik vlastních tahů se hraje */
export const REPLAY_MOVES = 8;
/** varování „pozice se kazí“ o tolik % nad hranicí neúspěchu */
export const REPLAY_WARN = 8;

export type ReplayGoal = 'keep' | 'hold' | 'defend';

export interface ReplaySpec {
  goal: ReplayGoal;
  /** šance ve výchozí pozici (%) */
  start: number;
  /** pod touto šancí po vlastním tahu cvičení končí neúspěchem */
  failBelow: number;
  moves: number;
  title: string;
  task: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Cíl cvičení podle šance hráče ve výchozí pozici. */
export function replaySpec(start: number, moves = REPLAY_MOVES): ReplaySpec {
  const s = Math.round(clamp(start, 0, 100));
  if (s >= BAND.better)
    return {
      goal: 'keep',
      start: s,
      failBelow: clamp(s - 15, 55, BAND.winning),
      moves,
      title: 'Udrž výhodu',
      task: `${s >= BAND.won ? 'Stál jsi na výhru' : 'Stál jsi jasně lépe'}. Odehraj ${moves} tahů tak, aby ti výhoda zůstala – nebo dej mat.`,
    };
  if (s >= BAND.worse)
    return {
      goal: 'hold',
      start: s,
      failBelow: Math.min(BAND.worse, s - 10),
      moves,
      title: 'Nepusť soupeře do výhody',
      task: `Pozice byla zhruba vyrovnaná. Odehraj ${moves} tahů a nedovol soupeři, aby získal převahu.`,
    };
  return {
    goal: 'defend',
    start: s,
    failBelow: Math.max(3, s - 20),
    moves,
    title: 'Ubraň se',
    task: `Stál jsi hůř. Vydrž ${moves} tahů, aniž by se pozice zhroutila – soupeř hraje jako člověk a může chybovat.`,
  };
}

export interface ReplayEnd {
  won: boolean;
  text: string;
}

/** Konec hry na šachovnici: mat nebo remíza pravidly. `drawWhy` = „pat“, „opakování“…; null = hra pokračuje. */
export function judgeOver(spec: ReplaySpec, o: { mate?: 'me' | 'them'; drawWhy?: string }): ReplayEnd | null {
  if (o.mate === 'me') return { won: true, text: 'Mat! Zvládnuto.' };
  if (o.mate === 'them') return { won: false, text: 'Dostal jsi mat. Zkus to znovu – tentokrát hlídej svého krále.' };
  if (o.drawWhy)
    return spec.goal === 'keep'
      ? { won: false, text: `Remíza (${o.drawWhy}) – výhoda se rozplynula. Zkus to znovu.` }
      : { won: true, text: `Remíza (${o.drawWhy}) – ubráněno!` };
  return null;
}

/**
 * Posouzení po vlastním tahu. `w` = šance hráče po tahu (%), `myMoves` = kolik vlastních tahů už zahrál,
 * `san` = právě zahraný tah. Vrací konec cvičení, varování, nebo nic.
 */
export function judgeMove(spec: ReplaySpec, w: number, myMoves: number, san: string): { end?: ReplayEnd; warn?: string } {
  if (w < spec.failBelow) {
    const text =
      spec.goal === 'keep'
        ? `Výhoda utekla – po tahu ${san} už pozice není lepší. Zkus to znovu.`
        : spec.goal === 'hold'
          ? `Po tahu ${san} se soupeř dostal do výhody. Zkus to znovu.`
          : `Po tahu ${san} se obrana zhroutila. Zkus to znovu.`;
    return { end: { won: false, text } };
  }
  if (myMoves >= spec.moves) {
    const text =
      spec.goal === 'keep'
        ? `Udržel jsi výhodu ${spec.moves} tahů. Zvládnuto!`
        : spec.goal === 'hold'
          ? `${spec.moves} tahů a soupeř převahu nezískal. Zvládnuto!`
          : `Ubránil ses ${spec.moves} tahů. Zvládnuto!`;
    return { end: { won: true, text } };
  }
  if (w < spec.failBelow + REPLAY_WARN) return { warn: 'Pozor, pozice se kazí – ještě kousek a cíl je pryč.' };
  return {};
}

/** Klíč momentu: partie + půltah chybného tahu. */
export function replayKey(gameId: string, ply: number): string {
  return `${gameId}:${ply}`;
}

/** Zápis tahu u momentu: „23. Jxe5“, „17… Dd8“ – číslo tahu z pozice před ním. */
export function momentLabel(fenBefore: string, san: string): string {
  const [, turn, , , , no] = fenBefore.split(' ');
  return `${Number(no) || 1}${turn === 'b' ? '…' : '.'} ${san}`;
}

/**
 * Úroveň soupeře (index do LEVELS) pro přehrání: partie s počítačem má v popisu soupeře „Úroveň N“,
 * import rating soupeře (nejbližší úroveň), jinak `fallback` (hráčova současná úroveň).
 */
export function replayLevel(g: { opponent?: string; oppRating?: number }, ratings: number[], fallback: number): number {
  const m = /Úroveň (\d+)/.exec(g.opponent ?? '');
  if (m) return clamp(Number(m[1]) - 1, 0, ratings.length - 1);
  if (typeof g.oppRating === 'number' && g.oppRating > 0) {
    let best = 0;
    ratings.forEach((r, i) => {
      if (Math.abs(r - g.oppRating!) < Math.abs(ratings[best] - g.oppRating!)) best = i;
    });
    return best;
  }
  return clamp(fallback, 0, ratings.length - 1);
}

export interface ReplayRec {
  /** pokusy a splněné pokusy */
  tries: number;
  solved: number;
  /** den posledního pokusu */
  last?: string;
}
export type Replays = Record<string, ReplayRec>;

/** nejvýš tolik momentů si pamatujeme (nejdéle nezkoušené odpadnou) */
export const REPLAYS_MAX = 300;

/** Zapíše pokus (vrací nový záznam; seznam se ořízne na REPLAYS_MAX). */
export function addAttempt(all: Replays, key: string, solved: boolean, day: string): ReplayRec {
  const r = (all[key] ??= { tries: 0, solved: 0 });
  r.tries++;
  if (solved) r.solved++;
  r.last = day;
  const keys = Object.keys(all);
  if (keys.length > REPLAYS_MAX)
    for (const k of keys.sort((a, b) => ((all[a].last ?? '') < (all[b].last ?? '') ? -1 : 1)).slice(0, keys.length - REPLAYS_MAX))
      if (k !== key) delete all[k];
  return r;
}

/** Krátký stav momentu pro hodnocení partie: „zvládnuto 2×“, „pokusů 3“, nebo ''. */
export function replayBadge(r: ReplayRec | undefined): string {
  if (!r || !r.tries) return '';
  return r.solved ? `zvládnuto ${r.solved}×` : `pokusů ${r.tries}`;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

/**
 * Slučování `sachmat.replays` ze dvou zařízení: u každého momentu se pokusy sečtou (co přibylo tady od
 * společného základu `base` + verze z druhého zařízení), bez základu platí vyšší počet; den posledního
 * pokusu pozdější. Nečekaný tvar → undefined (platí verze z druhého zařízení).
 */
export function mergeReplays(a: unknown, b: unknown, base?: unknown): Replays | undefined {
  if (!isObj(a) || !isObj(b)) return undefined;
  const bs = isObj(base) ? base : {};
  const out: Replays = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = isObj(a[k]) ? (a[k] as Record<string, unknown>) : null;
    const y = isObj(b[k]) ? (b[k] as Record<string, unknown>) : null;
    if (!x && !y) continue;
    if (!x || !y) {
      const v = (x ?? y)!;
      out[k] = { tries: num(v.tries), solved: num(v.solved), ...(typeof v.last === 'string' ? { last: v.last } : {}) };
      continue;
    }
    const z = isObj(bs[k]) ? (bs[k] as Record<string, unknown>) : null;
    const sum = (f: 'tries' | 'solved') => {
      const p = num(x[f]);
      const q = num(y[f]);
      if (!z || typeof z[f] !== 'number') return Math.max(p, q);
      const o = num(z[f]);
      return p < o || q < o ? Math.max(p, q) : p + q - o;
    };
    const lx = typeof x.last === 'string' ? x.last : '';
    const ly = typeof y.last === 'string' ? y.last : '';
    const last = lx > ly ? lx : ly;
    const tries = sum('tries');
    out[k] = { tries, solved: Math.min(tries, sum('solved')), ...(last ? { last } : {}) };
  }
  return out;
}
