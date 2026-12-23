// Cvičení „Taktika, nebo klid?“ (pozornost): čistá logika bez stavu – testovatelná bez prohlížeče.
// Úloha vždycky prozradí, že kombinace existuje. V partii to nevíš: hráč proto dostane pozici
// a nejdřív rozhodne, jestli v ní kombinace je, nebo je klidná. Teprve pak hraje tah.
import { Chess } from 'chess.js';
import { mainTheme } from '../content/themes';
import { parseUci, tryMove } from './chessutil';

/** Počet pozic v jednom kole. */
export const JETU_ROUNDS = 10;
/** Klidná pozice: nejlepší tah smí být nejvýš o tolik setin pěšce lepší než druhý nejlepší. */
export const QUIET_MAX_GAP = 120;
/** Kolik naposledy viděných pozic si cvičení pamatuje, aby se neopakovaly. */
export const JETU_SEEN = 300;

export type PositionKind = 'tactic' | 'quiet';
/**
 * Výsledek jedné pozice:
 *  hit – kombinace tu byla a hráč zahrál správný první tah,
 *  wrongMove – kombinaci tušil správně, ale zahrál jiný tah,
 *  missed – kombinace tu byla a hráč řekl „klidná pozice“,
 *  calm – klidná pozice správně poznaná,
 *  falseAlarm – klidná pozice, ve které hráč viděl kombinaci.
 */
export type Verdict = 'hit' | 'wrongMove' | 'missed' | 'calm' | 'falseAlarm';

// ---------- taktické pozice ----------

export interface TacticSource {
  id: string;
  fen: string;
  /** tah soupeře zahraný před úlohou (UCI) – bez něj úlohu nepoužijeme */
  pre?: string;
  moves: string[];
  rating: number;
  tags: string[];
}

export interface TacticItem {
  kind: 'tactic';
  id: string;
  /** pozice, kterou hráč vidí (po tahu soupeře) – hráč je na tahu */
  fen: string;
  /** řešení v UCI; první tah je hráčův */
  moves: string[];
  rating: number;
  tags: string[];
}

export interface QuietItem {
  kind: 'quiet';
  /** index v sadě klidných pozic */
  index: number;
  fen: string;
  /** nejlepší (klidný) tah v UCI */
  best: string;
}

export type JetuItem = TacticItem | QuietItem;

/** Počet figur a pěšců na šachovnici (včetně králů). */
export function pieceCount(fen: string): number {
  let n = 0;
  for (const c of fen.split(' ')[0]) if (/[a-z]/i.test(c)) n++;
  return n;
}

/** Z úlohy udělá taktickou pozici (po tahu soupeře), nebo null (chybí úvodní tah, nelegální řešení). */
export function tacticItem(p: TacticSource): TacticItem | null {
  if (!p.pre || !p.moves.length) return null;
  const start = tryMove(p.fen, p.pre);
  if (!start) return null;
  const fen = start.chess.fen();
  const chess = new Chess(fen);
  for (const u of p.moves) {
    try {
      chess.move(parseUci(u));
    } catch {
      return null;
    }
  }
  return { kind: 'tactic', id: p.id, fen, moves: [...p.moves], rating: p.rating, tags: [...p.tags] };
}

function shuffle<T>(a: T[], rnd: () => number): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Úlohy, které nejsou „kombinace“ v běžném smyslu (zisk materiálu nebo mat): jediný tah, který drží remízu,
 * a čistě obranné tahy. Hráč by takovou pozici právem označil za klidnou.
 */
const NOT_A_COMBINATION = ['equality', 'defensiveMove'];

/** Skupina pro pestrost výběru: hlavní téma úlohy, u matů bez tématu „mat“. */
export function themeGroup(tags: string[]): string {
  if (tags.includes('mateIn1')) return 'mateIn1';
  return mainTheme(tags) ?? (tags.includes('mate') ? 'mate' : 'jine');
}

export interface PickTacticsOptions {
  /** rozsah počtu figur – aby se taktické pozice na pohled nelišily od klidných */
  minPieces?: number;
  maxPieces?: number;
  /** id úloh, které hráč nedávno viděl */
  skip?: Set<string>;
}

/**
 * Vybere `count` taktických pozic: úlohy o něco lehčí až stejně těžké jako rating hráče
 * (bez nápovědy „něco tu je“ je hledání těžší), pestře podle témat – mat 1. tahem nejvýš jednou,
 * stejné téma nejvýš dvakrát. Když se tak kolo naplnit nedá, omezení pestrosti postupně padají.
 * Úlohy na obranu a na udržení remízy se neberou vůbec.
 */
export function pickTactics(
  puzzles: TacticSource[],
  rating: number,
  count: number,
  opts: PickTacticsOptions = {},
  rnd: () => number = Math.random,
): TacticItem[] {
  if (count <= 0) return [];
  const { minPieces = 0, maxPieces = 32, skip } = opts;
  // úvodní tah soupeře může jednu figuru sebrat, proto o jednu víc
  const fits = (p: TacticSource) => {
    const n = pieceCount(p.fen);
    return !!p.pre && n >= minPieces && n <= maxPieces + 1 && !p.tags.some((t) => NOT_A_COMBINATION.includes(t));
  };
  const usable = puzzles.filter(fits);
  let lo = rating - 300;
  let hi = rating + 100;
  let pool = usable.filter((p) => p.rating >= lo && p.rating <= hi);
  while (pool.length < count * 6 && (lo > 300 || hi < 3200)) {
    lo -= 100;
    hi += 100;
    pool = usable.filter((p) => p.rating >= lo && p.rating <= hi);
  }
  const fresh = shuffle(pool.filter((p) => !skip?.has(p.id)), rnd);
  const stale = shuffle(pool.filter((p) => skip?.has(p.id)), rnd);
  const cap = (g: string) => (g === 'mateIn1' ? 1 : 2);
  const used: Record<string, number> = {};
  const out: TacticItem[] = [];
  const spare: TacticItem[] = [];
  let scanned = 0;
  for (const p of [...fresh, ...stale]) {
    if (out.length >= count) break;
    // pojistka proti dlouhému hledání ve velké sadě
    if (++scanned > 400 && out.length + spare.length >= count) break;
    const t = tacticItem(p);
    if (!t) continue;
    const n = pieceCount(t.fen);
    if (n < minPieces || n > maxPieces) continue;
    const g = themeGroup(t.tags);
    if ((used[g] ?? 0) >= cap(g)) {
      spare.push(t);
      continue;
    }
    used[g] = (used[g] ?? 0) + 1;
    out.push(t);
  }
  // nouze: nejdřív jiná témata než mat 1. tahem, ten až úplně nakonec
  spare.sort((a, b) => Number(a.tags.includes('mateIn1')) - Number(b.tags.includes('mateIn1')));
  while (out.length < count && spare.length) out.push(spare.shift()!);
  return shuffle(out, rnd);
}

// ---------- skladba kola ----------

/**
 * Pořadí pozic v kole: zhruba polovina taktických, zbytek klidné, náhodně promíchané.
 * Taktických není vždy přesně půlka (u 10 pozic 4–6), aby se nedalo dopočítat, co ještě zbývá.
 */
export function planKinds(total: number = JETU_ROUNDS, rnd: () => number = Math.random): PositionKind[] {
  if (total <= 0) return [];
  const half = Math.floor(total / 2);
  const spread = total >= 6 ? Math.floor(rnd() * 3) - 1 : 0;
  const tactics = Math.max(total > 1 ? 1 : 0, Math.min(total - 1, half + spread));
  const kinds: PositionKind[] = [];
  for (let i = 0; i < total; i++) kinds.push(i < tactics ? 'tactic' : 'quiet');
  return shuffle(kinds, rnd);
}

/** Pořadí, ve kterém se zkoušejí klidné pozice: nejdřív ty, které hráč nedávno neviděl. */
export function quietOrder(size: number, seen: Iterable<number> = [], rnd: () => number = Math.random): number[] {
  const old = new Set(seen);
  const all = Array.from({ length: size }, (_, i) => i);
  return [...shuffle(all.filter((i) => !old.has(i)), rnd), ...shuffle(all.filter((i) => old.has(i)), rnd)];
}

/** Rozsah počtu figur v sadě klidných pozic (pro výběr podobně „plných“ taktických pozic). */
export function pieceRange(fens: string[]): { minPieces: number; maxPieces: number } {
  if (!fens.length) return { minPieces: 0, maxPieces: 32 };
  let min = 32;
  let max = 0;
  for (const f of fens) {
    const n = pieceCount(f);
    if (n < min) min = n;
    if (n > max) max = n;
  }
  return { minPieces: min, maxPieces: max };
}

// ---------- je pozice opravdu klidná? ----------

export interface EngineLine {
  /** hodnocení z pohledu bílého */
  score: { cp?: number; mate?: number };
  pv: string[];
}

/**
 * Test klidné pozice nad výstupem enginu (dvě nejlepší varianty, hodnocení z pohledu bílého).
 * Klidná = existují aspoň dva tahy, žádný z nich nevede k matu (ani jednomu, ani druhému)
 * a nejlepší tah není o `maxGap` a víc lepší než druhý – tedy v pozici není jediný úder, který vyhrává.
 */
export function isQuiet(lines: EngineLine[], turn: 'w' | 'b', maxGap: number = QUIET_MAX_GAP): boolean {
  const [a, b] = lines;
  if (!a || !b || !a.pv.length || !b.pv.length) return false;
  if (a.score.mate !== undefined || b.score.mate !== undefined) return false;
  if (a.score.cp === undefined || b.score.cp === undefined) return false;
  const sign = turn === 'w' ? 1 : -1;
  return sign * (a.score.cp - b.score.cp) < maxGap;
}

// ---------- vyhodnocení odpovědi ----------

/** Je `uci` správný první tah kombinace? Platí tah z řešení a jakýkoli tah, který dává hned mat. */
export function isSolutionMove(item: Pick<TacticItem, 'fen' | 'moves'>, uci: string): boolean {
  const r = tryMove(item.fen, uci);
  if (!r) return false;
  return uci === item.moves[0] || r.chess.isCheckmate();
}

/**
 * Zařadí odpověď: `claim` je, co hráč o pozici řekl; `moveOk` u tvrzení „je tu kombinace“ říká,
 * jestli zahrál správný první tah (u klidné pozice na tahu nezáleží – je to planý poplach).
 */
export function classify(kind: PositionKind, claim: PositionKind, moveOk = false): Verdict {
  if (kind === 'tactic') return claim === 'quiet' ? 'missed' : moveOk ? 'hit' : 'wrongMove';
  return claim === 'quiet' ? 'calm' : 'falseAlarm';
}

export function isCorrect(v: Verdict): boolean {
  return v === 'hit' || v === 'calm';
}

export interface JetuAnswer {
  verdict: Verdict;
  /** čas rozhodování v ms */
  ms: number;
}

export interface JetuSummary {
  total: number;
  /** správně: nalezené kombinace + poznané klidné pozice */
  correct: number;
  /** kolik pozic bylo taktických / klidných */
  tactics: number;
  quiet: number;
  hits: number;
  wrongMove: number;
  missed: number;
  calm: number;
  falseAlarms: number;
  /** průměrný čas na pozici v ms (0 = žádná odpověď) */
  avgMs: number;
}

export function summarize(answers: JetuAnswer[]): JetuSummary {
  const n = (v: Verdict) => answers.filter((a) => a.verdict === v).length;
  const hits = n('hit');
  const wrongMove = n('wrongMove');
  const missed = n('missed');
  const calm = n('calm');
  const falseAlarms = n('falseAlarm');
  const ms = answers.reduce((a, x) => a + Math.max(0, x.ms), 0);
  return {
    total: answers.length,
    correct: hits + calm,
    tactics: hits + wrongMove + missed,
    quiet: calm + falseAlarms,
    hits,
    wrongMove,
    missed,
    calm,
    falseAlarms,
    avgMs: answers.length ? ms / answers.length : 0,
  };
}

/** Jedna věta rady podle toho, co v kole převažovalo. */
export function jetuAdvice(s: JetuSummary): string {
  if (!s.total) return '';
  if (s.correct === s.total) return 'Bezchybné kolo – poznáš, kdy se vyplatí počítat a kdy stačí klidný tah.';
  if (s.missed > s.falseAlarms && s.missed >= s.wrongMove)
    return 'Kombinace ti utíkají. V každé pozici si nejdřív projdi šachy, braní a hrozby – kombinace se sama neohlásí.';
  if (s.falseAlarms > s.missed && s.falseAlarms >= s.wrongMove)
    return 'Vidíš kombinace i tam, kde nejsou. Než něco obětuješ, dopočítej variantu až do konce – většina pozic je klidná.';
  if (s.wrongMove > s.missed && s.wrongMove > s.falseAlarms)
    return 'Cítíš, že v pozici něco je, ale první tah nesedí. Nespěchej: najdi všechny kandidáty a variantu si dopočítej.';
  if (s.correct >= s.total * 0.8) return 'Výborně – skoro nic ti neuniklo.';
  return 'Chyby jsou na obě strany: jednou kombinace unikla, jindy byl poplach planý. Pomůže stejný postup v každé pozici – šachy, braní, hrozby.';
}

// ---------- dlouhodobá statistika ----------

export interface JetuStats {
  /** nejlepší kolo: počet správných odpovědí z JETU_ROUNDS */
  best: number;
  /** dokončená kola */
  sessions: number;
  /** správně / celkem pozic */
  ok: number;
  total: number;
  /** taktické pozice: celkem, nalezené, přehlédnuté, se špatným prvním tahem */
  tactics: number;
  hits: number;
  missed: number;
  wrong: number;
  /** klidné pozice: celkem a plané poplachy */
  quiet: number;
  falseAlarms: number;
  /** celkový čas rozhodování v ms */
  ms: number;
  /** naposledy viděné klidné pozice (indexy) a úlohy (id) */
  seenQuiet: number[];
  seenTactics: string[];
}

export const EMPTY_JETU: JetuStats = {
  best: 0,
  sessions: 0,
  ok: 0,
  total: 0,
  tactics: 0,
  hits: 0,
  missed: 0,
  wrong: 0,
  quiet: 0,
  falseAlarms: 0,
  ms: 0,
  seenQuiet: [],
  seenTactics: [],
};

/** Přičte dokončené kolo ke statistice. Rekord se počítá jen z úplného kola. */
export function addJetuRound(stats: JetuStats, s: JetuSummary, fullRound: number = JETU_ROUNDS): { stats: JetuStats; newBest: boolean } {
  const newBest = s.total >= fullRound && s.correct > stats.best;
  return {
    newBest,
    stats: {
      ...stats,
      best: newBest ? s.correct : stats.best,
      sessions: stats.sessions + 1,
      ok: stats.ok + s.correct,
      total: stats.total + s.total,
      tactics: stats.tactics + s.tactics,
      hits: stats.hits + s.hits,
      missed: stats.missed + s.missed,
      wrong: stats.wrong + s.wrongMove,
      quiet: stats.quiet + s.quiet,
      falseAlarms: stats.falseAlarms + s.falseAlarms,
      ms: stats.ms + Math.round(s.avgMs * s.total),
    },
  };
}

/** Připíše viděnou pozici na konec seznamu (bez duplicit, jen posledních `max`). */
export function remember<T>(list: T[], item: T, max: number = JETU_SEEN): T[] {
  return [...list.filter((x) => x !== item), item].slice(-max);
}
