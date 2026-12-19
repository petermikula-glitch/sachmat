// Cvičení „Spočítej a ohodnoť“ (propočet): čistá logika bez stavu – testovatelná bez prohlížeče.
// Hráč dostane pozici a vynucenou variantu zapsanou textem, přehraje si ji v hlavě
// a odpoví, co po ní materiálně získá.
import { Chess, type PieceSymbol } from 'chess.js';
import { ACC, cz, hangingPieces, opposite, parseUci, tryMove, VALUE } from './chessutil';

export type BalanceOutcome = 'mat' | 'dama' | 'vez' | 'figura' | 'kvalita' | 'pesec' | 'nic';

/** Počet pozic v jedné sérii. */
export const BALANCE_ROUNDS = 8;

/** Odpovědi na otázku „Co po těchto tazích získáš?“ (4. pád) s krátkým upřesněním. */
export const BALANCE_LABEL: Record<BalanceOutcome, { label: string; hint?: string }> = {
  mat: { label: 'mat' },
  dama: { label: 'dámu' },
  vez: { label: 'věž' },
  figura: { label: 'figuru', hint: 'jezdce nebo střelce' },
  kvalita: { label: 'kvalitu', hint: 'věž za lehkou figuru' },
  pesec: { label: 'pěšce', hint: 'jednoho nebo dva' },
  nic: { label: 'nic', hint: 'materiál je stejný' },
};

export interface LineToken {
  /** číslo tahu před tahem („1.“, „1…“), u odpovědi černého prázdné */
  num: string;
  san: string;
}

/** Rozloží variantu (UCI) na tahy v české notaci s čísly tahů; null = nelegální tah. */
export function lineTokens(fen: string, moves: string[]): LineToken[] | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const out: LineToken[] = [];
  let n = 1;
  for (let i = 0; i < moves.length; i++) {
    const white = chess.turn() === 'w';
    let san: string;
    try {
      san = cz(chess.move(parseUci(moves[i])).san);
    } catch {
      return null;
    }
    out.push({ num: white ? `${n}.` : i === 0 ? `${n}…` : '', san });
    if (!white) n++;
  }
  return out;
}

/** Varianta jako text: „1. Dxh7+ Kxh7 2. Vh3+ Kg8 3. Vh8#“ (černý na tahu: „1… Dxh2+ 2. Kxh2 Vh6#“). */
export function lineText(fen: string, moves: string[]): string {
  const t = lineTokens(fen, moves);
  return t ? t.map((x) => (x.num ? `${x.num} ${x.san}` : x.san)).join(' ') : '';
}

export interface BalanceResult {
  outcome: BalanceOutcome;
  /** co sebral řešitel (v pořadí braní) */
  won: PieceSymbol[];
  /** co řešiteli sebral soupeř */
  lost: PieceSymbol[];
  /** pozice po každém tahu; fens[0] je výchozí pozice */
  fens: string[];
  /** tahy v UCI (pro zvýraznění posledního tahu při přehrávání) */
  moves: string[];
  /** poslední tah varianty v české notaci */
  lastSan: string;
}

type Kind = 'q' | 'r' | 'm' | 'p';
const kind = (p: PieceSymbol): Kind => (p === 'n' || p === 'b' ? 'm' : (p as Kind));

/** Odečte od sebe stejné druhy figur (jezdec a střelec jsou „lehká figura“) – zbude čistý zisk a ztráta. */
function net(won: PieceSymbol[], lost: PieceSymbol[]): { won: Kind[]; lost: Kind[] } {
  const w = won.map(kind);
  const l = lost.map(kind);
  for (let i = w.length - 1; i >= 0; i--) {
    const j = l.indexOf(w[i]);
    if (j >= 0) {
      w.splice(i, 1);
      l.splice(j, 1);
    }
  }
  return { won: w, lost: l };
}

/** Čistý zisk → kategorie odpovědi; null = nejednoznačné (např. dáma za věž, figura za tři pěšce, ztráta). */
export function classifyGain(won: PieceSymbol[], lost: PieceSymbol[]): BalanceOutcome | null {
  const n = net(won, lost);
  const w = [...n.won].sort().join('');
  const l = n.lost.join('');
  if (!l) {
    if (!w) return 'nic';
    if (w === 'q') return 'dama';
    if (w === 'r') return 'vez';
    if (w === 'm') return 'figura';
    if (w === 'p' || w === 'pp') return 'pesec';
    return null;
  }
  if (l === 'm' && w === 'r') return 'kvalita';
  return null;
}

/**
 * Přehraje variantu a určí, co řešitel (strana na tahu ve `fen`) získal.
 * Vrací null, když odpověď není jednoznačná:
 *  - nelegální tah, proměna pěšce, pat nebo jiná remíza na konci,
 *  - čistý zisk nespadá do žádné kategorie (viz classifyGain),
 *  - na konci něco „visí“: soupeř může hned brát zpět, nebo řešitel dvojím úderem / šachem hned bere dál,
 *  - materiál je stejný a přitom se nic nevyměnilo (zisk varianty je pak jinde než v materiálu).
 */
export function evaluateLine(fen: string, moves: string[]): BalanceResult | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  if (!moves.length) return null;
  const me = chess.turn();
  const won: PieceSymbol[] = [];
  const lost: PieceSymbol[] = [];
  const fens = [chess.fen()];
  let lastSan = '';
  for (const u of moves) {
    let m;
    try {
      m = chess.move(parseUci(u));
    } catch {
      return null;
    }
    if (m.promotion) return null;
    if (m.captured) (m.color === me ? won : lost).push(m.captured);
    fens.push(chess.fen());
    lastSan = cz(m.san);
  }
  const base = { won, lost, fens, moves: [...moves], lastSan };
  if (chess.isCheckmate()) return chess.turn() !== me ? { outcome: 'mat', ...base } : null;
  if (chess.isDraw() || chess.isStalemate()) return null;
  const outcome = classifyGain(won, lost);
  if (!outcome) return null;
  if (outcome === 'nic' && !won.length) return null;
  // klidný konec: nic důležitého nevisí
  const mover = opposite(chess.turn());
  if (hangingPieces(chess, mover).length) return null;
  const targets = hangingPieces(chess, chess.turn()).filter((h) => VALUE[h.type] >= 3);
  if (targets.length >= 2 || (targets.length && chess.inCheck())) return null;
  return { outcome, ...base };
}

/** Materiál strany `color` minus materiál soupeře (P1 J3 S3 V5 D9). */
export function materialDiff(fen: string, color: 'w' | 'b'): number {
  let d = 0;
  for (const row of new Chess(fen).board())
    for (const p of row) if (p && p.type !== 'k') d += (p.color === color ? 1 : -1) * VALUE[p.type];
  return d;
}

// ---------- možnosti odpovědi ----------

/** Věrohodné špatné odpovědi – nejbližší sousedé podle hodnoty; z každé čtveřice se náhodně použijí tři. */
const NEAR: Record<BalanceOutcome, BalanceOutcome[]> = {
  mat: ['dama', 'vez', 'figura', 'nic'],
  dama: ['mat', 'vez', 'figura', 'kvalita'],
  vez: ['dama', 'kvalita', 'figura', 'mat'],
  figura: ['vez', 'kvalita', 'pesec', 'nic'],
  kvalita: ['vez', 'figura', 'pesec', 'nic'],
  pesec: ['figura', 'kvalita', 'nic', 'vez'],
  nic: ['pesec', 'figura', 'kvalita', 'vez'],
};

function shuffle<T>(a: T[], rnd: () => number): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Tři různé špatné odpovědi ke správné. */
export function balanceDistractors(correct: BalanceOutcome, rnd: () => number = Math.random): BalanceOutcome[] {
  return shuffle(NEAR[correct], rnd).slice(0, 3);
}

/** Čtyři zamíchané možnosti, z nichž právě jedna je správná. */
export function balanceOptions(correct: BalanceOutcome, rnd: () => number = Math.random): BalanceOutcome[] {
  return shuffle([correct, ...balanceDistractors(correct, rnd)], rnd);
}

// ---------- vysvětlení ----------

const TWO: Record<PieceSymbol, string> = { p: 'dva pěšce', n: 'dva jezdce', b: 'dva střelce', r: 'dvě věže', q: 'dvě dámy', k: '' };
const MANY: Record<PieceSymbol, string> = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věže', q: 'dámy', k: '' };
const ORDER: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];

/** „dámu, věž a dva pěšce“ */
function listAcc(pieces: PieceSymbol[]): string {
  const parts: string[] = [];
  for (const t of ORDER) {
    const n = pieces.filter((p) => p === t).length;
    if (n === 1) parts.push(ACC[t]);
    else if (n === 2) parts.push(TWO[t]);
    else if (n > 2) parts.push(`${n} ${MANY[t]}`);
  }
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} a ${parts[parts.length - 1]}` : (parts[0] ?? '');
}

const NET_TEXT: Record<Exclude<BalanceOutcome, 'mat' | 'nic' | 'pesec'>, string> = {
  dama: 'dáma',
  vez: 'věž',
  figura: 'lehká figura',
  kvalita: 'kvalita (věž za lehkou figuru)',
};

/** Jedna věta o výsledné bilanci. */
export function balanceExplain(r: BalanceResult): string {
  if (r.outcome === 'mat') return `Varianta končí matem (${r.lastSan}) – materiál už nehraje roli.`;
  const took = `Sebral jsi ${listAcc(r.won)}`;
  const gave = r.lost.length ? `, soupeř ti vzal ${listAcc(r.lost)}` : ' a nic jsi neztratil';
  if (r.outcome === 'nic') return `${took}${gave} – materiál je stejný. Zisk varianty je v pozici, ne v materiálu.`;
  const n = net(r.won, r.lost);
  const gain = r.outcome === 'pesec' ? (n.won.length === 2 ? 'dva pěšci' : 'pěšec') : NET_TEXT[r.outcome];
  return `${took}${gave} – čistý zisk: ${gain}.`;
}

// ---------- výběr úloh ----------

export interface BalanceSource {
  id: string;
  fen: string;
  /** tah soupeře zahraný před úlohou (UCI) */
  pre?: string;
  moves: string[];
  rating: number;
}

export interface BalanceTask {
  id: string;
  /** pozice, kterou hráč vidí (po tahu `pre`) */
  fen: string;
  /** poslední tah soupeře – jen pro zvýraznění na desce */
  pre?: string;
  moves: string[];
  rating: number;
  result: BalanceResult;
}

/** Z úlohy udělá zadání, nebo null (špatná délka varianty, nejednoznačný výsledek). */
export function balanceTask(p: BalanceSource): BalanceTask | null {
  if (p.moves.length < 3 || p.moves.length > 5) return null;
  const start = p.pre ? tryMove(p.fen, p.pre)?.chess.fen() : p.fen;
  if (!start) return null;
  const result = evaluateLine(start, p.moves);
  return result ? { id: p.id, fen: start, pre: p.pre, moves: p.moves, rating: p.rating, result } : null;
}

/**
 * Vybere sérii zadání: přednostně úlohy do ±250 bodů od ratingu hráče, pak nejbližší další.
 * Aby série nebyla jednotvárná, smí se stejný výsledek opakovat nejvýš `ceil(count / 3)`krát
 * (mat `ceil(count / 4)`krát); když jinak nejde sérii naplnit, omezení padá.
 */
export function pickBalanceTasks(puzzles: BalanceSource[], rating: number, count = BALANCE_ROUNDS, rnd: () => number = Math.random): BalanceTask[] {
  const fit = puzzles.filter((p) => p.moves.length >= 3 && p.moves.length <= 5);
  const near = shuffle(fit.filter((p) => Math.abs(p.rating - rating) <= 250), rnd);
  const far = shuffle(fit.filter((p) => Math.abs(p.rating - rating) > 250), rnd).sort(
    (a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating),
  );
  // matů je v databázi nejvíc – ať nepřehluší počítání materiálu
  const cap = (o: BalanceOutcome) => Math.ceil(count / (o === 'mat' ? 4 : 3));
  const used: Partial<Record<BalanceOutcome, number>> = {};
  const out: BalanceTask[] = [];
  const spare: BalanceTask[] = [];
  let scanned = 0;
  for (const p of [...near, ...far]) {
    if (out.length >= count) break;
    // pojistka proti dlouhému hledání ve velké sadě
    if (++scanned > 1500 && out.length + spare.length >= count) break;
    const t = balanceTask(p);
    if (!t) continue;
    if ((used[t.result.outcome] ?? 0) >= cap(t.result.outcome)) {
      spare.push(t);
      continue;
    }
    used[t.result.outcome] = (used[t.result.outcome] ?? 0) + 1;
    out.push(t);
  }
  while (out.length < count && spare.length) out.push(spare.shift()!);
  return shuffle(out, rnd);
}
