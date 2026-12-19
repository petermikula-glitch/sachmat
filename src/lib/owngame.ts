// Vlastní partie (turnaj, partie u šachovnice, jiný web): čtení zápisu a rozpracovaný koncept.
// Čistá logika bez úložiště. Zápis může být PGN i prostý seznam tahů, s českými (K D V S J)
// i anglickými (K Q R B N) písmeny figur.
import { Chess } from 'chess.js';
import { cz } from './chessutil';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type PgnResult = '1-0' | '0-1' | '1/2-1/2';
export type Outcome = 'win' | 'loss' | 'draw';

export interface ParseError {
  /** zápis tahu tak, jak ho hráč napsal */
  token: string;
  /** kolikátý půltah se nepodařilo přečíst (1 = první tah partie) */
  ply: number;
  /** „14. tah bílého“ */
  where: string;
  reason: 'illegal' | 'ambiguous' | 'unknown' | 'fen';
  /** celá věta pro hráče */
  message: string;
}

export interface ParsedGame {
  startFen: string;
  /** přečtené tahy v UCI (e2e4, e7e8q); při chybě jen ty před ní */
  moves: string[];
  /** tytéž tahy v anglické notaci (SAN) */
  sans: string[];
  /** výsledek ze zápisu (hlavička Result nebo značka na konci) */
  result: PgnResult | null;
  white: string;
  black: string;
  /** datum z hlavičky (YYYY-MM-DD), nebo '' */
  date: string;
  /** v textu bylo víc partií – přečetla se první */
  more: boolean;
  error: ParseError | null;
}

const FIGURINES: Record<string, string> = {
  '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': '',
  '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': '',
};
const CZ_TO_EN: Record<string, string> = { D: 'Q', V: 'R', S: 'B', J: 'N' };

/** Vyhodí vnořené varianty v závorkách. */
function stripVariations(s: string): string {
  let out = '';
  let depth = 0;
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (!depth) out += ch;
  }
  return out;
}

/** Značka výsledku („1-0“, „0:1“, „½-½“, „remis“), nebo null. */
function resultToken(t: string): PgnResult | '*' | null {
  const s = t.replace(/:/g, '-');
  if (s === '1-0') return '1-0';
  if (s === '0-1') return '0-1';
  if (s === '1/2-1/2' || s === '1/2' || /^rem[ií][sz]a?$/i.test(s)) return '1/2-1/2';
  if (s === '*') return '*';
  return null;
}

/** Zápis jednoho tahu převede do podoby, které rozumí chess.js (anglická písmena, O-O, x). */
export function normalizeMove(raw: string): string {
  let t = raw.trim();
  t = t.replace(/[♔-♟]/g, (f) => FIGURINES[f] ?? '');
  // „e.p.“, šachy, maty a hodnotící značky na konci
  t = t.replace(/e\.?p\.?$/i, '').replace(/[+#†‡!?]+$/g, '');
  if (/^[0Oo]-?[0Oo]-?[0Oo]$/.test(t)) return 'O-O-O';
  if (/^[0Oo]-?[0Oo]$/.test(t)) return 'O-O';
  // telefon rád napíše první písmeno velké: „E4“, „D4“ (tah figurou to být nemůže)
  if (/^[A-H][1-8]$/.test(t)) return t.toLowerCase();
  t = t.replace(/[:×]/g, 'x').replace(/X/g, 'x');
  // malé písmeno figury (jf3, ve1) – písmena sloupců a–h to být nemůžou
  if (/^[kqrnvsj][a-h1-8x-]/.test(t)) t = t[0].toUpperCase() + t.slice(1);
  if (CZ_TO_EN[t[0]]) t = CZ_TO_EN[t[0]] + t.slice(1);
  // proměna: e8D, e8=D, e8=d
  t = t.replace(/([a-h][18])=?([QRBNDVSJqrbndvsj])$/, (_, sq: string, p: string) => {
    const up = p.toUpperCase();
    return `${sq}=${CZ_TO_EN[up] ?? up}`;
  });
  return t;
}

const LOOKS_LIKE_MOVE = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?[x-]?[a-h][1-8](=[QRBN])?)$/;

function tryToken(c: Chess, token: string) {
  const norm = normalizeMove(token);
  if (!norm) return null;
  try {
    return c.move(norm, { strict: false });
  } catch {
    return null;
  }
}

function describeError(c: Chess, token: string, ply: number): ParseError {
  const side = c.turn() === 'w' ? 'bílého' : 'černého';
  const where = `${c.moveNumber()}. tah ${side}`;
  const norm = normalizeMove(token);
  if (!LOOKS_LIKE_MOVE.test(norm)) {
    return { token, ply, where, reason: 'unknown', message: `${where}: zápisu „${token}“ nerozumím. Čekal jsem tah jako e4, Jf3, Sxc6 nebo 0-0.` };
  }
  // víc stejných figur může na stejné pole → chybí rozlišení
  const m = norm.match(/^([KQRBN])x?([a-h][1-8])$/);
  if (m) {
    const same = c.moves({ verbose: true }).filter((x) => x.piece === m[1].toLowerCase() && x.to === m[2]);
    if (same.length > 1) {
      return {
        token,
        ply,
        where,
        reason: 'ambiguous',
        message: `${where} „${token}“ není jednoznačný – na ${m[2]} může jít víc figur. Napiš, která: ${same.map((x) => cz(x.san)).sort().join(' nebo ')}.`,
      };
    }
  }
  const check = c.inCheck() ? ` ${c.turn() === 'w' ? 'Bílý' : 'Černý'} je tu v šachu.` : '';
  return { token, ply, where, reason: 'illegal', message: `${where} „${token}“ v této pozici nejde zahrát.${check} Zkontroluj tenhle tah a tah před ním.` };
}

/**
 * Přečte partii z textu. Snese čísla tahů, komentáře {…} i ; do konce řádku, varianty v závorkách,
 * značky $1 a !?, výsledek, hlavičky PGN, českou i anglickou notaci, rošádu 0-0 i O-O.
 * Při chybě vrátí tahy před ní a popis prvního tahu, který nešel přečíst.
 */
export function parseGameText(text: string): ParsedGame {
  const out: ParsedGame = { startFen: START_FEN, moves: [], sans: [], result: null, white: '', black: '', date: '', more: false, error: null };
  let src = text
    .replace(/\r/g, '')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[–—−‐‑]/g, '-')
    .replace(/½/g, '1/2');

  // jen první partie: další začíná hlavičkou za tahy
  const lines = src.split('\n');
  let inMoves = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || l.startsWith('%')) continue;
    if (/^\[\s*\w+\s+"/.test(l)) {
      if (inMoves) {
        out.more = true;
        lines.length = i;
        break;
      }
    } else inMoves = true;
  }
  src = lines.filter((l) => !l.trim().startsWith('%')).join('\n');

  // hlavičky
  const headers: Record<string, string> = {};
  src = src.replace(/\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]/g, (_, k: string, v: string) => {
    headers[k.toLowerCase()] = v.replace(/\\(.)/g, '$1').trim();
    return ' ';
  });
  const name = (v: string | undefined) => (v && !/^\?+$/.test(v) ? v : '');
  out.white = name(headers.white);
  out.black = name(headers.black);
  const d = (headers.date ?? headers.utcdate ?? '').match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/);
  if (d) out.date = `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}`;
  const headRes = resultToken(headers.result ?? '');
  if (headRes && headRes !== '*') out.result = headRes;

  let c: Chess;
  if (headers.fen) {
    try {
      c = new Chess(headers.fen);
      out.startFen = c.fen();
    } catch {
      out.error = { token: headers.fen, ply: 0, where: 'Výchozí pozice', reason: 'fen', message: 'Výchozí pozice v hlavičce FEN není platná.' };
      return out;
    }
  } else c = new Chess();

  // komentáře, varianty, značky, čísla tahů
  src = src.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  src = stripVariations(src).replace(/\$\d+/g, ' ');
  src = src.replace(/(^|\s)\d+\s*(?:\.|…)+/g, '$1 ').replace(/…/g, ' ');

  for (const raw of src.split(/\s+/)) {
    const token = raw.replace(/^[,;.]+|[,;]+$/g, '');
    if (!token || /^[1-9]\d*$/.test(token) || /^[.!?+\-=/±∓⩲⩱∞~]+$/.test(token) || /^e\.?p\.?$/i.test(token)) continue;
    const res = resultToken(token);
    if (res) {
      if (res !== '*') out.result = res;
      break;
    }
    const mv = tryToken(c, token);
    if (!mv) {
      out.error = describeError(c, token, out.moves.length + 1);
      break;
    }
    out.moves.push(mv.from + mv.to + (mv.promotion ?? ''));
    out.sans.push(mv.san);
  }
  return out;
}

/** Výsledek z pohledu hráče. */
export function outcomeOf(result: PgnResult | null, myColor: 'w' | 'b'): Outcome | null {
  if (!result) return null;
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (myColor === 'w') ? 'win' : 'loss';
}

/** Zahraje tahy (UCI) a vrátí pozice, české zápisy a poslední tahy; zastaví se na prvním neplatném. */
export function replay(startFen: string, moves: string[]): { fens: string[]; sans: string[]; en: string[]; lasts: ([string, string] | null)[] } {
  let c: Chess;
  try {
    c = new Chess(startFen);
  } catch {
    c = new Chess();
  }
  const fens = [c.fen()];
  const sans: string[] = [];
  const en: string[] = [];
  const lasts: ([string, string] | null)[] = [null];
  for (const u of moves) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
      sans.push(cz(m.san));
      en.push(m.san);
      lasts.push([m.from, m.to]);
      fens.push(c.fen());
    } catch {
      break;
    }
  }
  return { fens, sans, en, lasts };
}

/** Výsledek, který plyne z konečné pozice (mat, pat a další remízy z pravidel), jinak null. */
export function finalOutcome(startFen: string, moves: string[], myColor: 'w' | 'b'): Outcome | null {
  const { fens } = replay(startFen, moves);
  const c = new Chess(fens[fens.length - 1]);
  if (c.isCheckmate()) return c.turn() === myColor ? 'loss' : 'win';
  if (c.isStalemate() || c.isInsufficientMaterial()) return 'draw';
  return null;
}

/** Zápis s čísly tahů: „1.e4 e5 2.Jf3“ (když partie nezačíná tahem bílého: „12…Jf6 13.Ve1“). */
export function numbered(sans: string[], startFen = START_FEN): string {
  const parts = startFen.split(' ');
  let white = parts[1] !== 'b';
  let no = Number(parts[5]) || 1;
  const out: string[] = [];
  sans.forEach((s, i) => {
    if (white) out.push(`${no}.${s}`);
    else {
      out.push(i === 0 ? `${no}…${s}` : s);
      no++;
    }
    white = !white;
  });
  return out.join(' ');
}

// ---------- rozpracovaný koncept (sachmat.ownGameDraft) ----------

export interface OwnDraft {
  /** způsob zadání: vložený zápis, nebo tahy zahrané na šachovnici */
  mode: 'text' | 'board';
  text: string;
  /** tahy zahrané na šachovnici (UCI) */
  moves: string[];
  /** null = hráč ještě nevybral */
  color: 'w' | 'b' | null;
  outcome: Outcome | null;
  /** null = nevyplněno (vezme se ze zápisu) */
  opponent: string | null;
  date: string | null;
}

export const EMPTY_DRAFT: OwnDraft = { mode: 'text', text: '', moves: [], color: null, outcome: null, opponent: null, date: null };

/** Uložený koncept očistí od nesmyslů (ručně upravené úložiště, starší verze). */
export function readDraft(raw: unknown): OwnDraft {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...EMPTY_DRAFT, moves: [] };
  const r = raw as Record<string, unknown>;
  const moves = Array.isArray(r.moves) ? r.moves.filter((m): m is string => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)) : [];
  return {
    mode: r.mode === 'board' ? 'board' : 'text',
    text: typeof r.text === 'string' ? r.text.slice(0, 20_000) : '',
    // jen tahy, které jdou od začátku opravdu zahrát
    moves: moves.slice(0, replay(START_FEN, moves).sans.length),
    color: r.color === 'w' || r.color === 'b' ? r.color : null,
    outcome: r.outcome === 'win' || r.outcome === 'loss' || r.outcome === 'draw' ? r.outcome : null,
    opponent: typeof r.opponent === 'string' ? r.opponent.slice(0, 60) : null,
    date: typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : null,
  };
}

export function isEmptyDraft(d: OwnDraft): boolean {
  return !d.text.trim() && !d.moves.length;
}
