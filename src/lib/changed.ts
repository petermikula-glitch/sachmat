// Cvičení „Co se změnilo?“ – čistá logika bez Svelte.
// Po soupeřově tahu zjistí, které tvoje figury jsou nově napadené
// a které své figury soupeř tímto tahem přestal krýt.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { Puzzle } from '../content/puzzles';

export interface Changed {
  /** soupeřův tah v anglické notaci (pro zobrazení převeď přes cz()) */
  san: string;
  fenAfter: string;
  /** barva hráče = strana, která je po tahu na řadě */
  me: Color;
  /** pole tvých figur (i krále), které jsou napadené teď a před tahem nebyly */
  newlyAttacked: string[];
  /** pro každé nově napadené pole: odkud na něj soupeř útočí */
  attackers: Record<string, string[]>;
  /** soupeřovy figury, které táhnoucí figura kryla, teď mají krytí méně a ty na ně útočíš */
  unguarded: string[];
  check: boolean;
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function pieces(chess: Chess, color: Color): { sq: Square; type: PieceSymbol }[] {
  const out: { sq: Square; type: PieceSymbol }[] = [];
  for (const row of chess.board()) for (const p of row) if (p && p.color === color) out.push({ sq: p.square, type: p.type });
  // nejcennější figury první, pak podle názvu pole – stabilní pořadí pro testy i texty
  return out.sort((a, b) => VALUE[b.type] - VALUE[a.type] || a.sq.localeCompare(b.sq));
}

/**
 * Co změnil tah `uci` zahraný v pozici `fen`? Hráč je strana, která je na tahu až po něm.
 * Útoky se počítají geometricky (i od svázaných figur) – stejně jako chess.attackers().
 * Vrací null, když pozice nebo tah nejsou platné.
 */
export function whatChanged(fen: string, uci: string): Changed | null {
  let before: Chess;
  let after: Chess;
  let san: string;
  const from = uci.slice(0, 2) as Square;
  try {
    before = new Chess(fen);
    after = new Chess(fen);
    san = after.move({ from, to: uci.slice(2, 4), promotion: uci[4] || undefined }).san;
  } catch {
    return null;
  }
  const them = before.turn();
  const me: Color = them === 'w' ? 'b' : 'w';

  const newlyAttacked: string[] = [];
  const attackers: Record<string, string[]> = {};
  for (const { sq } of pieces(after, me)) {
    const now = after.attackers(sq, them);
    if (now.length && !before.isAttacked(sq, them)) {
      newlyAttacked.push(sq);
      attackers[sq] = now;
    }
  }

  const unguarded: string[] = [];
  for (const { sq, type } of pieces(after, them)) {
    if (type === 'k') continue;
    const was = before.get(sq);
    // figura musela stát na stejném poli už před tahem (ne táhnoucí figura, ne věž po rošádě)
    if (!was || was.color !== them || was.type !== type) continue;
    const guardsBefore = before.attackers(sq, them);
    if (!guardsBefore.includes(from)) continue;
    if (after.attackers(sq, them).length >= guardsBefore.length) continue;
    if (after.isAttacked(sq, me)) unguarded.push(sq);
  }

  return { san, fenAfter: after.fen(), me, newlyAttacked, attackers, unguarded, check: after.inCheck() };
}

export interface ChangedRound {
  /** id úlohy, ze které kolo vzniklo */
  id: string;
  rating: number;
  /** pozice před soupeřovým tahem */
  fen: string;
  /** soupeřův tah (UCI) */
  uci: string;
  /** klidné kolo: správná odpověď na první otázku je „nic nového“ */
  quiet: boolean;
  change: Changed;
}

/**
 * Přibyl tahem nový útočník na figuru, která už napadená byla (např. pěšec napadl dámu, na kterou
 * už mířila jiná figura)? Taková kola nezařazujeme: figura není „nově napadená“, ale hráč by ji
 * právem označil a odpověď by vypadala nespravedlivě.
 */
export function addsAttacker(fen: string, uci: string): boolean {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  let before: Chess;
  let after: Chess;
  try {
    before = new Chess(fen);
    after = new Chess(fen);
    after.move({ from, to, promotion: uci[4] || undefined });
  } catch {
    return false;
  }
  const them = before.turn();
  for (const { sq } of pieces(after, them === 'w' ? 'b' : 'w')) {
    const was = before.attackers(sq, them) as string[];
    if (!was.length) continue;
    // táhnoucí figura, která útočila už z původního pole, není nový útočník
    if (after.attackers(sq, them).some((a) => !was.includes(a) && !(a === to && was.includes(from)))) return true;
  }
  return false;
}

type PuzzleLike = Pick<Puzzle, 'id' | 'fen' | 'pre' | 'moves' | 'rating'>;

/** Kolo s hrozbou: pozice po `pre` a první tah řešení jako soupeřův tah (1–3 nově napadené figury). */
function threatRound(p: PuzzleLike): ChangedRound | null {
  if (!p.moves.length) return null;
  let fen = p.fen;
  if (p.pre) {
    const pre = whatChanged(p.fen, p.pre);
    if (!pre) return null;
    fen = pre.fenAfter;
  }
  const change = whatChanged(fen, p.moves[0]);
  if (!change || change.newlyAttacked.length < 1 || change.newlyAttacked.length > 3) return null;
  // mat není co hledat – partie skončila
  if (new Chess(change.fenAfter).isCheckmate()) return null;
  if (addsAttacker(fen, p.moves[0])) return null;
  return { id: p.id, rating: p.rating, fen, uci: p.moves[0], quiet: false, change };
}

/** Klidné kolo: samotný tah `pre` z výchozí pozice, pokud nově nenapadá nic. */
function quietRound(p: PuzzleLike): ChangedRound | null {
  if (!p.pre) return null;
  const change = whatChanged(p.fen, p.pre);
  if (!change || change.newlyAttacked.length) return null;
  // klidný tah: žádné braní a žádný nový útočník ani na figuru, která už napadená byla
  if (change.san.includes('x') || addsAttacker(p.fen, p.pre)) return null;
  return { id: p.id, rating: p.rating, fen: p.fen, uci: p.pre, quiet: true, change };
}

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const onlyCheck = (r: ChangedRound) => r.change.check && r.change.newlyAttacked.length === 1;
const hasUnguarded = (r: ChangedRound) => r.change.unguarded.length > 0;

/** Z kandidátů vezme `count` kol; kola s odpovědí na druhou otázku jdou první (nejvýš `wantUnguarded`). */
function choose(list: ChangedRound[], count: number, wantUnguarded: number, maxCheckOnly: number): ChangedRound[] {
  const first = list.filter(hasUnguarded).slice(0, wantUnguarded);
  const sorted = [...first, ...list.filter((r) => !first.includes(r))];
  const out: ChangedRound[] = [];
  let checks = 0;
  for (const r of sorted) {
    if (out.length >= count) break;
    if (onlyCheck(r) && checks++ >= maxCheckOnly) continue;
    out.push(r);
  }
  // kdyby kvůli limitu na šachy nebylo dost kol, doplníme i zbylými
  for (const r of sorted) {
    if (out.length >= count) break;
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

/**
 * Vybere `n` kol: přednostně z úloh do ±300 bodů od `rating` (když jich není dost, bere postupně
 * vzdálenější). Zhruba každé páté kolo je klidné („nic nového“), nejvýš polovina kol s hrozbou je
 * „jen šach“ a asi ve třetině kol soupeř zároveň něco přestal krýt, aby druhá otázka nebyla pořád „nic“.
 * Každá úloha se použije nejvýš jednou. Když vhodných úloh není dost, vrátí kol méně.
 */
export function pickRounds(puzzles: PuzzleLike[], rating: number, n: number, rnd: () => number = Math.random): ChangedRound[] {
  const fifth = n / 5;
  const quietN = Math.min(n, Math.floor(fifth) + (rnd() < fifth - Math.floor(fifth) ? 1 : 0));
  const threatN = n - quietN;
  // náhodné pořadí, blízké ratingy první (pásma po 300 bodech)
  const band = (p: PuzzleLike) => Math.max(0, Math.ceil(Math.abs(p.rating - rating) / 300) - 1);
  const order = shuffle(puzzles, rnd).sort((a, b) => band(a) - band(b));
  // kandidátů nasbíráme pětkrát víc, než je potřeba, ať je z čeho vybírat
  const OVER = 5;
  const threats: ChangedRound[] = [];
  const quiets: ChangedRound[] = [];
  for (const p of order) {
    if (threats.length >= threatN * OVER && quiets.length >= quietN * OVER) break;
    if (threats.length < threatN * OVER) {
      const r = threatRound(p);
      if (r) {
        threats.push(r);
        continue;
      }
    }
    if (quiets.length < quietN * OVER) {
      const r = quietRound(p);
      if (r) quiets.push(r);
    }
  }
  return shuffle(
    [
      ...choose(threats, threatN, Math.round(threatN / 3), Math.ceil(threatN / 2)),
      ...choose(quiets, quietN, Math.round(quietN / 2), 0),
    ],
    rnd,
  );
}
