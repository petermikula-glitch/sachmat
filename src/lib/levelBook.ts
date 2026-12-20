// „Co hrají hráči tvé úrovně“: statistika partií z otevřené databáze Lichess (public/data/book/<pásmo>.json)
// porovnaná s repertoárem hráče. Čistá logika bez úložiště a bez sítě.
//  - kritická místa repertoáru: pozice, kde je na tahu soupeř, s odpověďmi podle četnosti
//  - odpovědi, které repertoár (ani vlastní varianty) nepokrývá
//  - „pasti“: častý tah soupeře, po kterém hráčova strana statisticky skóruje výrazně líp
// Kniha obsahuje jen četnosti a výsledky partií (žádné hodnocení enginu) – texty proto mluví
// o statistice „v partiích hráčů tvé síly“, ne o tom, co je objektivně chyba.
import { Chess } from 'chess.js';
import type { RepLine } from '../content/repertoire';
import { BANDS, bookBand } from './human';

/** Tah v knize: SAN, počet partií, výhry bílého, remízy (starší soubory mají jen první dvě čísla). */
export type BookMove = [string, number, number?, number?];
export type LevelBook = Record<string, BookMove[]>;

export { BANDS };

/** Pásmo knihy pro odhad síly hráče (nejbližší z 900 / 1200 / 1500 / 1800). */
export function levelBand(rating: number): (typeof BANDS)[number] {
  return bookBand(rating);
}

// ---------- prahy ----------

/** pozice musí mít v knize aspoň tolik partií, aby se o ní dalo mluvit */
export const MIN_POSITION_GAMES = 50;
/** odpověď soupeře s menším podílem se v přehledu sloučí do „ostatní“ */
export const MIN_SHOWN_SHARE = 0.03;
/** nepokrytá odpověď se hlásí od tohoto podílu (a aspoň MIN_UNCOVERED_GAMES partií) */
export const MIN_UNCOVERED_SHARE = 0.05;
export const MIN_UNCOVERED_GAMES = 10;
/** past: tah hraje aspoň tolik soupeřů… */
export const TRAP_MIN_SHARE = 0.1;
/** …v aspoň tolika partiích… */
export const TRAP_MIN_GAMES = 40;
/** …a hráčova strana pak skóruje aspoň takhle… */
export const TRAP_MIN_SCORE = 0.55;
/** …a o tolik líp než po ostatních odpovědích (procentní body / 100) */
export const TRAP_MIN_SWING = 0.08;
/** hlavní tah (skoro každý ho hraje) past není – srovnání s ostatními by stálo na pár partiích */
export const TRAP_MAX_SHARE = 0.6;
/** ostatní odpovědi musí mít dohromady aspoň tolik partií, ať je s čím srovnávat */
export const TRAP_MIN_OTHER_GAMES = 40;
/** odpověď na past se bere jen z tahů s aspoň tolika partiemi */
export const ANSWER_MIN_GAMES = 15;

// ---------- pomocné ----------

/** Skóre strany `side` po tahu (0–1), nebo null, když kniha výsledky nemá. */
export function sideScore(m: BookMove, side: 'w' | 'b'): number | null {
  const [, n, w, d] = m;
  if (!n || w === undefined || d === undefined) return null;
  const white = (w + d / 2) / n;
  return side === 'w' ? white : 1 - white;
}

/** Má kniha výsledky partií? */
export function hasResults(book: LevelBook): boolean {
  const root = book[''];
  return !!root?.length && root[0].length >= 4;
}

/** „1.e4 e5 2.Jf3 Jc6“ v češtině; `first` = číslo prvního půltahu (0 = 1. tah bílého). */
export function czLine(sans: string[], first = 0): string {
  const L: Record<string, string> = { K: 'K', Q: 'D', R: 'V', B: 'S', N: 'J' };
  return sans
    .map((s, i) => {
      const p = first + i;
      const san = s.replace(/[KQRBN]/g, (c) => L[c]);
      if (p % 2 === 0) return `${p / 2 + 1}.${san}`;
      return i === 0 ? `${Math.floor(p / 2) + 1}…${san}` : san;
    })
    .join(' ');
}

function toUci(sans: string[]): string[] | null {
  const c = new Chess();
  const out: string[] = [];
  try {
    for (const s of sans) {
      const m = c.move(s);
      out.push(m.from + m.to + (m.promotion ?? ''));
    }
  } catch {
    return null;
  }
  return out;
}

/** Normalizovaný SAN (kvůli drobným rozdílům zápisu, např. chybějící „+“). */
const norm = (s: string) => s.replace(/[+#!?]/g, '');

// ---------- repertoár jako strom ----------

export interface RepPosition {
  /** tahy (SAN) od základního postavení – zároveň klíč do knihy */
  path: string[];
  /** odpovědi soupeře, na které repertoár něco má (normalizovaný SAN) */
  covered: Set<string>;
  /** varianty, které tudy vedou */
  lineIds: string[];
}

/**
 * Pozice z repertoáru, kde je na tahu soupeř (za hráče s barvou `side`):
 * u bílého po každém jeho tahu, u černého navíc základní postavení.
 */
export function repPositions(lines: RepLine[], side: 'w' | 'b'): RepPosition[] {
  const map = new Map<string, RepPosition>();
  for (const l of lines) {
    if (l.side !== side) continue;
    const moves = l.moves;
    // soupeř je na tahu v půltahu p, když p je liché (pro bílého) / sudé (pro černého)
    for (let p = side === 'w' ? 1 : 0; p <= moves.length; p += 2) {
      const path = moves.slice(0, p);
      const key = path.join(' ');
      let pos = map.get(key);
      if (!pos) map.set(key, (pos = { path, covered: new Set(), lineIds: [] }));
      if (!pos.lineIds.includes(l.id)) pos.lineIds.push(l.id);
      // poslední tah varianty je hráčův – odpověď soupeře za ním repertoár už neřeší
      if (p < moves.length) pos.covered.add(norm(moves[p]));
    }
  }
  return [...map.values()];
}

/** Pozice z `lines`, pokrytí ale podle `cover` (repertoár + vlastní varianty téže barvy). */
function positionsWithCover(lines: RepLine[], cover: RepLine[], side: 'w' | 'b'): RepPosition[] {
  const extra = new Map(repPositions(cover, side).map((p) => [p.path.join(' '), p]));
  return repPositions(lines, side).map((p) => {
    const e = extra.get(p.path.join(' '));
    return e ? { ...p, covered: new Set([...p.covered, ...e.covered]) } : p;
  });
}

/** Je pozice (tahy SAN) v repertoáru a hraje se z ní dál tah `san`? */
export function isCovered(lines: RepLine[], side: 'w' | 'b', path: string[], san: string): boolean {
  const key = path.join(' ');
  return repPositions(lines, side).some((p) => p.path.join(' ') === key && p.covered.has(norm(san)));
}

// ---------- odpovědi soupeře ----------

export interface ReplyStat {
  san: string;
  /** tah v UCI (pro odkaz do editoru) */
  uci: string;
  n: number;
  /** podíl partií (0–1) */
  share: number;
  /** skóre hráčovy strany po tahu (0–1), nebo null bez výsledků */
  score: number | null;
  covered: boolean;
}

export interface CriticalPoint {
  path: string[];
  /** cesta v UCI (pro editor) */
  uci: string[];
  /** partií v pozici celkem */
  total: number;
  /** odpovědi nad MIN_SHOWN_SHARE, podle četnosti */
  replies: ReplyStat[];
  /** podíl zbylých (sloučených) odpovědí */
  otherShare: number;
  /** odpovědi, které repertoár nepokrývá a jsou dost časté */
  uncovered: ReplyStat[];
  /** skóre hráčovy strany v pozici celkem */
  score: number | null;
  lineIds: string[];
}

function replies(book: LevelBook, pos: RepPosition, side: 'w' | 'b'): { list: ReplyStat[]; total: number } | null {
  const entry = book[pos.path.join(' ')];
  if (!entry?.length) return null;
  const total = entry.reduce((a, m) => a + m[1], 0);
  const base = toUci(pos.path);
  if (!base) return null;
  const c = new Chess();
  for (const s of pos.path) c.move(s);
  const list: ReplyStat[] = [];
  for (const m of entry) {
    let uci: string;
    try {
      const mv = new Chess(c.fen()).move(m[0]);
      uci = mv.from + mv.to + (mv.promotion ?? '');
    } catch {
      continue;
    }
    list.push({ san: m[0], uci, n: m[1], share: m[1] / total, score: sideScore(m, side), covered: pos.covered.has(norm(m[0])) });
  }
  return { list: list.sort((a, b) => b.n - a.n), total };
}

function weightedScore(list: ReplyStat[]): number | null {
  let n = 0;
  let s = 0;
  for (const r of list) {
    if (r.score === null) return null;
    n += r.n;
    s += r.score * r.n;
  }
  return n ? s / n : null;
}

/**
 * Kritická místa repertoáru (pozice z `lines`, pokrytí podle `cover` – typicky repertoár + vlastní varianty): pozice se soupeřem na tahu, kde má soupeř opravdu na výběr
 * (aspoň dvě odpovědi s podílem ≥ 5 %) nebo kde je častá odpověď mimo repertoár.
 * Seřazené podle toho, jak často na pozici v partiích dojde.
 */
export function criticalPoints(book: LevelBook, lines: RepLine[], side: 'w' | 'b', max = 8, cover: RepLine[] = lines): CriticalPoint[] {
  const out: CriticalPoint[] = [];
  for (const pos of positionsWithCover(lines, cover, side)) {
    const r = replies(book, pos, side);
    if (!r || r.total < MIN_POSITION_GAMES) continue;
    const shown = r.list.filter((x) => x.share >= MIN_SHOWN_SHARE).slice(0, 6);
    const uncovered = r.list.filter((x) => !x.covered && x.share >= MIN_UNCOVERED_SHARE && x.n >= MIN_UNCOVERED_GAMES);
    const choices = r.list.filter((x) => x.share >= 0.05).length;
    if (choices < 2 && !uncovered.length) continue;
    // nepokrytá odpověď musí být vidět i mimo prvních šest
    for (const u of uncovered) if (!shown.includes(u)) shown.push(u);
    out.push({
      path: pos.path,
      uci: toUci(pos.path) ?? [],
      total: r.total,
      replies: shown,
      otherShare: Math.max(0, 1 - shown.reduce((a, x) => a + x.share, 0)),
      uncovered,
      score: weightedScore(r.list),
      lineIds: pos.lineIds,
    });
  }
  return out.sort((a, b) => b.total - a.total || a.path.length - b.path.length).slice(0, max);
}

// ---------- pasti ----------

export interface Trap {
  path: string[];
  uci: string[];
  reply: ReplyStat;
  /** skóre hráčovy strany po ostatních odpovědích */
  othersScore: number;
  /** o kolik líp hráč po pasti skóruje (0–1) */
  swing: number;
  /** nejlepší statistická odpověď hráče po pasti (z knihy), nebo tah z repertoáru */
  answer: { san: string; uci: string; n: number; score: number | null; fromRep: boolean } | null;
  /** varianta repertoáru, která past obsahuje (pro trénink), jinak null */
  lineId: string | null;
}

/**
 * Pasti na úrovni hráče: v pozici z repertoáru (soupeř na tahu) tah, který hraje aspoň 10 % soupeřů
 * (aspoň 40 partií), ale ne víc než 60 %, a hráčova strana po něm skóruje ≥ 55 % a aspoň o 8 bodů líp
 * než po ostatních odpovědích (ty musí mít dohromady aspoň 40 partií).
 * Bez výsledků v knize žádné pasti (nic si nevymýšlíme).
 */
export function findTraps(book: LevelBook, lines: RepLine[], side: 'w' | 'b', max = 5, cover: RepLine[] = lines): Trap[] {
  if (!hasResults(book)) return [];
  const out: Trap[] = [];
  const mine = cover.filter((l) => l.side === side);
  for (const pos of positionsWithCover(lines, cover, side)) {
    const r = replies(book, pos, side);
    if (!r || r.total < MIN_POSITION_GAMES) continue;
    for (const reply of r.list) {
      if (reply.share < TRAP_MIN_SHARE || reply.share > TRAP_MAX_SHARE || reply.n < TRAP_MIN_GAMES || reply.score === null) continue;
      const rest = r.list.filter((x) => x !== reply);
      if (rest.reduce((a, x) => a + x.n, 0) < TRAP_MIN_OTHER_GAMES) continue;
      const others = weightedScore(rest);
      if (others === null) continue;
      const swing = reply.score - others;
      if (reply.score < TRAP_MIN_SCORE || swing < TRAP_MIN_SWING) continue;
      const after = [...pos.path, reply.san];
      // odpověď: z repertoáru, jinak statisticky nejlepší častý tah z knihy
      const line = mine.find((l) => l.moves.length > after.length && after.every((s, i) => norm(l.moves[i]) === norm(s)));
      let answer: Trap['answer'] = null;
      const next = book[after.join(' ')] ?? [];
      const c = new Chess();
      for (const s of after) c.move(s);
      if (line) {
        const san = line.moves[after.length];
        const bm = next.find((m) => norm(m[0]) === norm(san));
        const mv = new Chess(c.fen()).move(san);
        answer = { san: mv.san, uci: mv.from + mv.to + (mv.promotion ?? ''), n: bm?.[1] ?? 0, score: bm ? sideScore(bm, side) : null, fromRep: true };
      } else {
        const best = next
          .filter((m) => m[1] >= ANSWER_MIN_GAMES && sideScore(m, side) !== null)
          .sort((a, b) => sideScore(b, side)! - sideScore(a, side)! || b[1] - a[1])[0];
        if (best) {
          try {
            const mv = new Chess(c.fen()).move(best[0]);
            answer = { san: mv.san, uci: mv.from + mv.to + (mv.promotion ?? ''), n: best[1], score: sideScore(best, side), fromRep: false };
          } catch {
            answer = null;
          }
        }
      }
      out.push({ path: pos.path, uci: toUci(pos.path) ?? [], reply, othersScore: others, swing, answer, lineId: line?.id ?? null });
    }
  }
  return out.sort((a, b) => b.swing * b.reply.n - a.swing * a.reply.n).slice(0, max);
}

/** „38 %“ */
export const pct = (x: number) => `${Math.round(x * 100)} %`;
