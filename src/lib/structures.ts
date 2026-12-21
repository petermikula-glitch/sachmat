// Pěšcové struktury: deterministické rozpoznání typické struktury podle rozestavení pěšců
// a přehled, ve kterých strukturách hráč hraje nejčastěji („Moje typické pozice“).
// Čistá logika bez úložiště – obrazovka je views/Structures.svelte, texty k plánům v content/structures.ts.

export type Side = 'w' | 'b';

/** Struktury, které umíme poznat (pořadí = přednost při rozpoznávání). */
export const STRUCTURE_IDS = [
  'iqp',
  'hanging',
  'carlsbad',
  'french',
  'kid',
  'maroczy',
  'sicilian-e5',
  'small-center',
  'stonewall',
  'e4e5',
  'open',
  'symmetric',
] as const;
export type StructureId = (typeof STRUCTURE_IDS)[number];

export interface StructureHit {
  id: StructureId;
  /**
   * Strana, které struktura „patří“ (má izolovaného pěšce, visící pěšce, provádí minoritní útok, má prostor
   * v řetězu…). U struktur bez vlastníka (otevřený střed, symetrie, klidný střed e4/e5) null.
   */
  owner: Side | null;
}

/** pěšci obou stran: soubor polí („d4“) */
export interface Pawns {
  w: Set<string>;
  b: Set<string>;
}

const FILES = 'abcdefgh';

/** Pěšci z FEN (stačí část s rozestavením). */
export function pawnsFromFen(fen: string): Pawns {
  const out: Pawns = { w: new Set(), b: new Set() };
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, i) => {
    const rank = 8 - i;
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else {
        if (ch === 'P') out.w.add(FILES[f] + rank);
        else if (ch === 'p') out.b.add(FILES[f] + rank);
        f++;
      }
    }
  });
  return out;
}

/** Řady (z pohledu strany: 2 = výchozí řada pěšců) pěšců dané strany na sloupci. */
function ranks(p: Pawns, side: Side, file: string): number[] {
  const out: number[] = [];
  for (const sq of p[side]) if (sq[0] === file) out.push(side === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
  return out.sort();
}

const none = (r: number[]) => r.length === 0;
/** právě jeden pěšec na sloupci a stojí na jedné z daných řad */
const at = (r: number[], ...allowed: number[]) => r.length === 1 && allowed.includes(r[0]);

/** Struktury s vlastníkem: X = vlastník, O = soupeř. */
const OWNED: { id: StructureId; test: (f: (side: Side, file: string) => number[], X: Side, O: Side) => boolean }[] = [
  {
    // izolovaný dámský pěšec: pěšec d bez vlastních pěšců na sloupcích c a e, soupeř na sloupci d nemá nikoho
    id: 'iqp',
    test: (f, X, O) => at(f(X, 'd'), 4, 5) && none(f(X, 'c')) && none(f(X, 'e')) && none(f(O, 'd')),
  },
  {
    // visící pěšci: c a d vedle sebe na čtvrté řadě, bez pěšců b a e; soupeř nemá pěšce c ani d
    id: 'hanging',
    test: (f, X, O) => at(f(X, 'c'), 4) && at(f(X, 'd'), 4) && none(f(X, 'b')) && none(f(X, 'e')) && none(f(O, 'c')) && none(f(O, 'd')),
  },
  {
    // karlovarská: X (minoritní útok) d4 + e2/e3 bez pěšce c, O d5 + c6/c7 bez pěšce e
    id: 'carlsbad',
    test: (f, X, O) => at(f(X, 'd'), 4) && at(f(X, 'e'), 2, 3) && none(f(X, 'c')) && at(f(O, 'd'), 4) && at(f(O, 'c'), 2, 3) && none(f(O, 'e')),
  },
  {
    // francouzský řetěz: X d4 + e5 proti O d5 + e6
    id: 'french',
    test: (f, X, O) => at(f(X, 'd'), 4) && at(f(X, 'e'), 5) && at(f(O, 'd'), 4) && at(f(O, 'e'), 3),
  },
  {
    // uzavřený střed královské indické / zavřené španělské: X d5 + e4 proti O d6 + e5
    id: 'kid',
    test: (f, X, O) => at(f(X, 'd'), 5) && at(f(X, 'e'), 4) && at(f(O, 'd'), 3) && at(f(O, 'e'), 4),
  },
  {
    // Maroczyho pevnost: X c4 + e4 bez pěšce d, O pěšec d na d6/d7 bez pěšce c a bez pěšce na e5
    id: 'maroczy',
    test: (f, X, O) => at(f(X, 'c'), 4) && at(f(X, 'e'), 4) && none(f(X, 'd')) && at(f(O, 'd'), 2, 3) && none(f(O, 'c')) && !f(O, 'e').includes(4),
  },
  {
    // sicilská s …e5: X d6 + e5 bez pěšce c, O e4 bez pěšce d (slabé pole d5)
    id: 'sicilian-e5',
    test: (f, X, O) => at(f(X, 'd'), 3) && at(f(X, 'e'), 4) && none(f(X, 'c')) && at(f(O, 'e'), 4) && none(f(O, 'd')),
  },
  {
    // malý střed (Scheveningen): X d6 + e6 bez pěšce c, O e4 bez pěšce d (a bez Maroczyho c4)
    id: 'small-center',
    test: (f, X, O) => at(f(X, 'd'), 3) && at(f(X, 'e'), 3) && none(f(X, 'c')) && at(f(O, 'e'), 4) && none(f(O, 'd')) && !f(O, 'c').includes(4),
  },
  {
    // Stonewall: pěšci d4, e3 a f4 (u černého d5, e6, f5)
    id: 'stonewall',
    test: (f, X) => at(f(X, 'd'), 4) && at(f(X, 'e'), 3) && at(f(X, 'f'), 4),
  },
];

/** Rozpozná strukturu podle pěšců; null = žádná z typických struktur. */
export function classifyPawns(p: Pawns): StructureHit | null {
  const f = (side: Side, file: string) => ranks(p, side, file);
  for (const s of OWNED) {
    for (const X of ['w', 'b'] as const) {
      if (s.test(f, X, X === 'w' ? 'b' : 'w')) return { id: s.id, owner: X };
    }
  }
  // klidný střed e4/e5: pěšci e proti sobě, pěšci d ještě doma nebo o krok vpřed (italská, španělská)
  if (at(f('w', 'e'), 4) && at(f('b', 'e'), 4) && at(f('w', 'd'), 2, 3) && at(f('b', 'd'), 2, 3)) return { id: 'e4e5', owner: null };
  // otevřený střed: na sloupcích d a e zbyl nejvýš jeden pěšec
  const center = ['d', 'e'].reduce((n, file) => n + f('w', file).length + f('b', file).length, 0);
  if (center <= 1) return { id: 'open', owner: null };
  // symetrie: pěšci obou stran jsou zrcadlově (bílý d4 ↔ černý d5 …), třeba po výměnné francouzské
  if (p.w.size === p.b.size && [...p.w].every((sq) => p.b.has(sq[0] + (9 - Number(sq[1]))))) return { id: 'symmetric', owner: null };
  return null;
}

export const classifyFen = (fen: string): StructureHit | null => classifyPawns(pawnsFromFen(fen));

// ---------- partie ----------

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Půltahy, po kterých se struktura posuzuje: po 12. až 16. tahu bílého (konec zahájení, začátek střední hry). */
export const SAMPLE_PLIES = [24, 26, 28, 30, 32];

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

/**
 * Rychlé přehrání tahů (UCI) bez kontroly pravidel – jen přesuny figur, rošáda, braní mimochodem a proměna.
 * Vrátí pěšce po zadaných půltazích (klíč = počet zahraných půltahů), nebo null u nečitelného tahu.
 */
export function pawnsAtPlies(moves: string[], plies: number[]): Map<number, Pawns> | null {
  const board = new Map<string, string>();
  const back = 'RNBQKBNR';
  for (let i = 0; i < 8; i++) {
    board.set(FILES[i] + '1', back[i]);
    board.set(FILES[i] + '2', 'P');
    board.set(FILES[i] + '7', 'p');
    board.set(FILES[i] + '8', back[i].toLowerCase());
  }
  const want = new Set(plies);
  const out = new Map<number, Pawns>();
  const snap = () => {
    const p: Pawns = { w: new Set(), b: new Set() };
    for (const [sq, pc] of board) if (pc === 'P') p.w.add(sq);
    else if (pc === 'p') p.b.add(sq);
    return p;
  };
  const last = Math.max(...plies);
  for (let i = 0; i < moves.length && i < last; i++) {
    const m = UCI.exec(moves[i]);
    if (!m) return null;
    const [, from, to, promo] = m;
    const pc = board.get(from);
    if (!pc) return null;
    const white = pc === pc.toUpperCase();
    // rošáda: král o dvě pole → věž přeskočí
    if ((pc === 'K' || pc === 'k') && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])) === 2) {
      const r = from[1];
      const [rf, rt] = to[0] === 'g' ? ['h', 'f'] : ['a', 'd'];
      const rook = board.get(rf + r);
      if (rook) {
        board.delete(rf + r);
        board.set(rt + r, rook);
      }
    }
    // braní mimochodem: pěšec jde šikmo na prázdné pole
    if ((pc === 'P' || pc === 'p') && from[0] !== to[0] && !board.has(to)) board.delete(to[0] + from[1]);
    board.delete(from);
    board.set(to, promo ? (white ? promo.toUpperCase() : promo) : pc);
    if (want.has(i + 1)) out.set(i + 1, snap());
  }
  return out;
}

/**
 * Struktura partie: posoudí se po 12., 13., … 16. tahu bílého a vyhraje ta, která se objevila nejčastěji
 * (při shodě dřívější v pořadí STRUCTURE_IDS). Vlastník je ten, který u vítězné struktury převažoval.
 * Partie z jiné než výchozí pozice nebo kratší než 12 tahů → null.
 */
export function classifyGame(startFen: string, moves: string[]): StructureHit | null {
  if (startFen.split(' ')[0] !== START_FEN.split(' ')[0] || moves.length < SAMPLE_PLIES[0]) return null;
  const at = pawnsAtPlies(moves, SAMPLE_PLIES);
  if (!at) return null;
  const votes = new Map<StructureId, { n: number; w: number; b: number }>();
  for (const pl of SAMPLE_PLIES) {
    const p = at.get(pl);
    if (!p) continue;
    const hit = classifyPawns(p);
    if (!hit) continue;
    const v = votes.get(hit.id) ?? { n: 0, w: 0, b: 0 };
    v.n++;
    if (hit.owner) v[hit.owner]++;
    votes.set(hit.id, v);
  }
  let best: StructureId | null = null;
  for (const id of STRUCTURE_IDS) {
    const v = votes.get(id);
    if (v && (!best || v.n > votes.get(best)!.n)) best = id;
  }
  if (!best) return null;
  const v = votes.get(best)!;
  return { id: best, owner: v.w + v.b === 0 ? null : v.w >= v.b ? 'w' : 'b' };
}

// ---------- přehled pro hráče ----------

export interface StructGame {
  id: string;
  startFen: string;
  moves: string[];
  myColor: Side;
  outcome: 'win' | 'loss' | 'draw';
  at?: number;
  playedAt?: number;
}

export interface StructureRow {
  id: StructureId;
  games: number;
  win: number;
  draw: number;
  loss: number;
  /** v kolika partiích struktura „patřila“ hráči (např. měl izolovaného pěšce on) */
  mine: number;
  /** v kolika soupeři */
  theirs: number;
  /** id partií od nejnovější */
  ids: string[];
}

export interface StructureSummary {
  /** partie v archivu */
  total: number;
  /** partie, které se daly posoudit (výchozí pozice, aspoň 12 tahů) */
  usable: number;
  /** partie s rozpoznanou strukturou */
  classified: number;
  /** struktury od nejčastější */
  rows: StructureRow[];
}

/** Kolik posouditelných partií je potřeba, aby přehled měl smysl. */
export const MIN_GAMES = 5;

/** mezipaměť rozpoznání jedné partie (id + počet tahů → výsledek); partie se nemění, jen přibývají */
const memo = new Map<string, StructureHit | null | 'skip'>();

function hitOf(g: StructGame): StructureHit | null | 'skip' {
  const key = `${g.id}:${g.moves.length}`;
  let v = memo.get(key);
  if (v === undefined) {
    const usable = g.startFen.split(' ')[0] === START_FEN.split(' ')[0] && g.moves.length >= SAMPLE_PLIES[0];
    v = usable ? classifyGame(g.startFen, g.moves) : 'skip';
    memo.set(key, v);
  }
  return v;
}

/** Přehled struktur ve hráčových partiích. Partie se posuzují jen jednou (mezipaměť podle id). */
export function summarize(games: StructGame[]): StructureSummary {
  const rows = new Map<StructureId, StructureRow>();
  let usable = 0;
  let classified = 0;
  const sorted = [...games].sort((a, b) => (b.playedAt ?? b.at ?? 0) - (a.playedAt ?? a.at ?? 0));
  for (const g of sorted) {
    const hit = hitOf(g);
    if (hit === 'skip') continue;
    usable++;
    if (!hit) continue;
    classified++;
    const r = rows.get(hit.id) ?? { id: hit.id, games: 0, win: 0, draw: 0, loss: 0, mine: 0, theirs: 0, ids: [] };
    r.games++;
    r[g.outcome]++;
    if (hit.owner === g.myColor) r.mine++;
    else if (hit.owner) r.theirs++;
    r.ids.push(g.id);
    rows.set(hit.id, r);
  }
  const order = (id: StructureId) => STRUCTURE_IDS.indexOf(id);
  return {
    total: games.length,
    usable,
    classified,
    rows: [...rows.values()].sort((a, b) => b.games - a.games || order(a.id) - order(b.id)),
  };
}

let last: { sig: string; value: StructureSummary } | null = null;

/**
 * Totéž s mezipamětí podle „verze“ archivu (počet partií a jejich id): opakované otevření obrazovky
 * nebo profilu nic nepočítá znovu.
 */
export function summarizeCached(games: StructGame[]): StructureSummary {
  const sig = `${games.length}|${games.map((g) => `${g.id}:${g.moves.length}:${g.outcome}:${g.myColor}`).join(',')}`;
  if (last?.sig !== sig) last = { sig, value: summarize(games) };
  return last.value;
}

/** Výsledky jako „+3 =1 −2“. */
export const scoreText = (r: Pick<StructureRow, 'win' | 'draw' | 'loss'>) => `+${r.win} =${r.draw} −${r.loss}`;
