// „Po špatném výsledku nejdřív krátký rozbor“: po prohrané partii (nebo partii s aspoň dvěma hrubými chybami)
// se další partie hned nezačne – hráč nejdřív vyřeší dvě krátké pozice, ideálně z chyb právě dohrané partie.
// Čistá logika bez prohlížeče – testy v tests/tilt.test.ts.
//
// Pravidla:
//  - počítají se jen partie hrané v aplikaci (s počítačem i online), ne importované,
//  - rozhoduje poslední dohraná partie: prohra, nebo aspoň TILT_BLUNDERS hrubých chyb,
//  - jen do TILT_WINDOW od jejího konce (pak už to není „hned další partie“),
//  - po vyřešení (nebo po „Přesto hrát hned“) se zapíše čas `done` – partie dohrané před ním už bránu neotevřou.
// Brána hlídá jen partie s počítačem; online partie s lidmi se nezdržují (soupeř čeká), viz tiltNote.
import { posKey } from './mistakeutil';

/** do kolika minut po konci partie se brána otevře */
export const TILT_WINDOW = 15 * 60_000;
/** od kolika hrubých chyb v partii (i vyhrané) */
export const TILT_BLUNDERS = 2;
/** kolik pozic před další partií */
export const TILT_PUZZLES = 2;

export interface TiltGame {
  /** čas konce partie (ms) */
  at?: number;
  outcome?: 'win' | 'loss' | 'draw';
  blunders?: number;
  /** 'hra' | 'online' | 'import' */
  source?: string;
}

/**
 * Partie, po které má přijít krátký rozbor, nebo null. `games` = dohrané partie (historie a případně právě
 * dohraná partie na obrazovce), `done` = čas posledního vyřešení brány (0 = nikdy).
 */
export function tiltTrigger<T extends TiltGame>(games: T[], now: number, done: number): T | null {
  let last: T | null = null;
  for (const g of games) {
    if (g.source === 'import' || typeof g.at !== 'number' || g.at > now + 60_000) continue;
    if (!last || g.at > last.at!) last = g;
  }
  if (!last || now - last.at! > TILT_WINDOW || last.at! <= done) return null;
  return last.outcome === 'loss' || (last.blunders ?? 0) >= TILT_BLUNDERS ? last : null;
}

/** Partie na obrazovce (Game.svelte) pro bránu: dohraná, s počtem tahů a časem konce. */
export interface ScreenGame {
  result: string | null;
  moves: number;
  /** čas konce partie; u starších uložených partií chybí – pak čas posledního uložení */
  endedAt?: number;
  at?: number;
  outcome?: 'win' | 'loss' | 'draw';
  blunders: number;
}

/**
 * Dohrané partie pro bránu: historie a právě dohraná partie na obrazovce (naostro se do historie zapíše až po
 * rozboru). Záznam v historii nese stejný čas konce (`at` = endedAt), takže jde o tutéž partii i po rozboru.
 */
export function tiltGamesOf(history: TiltGame[], cur: ScreenGame): TiltGame[] {
  const list: TiltGame[] = history.map((h) => ({ at: h.at, outcome: h.outcome, blunders: h.blunders, source: h.source }));
  if (cur.result && cur.moves >= 10) list.push({ at: cur.endedAt ?? cur.at, outcome: cur.outcome, blunders: cur.blunders, source: 'hra' });
  return list;
}

/**
 * Je spouštěcí partie brány přesně ta partie z obrazovky (dohraná v `endedAt`)? Jen pak jdou do brány pozice
 * z jejího rozboru – po prohře online je na obrazovce jiná partie.
 */
export function isScreenGame(trig: TiltGame, endedAt: number | undefined): boolean {
  return trig.source === 'hra' && typeof endedAt === 'number' && trig.at === endedAt;
}

/**
 * Má se rozdělaná brána po návratu na obrazovku partie znovu ukázat? Jen nad dohranou partií nebo novou
 * partií bez tahů – rozehranou partii (třeba pozici, kterou hráč mezitím začal) by „Začít partii“ zahodilo.
 */
export function gateRestorable(cur: { result: string | null; moves: number }): boolean {
  return !!cur.result || cur.moves === 0;
}

/** Úvodní věta brány podle toho, proč se otevřela. */
export function tiltReason(g: TiltGame): string {
  const b = g.blunders ?? 0;
  if (g.outcome === 'loss') return 'Po prohře se chyby sčítají.';
  return `${b < 5 ? `V partii byly ${b} hrubé chyby` : `V partii bylo ${b} hrubých chyb`} a další partie hned po nich bývá horší.`;
}

/** Jemná poznámka pro online partie (ty se nezdržují). */
export const TILT_ONLINE_NOTE =
  'Právě jsi prohrál, nebo partie měla víc hrubých chyb. Než vyzveš dalšího soupeře, zkus si projít dvě pozice v Mých chybách – chyby se po prohře sčítají.';

// ---------- pozice do brány ----------

/** Pozice k vyřešení: najdi lepší tah (jeden tah). */
export interface GatePos {
  id: string;
  fen: string;
  /** nejlepší tah (UCI) a jeho zápis */
  best: string;
  bestSan: string;
  /** co hráč v partii zahrál (zápis) */
  playedSan?: string;
  /** odkud pozice je */
  from: 'game' | 'mistakes';
}

interface ReviewLike {
  cls: string;
  fenBefore: string;
  uci: string;
  san: string;
  bestUci: string | null;
  bestSan: string | null;
  drop?: number;
}

/** Chyby z rozboru partie jako pozice (nejdřív hrubé chyby a největší propady). */
export function gamePositions(reviews: (ReviewLike | null | undefined)[]): GatePos[] {
  const list = reviews.filter(
    (r): r is ReviewLike => !!r && (r.cls === 'blunder' || r.cls === 'mistake') && !!r.bestUci && !!r.bestSan && r.bestUci !== r.uci,
  );
  list.sort((a, b) => (a.cls === b.cls ? (b.drop ?? 0) - (a.drop ?? 0) : a.cls === 'blunder' ? -1 : 1));
  return list.map((r) => ({ id: `g:${posKey(r.fenBefore)}`, fen: r.fenBefore, best: r.bestUci!, bestSan: r.bestSan!, playedSan: r.san, from: 'game' }));
}

interface MistakeLike {
  id: string;
  fen: string;
  best: string;
  bestSan: string;
  playedSan?: string;
}

/**
 * Výběr pozic do brány: nejdřív z právě dohrané partie, pak z Mých chyb (od nejnovějších), bez opakování
 * stejné pozice. Když jich je méně než `n`, doplní se obecnými úlohami (to dělá obrazovka).
 */
export function pickGatePositions(fromGame: GatePos[], mistakes: MistakeLike[], n = TILT_PUZZLES): GatePos[] {
  const out: GatePos[] = [];
  const seen = new Set<string>();
  const add = (p: GatePos) => {
    const k = posKey(p.fen);
    if (out.length >= n || seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };
  for (const p of fromGame) add(p);
  for (const m of mistakes) add({ id: `m:${m.id}`, fen: m.fen, best: m.best, bestSan: m.bestSan, playedSan: m.playedSan, from: 'mistakes' });
  return out;
}

/** Obecná úloha z hodnocené sady: nejbližší k ratingu hráče, ze dvou různých témat, když to jde. */
export function pickGeneral<T extends { id: string; rating: number; tags: string[] }>(list: T[], rating: number, n: number, skip: Set<string> = new Set()): T[] {
  const pool = list.filter((p) => !skip.has(p.id) && Math.abs(p.rating - rating) <= 250);
  const src = pool.length >= n ? pool : list.filter((p) => !skip.has(p.id));
  const sorted = [...src].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating) || (a.id < b.id ? -1 : 1));
  const out: T[] = [];
  for (const p of sorted) {
    if (out.length >= n) break;
    if (out.some((o) => o.tags[0] && o.tags[0] === p.tags[0]) && sorted.length > n * 3) continue;
    out.push(p);
  }
  for (const p of sorted) if (out.length < n && !out.includes(p)) out.push(p);
  return out;
}

// ---------- uložený stav (sachmat.tiltGate) a statistika (sachmat.tiltStats) ----------

/** Volby nové partie, které hráč zvolil, než se brána otevřela (po bráně se partie začne s nimi). */
export interface GateOpts {
  mode: 'coach' | 'real';
  color: 'w' | 'b' | 'random';
  level: number;
  style: 'engine' | 'human' | 'maia';
  clock: string;
}

export interface GateState {
  /** čas posledního vyřešení (nebo přeskočení) brány; partie dohrané dřív bránu neotevřou */
  done: number;
  /** rozdělaná brána (přežije obnovení stránky) */
  open?: {
    /** konec partie, kvůli které se otevřela */
    for: number;
    /** pozice (vlastní) nebo id obecných úloh */
    items: ({ kind: 'pos'; pos: GatePos } | { kind: 'puzzle'; id: string })[];
    /** kolik pozic je hotových */
    solved: number;
    opts: GateOpts;
  };
}

/** Synchronizace: platí pozdější `done`; rozdělaná brána místní (ta, ke které už nepatří starší done, zmizí). */
export function mergeGate(a: GateState, b: GateState): GateState {
  const done = Math.max(Number(a.done) || 0, Number(b.done) || 0);
  const open = a.open ?? b.open;
  return open && open.for > done ? { done, open } : { done };
}

export interface TiltStats {
  /** kolikrát se brána otevřela */
  gates: number;
  /** kolikrát hráč obě pozice prošel */
  reviewed: number;
  /** kolikrát zvolil „Přesto hrát hned“ */
  skipped: number;
}
export const EMPTY_TILT: TiltStats = { gates: 0, reviewed: 0, skipped: 0 };

/** Řádek do profilu, nebo null, dokud se brána neotevřela. */
export function tiltSummary(s: TiltStats): string | null {
  if (!s.gates) return null;
  const done = s.reviewed ? `${s.reviewed}× sis nejdřív prošel chyby` : 'chyby sis zatím ani jednou neprošel';
  const skip = s.skipped ? `, ${s.skipped}× jsi hrál hned` : '';
  return `Po špatné partii (${s.gates}×) ${done}${skip}.`;
}
