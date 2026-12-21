// Cvičení „Ubraň horší pozici“: hráč dostane zřetelně horší, ale udržitelnou pozici (−1 až −2,5)
// a hraje ji proti Stockfishi. Cíl je přežít: remíza, vyrovnání (hodnocení aspoň −0,5),
// nebo vydržet DEFEND_GOAL tahů, aniž by hodnocení kleslo pod DEFEND_FAIL.
// Čistá logika: verdikt, chvíle, kdy se obrana zlomila, výběr pozic, síla soupeře a uložený stav.
import { Chess, type Color, type PieceSymbol } from 'chess.js';
import { ACC, cz, hangingPieces, tryMove } from './chessutil';
import { inMove } from './lineCalc';

/** Kolik vlastních tahů má hráč vydržet. */
export const DEFEND_GOAL = 25;
/** Hodnocení (z pohledu hráče), od kterého je pozice vyrovnaná – obrana se povedla. */
export const DEFEND_OK = -50;
/** Hodnocení, pod které už se pozice udržet nedá. */
export const DEFEND_FAIL = -400;
/** Kolik posledních pokusů si cvičení pamatuje. */
export const DEFEND_ATTEMPTS = 30;
/** Kolik naposledy hraných pozic se nemá hned opakovat. */
export const DEFEND_SEEN = 100;

export interface DefendPosition {
  id: string;
  fen: string;
  /** hodnocení z pohledu strany na tahu (hráče) v setinách pěšce */
  cp: number;
  /** nejlepší obrana (UCI) */
  best: string;
  phase: 'stredni' | 'koncovka';
}

export type DrawReason = 'stalemate' | 'insufficient' | 'repetition' | 'fifty' | 'tablebase';
export type DefendEnd = { kind: 'mate'; iWon: boolean } | { kind: 'draw'; reason: DrawReason };

/** Klíč pozice pro opakování: rozestavení, strana na tahu, rošády, braní mimochodem. */
const posKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/**
 * Skončila partie? `fens` = všechny pozice od začátku cvičení (kvůli opakování), `me` = barva hráče.
 */
export function gameEnd(fens: string[], me: Color): DefendEnd | null {
  const last = fens[fens.length - 1];
  if (!last) return null;
  let c: Chess;
  try {
    c = new Chess(last);
  } catch {
    return null;
  }
  if (c.isCheckmate()) return { kind: 'mate', iWon: c.turn() !== me };
  if (c.isStalemate()) return { kind: 'draw', reason: 'stalemate' };
  if (c.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient' };
  const key = posKey(last);
  if (fens.filter((f) => posKey(f) === key).length >= 3) return { kind: 'draw', reason: 'repetition' };
  if (Number(last.split(' ')[4]) >= 100) return { kind: 'draw', reason: 'fifty' };
  return null;
}

export type DefendStatus = 'play' | 'held' | 'equal' | 'draw' | 'won' | 'lost' | 'collapsed';

export interface DefendVerdict {
  status: DefendStatus;
  /** cvičení skončilo */
  over: boolean;
  /** obrana se povedla */
  ok: boolean;
  text: string;
}

const DRAW_TEXT: Record<DrawReason, string> = {
  stalemate: 'pat',
  insufficient: 'nedostatek materiálu',
  repetition: 'trojí opakování pozice',
  fifty: 'pravidlo 50 tahů',
  tablebase: 'podle databáze koncovek je pozice remízová',
};

/**
 * Verdikt po tahu. `myMoves` = kolik tahů hráč zahrál, `cp` = hodnocení z pohledu hráče (null = zatím neznámé),
 * `end` = konec partie. Vyrovnání se počítá až po prvním vlastním tahu (výchozí hodnocení může kolísat).
 */
export function defendVerdict(input: { myMoves: number; cp: number | null; end?: DefendEnd | null; goal?: number }): DefendVerdict {
  const goal = input.goal ?? DEFEND_GOAL;
  const { myMoves, cp, end } = input;
  if (end?.kind === 'mate')
    return end.iWon
      ? { status: 'won', over: true, ok: true, text: 'Mat! Z horší pozice jsi dokonce vyhrál – protihra se vyplatila.' }
      : { status: 'lost', over: true, ok: false, text: 'Dostal jsi mat. Obrana se nepovedla.' };
  if (end?.kind === 'draw') return { status: 'draw', over: true, ok: true, text: `Remíza (${DRAW_TEXT[end.reason]}) – ubránil ses!` };
  if (cp !== null && cp < DEFEND_FAIL)
    return {
      status: 'collapsed',
      over: true,
      ok: false,
      text: `${cp <= -9000 ? 'Soupeř má teď vynucený mat' : `Hodnocení kleslo na ${evalText(cp)}`} – tohle se už udržet nedá.`,
    };
  if (cp !== null && myMoves >= 1 && cp >= DEFEND_OK)
    return { status: 'equal', over: true, ok: true, text: `Hodnocení je ${evalText(cp)} – pozici jsi vyrovnal. Ubráněno!` };
  if (myMoves >= goal && (cp === null || cp >= DEFEND_FAIL))
    return { status: 'held', over: true, ok: true, text: `Vydržel jsi ${goal} tahů a pozice pořád drží. Ubráněno!` };
  return { status: 'play', over: false, ok: false, text: '' };
}

/** Hodnocení z pohledu hráče: „−1,8“, „+0,3“, „0,0“; mat jako „mat“. */
export function evalText(cp: number): string {
  if (Math.abs(cp) >= 9000) return cp > 0 ? 'vynucený mat pro tebe' : 'mat proti tobě';
  const v = Math.round(cp / 10) / 10;
  if (v === 0) return '0,0';
  return `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')}`;
}

/** Postup k cíli: „Vydrž 25 tahů. Teď: 12/25, hodnocení −1,8“. */
export function progressText(myMoves: number, cp: number | null, goal = DEFEND_GOAL): string {
  return `Vydrž ${goal} tahů. Teď: ${Math.min(myMoves, goal)}/${goal}${cp === null ? '' : `, hodnocení ${evalText(cp)}`}`;
}

// ---------- kde se obrana zlomila ----------

export interface DefendStep {
  /** kolikátý můj tah (od 1) */
  n: number;
  /** pozice před mým tahem */
  fen: string;
  /** můj tah (UCI) */
  played: string;
  /** hodnocení před tahem a po něm (z mého pohledu); null = neznámé */
  before: number | null;
  after: number | null;
  /** nejlepší obrana enginu v pozici před tahem (UCI) */
  best?: string | null;
  /** soupeřova nejlepší odpověď na můj tah (UCI) */
  reply?: string | null;
}

/** Tah s největším poklesem hodnocení (aspoň o půl pěšce), nebo null. */
export function breakingPoint(steps: DefendStep[]): DefendStep | null {
  let worst: DefendStep | null = null;
  let drop = 49;
  for (const s of steps) {
    if (s.before === null || s.after === null) continue;
    const d = Math.min(s.before, 2000) - Math.max(s.after, -2000);
    if (d > drop) {
      drop = d;
      worst = s;
    }
  }
  return worst;
}

const NOM: Record<PieceSymbol, string> = { p: 'pěšec', n: 'jezdec', b: 'střelec', r: 'věž', q: 'dáma', k: 'král' };
/** ženský rod (věž, dáma) – kvůli „zůstala“ */
const FEM = new Set<PieceSymbol>(['r', 'q']);

/**
 * Vysvětlení zlomu: co se po tahu stalo a jak se dalo bránit lépe. Krátké věty podle toho,
 * co jde z pozice poznat (nekrytá figura, soupeřův šach nebo braní, aktivní obrana).
 */
export function breakText(step: DefendStep, me: Color): { title: string; text: string } {
  const played = tryMove(step.fen, step.played);
  const playedSan = played ? cz(played.move.san) : step.played;
  const parts: string[] = [];
  const evals =
    step.before === null || step.after === null
      ? ' se pozice zhoršila'
      : step.after <= -9000
        ? ` má soupeř vynucený mat (předtím ${evalText(step.before)})`
        : ` kleslo hodnocení z ${evalText(step.before)} na ${evalText(step.after)}`;
  parts.push(`${cap(inMove(step.n))}: po ${playedSan}${evals}.`);

  if (played) {
    // figura, která po tahu visí (a předtím nevisela)
    const before = new Chess(step.fen);
    const was = new Set(hangingPieces(before, me).map((h) => h.sq));
    const now = hangingPieces(played.chess, me).filter((h) => !was.has(h.sq));
    const reply = step.reply ? tryMove(played.chess.fen(), step.reply) : null;
    if (now.length) {
      const h = now[0];
      const fem = FEM.has(h.type);
      const by = played.chess.get(h.attacker);
      if (played.chess.attackers(h.sq, me).length && by) {
        // krytá figura napadená levnější figurou (hangingPieces ji počítá taky)
        parts.push(
          `${cap(NOM[h.type])} na ${h.sq} je ${fem ? 'napadená' : 'napadený'} levnější figurou (${NOM[by.type]} ${h.attacker}) – nestačí, že je ${fem ? 'krytá' : 'krytý'}.`,
        );
      } else parts.push(`${cap(NOM[h.type])} na ${h.sq} ${fem ? 'zůstala' : 'zůstal'} bez ochrany.`);
    } else if (reply?.move.captured) {
      parts.push(`Soupeř odpoví ${cz(reply.move.san)} a vezme ${ACC[reply.move.captured]}.`);
    } else if (reply && reply.chess.inCheck()) {
      parts.push(`Soupeř odpoví šachem ${cz(reply.move.san)}.`);
    } else if (reply) {
      parts.push(`Soupeř odpoví ${cz(reply.move.san)}.`);
    }
  }

  const best = step.best && step.best !== step.played ? tryMove(step.fen, step.best) : null;
  if (best) {
    const san = cz(best.move.san);
    let why = '';
    if (best.chess.inCheck()) why = ' – aktivní obrana se šachem, soupeř musí reagovat';
    else if (best.move.captured) why = ' – výměna nebo braní ulehčí obranu';
    else if (best.move.piece === 'k') why = ' – král se zapojí do obrany';
    parts.push(`Lepší obrana byla ${san}${why}.`);
  }
  return { title: 'Tady se obrana zlomila', text: parts.join(' ') };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- výběr pozice a soupeře ----------

/** Vybere pozici, kterou hráč nedávno nehrál; když už viděl všechny, tu, kterou hrál nejdřív. */
export function pickDefend(list: DefendPosition[], seen: string[], rnd: () => number = Math.random): DefendPosition | null {
  if (!list.length) return null;
  const recent = new Set(seen);
  const fresh = list.filter((p) => !recent.has(p.id));
  if (fresh.length) return fresh[Math.floor(rnd() * fresh.length)];
  for (const id of seen) {
    const p = list.find((x) => x.id === id);
    if (p) return p;
  }
  return list[0];
}

/**
 * Síla soupeře: zřetelně silnější než hráč (jde o odolnost), ale aspoň ≈ 1800 – slabší engine
 * výhodu v koncovce sám rozhází a cvičení by nic nenaučilo. Vrací index do úrovní (ratingy vzestupně).
 */
export function defendLevel(rating: number, ratings: number[]): number {
  const target = Math.max(1800, (Number.isFinite(rating) ? rating : 1200) + 400);
  const i = ratings.findIndex((r) => r >= target);
  return i < 0 ? ratings.length - 1 : i;
}

// ---------- uložený stav ----------

export interface DefendAttempt {
  /** id pozice */
  id: string;
  /** čas pokusu (ISO) */
  at: string;
  ok: boolean;
  status: DefendStatus;
  /** kolik tahů hráč zahrál */
  moves: number;
}

export interface DefendStats {
  tries: number;
  ok: number;
  /** naposledy hrané pozice (id), od nejstarší */
  seen: string[];
  /** poslední pokusy, od nejstaršího */
  attempts: DefendAttempt[];
}

export const EMPTY_DEFEND: DefendStats = { tries: 0, ok: 0, seen: [], attempts: [] };

export function recordDefend(s: DefendStats, a: DefendAttempt): DefendStats {
  return {
    tries: (s.tries || 0) + 1,
    ok: (s.ok || 0) + (a.ok ? 1 : 0),
    seen: [...(s.seen ?? []).filter((id) => id !== a.id), a.id].slice(-DEFEND_SEEN),
    attempts: [...(s.attempts ?? []), a].slice(-DEFEND_ATTEMPTS),
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

function cleanAttempt(v: unknown): DefendAttempt | null {
  if (!isObj(v) || typeof v.id !== 'string' || typeof v.at !== 'string') return null;
  return { id: v.id, at: v.at, ok: v.ok === true, status: (typeof v.status === 'string' ? v.status : 'play') as DefendStatus, moves: num(v.moves) };
}

/**
 * Sloučení ze dvou zařízení (synchronizace). Počty pokusů se sečtou vůči společnému základu
 * (bez základu platí vyšší), pokusy se sjednotí podle pozice a času, viděné pozice taky.
 */
export function mergeDefend(a: unknown, b: unknown, base?: unknown): DefendStats | undefined {
  if (!isObj(a) || !isObj(b)) return undefined;
  const z = isObj(base) ? base : null;
  const sum = (f: 'tries' | 'ok') => {
    const p = num(a[f]);
    const q = num(b[f]);
    if (!z || typeof z[f] !== 'number') return Math.max(p, q);
    const o = num(z[f]);
    return p < o || q < o ? Math.max(p, q) : p + q - o;
  };
  const byKey = new Map<string, DefendAttempt>();
  for (const x of [...(Array.isArray(a.attempts) ? a.attempts : []), ...(Array.isArray(b.attempts) ? b.attempts : [])]) {
    const c = cleanAttempt(x);
    if (c) byKey.set(`${c.id}|${c.at}`, c);
  }
  const attempts = [...byKey.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0)).slice(-DEFEND_ATTEMPTS);
  const seenA = Array.isArray(a.seen) ? a.seen.filter((x): x is string => typeof x === 'string') : [];
  const seenB = Array.isArray(b.seen) ? b.seen.filter((x): x is string => typeof x === 'string') : [];
  // pořadí: nejdřív starší z obou, naposledy hrané (podle pokusů) na konec
  const order = [...new Set([...seenB, ...seenA])];
  const lastAt = new Map(attempts.map((t) => [t.id, t.at]));
  const seen = order
    .map((id, i) => ({ id, i, t: lastAt.get(id) ?? '' }))
    .sort((x, y) => (x.t === y.t ? x.i - y.i : x.t < y.t ? -1 : 1))
    .map((x) => x.id)
    .slice(-DEFEND_SEEN);
  const tries = sum('tries');
  return { tries, ok: Math.min(tries, sum('ok')), seen, attempts };
}

/** Text pro profil a dlaždici: „ubráněno 3 z 5“. */
export function defendSummary(s: DefendStats): string {
  if (!s.tries) return '';
  return `ubráněno ${Math.min(s.ok, s.tries)} z ${s.tries}`;
}

/** Přečte pozice ze souboru public/data/defend.json; vadné položky vynechá. */
export function parseDefend(raw: unknown): DefendPosition[] {
  const list = isObj(raw) && Array.isArray(raw.positions) ? raw.positions : [];
  const out: DefendPosition[] = [];
  for (const p of list) {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.fen !== 'string') continue;
    try {
      new Chess(p.fen);
    } catch {
      continue;
    }
    out.push({
      id: p.id,
      fen: p.fen,
      cp: typeof p.cp === 'number' ? p.cp : -150,
      best: typeof p.best === 'string' ? p.best : '',
      phase: p.phase === 'koncovka' ? 'koncovka' : 'stredni',
    });
  }
  return out;
}
