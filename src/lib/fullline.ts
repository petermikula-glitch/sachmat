// Cvičení „Celá varianta zpaměti“ (propočet): čistá logika bez stavu – testovatelná bez prohlížeče.
// Běžná úloha potvrdí každý tah zvlášť. Tady hráč zadá celou variantu (své tahy i odpovědi soupeře)
// a teprve potom se dozví, jestli ji viděl správně až do konce.
import { Chess } from 'chess.js';
import { parseUci, tryMove } from './chessutil';
import { normalizeMove } from './owngame';

/** Počet úloh v jednom kole. */
export const FULLLINE_ROUNDS = 6;
/** Nejkratší varianta: můj tah, odpověď, můj tah. */
export const FULLLINE_MIN_PLIES = 3;
/** Delší varianty už se naráz zadávají špatně – nechme je běžným úlohám. */
export const FULLLINE_MAX_PLIES = 7;
/** Kolik půltahů smí hráč nejvýš zadat (řešení je vždy kratší – délku tím neprozradíme). */
export const FULLLINE_MAX_INPUT = 9;
/** Kolik naposledy řešených úloh si cvičení pamatuje, aby se neopakovaly. */
export const FULLLINE_SEEN = 200;

export interface LineSource {
  id: string;
  fen: string;
  /** tah soupeře zahraný před úlohou (UCI) */
  pre?: string;
  moves: string[];
  rating: number;
  tags?: string[];
}

export interface LineTask {
  id: string;
  /** pozice, kterou hráč vidí (po tahu soupeře) – hráč je na tahu */
  fen: string;
  /** poslední tah soupeře a pozice před ním – aby šel tah na desce ukázat */
  pre?: string;
  origin?: string;
  /** řešení v UCI: můj tah, odpověď soupeře, můj tah… */
  moves: string[];
  rating: number;
  tags: string[];
  /** varianta končí matem */
  endsInMate: boolean;
}

/** Pozice po každém tahu varianty; fens[0] je výchozí pozice. Null = nelegální tah nebo pozice. */
export function lineFens(fen: string, moves: string[]): string[] | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const out = [chess.fen()];
  for (const u of moves) {
    try {
      chess.move(parseUci(u));
    } catch {
      return null;
    }
    out.push(chess.fen());
  }
  return out;
}

/** Z úlohy udělá zadání, nebo null (krátká / moc dlouhá / sudá varianta, nelegální tah). */
export function lineTask(p: LineSource): LineTask | null {
  const n = p.moves.length;
  // řešení musí končit mým tahem, jinak by poslední slovo měl soupeř
  if (n < FULLLINE_MIN_PLIES || n > FULLLINE_MAX_PLIES || n % 2 === 0) return null;
  const start = p.pre ? tryMove(p.fen, p.pre)?.chess.fen() : p.fen;
  if (!start) return null;
  const fens = lineFens(start, p.moves);
  if (!fens) return null;
  const end = new Chess(fens[fens.length - 1]);
  return {
    id: p.id,
    fen: fens[0],
    pre: p.pre,
    origin: p.pre ? p.fen : undefined,
    moves: [...p.moves],
    rating: p.rating,
    tags: [...(p.tags ?? [])],
    endsInMate: end.isCheckmate(),
  };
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
 * Vybere kolo úloh: o něco lehčí až stejně těžké jako rating hráče (bez potvrzování tahů je úloha těžší),
 * přednostně ty, které hráč nedávno neřešil. Kolo jde od kratších variant k delším.
 */
export function pickLineTasks(
  puzzles: LineSource[],
  rating: number,
  count: number = FULLLINE_ROUNDS,
  rnd: () => number = Math.random,
  skip?: Set<string>,
): LineTask[] {
  if (count <= 0) return [];
  const usable = puzzles.filter((p) => {
    const n = p.moves.length;
    return n >= FULLLINE_MIN_PLIES && n <= FULLLINE_MAX_PLIES && n % 2 === 1;
  });
  let lo = rating - 350;
  let hi = rating + 50;
  let pool = usable.filter((p) => p.rating >= lo && p.rating <= hi);
  while (pool.length < count * 5 && (lo > 300 || hi < 3200)) {
    lo -= 100;
    hi += 100;
    pool = usable.filter((p) => p.rating >= lo && p.rating <= hi);
  }
  const order = [...shuffle(pool.filter((p) => !skip?.has(p.id)), rnd), ...shuffle(pool.filter((p) => skip?.has(p.id)), rnd)];
  const out: LineTask[] = [];
  for (const p of order) {
    if (out.length >= count) break;
    const t = lineTask(p);
    if (t) out.push(t);
  }
  return out.sort((a, b) => a.moves.length - b.moves.length || a.rating - b.rating);
}

// ---------- zadávání varianty ----------

/** Přidá tah na konec zadané varianty; null = tah není legální nebo je varianta už plná. */
export function pushMove(fen: string, entered: string[], uci: string, max: number = FULLLINE_MAX_INPUT): string[] | null {
  if (entered.length >= max) return null;
  const next = [...entered, uci];
  return lineFens(fen, next) ? next : null;
}

/** Dá se variantu ještě prodloužit? (není plná a pozice na jejím konci není mat ani remíza) */
export function canExtend(fen: string, entered: string[], max: number = FULLLINE_MAX_INPUT): boolean {
  if (entered.length >= max) return false;
  const fens = lineFens(fen, entered);
  if (!fens) return false;
  try {
    return !new Chess(fens[fens.length - 1]).isGameOver();
  } catch {
    return false;
  }
}

export interface TypedLine {
  /** zadaná varianta prodloužená o přečtené tahy (UCI) */
  moves: string[];
  /** kolik tahů se z textu přečetlo */
  added: number;
  /** věta pro hráče, když se některý tah přečíst nepodařilo (tahy před ním zůstanou) */
  error?: string;
  /** nepřečtený zbytek textu (od chybného tahu) */
  rest?: string;
}

/**
 * Přečte tahy napsané textem (česky i anglicky: „Dxh7+ Kxh7 2.Vh3+“, „1…Jc2+“) a připojí je za zadanou
 * variantu. Čísla tahů, šachy a značky jako „!“ snese; čte se, dokud tahy dávají smysl.
 */
export function parseLineText(fen: string, entered: string[], text: string, max: number = FULLLINE_MAX_INPUT): TypedLine {
  const fens = lineFens(fen, entered);
  if (!fens) return { moves: entered, added: 0, error: 'Zadaná varianta není platná.' };
  const chess = new Chess(fens[fens.length - 1]);
  const out = [...entered];
  const tokens = text
    .replace(/\d+\s*(\.{3}|…|\.)/g, ' ')
    .split(/[\s,;]+/)
    .map((t) => t.trim().replace(/^(\.+|…)/, ''))
    .filter((t) => t && !/^\d+$/.test(t));
  let added = 0;
  for (const [i, tok] of tokens.entries()) {
    const rest = tokens.slice(i).join(' ');
    if (out.length >= max) return { moves: out, added, rest, error: `Variantu jde zapsat nejvýš na ${max} ${max >= 2 && max <= 4 ? 'půltahy' : 'půltahů'}.` };
    if (chess.isGameOver()) return { moves: out, added, rest, error: 'Varianta už skončila (mat nebo remíza) – další tahy nejdou zapsat.' };
    let move;
    try {
      move = chess.move(normalizeMove(tok), { strict: false });
    } catch {
      move = null;
    }
    if (!move) {
      const who = chess.turn() === fen.split(' ')[1] ? 'tvůj tah' : 'tah soupeře';
      return { moves: out, added, rest, error: `„${tok}“ tu nejde zahrát (na řadě je ${who}). Zkontroluj zápis.` };
    }
    out.push(move.from + move.to + (move.promotion ?? ''));
    added++;
  }
  return { moves: out, added };
}

// ---------- kontrola ----------

export type LineStatus = 'ok' | 'short' | 'diverged';

export interface LineCheck {
  status: LineStatus;
  /** celá varianta správně */
  ok: boolean;
  /** kolik úvodních půltahů sedí s řešením */
  matched: number;
  /** délka řešení v půltazích */
  total: number;
  /** u „diverged“: index půltahu, kde se varianta rozešla s řešením */
  at?: number;
  /** čí tah se rozešel: můj, nebo odpověď soupeře */
  side?: 'me' | 'opponent';
  /** zadaný a správný tah v místě rozdílu (UCI) */
  played?: string;
  expected?: string;
  /** hráč našel jiný mat než řešení (platí jako správně) */
  otherMate?: boolean;
}

/**
 * Porovná zadanou variantu s řešením.
 *  - všechny půltahy řešení sedí → správně (tahy zadané navíc se nepočítají),
 *  - můj tah, který dává hned mat, platí vždy (lepší než mat nic není) – i když řešení matuje jinak,
 *  - varianta kratší než řešení → „není dopočítaná do konce“,
 *  - jinak se uvede, kde a čím se varianta rozešla.
 */
export function checkLine(fen: string, solution: string[], entered: string[]): LineCheck {
  const total = solution.length;
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { status: 'diverged', ok: false, matched: 0, total, at: 0, side: 'me', expected: solution[0] };
  }
  for (let i = 0; i < total; i++) {
    const want = solution[i];
    const got = entered[i];
    if (got === undefined) return { status: 'short', ok: false, matched: i, total };
    if (got !== want) {
      const mine = i % 2 === 0;
      if (mine) {
        const r = tryMove(chess.fen(), got);
        if (r?.chess.isCheckmate()) return { status: 'ok', ok: true, matched: total, total, otherMate: true };
      }
      return { status: 'diverged', ok: false, matched: i, total, at: i, side: mine ? 'me' : 'opponent', played: got, expected: want };
    }
    try {
      chess.move(parseUci(want));
    } catch {
      // vadné řešení – nemělo by nastat (lineTask je ověřuje)
      return { status: 'diverged', ok: false, matched: i, total, at: i, side: i % 2 === 0 ? 'me' : 'opponent', played: got, expected: want };
    }
  }
  return { status: 'ok', ok: true, matched: total, total };
}

/** Počet mých tahů mezi prvními `plies` půltahy (začínám já). */
export function ownMoves(plies: number): number {
  return Math.ceil(Math.max(0, plies) / 2);
}

export interface LineResult {
  check: LineCheck;
  /** čas od zobrazení úlohy po kontrolu v ms */
  ms: number;
}

export interface FullLineSummary {
  total: number;
  /** celé varianty správně */
  perfect: number;
  /** průměrná hloubka: kolik mých tahů po sobě sedělo */
  avgDepth: number;
  /** průměrná délka řešení v mých tazích */
  avgLength: number;
  /** součty mých tahů (správně v řadě / v řešeních) – pro dlouhodobou statistiku */
  depth: number;
  length: number;
  /** nedopočítané varianty (kratší než řešení) */
  short: number;
  avgMs: number;
}

export function summarizeLines(results: LineResult[]): FullLineSummary {
  const total = results.length;
  const depth = results.reduce((a, r) => a + ownMoves(r.check.matched), 0);
  const length = results.reduce((a, r) => a + ownMoves(r.check.total), 0);
  const ms = results.reduce((a, r) => a + Math.max(0, r.ms), 0);
  return {
    total,
    perfect: results.filter((r) => r.check.ok).length,
    avgDepth: total ? depth / total : 0,
    avgLength: total ? length / total : 0,
    depth,
    length,
    short: results.filter((r) => r.check.status === 'short').length,
    avgMs: total ? ms / total : 0,
  };
}

/** Jedna věta rady podle výsledku kola. */
export function fullLineAdvice(s: FullLineSummary): string {
  if (!s.total) return '';
  if (s.perfect === s.total) return 'Všechny varianty až do konce – přesně takhle má propočet vypadat.';
  if (s.short * 2 >= s.total - s.perfect && s.short > 0)
    return 'Často končíš dřív než řešení. Počítej, dokud se pozice neuklidní: po svém posledním tahu se ještě zeptej, co soupeř odpoví.';
  if (s.avgLength && s.avgDepth / s.avgLength < 0.5)
    return 'Variantu většinou ztratíš hned na začátku. Zpomal u prvního tahu: projdi šachy, braní a hrozby a u každého si řekni soupeřovu nejlepší odpověď.';
  return 'Začátek variant vidíš dobře, chyba přichází až hlouběji. U každého tahu hledej soupeřovu nejhouževnatější obranu, ne tu, která se ti hodí.';
}

// ---------- dlouhodobá statistika ----------

export interface FullLineStats {
  /** nejlepší kolo: počet variant správně až do konce z FULLLINE_ROUNDS */
  best: number;
  /** dokončená kola */
  sessions: number;
  /** celé varianty správně / celkem úloh */
  perfect: number;
  total: number;
  /** moje tahy správně v řadě / moje tahy v řešeních */
  depth: number;
  length: number;
  /** naposledy řešené úlohy (id) */
  seen: string[];
}

export const EMPTY_FULLLINE: FullLineStats = { best: 0, sessions: 0, perfect: 0, total: 0, depth: 0, length: 0, seen: [] };

/** Přičte dokončené kolo ke statistice. Rekord se počítá jen z úplného kola. */
export function addFullLineRound(
  stats: FullLineStats,
  s: FullLineSummary,
  fullRound: number = FULLLINE_ROUNDS,
): { stats: FullLineStats; newBest: boolean } {
  const newBest = s.total >= fullRound && s.perfect > stats.best;
  return {
    newBest,
    stats: {
      ...stats,
      best: newBest ? s.perfect : stats.best,
      sessions: stats.sessions + 1,
      perfect: stats.perfect + s.perfect,
      total: stats.total + s.total,
      depth: stats.depth + s.depth,
      length: stats.length + s.length,
    },
  };
}
