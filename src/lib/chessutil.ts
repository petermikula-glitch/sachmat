import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { Score } from './engine';

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** 1. pád */
export const NAME: Record<PieceSymbol, string> = {
  p: 'pěšec',
  n: 'jezdec',
  b: 'střelec',
  r: 'věž',
  q: 'dáma',
  k: 'král',
};
/** 4. pád */
export const ACC: Record<PieceSymbol, string> = {
  p: 'pěšce',
  n: 'jezdce',
  b: 'střelce',
  r: 'věž',
  q: 'dámu',
  k: 'krále',
};
export const FEMININE: Record<PieceSymbol, boolean> = { p: false, n: false, b: false, r: true, q: true, k: false };
/** „tvůj jezdec“, „tvoje věž“ */
export const MY_NOM: Record<PieceSymbol, string> = {
  p: 'tvůj pěšec',
  n: 'tvůj jezdec',
  b: 'tvůj střelec',
  r: 'tvoje věž',
  q: 'tvoje dáma',
  k: 'tvůj král',
};
/** zájmeno ve 4. pádě: „postarej se o něj / o ni“ */
export const PRON_ACC: Record<PieceSymbol, string> = { p: 'něj', n: 'něj', b: 'něj', r: 'ni', q: 'ni', k: 'něj' };
export const MY_ACC: Record<PieceSymbol, string> = {
  p: 'tvého pěšce',
  n: 'tvého jezdce',
  b: 'tvého střelce',
  r: 'tvou věž',
  q: 'tvou dámu',
  k: 'tvého krále',
};
export const THEIR_ACC: Record<PieceSymbol, string> = {
  p: 'soupeřova pěšce',
  n: 'soupeřova jezdce',
  b: 'soupeřova střelce',
  r: 'soupeřovu věž',
  q: 'soupeřovu dámu',
  k: 'soupeřova krále',
};

const CZ_LETTER: Record<string, string> = { K: 'K', Q: 'D', R: 'V', B: 'S', N: 'J' };

/**
 * Figurky místo písmen (♞f3 místo Jf3), jak je píšou šachové knihy. Znak U+FE0E za figurkou drží textovou podobu –
 * bez něj by ji některé systémy nakreslily jako barevný obrázek jiné velikosti.
 */
export const FIGURINE: Record<string, string> = { K: '♚\uFE0E', Q: '♛\uFE0E', R: '♜\uFE0E', B: '♝\uFE0E', N: '♞\uFE0E' };
/** všechny figurky zápisu (pro rozpoznání tahu v textu) */
export const FIGURINE_CHARS = '♚♛♜♝♞';
let figurines = false;
/** Zápis tahů figurkami místo písmen – nastavuje se podle volby v Nastavení (lib/theme.ts). */
export function setFigurines(on: boolean): void {
  figurines = on;
}

/** Převede anglickou notaci (Nf3, Qxd8+) na českou (Jf3, Dxd8+), nebo na figurky (♞f3), když si je hráč zapnul. */
export function cz(san: string, figurine = figurines): string {
  return san.replace(/[KQRBN]/g, (m) => (figurine ? FIGURINE[m] : CZ_LETTER[m]));
}

export function parseUci(uci: string): { from: Square; to: Square; promotion?: PieceSymbol } {
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promotion: (uci[4] as PieceSymbol) || undefined,
  };
}

/** Bezpečně zahraje tah v kopii pozice a vrátí detaily, nebo null. */
export function tryMove(fen: string, uci: string): { chess: Chess; move: Move } | null {
  const chess = new Chess(fen);
  try {
    const move = chess.move(parseUci(uci));
    return { chess, move };
  } catch {
    return null;
  }
}

export function sanOf(fen: string, uci: string): string {
  const r = tryMove(fen, uci);
  return r ? cz(r.move.san) : uci;
}

/** Převede hlavní variantu na česky zapsané tahy. */
export function pvToSan(fen: string, pv: string[], max = 6): string[] {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const u of pv.slice(0, max)) {
    try {
      out.push(cz(chess.move(parseUci(u)).san));
    } catch {
      break;
    }
  }
  return out;
}

/** Šance na výhru (0–100 %) pro danou barvu – stejný vzorec jako Lichess. */
export function winPct(s: Score, color: Color): number {
  let w: number;
  if (s.mate !== undefined) w = s.mate > 0 ? 100 : s.mate < 0 ? 0 : 50;
  else {
    const cp = Math.max(-1000, Math.min(1000, s.cp ?? 0));
    w = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }
  return color === 'w' ? w : 100 - w;
}

/** Přesnost tahu podle propadu šance na výhru (vzorec Lichess). */
export function moveAccuracy(drop: number): number {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

export function formatScore(s: Score | undefined, pov: Color = 'w'): string {
  if (!s) return '';
  if (s.mate !== undefined) {
    const m = pov === 'w' ? s.mate : -s.mate;
    return m > 0 ? `M${m}` : `-M${-m}`;
  }
  const v = ((pov === 'w' ? 1 : -1) * (s.cp ?? 0)) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

export function opposite(c: Color): Color {
  return c === 'w' ? 'b' : 'w';
}

/** Všechna pole s figurami dané barvy. */
export function piecesOf(chess: Chess, color: Color): { sq: Square; type: PieceSymbol }[] {
  const out: { sq: Square; type: PieceSymbol }[] = [];
  for (const row of chess.board())
    for (const p of row) if (p && p.color === color) out.push({ sq: p.square, type: p.type });
  return out;
}

/**
 * Zjednodušený test „visí figura?“: napadá ji soupeř a buď ji nikdo nekryje,
 * nebo ji napadá levnější figura.
 */
export function hangingPieces(chess: Chess, color: Color): { sq: Square; type: PieceSymbol; attacker: Square }[] {
  const out: { sq: Square; type: PieceSymbol; attacker: Square }[] = [];
  const them = opposite(color);
  for (const { sq, type } of piecesOf(chess, color)) {
    if (type === 'k') continue;
    const attackers = chess.attackers(sq, them);
    if (!attackers.length) continue;
    const defenders = chess.attackers(sq, color);
    const cheapest = attackers
      .map((a) => ({ a, v: VALUE[chess.get(a)!.type] }))
      .sort((x, y) => x.v - y.v)[0];
    if (!defenders.length || cheapest.v < VALUE[type]) out.push({ sq, type, attacker: cheapest.a });
  }
  return out.sort((x, y) => VALUE[y.type] - VALUE[x.type]);
}

/** Které soupeřovy figury (v hodnotě ≥ 3 nebo král) napadá figura na poli sq? */
export function forkTargets(chess: Chess, sq: Square): { sq: Square; type: PieceSymbol }[] {
  const piece = chess.get(sq);
  if (!piece) return [];
  const them = opposite(piece.color);
  return piecesOf(chess, them).filter(
    (t) => (t.type === 'k' || VALUE[t.type] >= 3) && chess.attackers(t.sq, piece.color).includes(sq),
  );
}

/** Pozice s „prázdným tahem“ – jako by soupeř táhl ještě jednou. Pro otázku „co hrozí?“. */
export function nullMoveFen(fen: string): string | null {
  const chess = new Chess(fen);
  if (chess.inCheck()) return null;
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const f = parts.join(' ');
  try {
    const c = new Chess(f);
    // soupeř nesmí moci rovnou sebrat krále
    if (c.inCheck()) return null;
    return f;
  } catch {
    return null;
  }
}

export function sqName(sq: string): string {
  return sq;
}
