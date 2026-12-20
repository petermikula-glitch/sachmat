// Koncovky z vlastních partií: v archivu se hledají pozice se 7 a méně figurami, kde byl hráč na tahu
// a svým tahem pustil výhru nebo remízu. Přesný výsledek říká databáze koncovek (Lichess tablebase).
// Čistá logika bez úložiště a bez sítě – dotaz do databáze se předává zvenčí (viz ownEndgames.svelte.ts).
import { Chess } from 'chess.js';
import { parseUci, sanOf } from './chessutil';
import { MAX_PIECES, pieceCount, verdictOf, type TbAnswer, type TbMove, type TbPosition, type TbVerdict } from './tablebase';

/** co prohledávání potřebuje vědět o partii (podmnožina záznamu z archivu) */
export interface ScanGame {
  id: string;
  date: string;
  opponent: string;
  startFen: string;
  moves: string[];
  myColor: 'w' | 'b';
}

/** Pozice z vlastní partie, kde hráč svým tahem zhoršil výsledek – osobní cvičení v trenažéru koncovek. */
export interface OwnEndgame {
  /** `${id partie}-${půltah}` */
  id: string;
  gameId: string;
  /** pořadí chybného půltahu v partii (od 0) */
  ply: number;
  /** pozice před chybným tahem (počítadlo pravidla 50 tahů vynulované) */
  fen: string;
  me: 'w' | 'b';
  date: string;
  opponent: string;
  /** výsledek před tahem a po něm (z pohledu hráče) */
  from: 'win' | 'draw';
  to: 'draw' | 'loss';
  /** tah zahraný v partii (UCI) */
  played: string;
  /** tah, který výsledek drží (UCI) – u výhry ten nejrychlejší, který databáze zná */
  keep: string;
  /** kolik tahů výsledek drží */
  keeps: number;
  /** za kolik vlastních tahů jde po správném tahu dát mat (jen u výher a jen když to databáze ví) */
  mate?: number;
  /** čas nálezu (ms) */
  at: number;
  tries: number;
  solved: number;
}

/** stav uložený v zařízení (klíč sachmat.ownEndgames) */
export interface OwnEndgameState {
  /** id partie → kolik půltahů je prohledáno; DONE = celá, DONE_NONE = do koncovky vůbec nedošla */
  scanned: Record<string, number>;
  items: OwnEndgame[];
}

/** partie je prohledaná celá a došla do koncovky se 7 a méně figurami */
export const DONE = 9999;
/** partie do takové koncovky nedošla (nebylo se na co ptát) */
export const DONE_NONE = 9998;
/** nejvíc uložených cvičení (nejnovější partie mají přednost) */
export const MAX_OWN = 60;
/** nejvíc nálezů z jedné partie – ať jedna zmatená koncovka nezaplaví seznam */
const MAX_PER_GAME = 3;

const flip = (v: TbVerdict): TbVerdict => (v === 'win' ? 'loss' : v === 'loss' ? 'win' : 'draw');
const RANK: Record<TbVerdict, number> = { loss: 0, draw: 1, win: 2 };
const posKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/** Pozice bez počítadla pravidla 50 tahů – cvičení začíná „od nuly“ a databáze pak odpovídá jednoznačně. */
function resetClock(fen: string): string {
  const p = fen.split(' ');
  p[4] = '0';
  return p.join(' ');
}

/** Pozice partie se 7 a méně figurami, ve kterých byl hráč na tahu a táhl (půltah + pozice před tahem). */
export function endgamePlies(g: ScanGame): { ply: number; fen: string }[] {
  let c: Chess;
  try {
    c = new Chess(g.startFen);
  } catch {
    return [];
  }
  const out: { ply: number; fen: string }[] = [];
  for (let i = 0; i < g.moves.length; i++) {
    const fen = c.fen();
    const mine = c.turn() === g.myColor;
    try {
      c.move(parseUci(g.moves[i]));
    } catch {
      break;
    }
    if (mine && pieceCount(fen) <= MAX_PIECES) out.push({ ply: i, fen: resetClock(fen) });
  }
  return out;
}

export interface PlyVerdict {
  /** výsledek před tahem a po zahraném tahu, obojí z pohledu hráče na tahu */
  before: TbVerdict;
  after: TbVerdict;
  /** tah, který výsledek drží (když zahraný tah výsledek držel, je to on) */
  keep: TbMove;
  /** kolik tahů výsledek drží */
  keeps: number;
}

/**
 * Posoudí zahraný tah podle odpovědi databáze na pozici před ním. Kategorie tahů platí pro stranu,
 * která je na tahu po nich – proto se obracejí. Vrací null, když databáze výsledek nezná jistě.
 */
export function judgePly(pos: TbPosition, played: string): PlyVerdict | null {
  const before = verdictOf(pos.category);
  if (!before) return null;
  const mine = (m: TbMove) => {
    const v = verdictOf(m.category);
    return v ? flip(v) : null;
  };
  const mv = pos.moves.find((m) => m.uci === played);
  const after = mv ? mine(mv) : null;
  if (!mv || !after) return null;
  const keeping = pos.moves.filter((m) => mine(m) === before);
  if (!keeping.length) return null;
  return { before, after, keep: after === before ? mv : bestKeeping(keeping, before), keeps: keeping.length };
}

/**
 * Z tahů, které výsledek drží, vybere ten nejlepší: mat hned, jinak nejkratší cestu k matu (dtm).
 * Když databáze vzdálenost do matu neuvádí (běžné u 6–7 figur), platí její pořadí – tahy řadí od nejlepšího.
 */
function bestKeeping(keeping: TbMove[], before: TbVerdict): TbMove {
  if (before !== 'win') return keeping[0];
  const mate = keeping.find((m) => m.checkmate);
  if (mate) return mate;
  if (keeping.every((m) => typeof m.dtm === 'number')) return keeping.reduce((a, b) => (Math.abs(b.dtm!) < Math.abs(a.dtm!) ? b : a));
  return keeping[0];
}

/** Z posouzeného tahu udělá cvičení, pokud jím hráč výsledek zhoršil; jinak null. */
export function findingFrom(g: ScanGame, ply: number, fen: string, v: PlyVerdict, now: number): OwnEndgame | null {
  if (v.before === 'loss' || v.after === 'win' || RANK[v.after] >= RANK[v.before]) return null;
  const e: OwnEndgame = {
    id: `${g.id}-${ply}`,
    gameId: g.id,
    ply,
    fen,
    me: g.myColor,
    date: g.date,
    opponent: g.opponent,
    from: v.before,
    to: v.after,
    played: g.moves[ply],
    keep: v.keep.uci,
    keeps: v.keeps,
    at: now,
    tries: 0,
    solved: 0,
  };
  if (v.before === 'win') {
    // po mém tahu je soupeř na tahu a dostane mat za |dtm| půltahů → mých tahů včetně tohoto je (|dtm| + 1) / 2
    if (v.keep.checkmate) e.mate = 1;
    else if (typeof v.keep.dtm === 'number') e.mate = Math.ceil((Math.abs(v.keep.dtm) + 1) / 2);
  }
  return e;
}

export interface ScanOptions {
  /** dotaz do databáze koncovek */
  probe: (fen: string) => Promise<TbAnswer>;
  /** nejvíc dotazů za jeden běh */
  maxRequests: number;
  /** pauza mezi dotazy (ms) */
  delayMs: number;
  /** pozice, které už mezi cvičeními jsou (první čtyři pole FEN) – nepřidávají se podruhé */
  known?: Iterable<string>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** přerušení zvenčí (hráč odešel z obrazovky) */
  shouldStop?: () => boolean;
  /** po každé dokončené partii a po každém nálezu – průběžné uložení a ukazatel postupu */
  onStep?: (s: { scanned: Record<string, number>; found: OwnEndgame[]; gamesDone: number; gamesTotal: number }) => void;
}

export interface ScanResult {
  /** nový stav prohledaných partií */
  scanned: Record<string, number>;
  /** nová cvičení z tohoto běhu */
  found: OwnEndgame[];
  requests: number;
  /**
   * proč běh skončil: done = všechno prohledáno, cap = vyčerpaný počet dotazů, stopped = přerušeno,
   * offline / limit / error = databáze neodpověděla (pokračuje se příště)
   */
  end: 'done' | 'cap' | 'stopped' | 'offline' | 'limit' | 'error';
  /** kolik partií ještě zbývá prohledat */
  gamesLeft: number;
}

/** Je partie už prohledaná celá? */
export const isScanned = (scanned: Record<string, number>, id: string) => (scanned[id] ?? 0) >= DONE_NONE;

/**
 * Prohledá partie, které ještě prohledané nejsou (v zadaném pořadí). Na každý hráčův tah v koncovce stačí
 * jeden dotaz: odpověď na pozici před tahem obsahuje výsledek i všechny tahy s jejich výsledky.
 * Dotazy jdou po jednom s pauzou; při chybě nebo vyčerpání limitu se skončí a příště se naváže.
 */
export async function scanGames(games: ScanGame[], scanned: Record<string, number>, opts: ScanOptions): Promise<ScanResult> {
  const out = { ...scanned };
  const found: OwnEndgame[] = [];
  const known = new Set(opts.known ?? []);
  const answers = new Map<string, TbPosition>();
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const todo = games.filter((g) => !isScanned(out, g.id));
  let requests = 0;
  let gamesDone = 0;
  const step = () => opts.onStep?.({ scanned: { ...out }, found: [...found], gamesDone, gamesTotal: todo.length });
  const finish = (end: ScanResult['end']): ScanResult => ({ scanned: out, found, requests, end, gamesLeft: games.filter((g) => !isScanned(out, g.id)).length });

  for (const g of todo) {
    const plies = endgamePlies(g);
    if (!plies.length) {
      out[g.id] = DONE_NONE;
      gamesDone++;
      step();
      continue;
    }
    const from = out[g.id] ?? 0;
    let inGame = 0;
    for (const p of plies) {
      if (p.ply < from) continue;
      if (inGame >= MAX_PER_GAME) break;
      const key = posKey(p.fen);
      let pos = answers.get(key);
      if (!pos) {
        if (opts.shouldStop?.()) return finish('stopped');
        if (requests >= opts.maxRequests) return finish('cap');
        if (requests > 0) await sleep(opts.delayMs);
        requests++;
        const ans = await opts.probe(p.fen);
        if (!ans.ok) {
          // pozici databáze nezná → přeskočit; jinak přestat a příště navázat na stejném místě
          if (ans.reason !== 'unknown') return finish(ans.reason);
          out[g.id] = p.ply + 1;
          continue;
        }
        pos = ans.pos;
        answers.set(key, pos);
      }
      out[g.id] = p.ply + 1;
      const v = judgePly(pos, g.moves[p.ply]);
      const e = v && findingFrom(g, p.ply, p.fen, v, now());
      if (!e) continue;
      inGame++;
      if (known.has(key)) continue;
      known.add(key);
      found.push(e);
      step();
    }
    out[g.id] = DONE;
    gamesDone++;
    step();
  }
  return finish('done');
}

/** Seřadí cvičení od nejnovější partie a ořízne seznam na MAX_OWN. */
export function sortOwn(items: OwnEndgame[]): OwnEndgame[] {
  return [...items].sort((x, y) => (x.date !== y.date ? (x.date > y.date ? -1 : 1) : x.id < y.id ? -1 : x.id > y.id ? 1 : 0)).slice(0, MAX_OWN);
}

/** Je tah v pozici přípustný? (poškozená data nesmí shodit seznam ani trenažér) */
function playable(fen: string, uci: string): boolean {
  try {
    new Chess(fen).move(parseUci(uci));
    return true;
  } catch {
    return false;
  }
}

/** Načtený stav z úložiště → platný stav (cokoli nečekaného se zahodí). */
export function cleanState(raw: unknown): OwnEndgameState {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const scanned: Record<string, number> = {};
  if (o.scanned && typeof o.scanned === 'object' && !Array.isArray(o.scanned))
    for (const [k, v] of Object.entries(o.scanned)) if (typeof v === 'number' && Number.isFinite(v)) scanned[k] = v;
  const items = (Array.isArray(o.items) ? o.items : []).filter(
    (e): e is OwnEndgame =>
      !!e &&
      typeof e === 'object' &&
      typeof e.id === 'string' &&
      typeof e.gameId === 'string' &&
      typeof e.fen === 'string' &&
      typeof e.played === 'string' &&
      typeof e.keep === 'string' &&
      (e.from === 'win' || e.from === 'draw') &&
      (e.to === 'draw' || e.to === 'loss') &&
      (e.me === 'w' || e.me === 'b') &&
      playable(e.fen, e.played) &&
      playable(e.fen, e.keep),
  );
  const int = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  for (const e of items) {
    e.date = typeof e.date === 'string' ? e.date : '';
    e.opponent = typeof e.opponent === 'string' ? e.opponent : '';
    e.ply = int(e.ply, 0);
    e.keeps = int(e.keeps, 1);
    e.at = int(e.at, 0);
    e.tries = int(e.tries, 0);
    e.solved = int(e.solved, 0);
    if (e.mate !== undefined && !(typeof e.mate === 'number' && e.mate > 0)) delete e.mate;
  }
  return { scanned, items: sortOwn(items) };
}

// ---------- texty a zadání pro trenažér ----------

const RESULT: Record<TbVerdict, string> = { win: 'výhra', draw: 'remíza', loss: 'prohra' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** „57. Kg4“ / „57… Kg4“ – číslo tahu podle pozice, zápis česky. */
export function moveLabel(fen: string, uci: string): string {
  const p = fen.split(' ');
  return `${p[5] ?? '1'}${p[1] === 'b' ? '…' : '.'} ${sanOf(fen, uci)}`;
}

/** „Výhra → remíza po 57. Kg4?“ */
export function ownSummary(e: OwnEndgame): string {
  return `${cap(RESULT[e.from])} → ${RESULT[e.to]} po ${moveLabel(e.fen, e.played)}?`;
}

export function formatDay(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  return y && m && day ? `${day}. ${m}. ${y}` : d;
}

/** Část adresy cvičení v trenažéru (#/trenink/koncovky/<tohle>); id partie může obsahovat cokoli. */
export function ownRoute(e: Pick<OwnEndgame, 'id'>): string {
  return `moje-${encodeURIComponent(e.id)}`;
}

/** Cvičení podle části adresy, nebo undefined. */
export function findOwn<T extends Pick<OwnEndgame, 'id'>>(items: T[], route: string | undefined): T | undefined {
  if (!route?.startsWith('moje-')) return undefined;
  return items.find((e) => ownRoute(e) === route || `moje-${e.id}` === route);
}

/** Zadání pro trenažér koncovek (stejný tvar jako připravené koncovky v content/endgames.ts). */
export interface EndgameTask {
  id: string;
  title: string;
  fen: string;
  /**
   * mat = dát mat do limitu; promote = proměnit pěšce a udržet rozhodující převahu; draw = udržet remízu;
   * win = nepustit výhru po daný počet tahů (mat nebo proměna s jistou výhrou cvičení ukončí dřív)
   */
  goal: 'mate' | 'promote' | 'draw' | 'win';
  moves: number;
  intro: string;
  idea: string[];
}

/** kolik tahů je potřeba výhru / remízu udržet, když se nehraje až do matu */
const HOLD_MOVES = 10;
/** do kolika tahů do matu se cvičení hraje až do matu */
const MATE_UP_TO = 8;

/** Cvičení z vlastní partie jako zadání pro trenažér. */
export function ownTask(e: OwnEndgame): EndgameTask {
  const played = moveLabel(e.fen, e.played);
  const keep = moveLabel(e.fen, e.keep);
  const others = e.keeps - 1;
  const what = e.from === 'win' ? 'Výhru' : 'Remízu';
  const toMate = e.from === 'win' && e.mate && e.mate <= MATE_UP_TO ? e.mate : 0;
  const goal: EndgameTask['goal'] = e.from === 'draw' ? 'draw' : toMate ? 'mate' : 'win';
  const moves = toMate ? toMate + Math.max(2, Math.ceil(toMate / 2)) : HOLD_MOVES;
  const task =
    goal === 'mate'
      ? `Tentokrát to dotáhni: dej mat do ${moves} tahů.`
      : goal === 'win'
        ? `Tentokrát výhru nepusť: udrž ji ${moves} tahů (mat nebo proměna pěšce s jistou výhrou cvičení ukončí dřív).`
        : `Tentokrát remízu udrž: vydrž ${moves} tahů.`;
  return {
    id: `moje-${e.id}`,
    title: e.from === 'win' ? 'Z tvé partie: dotáhni výhru' : 'Z tvé partie: udrž remízu',
    fen: e.fen,
    goal,
    moves,
    intro: `Tvoje partie z ${formatDay(e.date)} (${e.opponent}). ${e.from === 'win' ? 'Stál jsi na výhru' : 'Držel jsi remízu'}, ale po tahu **${played}?** z toho byla ${RESULT[e.to]}. ${task}`,
    idea: [
      `V partii přišlo **${played}?** – podle databáze koncovek je pak pozice ${e.to === 'draw' ? 'remízová' : 'prohraná'}.`,
      e.keeps <= 1
        ? `${what} tu drží jediný tah: **${keep}**.`
        : e.keeps <= 4
          ? `${what} tu drží **${keep}** a ještě ${others === 1 ? '1 další tah' : `${others} další tahy`}.`
          : `${what} tu drží ${e.keeps} tahů, například **${keep}**. Tah z partie mezi ně nepatří.`,
      e.from === 'win'
        ? 'Nespěchej. Před každým tahem se podívej, co soupeři zbývá: pat a ztráta posledního pěšce jsou nejčastější cesty, kterými výhra uteče.'
        : 'Hledej nejjednodušší obranu: pat, věčný šach, výměnu posledního soupeřova pěšce nebo postavení, kterým soupeřův král neprojde.',
    ],
  };
}
