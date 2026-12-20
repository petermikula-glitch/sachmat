// Vysvětlení úloh z databáze Lichess slovy – bez AI, jen z pozice a řešení.
// Řešení se přehraje v chess.js a u každého motivu se na šachovnici ověří konkrétní fakt
// (kdo koho napadá, co kryje, proč král nemá kam). Témata z databáze slouží jen jako nápověda,
// co hledat. Když se nic spolehlivého nenajde, vrátí se obecná rada k tématu – raději méně,
// ale vždy pravdivě.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { ACC, FEMININE, NAME, VALUE, cz, opposite, parseUci } from './chessutil';
import { THEME, mainTheme } from '../content/themes';

export type FactKind =
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered'
  | 'discoveredCheck'
  | 'doubleCheck'
  | 'hanging'
  | 'backRank'
  | 'smothered'
  | 'mate'
  | 'deflection'
  | 'attraction'
  | 'capturingDefender'
  | 'trapped'
  | 'promotion'
  | 'intermezzo'
  | 'quiet'
  | 'material';

export interface ExplainFact {
  kind: FactKind;
  text: string;
  /** pole, o která ve větě jde (pro testy a zvýraznění) */
  squares: Square[];
}

export interface PuzzleExplanation {
  /** 1–3 krátké věty */
  sentences: string[];
  /** ověřené fakty, ze kterých věty vznikly (prázdné = jen obecná rada k tématu) */
  facts: ExplainFact[];
  /** aspoň jeden konkrétní fakt z pozice (ne jen obecná rada) */
  concrete: boolean;
}

export interface ExplainInput {
  fen: string;
  /** tah soupeře před úlohou (formát Lichess) */
  pre?: string;
  moves: string[];
  tags: string[];
}

// ---------- čeština ----------

/** 2. pád */
const GEN: Record<PieceSymbol, string> = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věže', q: 'dámy', k: 'krále' };
/** „k + 3. pád“ */
const TO_DAT: Record<PieceSymbol, string> = { p: 'k pěšci', n: 'k jezdci', b: 'ke střelci', r: 'k věži', q: 'k dámě', k: 'ke králi' };
/** 3. pád */
const DAT: Record<PieceSymbol, string> = { p: 'pěšci', n: 'jezdci', b: 'střelci', r: 'věži', q: 'dámě', k: 'králi' };
/** proměna „v dámu“, „ve věž“ */
const PROMO: Record<PieceSymbol, string> = { p: '', n: 'v jezdce', b: 've střelce', r: 've věž', q: 'v dámu', k: '' };
/** 4. pád množného čísla po číslovce 2–4 */
const PL: Record<PieceSymbol, string> = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věže', q: 'dámy', k: 'krále' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nom = (t: PieceSymbol, sq: Square) => `${NAME[t]} na ${sq}`;
const acc = (t: PieceSymbol, sq: Square) => `${ACC[t]} na ${sq}`;
/** příčestí: „hlídal“ / „hlídala“ */
const past = (t: PieceSymbol, verb: string) => verb + (FEMININE[t] ? 'a' : '');

function list(items: string[], last = 'a'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;
}

/** „dámu a dva pěšce“ */
function material(types: PieceSymbol[]): string {
  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const parts: string[] = [];
  for (const t of order) {
    const n = types.filter((x) => x === t).length;
    if (!n) continue;
    if (n === 1) parts.push(ACC[t]);
    else if (n <= 4) parts.push(`${FEMININE[t] ? (n === 2 ? 'dvě' : n === 3 ? 'tři' : 'čtyři') : n === 2 ? 'dva' : n === 3 ? 'tři' : 'čtyři'} ${PL[t]}`);
    else parts.push(`${n} ${t === 'p' ? 'pěšců' : GEN[t]}`);
  }
  return list(parts);
}

// ---------- geometrie ----------

const FILES = 'abcdefgh';
const fileOf = (s: Square) => FILES.indexOf(s[0]);
const rankOf = (s: Square) => Number(s[1]) - 1;
const sqAt = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 0 && r < 8 ? ((FILES[f] + (r + 1)) as Square) : null);

const ROOK_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const BISHOP_DIRS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
function dirsOf(t: PieceSymbol): number[][] {
  if (t === 'r') return ROOK_DIRS;
  if (t === 'b') return BISHOP_DIRS;
  if (t === 'q') return [...ROOK_DIRS, ...BISHOP_DIRS];
  return [];
}

/** Pole mezi a a b (bez nich), když leží na jedné linii; jinak null. */
function between(a: Square, b: Square): Square[] | null {
  const df = fileOf(b) - fileOf(a);
  const dr = rankOf(b) - rankOf(a);
  if (!df && !dr) return null;
  if (df && dr && Math.abs(df) !== Math.abs(dr)) return null;
  const sf = Math.sign(df);
  const sr = Math.sign(dr);
  const out: Square[] = [];
  let f = fileOf(a) + sf;
  let r = rankOf(a) + sr;
  while (f !== fileOf(b) || r !== rankOf(b)) {
    out.push(sqAt(f, r)!);
    f += sf;
    r += sr;
  }
  return out;
}

function neighbors(s: Square): Square[] {
  const out: Square[] = [];
  for (let df = -1; df <= 1; df++)
    for (let dr = -1; dr <= 1; dr++) {
      if (!df && !dr) continue;
      const n = sqAt(fileOf(s) + df, rankOf(s) + dr);
      if (n) out.push(n);
    }
  return out;
}

/** Figury na linii od pole sq ve směru d (první dvě obsazená pole). */
function lineFrom(chess: Chess, sq: Square, d: number[]): { sq: Square; type: PieceSymbol; color: Color }[] {
  const out: { sq: Square; type: PieceSymbol; color: Color }[] = [];
  let f = fileOf(sq) + d[0];
  let r = rankOf(sq) + d[1];
  while (out.length < 2) {
    const s = sqAt(f, r);
    if (!s) break;
    const p = chess.get(s);
    if (p) out.push({ sq: s, type: p.type, color: p.color });
    f += d[0];
    r += d[1];
  }
  return out;
}

// ---------- přehrání řešení ----------

interface Ply {
  /** pozice před tahem */
  before: Chess;
  /** pozice po tahu */
  after: Chess;
  move: Move;
  san: string;
  bySolver: boolean;
  /** identita táhnoucí figury */
  id: number;
  /** identita sebrané figury */
  capturedId?: number;
  /** kde figura stála, když byla sebrána (u braní mimochodem jinde než move.to) */
  capturedSq?: Square;
}

interface Replay {
  solver: Color;
  start: Chess;
  plies: Ply[];
  /** tah soupeře před úlohou */
  pre: Ply | null;
  maps: Map<Square, number>[];
}

function replay(p: ExplainInput): Replay | null {
  const chess = new Chess(p.fen);
  const ids = new Map<Square, number>();
  let next = 1;
  for (const row of chess.board()) for (const x of row) if (x) ids.set(x.square, next++);

  const play = (uci: string, bySolver: boolean): Ply | null => {
    const before = new Chess(chess.fen());
    let move: Move;
    try {
      move = chess.move(parseUci(uci));
    } catch {
      return null;
    }
    const id = ids.get(move.from) ?? next++;
    ids.delete(move.from);
    let capturedId: number | undefined;
    let capturedSq: Square | undefined;
    if (move.captured) {
      capturedSq = move.flags.includes('e') ? ((move.to[0] + move.from[1]) as Square) : move.to;
      capturedId = ids.get(capturedSq);
      ids.delete(capturedSq);
    }
    ids.set(move.to, id);
    if (move.flags.includes('k') || move.flags.includes('q')) {
      const r = move.color === 'w' ? '1' : '8';
      const [rf, rt] = move.flags.includes('k') ? ['h', 'f'] : ['a', 'd'];
      const rid = ids.get((rf + r) as Square);
      ids.delete((rf + r) as Square);
      if (rid) ids.set((rt + r) as Square, rid);
    }
    return { before, after: new Chess(chess.fen()), move, san: cz(move.san), bySolver, id, capturedId, capturedSq };
  };

  let pre: Ply | null = null;
  if (p.pre) {
    pre = play(p.pre, false);
    if (!pre) return null;
  }
  const solver = chess.turn();
  const start = new Chess(chess.fen());
  const plies: Ply[] = [];
  const maps = [new Map(ids)];
  for (let i = 0; i < p.moves.length; i++) {
    const ply = play(p.moves[i], i % 2 === 0);
    if (!ply) return null;
    plies.push(ply);
    maps.push(new Map(ids));
  }
  return plies.length ? { solver, start, plies, pre, maps } : null;
}

/** Index pozdějšího tahu řešitele, který sebere figuru s danou identitou. */
function capturedLater(rp: Replay, from: number, id: number, within = 99): number {
  let seen = 0;
  for (let j = from; j < rp.plies.length; j++) {
    const q = rp.plies[j];
    if (!q.bySolver) continue;
    if (++seen > within) break;
    if (q.capturedId === id) return j;
  }
  return -1;
}

/** Mapy pole → identita figury: [0] = výchozí pozice řešení, [i+1] = po tahu i. */
const idMaps = (rp: Replay) => rp.maps;

/** Statická výměna na poli sq: kolik získá strana na tahu, když tam začne brát (vždy ≥ 0). */
function see(chess: Chess, sq: Square, depth = 0): number {
  const target = chess.get(sq);
  if (!target || depth > 10) return 0;
  const caps = chess.moves({ verbose: true }).filter((m) => m.to === sq && m.captured && (!m.promotion || m.promotion === 'q'));
  if (!caps.length) return 0;
  caps.sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  const c = new Chess(chess.fen());
  c.move(caps[0]);
  return Math.max(0, VALUE[target.type] - see(c, sq, depth + 1));
}

const lossCache = new WeakMap<Replay, number>();
/** Kolik může soupeř po konci řešení hned získat nejlepším braním (0 u matu). */
function finalLoss(rp: Replay): number {
  const hit = lossCache.get(rp);
  if (hit !== undefined) return hit;
  const last = rp.plies[rp.plies.length - 1];
  let loss = 0;
  if (!last.after.isGameOver() && last.after.turn() !== rp.solver) {
    const targets = new Set(last.after.moves({ verbose: true }).filter((m) => m.captured).map((m) => m.to));
    for (const sq of targets) loss = Math.max(loss, see(last.after, sq));
  }
  lossCache.set(rp, loss);
  return loss;
}

/** Materiální zisk řešitele od tahu i do konce řešení (po případném braní soupeře na konci). */
function netFrom(rp: Replay, i: number): number {
  let net = 0;
  for (let j = i; j < rp.plies.length; j++) {
    const ply = rp.plies[j];
    const sign = ply.bySolver ? 1 : -1;
    if (ply.move.captured) net += sign * VALUE[ply.move.captured];
    if (ply.move.promotion) net += sign * (VALUE[ply.move.promotion] - 1);
  }
  return net - finalLoss(rp);
}

// ---------- jednotlivé motivy ----------

/** Co následuje: „a Dg7 je mat“, „a Vxe8 bere věž“, „a přijde Jf7+“. */
function follow(ply: Ply): string {
  if (ply.after.isCheckmate()) return `${ply.san} je mat`;
  if (ply.move.captured) return `${ply.san} bere ${ACC[ply.move.captured]}`;
  return `přijde ${ply.san}`;
}

function forkFact(rp: Replay, i: number, tagged: boolean): ExplainFact | null {
  // v matové kombinaci je „vidlička“ většinou jen vedlejší efekt oběti – jen když ji hlásí i témata
  if (!tagged && rp.plies[rp.plies.length - 1].after.isCheckmate()) return null;
  const ply = rp.plies[i];
  const { after, move } = ply;
  const me = rp.solver;
  const them = opposite(me);
  const type = move.promotion ?? move.piece;
  if (type === 'k') return null;
  const targets: { sq: Square; type: PieceSymbol }[] = [];
  for (const row of after.board())
    for (const x of row) {
      if (!x || x.color !== them) continue;
      if (!after.attackers(x.square, me).includes(move.to)) continue;
      if (x.type === 'k') targets.push({ sq: x.square, type: 'k' });
      else if (x.type !== 'p' && (VALUE[x.type] > VALUE[type] || !after.attackers(x.square, them).length))
        targets.push({ sq: x.square, type: x.type });
    }
  if (targets.length < 2) return null;
  // soupeř vidličkující figuru hned v klidu sebere – jde o jiný motiv (odtažení, odkrytí), ne o vidličku;
  // se šachem je braní vynucené a druhý cíl pak padne (mezitah-vidlička), to vidlička je
  if (
    !tagged &&
    !targets.some((t) => t.type === 'k') &&
    rp.plies[i + 1]?.move.captured &&
    rp.plies[i + 1].move.to === move.to
  )
    return null;
  targets.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  // vidlička se musí vyplatit: některý z cílů později padne
  const maps = idMaps(rp);
  let won: { j: number; t: { sq: Square; type: PieceSymbol } } | null = null;
  for (const t of targets) {
    if (t.type === 'k') continue;
    const id = maps[i + 1].get(t.sq);
    if (id === undefined) continue;
    const j = capturedLater(rp, i + 1, id, 2);
    if (j < 0) continue;
    if (!won || j < won.j) won = { j, t };
  }
  if (!won || netFrom(rp, i) <= 0) return null;
  const check = targets.some((t) => t.type === 'k');
  let text = `Vidlička: ${nom(type, move.to)} napadá ${list(
    targets.map((t) => acc(t.type, t.sq)),
    'i',
  )}.`;
  const take = rp.plies[won.j];
  const onlyKing = check && after.moves({ verbose: true }).every((m) => m.piece === 'k');
  if (onlyKing) text += ` Král musí uhnout a ${take.san} bere ${ACC[won.t.type]}.`;
  else if (check) text += ` Soupeř musí řešit šach a ${take.san} bere ${ACC[won.t.type]}.`;
  else text += ` Obojí najednou soupeř neuhájí – ${take.san} bere ${ACC[won.t.type]}.`;
  return { kind: 'fork', text, squares: [move.to, ...targets.map((t) => t.sq)] };
}

function hangingFact(rp: Replay, tagged: boolean): ExplainFact | null {
  const ply = rp.plies[0];
  const { before, after, move } = ply;
  if (!move.captured || !ply.capturedSq || (move.captured === 'p' && !tagged)) return null;
  // soupeř právě bral na tomhle poli – braní zpět není „visící figura“
  if (rp.pre?.move.captured && rp.pre.move.to === ply.capturedSq) return null;
  const them = opposite(rp.solver);
  if (before.attackers(ply.capturedSq, them).length) return null;
  if (after.attackers(move.to, them).length) return null;
  const t = move.captured;
  const text = `Visící figura: ${nom(t, ply.capturedSq)} ${past(t, 'nebyl')} ${FEMININE[t] ? 'krytá' : 'krytý'}, takže ${ply.san} ${FEMININE[t] ? 'ji' : 'ho'} bere zadarmo.`;
  return { kind: 'hanging', text, squares: [ply.capturedSq] };
}

interface PinInfo {
  pinner: Square;
  pinnerType: PieceSymbol;
  pinned: Square;
  pinnedType: PieceSymbol;
  behind: Square;
  behindType: PieceSymbol;
}

/** Vazby, které drží figura na poli sq (soupeřova figura před cennější figurou nebo králem). */
function pinsFrom(chess: Chess, sq: Square): PinInfo[] {
  const p = chess.get(sq);
  if (!p) return [];
  const out: PinInfo[] = [];
  for (const d of dirsOf(p.type)) {
    const [a, b] = lineFrom(chess, sq, d);
    if (!a || !b || a.color === p.color || b.color === p.color || a.type === 'k') continue;
    if (b.type === 'k' || VALUE[b.type] > VALUE[a.type])
      out.push({ pinner: sq, pinnerType: p.type, pinned: a.sq, pinnedType: a.type, behind: b.sq, behindType: b.type });
  }
  return out;
}

function pinText(chess: Chess, pin: PinInfo): string {
  let text = `Vazba: ${nom(pin.pinnerType, pin.pinner)} váže ${acc(pin.pinnedType, pin.pinned)} ${TO_DAT[pin.behindType]} na ${pin.behind}`;
  if (pin.behindType === 'k') {
    const moves = chess.turn() === chess.get(pin.pinned)?.color ? chess.moves({ square: pin.pinned }) : null;
    if (moves && !moves.length) text += ` – ${NAME[pin.pinnedType]} se nemůže hnout`;
  } else text += ` – když ${NAME[pin.pinnedType]} uhne, odkryje ${ACC[pin.behindType]}`;
  return text + '.';
}

function pinFact(rp: Replay, i: number, tagged: boolean): ExplainFact | null {
  const ply = rp.plies[i];
  const maps = idMaps(rp);
  // a) tah vytvoří novou vazbu
  for (const pin of pinsFrom(ply.after, ply.move.to)) {
    const id = maps[i + 1].get(pin.pinned);
    const idB = maps[i + 1].get(pin.behind);
    const pays = (id !== undefined && capturedLater(rp, i + 1, id) >= 0) || (idB !== undefined && capturedLater(rp, i + 1, idB) >= 0);
    if (tagged || pays) return { kind: 'pin', text: pinText(ply.after, pin), squares: [pin.pinner, pin.pinned, pin.behind] };
  }
  // b) tah napadne figuru, která už je svázaná (levnější figurou, nebo je nekrytá)
  const me = rp.solver;
  const them = opposite(me);
  const type = ply.move.promotion ?? ply.move.piece;
  for (const row of ply.after.board())
    for (const x of row) {
      if (!x || x.color !== me || !dirsOf(x.type).length || x.square === ply.move.to) continue;
      for (const pin of pinsFrom(ply.after, x.square)) {
        if (!ply.after.attackers(pin.pinned, me).includes(ply.move.to)) continue;
        if (VALUE[type] >= VALUE[pin.pinnedType] && ply.after.attackers(pin.pinned, them).length) continue;
        const id = maps[i + 1].get(pin.pinned);
        if (!tagged && (id === undefined || capturedLater(rp, i + 1, id) < 0)) continue;
        const pre = pinText(ply.after, pin).replace(/\.$/, '');
        return {
          kind: 'pin',
          text: `${pre}. ${ply.san} ${FEMININE[pin.pinnedType] ? 'ji' : 'ho'} napadá ještě jednou.`.replace('ještě jednou', 'znovu'),
          squares: [pin.pinner, pin.pinned, pin.behind],
        };
      }
    }
  return null;
}

function skewerFact(rp: Replay, i: number): ExplainFact | null {
  const ply = rp.plies[i];
  const reply = rp.plies[i + 1];
  const take = rp.plies[i + 2];
  if (!reply || !take) return null;
  const type = ply.move.promotion ?? ply.move.piece;
  for (const d of dirsOf(type)) {
    const [a, b] = lineFrom(ply.after, ply.move.to, d);
    if (!a || !b || a.color === rp.solver || b.color === rp.solver) continue;
    if (a.type !== 'k' && VALUE[a.type] < VALUE[b.type]) continue;
    if (b.type === 'p') continue;
    if (reply.move.from !== a.sq) continue;
    if (take.capturedSq !== b.sq) continue;
    const by = take.move.from === ply.move.to ? `${NAME[type]} vezme ${ACC[b.type]} (${take.san})` : `${take.san} bere ${ACC[b.type]}`;
    const text = `Obrácená vazba: ${nom(type, ply.move.to)} napadá ${acc(a.type, a.sq)} a za ${FEMININE[a.type] ? 'ní' : 'ním'} stojí ${nom(b.type, b.sq)}. ${cap(NAME[a.type])} uhne a ${by}.`;
    return { kind: 'skewer', text, squares: [ply.move.to, a.sq, b.sq] };
  }
  return null;
}

/** Odtažený útok / šach a dvojšach. */
function discoveredFact(rp: Replay, i: number): ExplainFact | null {
  const ply = rp.plies[i];
  const { before, after, move } = ply;
  const me = rp.solver;
  const them = opposite(me);
  const king = after.findPiece({ type: 'k', color: them })[0];
  const checkers = king ? after.attackers(king, me) : [];
  const movedType = move.promotion ?? move.piece;
  // linie, kterou tah otevřel
  const opened: { s: Square; st: PieceSymbol; t: Square; tt: PieceSymbol }[] = [];
  for (const row of after.board())
    for (const x of row) {
      if (!x || x.color !== me || x.square === move.to || !dirsOf(x.type).length) continue;
      for (const row2 of after.board())
        for (const y of row2) {
          if (!y || y.color !== them) continue;
          if (y.type !== 'k' && VALUE[y.type] < 3) continue;
          const btw = between(x.square, y.square);
          if (!btw || !btw.includes(move.from)) continue;
          if (!after.attackers(y.square, me).includes(x.square)) continue;
          if (before.attackers(y.square, me).includes(x.square)) continue;
          opened.push({ s: x.square, st: x.type, t: y.square, tt: y.type });
        }
    }
  if (!opened.length) return null;
  const disc = opened.find((o) => o.tt === 'k');
  if (disc && checkers.length >= 2) {
    const other = checkers.find((c) => c !== disc.s)!;
    const otherType = after.get(other)!.type;
    const end = after.isCheckmate()
      ? 'Král nemá kam uhnout – mat.'
      : 'Šach se nedá zakrýt ani sebrat obě figury najednou, král musí uhnout.';
    return {
      kind: 'doubleCheck',
      text: `Dvojšach: šach dává ${nom(otherType, other)} i ${nom(disc.st, disc.s)}. ${end}`,
      squares: [other, disc.s, disc.t],
    };
  }
  const maps = idMaps(rp);
  if (disc) {
    let extra = '';
    if (move.captured) extra = `, přitom bere ${ACC[move.captured]}`;
    let hits = '';
    if (!move.captured) {
      // co napadá odtažená figura a později padne
      for (const row of after.board())
        for (const y of row) {
          if (hits || !y || y.color !== them || y.type === 'k' || VALUE[y.type] < 3) continue;
          if (!after.attackers(y.square, me).includes(move.to)) continue;
          const id = maps[i + 1].get(y.square);
          if (id !== undefined && capturedLater(rp, i + 1, id, 1) >= 0) hits = ` a sám napadá ${acc(y.type, y.square)}`;
        }
    }
    return {
      kind: 'discoveredCheck',
      text: `Odtažený šach: ${NAME[movedType]} ${movedType === 'n' ? 'odskočí' : 'odtáhne'} z ${move.from}${extra}${hits ? ',' : ' a'} otevře ${DAT[disc.st]} na ${disc.s} cestu ke králi na ${disc.t}${hits}.`,
      squares: [move.from, disc.s, disc.t],
    };
  }
  // odtažený útok na figuru – musí se vyplatit (figura později padne)
  for (const o of opened.sort((a, b) => VALUE[b.tt] - VALUE[a.tt])) {
    const id = maps[i + 1].get(o.t);
    if (id === undefined || capturedLater(rp, i + 1, id, 2) < 0) continue;
    const meanwhile = after.inCheck() ? ` ${cap(NAME[movedType])} přitom dává šach, takže soupeř nestihne obojí.` : '';
    return {
      kind: 'discovered',
      text: `Odtažený útok: ${NAME[movedType]} ${movedType === 'n' ? 'odskočí' : 'odtáhne'} z ${move.from} a ${nom(o.st, o.s)} teď napadá ${acc(o.tt, o.t)}.${meanwhile}`,
      squares: [move.from, o.s, o.t],
    };
  }
  return null;
}

interface Escape {
  king: Square;
  blocked: { sq: Square; type: PieceSymbol }[];
  covered: Map<Square, Square[]>;
}

/** Proč král v matu nemůže uhnout: pole obsazená vlastními figurami a pole hlídaná útočníkem. */
function escapes(chess: Chess, loser: Color): Escape | null {
  const king = chess.findPiece({ type: 'k', color: loser })[0];
  if (!king) return null;
  const winner = opposite(loser);
  const blocked: { sq: Square; type: PieceSymbol }[] = [];
  const covered = new Map<Square, Square[]>();
  // bez krále na desce – aby se počítala i pole „za“ králem na linii šachu
  const noKing = new Chess(chess.fen());
  noKing.remove(king);
  for (const n of neighbors(king)) {
    const p = chess.get(n);
    if (p && p.color === loser) {
      blocked.push({ sq: n, type: p.type });
      continue;
    }
    const by = noKing.attackers(n, winner);
    if (!by.length) return null; // tohle by mat nebyl
    for (const b of by) covered.set(b, [...(covered.get(b) ?? []), n]);
  }
  return { king, blocked, covered };
}

function blockersText(blocked: { sq: Square; type: PieceSymbol }[]): string {
  const sqs = list(blocked.map((b) => b.sq));
  if (blocked.every((b) => b.type === 'p')) return `${blocked.length > 1 ? 'vlastními pěšci' : 'vlastním pěšcem'} na ${sqs}`;
  return `${blocked.length > 1 ? 'vlastními figurami' : 'vlastní figurou'} na ${sqs}`;
}

/** Pokrytí úniků: „pole f8 a h8 hlídá věž na f1“. Bere co nejméně figur, které pokryjí všechna pole. */
function coverText(chess: Chess, esc: Escape, skip: Square[] = []): string[] | null {
  const need = new Set<Square>();
  for (const sqs of esc.covered.values()) for (const s of sqs) if (!skip.includes(s)) need.add(s);
  const out: string[] = [];
  const pool = [...esc.covered.entries()].map(([by, sqs]) => ({ by, sqs: sqs.filter((s) => need.has(s)) }));
  while (need.size && out.length < 3) {
    pool.sort((a, b) => b.sqs.filter((s) => need.has(s)).length - a.sqs.filter((s) => need.has(s)).length);
    const best = pool.shift();
    if (!best) break;
    const sqs = best.sqs.filter((s) => need.has(s));
    if (!sqs.length) break;
    for (const s of sqs) need.delete(s);
    const p = chess.get(best.by)!;
    out.push(`pole ${list(sqs)} hlídá ${nom(p.type, best.by)}`);
  }
  return need.size ? null : out;
}

function mateFact(rp: Replay): ExplainFact | null {
  const last = rp.plies[rp.plies.length - 1];
  if (!last.bySolver || !last.after.isCheckmate()) return null;
  const chess = last.after;
  const loser = opposite(rp.solver);
  const esc = escapes(chess, loser);
  if (!esc) return null;
  const checkers = chess.attackers(esc.king, rp.solver);
  const n = Math.ceil(rp.plies.length / 2);
  const mateLabel = n === 1 ? 'Mat' : `Mat ${n} tahy`;

  // dušený mat: šach jezdcem, král obklopený jen vlastními figurami
  if (checkers.length === 1 && chess.get(checkers[0])?.type === 'n' && !esc.covered.size && esc.blocked.length) {
    return {
      kind: 'smothered',
      text: `Dušený mat: ${nom('k', esc.king)} je obklopený ${blockersText(esc.blocked)} a ${nom('n', checkers[0])} mu dá mat – před jezdcem se zakrýt nedá.`,
      squares: [esc.king, checkers[0], ...esc.blocked.map((b) => b.sq)],
    };
  }

  // mat na základní řadě: král na své první řadě, šach po řadě, pole před králem zavřená
  const back = loser === 'w' ? 0 : 7;
  const fwd = loser === 'w' ? 1 : -1;
  if (checkers.length === 1 && rankOf(esc.king) === back) {
    const ch = checkers[0];
    const chType = chess.get(ch)!.type;
    if ((chType === 'r' || chType === 'q') && rankOf(ch) === back) {
      const front = [-1, 0, 1].map((df) => sqAt(fileOf(esc.king) + df, back + fwd)).filter((s): s is Square => !!s);
      const frontBlocked = esc.blocked.filter((b) => front.includes(b.sq));
      if (frontBlocked.length >= 2) {
        const rest = front.filter((s) => !frontBlocked.some((b) => b.sq === s));
        const restCov = new Map<Square, Square[]>();
        for (const [by, sqs] of esc.covered) {
          const r = sqs.filter((x) => rest.includes(x));
          if (r.length) restCov.set(by, r);
        }
        const restTxt = rest.length ? coverText(chess, { ...esc, covered: restCov }) : [];
        if (!restTxt) return null;
        const extra = restTxt.length ? `, ${restTxt.join(', ')}` : '';
        return {
          kind: 'backRank',
          text: `Mat na základní řadě: ${nom('k', esc.king)} je zamčený ${blockersText(frontBlocked)}${extra} a ${last.san} dává mat po ${back === 0 ? 'první' : 'osmé'} řadě.`,
          squares: [esc.king, ch, ...frontBlocked.map((b) => b.sq)],
        };
      }
    }
  }

  // obecný mat: proč král nemůže uhnout
  // útočník vedle krále: proč ho král nesebere
  let defended = '';
  const skip: Square[] = [];
  if (checkers.length === 1 && neighbors(esc.king).includes(checkers[0])) {
    const defs = chess.attackers(checkers[0], rp.solver);
    const ct = chess.get(checkers[0])!.type;
    if (defs.length) {
      const d = chess.get(defs[0])!;
      defended = ` ${cap(ACC[ct])} na ${checkers[0]} kryje ${nom(d.type, defs[0])}, takže ${FEMININE[ct] ? 'ji' : 'ho'} král nesebere.`;
      skip.push(checkers[0]);
    }
  }
  const parts: string[] = [];
  if (esc.blocked.length) parts.push(`na ${list(esc.blocked.map((b) => b.sq))} ${esc.blocked.length > 1 ? 'stojí jeho vlastní figury' : 'stojí jeho vlastní figura'}`);
  const cov = coverText(chess, esc, skip);
  if (!cov) return null;
  parts.push(...cov);
  if (!parts.length) return null;
  const head = n === 1 ? `${mateLabel}: ${last.san}` : `${mateLabel}: na konci ${last.san}`;
  return {
    kind: 'mate',
    text: `${head} – ${nom('k', esc.king)} nemá kam uhnout: ${parts.join('; ')}.${defended}`,
    squares: [esc.king, last.move.to],
  };
}

function deflectionFact(rp: Replay, i: number, tagged: boolean): ExplainFact | null {
  const ply = rp.plies[i];
  const reply = rp.plies[i + 1];
  const nxt = rp.plies[i + 2];
  if (!reply || !nxt) return null;
  const q = nxt.move.to;
  if (q === reply.move.to || reply.move.from === q) return null;
  const bait = reply.move.to === ply.move.to && !!reply.move.captured;
  if (!bait && !tagged) return null;
  const d = reply.move.piece;
  const them = opposite(rp.solver);
  if (!ply.after.attackers(q, them).includes(reply.move.from)) return null;
  if (reply.after.attackers(q, them).includes(reply.move.to)) return null;
  const text = `Odlákání: po ${ply.san} ${reply.san} už ${NAME[d]} nehlídá pole ${q} – a ${follow(nxt)}.`;
  return { kind: 'deflection', text, squares: [reply.move.to, q] };
}

function attractionFact(rp: Replay, i: number): ExplainFact | null {
  const ply = rp.plies[i];
  const reply = rp.plies[i + 1];
  const nxt = rp.plies[i + 2];
  if (!reply || !nxt || !reply.move.captured || reply.move.to !== ply.move.to) return null;
  const x = reply.move.to;
  const a = reply.move.piece;
  if (a === 'k') {
    if (!nxt.after.inCheck()) return null;
    const what = nxt.after.isCheckmate() ? `mu ${nxt.san} dá mat` : `ho ${nxt.san} napadne šachem`;
    return {
      kind: 'attraction',
      text: `Vlákání: po ${ply.san} ${reply.san} stojí král na ${x}, kde ${what}.`,
      squares: [x],
    };
  }
  // vlákaná figura zablokuje králi únik při závěrečném matu
  const last = rp.plies[rp.plies.length - 1];
  if (!last.after.isCheckmate()) return null;
  const esc = escapes(last.after, opposite(rp.solver));
  const maps = idMaps(rp);
  if (!esc || !esc.blocked.some((b) => b.sq === x && maps[maps.length - 1].get(x) === reply.id)) return null;
  return {
    kind: 'attraction',
    text: `Vlákání: po ${ply.san} ${reply.san} stojí ${nom(a, x)} a blokuje tak vlastnímu králi únikové pole.`,
    squares: [x, esc.king],
  };
}

function capturingDefenderFact(rp: Replay, i: number, tagged: boolean): ExplainFact | null {
  const ply = rp.plies[i];
  const nxt = rp.plies[i + 2];
  if (!ply.move.captured || !ply.capturedSq || !nxt) return null;
  const q = nxt.move.to;
  if (q === ply.capturedSq) return null;
  const them = opposite(rp.solver);
  if (!ply.before.attackers(q, them).includes(ply.capturedSq)) return null;
  if (!tagged && !nxt.after.isCheckmate() && !(nxt.move.captured && ply.before.get(q)?.color === them)) return null;
  const t = ply.move.captured;
  return {
    kind: 'capturingDefender',
    text: `Odstranění obránce: ${ply.san} sebere ${acc(t, ply.capturedSq)}, ${FEMININE[t] ? 'která' : 'který'} ${past(t, 'hlídal')} pole ${q} – a pak ${follow(nxt)}.`,
    squares: [ply.capturedSq, q],
  };
}

/** Je pole pro figuru typu t nebezpečné? (napadá ho levnější figura, nebo je napadené a nekryté) */
function unsafe(chess: Chess, sq: Square, t: PieceSymbol, me: Color): boolean {
  const att = chess.attackers(sq, me);
  if (!att.length) return false;
  if (att.some((a) => VALUE[chess.get(a)!.type] < VALUE[t])) return true;
  return !chess.attackers(sq, opposite(me)).length;
}

function trappedFact(rp: Replay, i: number, tagged: boolean): ExplainFact | null {
  const ply = rp.plies[i];
  const { after } = ply;
  if (after.turn() === rp.solver || after.inCheck()) return null;
  const me = rp.solver;
  const maps = idMaps(rp);
  for (const row of after.board())
    for (const x of row) {
      if (!x || x.color === me || x.type === 'k' || x.type === 'p' || VALUE[x.type] < 3) continue;
      if (!unsafe(after, x.square, x.type, me)) continue;
      const id = maps[i + 1].get(x.square);
      if (id === undefined) continue;
      const j = capturedLater(rp, i + 1, id);
      if (j < 0 || (!tagged && j > i + 2)) continue;
      const moves = after.moves({ square: x.square, verbose: true });
      let ok = true;
      for (const m of moves) {
        if (m.captured && VALUE[m.captured] >= VALUE[x.type]) {
          ok = false;
          break;
        }
        const c = new Chess(after.fen());
        c.move(m);
        if (!unsafe(c, m.to, x.type, me)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      // jen když ji napadl právě tento tah (jinak to není chycení, ale obyčejné braní)
      if (!after.attackers(x.square, me).includes(ply.move.to) && !tagged) continue;
      const text = moves.length
        ? `Chycená figura: ${nom(x.type, x.square)} nemá bezpečný ústup – každé pole, kam může jít, je napadené. ${rp.plies[j].san} ${FEMININE[x.type] ? 'ji' : 'ho'} pak bere.`
        : `Chycená figura: ${nom(x.type, x.square)} se nemůže hnout a ${rp.plies[j].san} ${FEMININE[x.type] ? 'ji' : 'ho'} bere.`;
      return { kind: 'trapped', text, squares: [x.square] };
    }
  return null;
}

function promotionFact(rp: Replay): ExplainFact | null {
  for (const ply of rp.plies) {
    if (!ply.bySolver || !ply.move.promotion) continue;
    const pr = ply.move.promotion;
    const how = ply.after.isCheckmate() ? ' a dá mat' : ply.after.inCheck() ? ' se šachem' : '';
    return {
      kind: 'promotion',
      text: `Proměna: pěšec dojde na ${ply.move.to} a promění se ${PROMO[pr]}${how}.`,
      squares: [ply.move.to],
    };
  }
  return null;
}

function intermezzoFact(rp: Replay, tagged: boolean): ExplainFact | null {
  const pre = rp.pre;
  if (!pre || !pre.move.captured) return null;
  const first = rp.plies[0];
  if (first.move.to === pre.move.to) return null;
  // braní zpět muselo jít hned
  if (!first.before.moves({ verbose: true }).some((m) => m.to === pre.move.to && m.captured)) return null;
  for (let j = 2; j < rp.plies.length; j += 2) {
    const q = rp.plies[j];
    if (q.capturedId === pre.id && (q.capturedSq === pre.move.to || tagged)) {
      return {
        kind: 'intermezzo',
        text: `Mezitah: místo okamžitého braní na ${pre.move.to} přijde nejdřív ${first.san} a brát se bude až potom (${q.san}).`,
        squares: [pre.move.to, first.move.to],
      };
    }
  }
  return null;
}

/** Tahy, kterými by strana `color` dala mat, kdyby byla hned znovu na tahu. */
function mateThreatsFor(chess: Chess, color: Color): string[] {
  if (chess.inCheck()) return [];
  const parts = chess.fen().split(' ');
  parts[1] = color;
  parts[3] = '-';
  let c: Chess;
  try {
    c = new Chess(parts.join(' '));
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const m of c.moves({ verbose: true })) {
    c.move(m);
    if (c.isCheckmate()) out.push(cz(m.san));
    c.undo();
  }
  return out;
}

function quietFact(rp: Replay): ExplainFact | null {
  const ply = rp.plies[0];
  const { move, after } = ply;
  if (move.captured || move.promotion || after.inCheck()) return null;
  const mates = mateThreatsFor(after, rp.solver);
  const me = rp.solver;
  const them = opposite(me);
  const hit: string[] = [];
  for (const row of after.board())
    for (const x of row) {
      if (!x || x.color !== them || x.type === 'k' || VALUE[x.type] < 3) continue;
      if (!after.attackers(x.square, me).includes(move.to)) continue;
      if (unsafe(after, x.square, x.type, me)) hit.push(acc(x.type, x.square));
    }
  const parts: string[] = [];
  if (hit.length) parts.push(`napadá ${list(hit)}`);
  if (mates.length) parts.push(`hrozí ${mates[0]}${mates.length > 1 ? ' a další maty' : ''}`);
  const threat = parts.join(' a ');
  if (!threat) return null;
  return {
    kind: 'quiet',
    text: `Tichý tah: ${ply.san} nic nebere ani nedává šach, ale ${threat}.`,
    squares: [move.to],
  };
}

/** Bilance materiálu ve variantě (bez matu). */
function materialFact(rp: Replay): ExplainFact | null {
  const last = rp.plies[rp.plies.length - 1];
  if (last.after.isCheckmate() || !last.bySolver) return null;
  const won: PieceSymbol[] = [];
  const lost: PieceSymbol[] = [];
  let net = 0;
  // braní soupeře v úvodním tahu úlohy patří do bilance (jinak by výměna dam vypadala jako zisk dámy)
  if (rp.pre?.move.captured) {
    lost.push(rp.pre.move.captured);
    net -= VALUE[rp.pre.move.captured];
  }
  for (const ply of rp.plies) {
    if (ply.move.captured) {
      (ply.bySolver ? won : lost).push(ply.move.captured);
      net += (ply.bySolver ? 1 : -1) * VALUE[ply.move.captured];
    }
    if (ply.move.promotion) net += (ply.bySolver ? 1 : -1) * (VALUE[ply.move.promotion] - 1);
  }
  // když může soupeř na konci něco výhodně sebrat, bilance by nebyla poctivá
  if (finalLoss(rp) > 0) return null;
  if (net < 2 || !won.length) return null;
  if (rp.plies.some((p) => p.move.promotion)) return null; // proměnu popisuje vlastní věta
  // odečteme stejné kusy na obou stranách (výměny)
  const w = [...won];
  const l: PieceSymbol[] = [];
  for (const t of lost) {
    const k = w.indexOf(t);
    if (k >= 0) w.splice(k, 1);
    else l.push(t);
  }
  if (!w.length) return null;
  const text = l.length ? `Bilance: získáš ${material(w)} za ${material(l)}.` : `Bilance: vyhraješ ${material(w)}.`;
  return { kind: 'material', text, squares: [] };
}

// ---------- výběr vět ----------

const TAG_KIND: Record<string, FactKind[]> = {
  smotheredMate: ['smothered'],
  backRankMate: ['backRank'],
  doubleCheck: ['doubleCheck'],
  discoveredAttack: ['discovered', 'discoveredCheck', 'doubleCheck'],
  fork: ['fork'],
  pin: ['pin'],
  skewer: ['skewer'],
  deflection: ['deflection'],
  attraction: ['attraction'],
  capturingDefender: ['capturingDefender'],
  intermezzo: ['intermezzo'],
  trappedPiece: ['trapped'],
  hangingPiece: ['hanging'],
  quietMove: ['quiet'],
  promotion: ['promotion'],
  underPromotion: ['promotion'],
  advancedPawn: ['promotion'],
};

const TAG_ORDER = Object.keys(TAG_KIND);

/** Slabší fakty, které samy o sobě úlohu nevysvětlují (do pokrytí se nepočítají). */
const WEAK: FactKind[] = ['material'];

export function explainPuzzle(p: ExplainInput): PuzzleExplanation {
  const fallback = (): PuzzleExplanation => {
    const t = mainTheme(p.tags);
    const tip = t && THEME[t].tip ? `${THEME[t].name}: ${THEME[t].tip}` : '';
    return { sentences: tip ? [tip] : [], facts: [], concrete: false };
  };
  let rp: Replay | null;
  try {
    rp = replay(p);
  } catch {
    rp = null;
  }
  if (!rp) return fallback();
  const tags = new Set(p.tags);
  const facts: ExplainFact[] = [];
  const add = (f: ExplainFact | null) => {
    if (f && !facts.some((x) => x.kind === f.kind)) facts.push(f);
  };
  const safe = <T>(fn: () => T): T | null => {
    try {
      return fn();
    } catch {
      return null;
    }
  };

  const solverIdx = rp.plies.map((x, i) => (x.bySolver ? i : -1)).filter((i) => i >= 0);
  add(safe(() => mateFact(rp)));
  add(safe(() => hangingFact(rp, tags.has('hangingPiece'))));
  add(safe(() => intermezzoFact(rp, tags.has('intermezzo'))));
  add(safe(() => promotionFact(rp)));
  add(safe(() => quietFact(rp)));
  for (const i of solverIdx) {
    add(safe(() => discoveredFact(rp, i)));
    add(safe(() => forkFact(rp, i, tags.has('fork'))));
    add(safe(() => skewerFact(rp, i)));
    add(safe(() => pinFact(rp, i, tags.has('pin'))));
    add(safe(() => deflectionFact(rp, i, tags.has('deflection'))));
    add(safe(() => attractionFact(rp, i)));
    add(safe(() => capturingDefenderFact(rp, i, tags.has('capturingDefender'))));
    add(safe(() => trappedFact(rp, i, tags.has('trappedPiece'))));
  }
  add(safe(() => materialFact(rp)));

  // pořadí: motivy z témat úlohy, pak závěrečný mat, pak ostatní ověřené motivy, nakonec bilance
  const rank = (f: ExplainFact): number => {
    const ti = TAG_ORDER.findIndex((t) => tags.has(t) && TAG_KIND[t].includes(f.kind));
    if (ti >= 0) return ti;
    if (f.kind === 'mate' || f.kind === 'backRank' || f.kind === 'smothered') return 50;
    if (f.kind === 'material') return 200;
    if (f.kind === 'quiet' && !tags.has('quietMove')) return 150;
    return 100;
  };
  // motivy, které se překrývají: dvojšach v sobě má odtažený šach, speciální maty obecný mat
  const kinds = new Set(facts.map((f) => f.kind));
  let pool = facts.filter((f) => {
    if (f.kind === 'mate' && (kinds.has('backRank') || kinds.has('smothered'))) return false;
    if (f.kind === 'discoveredCheck' && kinds.has('doubleCheck')) return false;
    return true;
  });
  pool = pool.sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  // u matu se bilance nepočítá; bilanci dáme jen tam, kde je místo
  if (!pool.some((f) => !WEAK.includes(f.kind))) {
    const fb = fallback();
    return { sentences: [...fb.sentences, ...pool.map((f) => f.text)].slice(0, 3), facts: pool, concrete: false };
  }
  return { sentences: pool.map((f) => f.text), facts: pool, concrete: true };
}
