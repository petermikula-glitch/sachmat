// Cvičení „Jak to skončí?“ (propočet): čistá logika bez stavu – testovatelná bez prohlížeče.
// Hráč vidí výchozí pozici a celou vynucenou variantu zapsanou textem. Figurami nehýbe; konečnou pozici
// si musí představit a odpovědět na otázky o ní: materiál, šach/mat, co visí. Teprve pak ji uvidí.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { FEMININE, NAME, VALUE, cz, opposite, parseUci, piecesOf, tryMove } from './chessutil';
import { lineTokens, materialDiff, type LineToken } from './balance';

/** Počet variant v jednom kole. */
export const LINEEND_ROUNDS = 8;
/** Délka varianty v půltazích: 2–4 tahy řešitele (3, 5 nebo 7 půltahů). */
export const LINEEND_MIN_PLIES = 3;
export const LINEEND_MAX_PLIES = 7;
/** Kolik naposledy použitých úloh si cvičení pamatuje, aby se neopakovaly. */
export const LINEEND_SEEN = 300;

export type QuestionId = 'material' | 'end' | 'hang';

export interface Option {
  id: string;
  label: string;
}

export interface EndQuestion {
  id: QuestionId;
  text: string;
  /** drobná nápověda pod otázkou */
  hint?: string;
  options: Option[];
  /** id správné možnosti */
  correct: string;
  /** vysvětlení po odpovědi */
  explain: string;
}

/** Figury, na které se ptá otázka „co visí“ (bez krále a pěšců). */
const COUNTED: PieceSymbol[] = ['n', 'b', 'r', 'q'];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const side = (c: Color) => (c === 'w' ? 'bílý' : 'černý');

function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} a ${items[items.length - 1]}`;
}

/** „1 bod“, „3 body“, „5 bodů“ */
function points(n: number): string {
  return `${n} ${n === 1 ? 'bod' : n >= 2 && n <= 4 ? 'body' : 'bodů'}`;
}

/** hodnota v bodech odpovídá jedné figuře (jde ale i o jiný materiál, třeba jezdce a dva pěšce) */
const GLOSS: Record<number, string> = { 3: '≈ lehká figura', 5: '≈ věž', 9: '≈ dáma' };

/** Popis materiálové bilance (bílý minus černý): „Bílý má o 5 bodů víc (≈ věž)“, „Vyrovnaný materiál“. */
export function materialLabel(diff: number): string {
  if (diff === 0) return 'Vyrovnaný materiál';
  const n = Math.abs(diff);
  return `${cap(side(diff > 0 ? 'w' : 'b'))} má o ${points(n)} víc${GLOSS[n] ? ` (${GLOSS[n]})` : ''}`;
}

/** proměna pěšce: „v dámu“, „ve věž“, „v jezdce“, „ve střelce“ */
const INTO: Partial<Record<PieceSymbol, string>> = { q: 'v dámu', r: 've věž', n: 'v jezdce', b: 've střelce' };

/**
 * Čtyři možnosti bilance (bílý minus černý), seřazené od nejlepší pro bílého. Špatné odpovědi jsou
 * typické chyby propočtu: bilance před variantou nebo v jejím průběhu (hráč přestal počítat dřív),
 * vyrovnaný materiál a nejbližší sousední hodnoty.
 */
export function materialOptions(correct: number, along: number[]): number[] {
  const out = [correct];
  const add = (v: number) => {
    if (out.length < 4 && !out.includes(v)) out.push(v);
  };
  for (const v of [...along].reverse()) add(v);
  for (const v of [0, correct + 3, correct - 3, correct + 2, correct - 2, correct + 1, correct - 1, -correct]) add(v);
  return out.sort((a, b) => b - a);
}

export type Ending = 'mat' | 'sach' | 'nic';

export function endingOf(fen: string): Ending {
  const c = new Chess(fen);
  return c.isCheckmate() ? 'mat' : c.inCheck() ? 'sach' : 'nic';
}

export const ENDING_LABEL: Record<Ending, string> = {
  mat: 'Mat',
  sach: 'Šach, ale ne mat',
  nic: 'Bez šachu',
};

export interface HangPiece {
  sq: Square;
  type: PieceSymbol;
}

/**
 * Visící figury strany `color`: jezdci, střelci, věže a dámy, na které soupeř útočí a žádná vlastní figura je nekryje.
 * Útok i krytí se počítají geometricky (chess.attackers – i král, i svázaná figura).
 */
export function hangingOf(fen: string, color: Color): HangPiece[] {
  const chess = new Chess(fen);
  const them = opposite(color);
  return piecesOf(chess, color)
    .filter((p) => COUNTED.includes(p.type) && chess.attackers(p.sq, them).length > 0 && !chess.attackers(p.sq, color).length)
    .sort((a, b) => VALUE[b.type] - VALUE[a.type] || a.sq.localeCompare(b.sq));
}

/** „dáma d4“ */
const pieceLabel = (p: HangPiece) => `${cap(NAME[p.type])} ${p.sq}`;

// ---------- zadání ----------

export interface LineEndSource {
  id: string;
  fen: string;
  /** tah soupeře zahraný před úlohou (UCI) */
  pre?: string;
  moves: string[];
  rating: number;
}

export interface LineEndTask {
  id: string;
  /** výchozí pozice (po úvodním tahu soupeře) – řešitel je na tahu */
  fen: string;
  pre?: string;
  moves: string[];
  rating: number;
  /** varianta v české notaci s čísly tahů */
  tokens: LineToken[];
  /** pozice po každém tahu; fens[0] = výchozí, poslední = konečná */
  fens: string[];
  ending: Ending;
  /** bilance bílý minus černý na začátku a na konci */
  startDiff: number;
  endDiff: number;
  questions: EndQuestion[];
}

interface Captures {
  w: PieceSymbol[];
  b: PieceSymbol[];
}

const PIECE_ORDER: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
const ACC1: Record<PieceSymbol, string> = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věž', q: 'dámu', k: 'krále' };
const ACC2: Record<PieceSymbol, string> = { p: 'dva pěšce', n: 'dva jezdce', b: 'dva střelce', r: 'dvě věže', q: 'dvě dámy', k: '' };
const ACCN: Record<PieceSymbol, string> = { p: 'pěšců', n: 'jezdců', b: 'střelců', r: 'věží', q: 'dam', k: '' };
const ACC34: Record<PieceSymbol, string> = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věže', q: 'dámy', k: '' };
/** „dámu, dvě věže a pěšce“ (4. pád) */
export function accList(pieces: PieceSymbol[]): string {
  const parts: string[] = [];
  for (const t of PIECE_ORDER) {
    const n = pieces.filter((p) => p === t).length;
    if (n === 1) parts.push(ACC1[t]);
    else if (n === 2) parts.push(ACC2[t]);
    else if (n > 2) parts.push(`${n} ${n <= 4 ? ACC34[t] : ACCN[t]}`);
  }
  return list(parts);
}

function materialQuestion(t: { startDiff: number; endDiff: number; fens: string[] }, caps: Captures, promos: Captures): EndQuestion {
  const along = t.fens.slice(0, -1).map((f) => materialDiff(f, 'w'));
  const options = materialOptions(t.endDiff, along).map((v) => ({ id: String(v), label: materialLabel(v) }));
  const parts: string[] = [];
  for (const c of ['w', 'b'] as Color[]) {
    if (caps[c].length) parts.push(`${cap(side(c))} sebral ${accList(caps[c])}.`);
    const pr = promos[c];
    if (pr.length) {
      const pawns = pr.length === 1 ? 'pěšce' : `${pr.length} ${pr.length <= 4 ? 'pěšce' : 'pěšců'}`;
      parts.push(`${cap(side(c))} proměnil ${pawns} ${list(pr.map((p) => INTO[p] ?? NAME[p]))}.`);
    }
  }
  if (!parts.length) parts.push('Ve variantě se nic nebere.');
  const start = t.startDiff === t.endDiff ? '' : ` Před variantou: ${materialLabel(t.startDiff).toLowerCase()}.`;
  return {
    id: 'material',
    text: 'Jak je na tom materiál na konci varianty?',
    hint: 'Počítej pěšec 1, jezdec a střelec 3, věž 5, dáma 9.',
    options,
    correct: String(t.endDiff),
    explain: `${parts.join(' ')}${start} Na konci: ${materialLabel(t.endDiff).toLowerCase()}.`,
  };
}

function endQuestion(final: Chess, lastSan: string): EndQuestion {
  const ending: Ending = final.isCheckmate() ? 'mat' : final.inCheck() ? 'sach' : 'nic';
  const loser = side(final.turn());
  let explain: string;
  if (ending === 'mat') explain = `${lastSan} je mat – ${loser} král nemá kam uhnout, šach nejde zakrýt a šachující figuru nejde sebrat.`;
  else if (ending === 'sach') {
    const reply = final.moves()[0];
    explain = `Po ${lastSan} je ${loser} král v šachu, ale mat to není – ${loser} má odpověď (např. ${cz(reply)}).`;
  } else explain = `Poslední tah ${lastSan} šach nedává.`;
  return {
    id: 'end',
    text: 'Jak varianta končí?',
    options: (['mat', 'sach', 'nic'] as Ending[]).map((e) => ({ id: e, label: ENDING_LABEL[e] })),
    correct: ending,
    explain,
  };
}

/**
 * Otázka „visí po variantě některá figura strany, která táhla naposledy?“. Možnosti jsou figury té strany
 * a „Nic nevisí“; správná je právě jedna. Null, když strana nemá žádnou figuru (jen pěšce a krále).
 */
function hangQuestion(fen: string, mover: Color, lastTo: Square, rnd: () => number): EndQuestion | null {
  const chess = new Chess(fen);
  const them = opposite(mover);
  const mine = piecesOf(chess, mover).filter((p) => COUNTED.includes(p.type));
  if (!mine.length) return null;
  const hanging = hangingOf(fen, mover);
  // věrohodné špatné odpovědi: figura, která právě táhla, napadené (ale kryté) figury, ostatní
  const score = (p: HangPiece) => (p.sq === lastTo ? 0 : chess.attackers(p.sq, them).length ? 1 : 2) + rnd() * 0.5;
  const safe = mine
    .filter((p) => !hanging.some((h) => h.sq === p.sq))
    .map((p) => ({ p, s: score(p) }))
    .sort((a, b) => a.s - b.s)
    .map((x) => x.p);
  const NONE = 'nic';
  const correct = hanging[0];
  const pieces = correct ? [correct, ...safe.slice(0, 2)] : safe.slice(0, 3);
  if (!correct && !pieces.length) return null;
  const sorted = pieces.sort((a, b) => VALUE[b.type] - VALUE[a.type] || a.sq.localeCompare(b.sq));
  const options = [...sorted.map((p) => ({ id: p.sq, label: pieceLabel(p) })), { id: NONE, label: 'Nic nevisí' }];
  const who = side(mover);
  let explain: string;
  if (correct) {
    const attackers = chess.attackers(correct.sq, them).map((a) => `${NAME[chess.get(a)!.type]} ${a}`);
    const pron = FEMININE[correct.type] ? 'ji' : 'ho';
    const more = hanging.length > 1 ? ` Visí i ${list(hanging.slice(1).map((h) => `${NAME[h.type]} ${h.sq}`))}.` : '';
    explain = `${cap(NAME[correct.type])} ${correct.sq} visí: napadá ${pron} ${list(attackers)} a nikdo ${pron} nekryje.${more}`;
  } else {
    explain = `Nic nevisí – každá ${who === 'bílý' ? 'bílá' : 'černá'} figura, na kterou soupeř útočí, je krytá.`;
    const attacked = mine.filter((p) => chess.attackers(p.sq, them).length);
    if (!attacked.length) explain = `Nic nevisí – soupeř na žádnou ${who === 'bílý' ? 'bílou' : 'černou'} figuru neútočí.`;
  }
  return {
    id: 'hang',
    text: `Visí na konci některá ${who === 'bílý' ? 'bílá' : 'černá'} figura (napadená a nekrytá)?`,
    options,
    correct: correct ? correct.sq : NONE,
    explain,
  };
}

/**
 * Z úlohy udělá zadání, nebo null:
 *  - chybí úvodní tah, varianta má jinou délku než 2–4 tahy řešitele, nelegální tah,
 *  - některý tah řešitele není vynucující (šach, braní nebo proměna) – variantu má jít přečíst jako jasnou řadu,
 *  - na konci je pat nebo jiná remíza.
 * Otázky: materiál, šach/mat a co visí straně, která táhla naposledy (když má nějakou figuru).
 */
export function lineEndTask(p: LineEndSource, rnd: () => number = Math.random): LineEndTask | null {
  const n = p.moves.length;
  if (!p.pre || n < LINEEND_MIN_PLIES || n > LINEEND_MAX_PLIES || n % 2 === 0) return null;
  const start = tryMove(p.fen, p.pre)?.chess;
  if (!start) return null;
  const chess = new Chess(start.fen());
  const solver = chess.turn();
  const fens = [chess.fen()];
  const caps: Captures = { w: [], b: [] };
  const promos: Captures = { w: [], b: [] };
  let lastSan = '';
  let lastTo: Square = 'a1';
  for (const u of p.moves) {
    let m;
    try {
      m = chess.move(parseUci(u));
    } catch {
      return null;
    }
    if (m.color === solver && !m.captured && !m.promotion && !/[+#]/.test(m.san)) return null;
    if (m.captured) caps[m.color].push(m.captured);
    if (m.promotion) promos[m.color].push(m.promotion);
    fens.push(chess.fen());
    lastSan = cz(m.san);
    lastTo = m.to;
  }
  if (chess.isDraw() || chess.isStalemate()) return null;
  const tokens = lineTokens(fens[0], p.moves);
  if (!tokens) return null;
  const startDiff = materialDiff(fens[0], 'w');
  const endDiff = materialDiff(fens[fens.length - 1], 'w');
  const end = endQuestion(chess, lastSan);
  const questions: EndQuestion[] = [materialQuestion({ startDiff, endDiff, fens }, caps, promos), end];
  // ptáme se i po matu – jinak by počet otázek prozradil, jak varianta končí
  const hang = hangQuestion(chess.fen(), solver, lastTo, rnd);
  if (hang) {
    if (end.correct === 'mat' && hang.correct !== 'nic') hang.explain += ' Na tom ale po matu už nezáleží.';
    questions.push(hang);
  }
  return {
    id: p.id,
    fen: fens[0],
    pre: p.pre,
    moves: [...p.moves],
    rating: p.rating,
    tokens,
    fens,
    ending: end.correct as Ending,
    startDiff,
    endDiff,
    questions,
  };
}

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Visí na konci varianty něco (správná odpověď na otázku „co visí“ není „nic“)? */
export const hangs = (t: LineEndTask) => t.questions.some((q) => q.id === 'hang' && q.correct !== 'nic');

/**
 * Vybere kolo variant: přednostně úlohy do ±250 bodů od ratingu hráče (pak vzdálenější), nedávno neviděné první.
 * Matů je v databázi nejvíc – smí jich být nejvýš třetina, ať se počítá i materiál a visící figury. Varianty,
 * po kterých něco visí, jsou vzácnější – když jsou k mání, dostanou asi čtvrtinu kola, ať „nic nevisí“
 * není pokaždé správně. Kolo jde od kratších variant k delším.
 */
export function pickLineEndTasks(
  puzzles: LineEndSource[],
  rating: number,
  count: number = LINEEND_ROUNDS,
  rnd: () => number = Math.random,
  skip?: Set<string>,
): LineEndTask[] {
  if (count <= 0) return [];
  const fit = puzzles.filter((p) => p.pre && p.moves.length >= LINEEND_MIN_PLIES && p.moves.length <= LINEEND_MAX_PLIES && p.moves.length % 2 === 1);
  const dist = (p: LineEndSource) => Math.max(0, Math.ceil(Math.abs(p.rating - rating) / 250) - 1);
  const fresh = (p: LineEndSource) => (skip?.has(p.id) ? 1 : 0);
  const order = shuffle(fit, rnd).sort((a, b) => fresh(a) - fresh(b) || dist(a) - dist(b));
  // kandidátů nasbíráme víc, než je potřeba, ať je z čeho skládat
  const cands: LineEndTask[] = [];
  let scanned = 0;
  for (const p of order) {
    if (cands.length >= count * 6 || ++scanned > 3000) break;
    const t = lineEndTask(p, rnd);
    if (t) cands.push(t);
  }
  const maxMates = Math.ceil(count / 3);
  const out = cands.filter(hangs).slice(0, Math.ceil(count / 4));
  let mates = 0;
  for (const t of cands) {
    if (out.length >= count) break;
    if (out.includes(t)) continue;
    if (t.ending === 'mat' && mates >= maxMates) continue;
    if (t.ending === 'mat') mates++;
    out.push(t);
  }
  // když jinak nejde kolo naplnit, omezení padá
  for (const t of cands) {
    if (out.length >= count) break;
    if (!out.includes(t)) out.push(t);
  }
  return out.sort((a, b) => a.moves.length - b.moves.length || a.rating - b.rating);
}

// ---------- vyhodnocení a statistika ----------

export interface LineEndResult {
  /** otázka → odpověděl správně? */
  answers: Partial<Record<QuestionId, boolean>>;
}

export interface LineEndSummary {
  lines: number;
  /** varianty se všemi odpověďmi správně */
  perfect: number;
  questions: number;
  correct: number;
  /** po druzích otázek: správně / položeno */
  byKind: Record<QuestionId, { ok: number; n: number }>;
}

const EMPTY_KIND = (): Record<QuestionId, { ok: number; n: number }> => ({
  material: { ok: 0, n: 0 },
  end: { ok: 0, n: 0 },
  hang: { ok: 0, n: 0 },
});

export function summarizeLineEnd(results: LineEndResult[]): LineEndSummary {
  const s: LineEndSummary = { lines: 0, perfect: 0, questions: 0, correct: 0, byKind: EMPTY_KIND() };
  for (const r of results) {
    const vals = Object.entries(r.answers) as [QuestionId, boolean][];
    s.lines++;
    if (vals.length && vals.every(([, ok]) => ok)) s.perfect++;
    for (const [q, ok] of vals) {
      s.questions++;
      s.byKind[q].n++;
      if (ok) {
        s.correct++;
        s.byKind[q].ok++;
      }
    }
  }
  return s;
}

export function lineEndAdvice(s: LineEndSummary): string {
  if (!s.questions) return '';
  if (s.correct === s.questions) return 'Bezchybné kolo – konec varianty vidíš v hlavě přesně. Takhle počítej i v partii.';
  const rate = (q: QuestionId) => (s.byKind[q].n ? s.byKind[q].ok / s.byKind[q].n : 1);
  const worst = (['material', 'hang', 'end'] as QuestionId[]).sort((a, b) => rate(a) - rate(b))[0];
  if (rate(worst) >= 0.8) return 'Výborně – skoro všechno sedí. Zkus si variantu přehrát v hlavě ještě jednou, než odpovíš.';
  if (worst === 'material')
    return 'Nejvíc chyb je v materiálu. Při čtení varianty si u každého braní řekni, kdo co sebral, a na konci to sečti.';
  if (worst === 'hang')
    return 'Uniká ti, co na konci visí. Po poslední ráně se v představě zastav a zeptej se: na co soupeř útočí a co je nekryté?';
  return 'Pozor na konec varianty: je to opravdu mat, nebo má král kam utéct? Projdi v hlavě všechna pole kolem krále a zkontroluj, jestli jde šach zakrýt nebo šachující figuru sebrat.';
}

export interface LineEndLog {
  /** čas dokončení kola (ISO) */
  at: string;
  lines: number;
  perfect: number;
  questions: number;
  correct: number;
}

export const LINEEND_LOG = 60;

export interface LineEndStats {
  /** nejlepší kolo: počet variant se všemi odpověďmi správně z LINEEND_ROUNDS */
  best: number;
  sessions: number;
  lines: number;
  perfect: number;
  questions: number;
  correct: number;
  byKind: Record<QuestionId, { ok: number; n: number }>;
  /** naposledy použité úlohy (id) */
  seen: string[];
  /** poslední kola (od nejstaršího) */
  log: LineEndLog[];
}

export const EMPTY_LINEEND: LineEndStats = {
  best: 0,
  sessions: 0,
  lines: 0,
  perfect: 0,
  questions: 0,
  correct: 0,
  byKind: EMPTY_KIND(),
  seen: [],
  log: [],
};

/** Přičte dokončené kolo ke statistice. Rekord se počítá jen z úplného kola. */
export function addLineEndRound(
  stats: LineEndStats,
  s: LineEndSummary,
  at: string,
  fullRound: number = LINEEND_ROUNDS,
): { stats: LineEndStats; newBest: boolean } {
  const newBest = s.lines >= fullRound && s.perfect > stats.best;
  const byKind = EMPTY_KIND();
  for (const q of Object.keys(byKind) as QuestionId[]) {
    byKind[q] = { ok: (stats.byKind?.[q]?.ok ?? 0) + s.byKind[q].ok, n: (stats.byKind?.[q]?.n ?? 0) + s.byKind[q].n };
  }
  return {
    newBest,
    stats: {
      ...stats,
      best: newBest ? s.perfect : stats.best,
      sessions: stats.sessions + 1,
      lines: stats.lines + s.lines,
      perfect: stats.perfect + s.perfect,
      questions: stats.questions + s.questions,
      correct: stats.correct + s.correct,
      byKind,
      log: [...stats.log, { at, lines: s.lines, perfect: s.perfect, questions: s.questions, correct: s.correct }].slice(-LINEEND_LOG),
    },
  };
}
