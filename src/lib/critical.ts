// „Čas tam, kde se rozhoduje“: které pozice jsou rozhodující (kritické), kolik času v nich hráč stráví
// a kolik chyb v nich udělá. Čistá logika bez prohlížeče – testy v tests/critical.test.ts.
//
// Pravidlo kritické pozice (hráč je na tahu, rozbor enginu se dvěma nejlepšími tahy):
//  1) Hráč má vynucený mat nejvýš na CRIT_MATE tahů.
//  2) Nejlepší varianta vyhrává materiál: po prvních tazích varianty (nejvýš 4 půltahy, končí se soupeřovou
//     odpovědí) má hráč aspoň o CRIT_GAIN pěšce víc než před soupeřovým posledním tahem. Proti stavu před
//     soupeřovým tahem proto, aby se prosté dobrání po výměně nepočítalo jako zisk.
//  3) Mezi nejlepším a druhým nejlepším tahem je propast: šance na výhru (winPct) klesne aspoň o CRIT_GAP %
//     (stejná data jako „skvělý tah“ v coach.ts). Výjimka: nejlepší tah jen dobírá figuru na poli, kde soupeř
//     právě bral – takové dobrání vidí každý a přemýšlení nepotřebuje.
// Pozice s jediným legálním tahem kritická není (není o čem rozhodovat).
import { Chess, type Color, type PieceSymbol } from 'chess.js';
import type { Analysis } from './engine';
import { VALUE, parseUci, tryMove, winPct } from './chessutil';
import { MAX_MOVE_MS, secText } from './tempo';

/** o kolik % šance na výhru musí být druhý nejlepší tah horší */
export const CRIT_GAP = 15;
/** kolik pěšců musí nejlepší varianta vyhrát */
export const CRIT_GAIN = 2;
/** vlastní mat nejvýš na tolik tahů */
export const CRIT_MATE = 3;

/** Materiál hráče `me` minus soupeřův (pěšec 1, jezdec a střelec 3, věž 5, dáma 9). */
export function materialBalance(fen: string, me: Color): number {
  const board = fen.split(' ')[0];
  let sum = 0;
  for (const ch of board) {
    const t = ch.toLowerCase() as PieceSymbol;
    if (!(t in VALUE) || t === 'k') continue;
    const white = ch !== t;
    sum += (white === (me === 'w') ? 1 : -1) * VALUE[t];
  }
  return sum;
}

/** Soupeřův poslední tah: pozice před ním a tah (UCI). */
export interface PrevMove {
  fen: string;
  uci: string;
}

/** Je pozice `fen` (hráč na tahu) rozhodující? `a` = rozbor pozice, ideálně se dvěma variantami (multipv 2). */
export function isCritical(fen: string, a: Analysis, prev?: PrevMove | null): boolean {
  const l1 = a.lines[0];
  if (!l1 || !a.bestmove) return false;
  const me = fen.split(' ')[1] as Color;
  let pos: Chess;
  try {
    pos = new Chess(fen);
  } catch {
    return false;
  }
  if (pos.moves().length < 2) return false;
  // 1) vlastní mat na dosah
  const mate = l1.score.mate;
  if (mate !== undefined && (me === 'w' ? mate : -mate) > 0 && Math.abs(mate) <= CRIT_MATE) return true;
  // 2) nejlepší varianta vyhrává materiál (proti stavu před soupeřovým posledním tahem)
  const prevOk = prev ? tryMove(prev.fen, prev.uci) : null;
  const base = prevOk ? materialBalance(prev!.fen, me) : materialBalance(fen, me);
  const pv = l1.pv?.length ? l1.pv : [a.bestmove];
  let k = Math.min(4, pv.length);
  if (k > 1 && k % 2) k--;
  const c = new Chess(fen);
  let played = 0;
  for (const u of pv.slice(0, k)) {
    try {
      c.move(parseUci(u));
      played++;
    } catch {
      break;
    }
  }
  if (played && materialBalance(c.fen(), me) - base >= CRIT_GAIN) return true;
  // 3) propast mezi nejlepším a druhým nejlepším tahem
  const l2 = a.lines[1];
  if (!l2) return false;
  if (winPct(l1.score, me) - winPct(l2.score, me) < CRIT_GAP) return false;
  if (prevOk?.move.captured) {
    const best = tryMove(fen, a.bestmove);
    if (best?.move.captured && best.move.to === prevOk.move.to) return false;
  }
  return true;
}

// ---------- čas a chyby v rozhodujících chvílích ----------

interface ReviewLike {
  cls: string;
  crit?: boolean;
}

const isError = (cls: string) => cls === 'mistake' || cls === 'blunder';

export interface CritStats {
  /** vlastní tahy v rozhodujících pozicích */
  crit: number;
  /** z nich chyby a hrubé chyby */
  critErr: number;
  /** chyby a hrubé chyby celkem */
  errors: number;
  /** tahy se změřeným časem: rozhodující / klidné */
  critTimed: number;
  quietTimed: number;
  /** průměrný čas (ms) nad rozhodujícími / klidnými tahy; null bez změřených tahů */
  critMs: number | null;
  quietMs: number | null;
}

/**
 * Rozhodující chvíle v jedné partii: kolik jich bylo, kolik chyb v nich vzniklo a kolik času hráč nad nimi
 * strávil proti ostatním tahům. `times[i]` = čas (ms) nad tahem na půltahu i. Rozbor bez příznaku `crit`
 * (starší verze) se počítá jako klidný tah.
 */
export function critStats(reviews: (ReviewLike | null | undefined)[], times?: (number | null | undefined)[]): CritStats {
  const s = { crit: 0, critErr: 0, errors: 0, critTimed: 0, quietTimed: 0 };
  let critSum = 0;
  let quietSum = 0;
  reviews.forEach((r, i) => {
    if (!r) return;
    const err = isError(r.cls);
    if (err) s.errors++;
    if (r.crit) {
      s.crit++;
      if (err) s.critErr++;
    }
    const t = times?.[i];
    if (typeof t !== 'number' || !(t >= 0)) return;
    const ms = Math.min(t, MAX_MOVE_MS);
    if (r.crit) {
      s.critTimed++;
      critSum += ms;
    } else {
      s.quietTimed++;
      quietSum += ms;
    }
  });
  return {
    ...s,
    critMs: s.critTimed ? Math.round(critSum / s.critTimed) : null,
    quietMs: s.quietTimed ? Math.round(quietSum / s.quietTimed) : null,
  };
}

/** „z“ / „ze“ před číslovkou (ze dvou, ze tří, z pěti, ze sedmi…) */
export function zOf(n: number): string {
  const ze = new Set([2, 3, 4, 6, 7, 12, 13, 14, 16, 17, 20]);
  return ze.has(n) || (n > 20 && n < 30) ? 'ze' : 'z';
}

/** Jak se čas v rozhodujících chvílích liší od klidných: krátké hodnocení. */
function timeVerdict(critMs: number, quietMs: number): string {
  const q = secText(quietMs);
  const ratio = critMs / Math.max(1, quietMs);
  if (ratio < 0.8) return `dokonce kratší dobu než v klidných (${q})`;
  if (ratio < 1.3) return `stejně krátce jako v klidných (${q})`;
  if (ratio < 2) return `o něco déle než v klidných (${q})`;
  return `víc než v klidných (${q}) – přesně tak`;
}

/**
 * Jedna věta po partii: čas a chyby v rozhodujících chvílích. Jen z partie se změřeným časem
 * (aspoň 1 rozhodující a 3 klidné tahy s časem), jinak null.
 */
export function critSentence(s: CritStats | null): string | null {
  if (!s || !s.crit || s.critMs === null || s.quietMs === null || s.critTimed < 1 || s.quietTimed < 3) return null;
  const when = s.crit === 1 ? 'V jediné rozhodující chvíli' : `V rozhodujících chvílích (${s.crit})`;
  const avg = s.critTimed === 1 ? '' : 'průměrně ';
  let out = `${when} jsi přemýšlel ${avg}${secText(s.critMs)} – ${timeVerdict(s.critMs, s.quietMs)}.`;
  if (s.critErr) {
    const e = s.errors;
    out +=
      e === 1
        ? ' Právě tam vznikla tvoje jediná chyba.'
        : s.critErr === e
          ? e < 5
            ? ` Právě tam vznikly všechny ${e} chyby.`
            : ` Právě tam vzniklo všech ${e} chyb.`
          : ` Právě tam ${s.critErr === 1 ? 'vznikla 1' : s.critErr < 5 ? `vznikly ${s.critErr}` : `vzniklo ${s.critErr}`} ${zOf(e)} ${e} chyb.`;
  } else if (s.errors) out += ' V žádné z nich jsi nechyboval – chyby přišly jinde.';
  else out += ' A v žádné z nich jsi nechyboval.';
  return out;
}

/** Souhrnné údaje rozhodujících chvil v záznamu historie partií (sachmat.history). */
export interface CritRecord {
  critN?: number;
  critErr?: number;
  critT?: number;
  critMs?: number;
  quietT?: number;
  quietMs?: number;
}

/** Pole záznamu historie z rozboru jedné partie (vždy aspoň počty; časy jen když jsou změřené). */
export function critRecord(s: CritStats): CritRecord {
  return {
    critN: s.crit,
    critErr: s.critErr,
    ...(s.critMs !== null ? { critT: s.critTimed, critMs: s.critMs } : {}),
    ...(s.quietMs !== null ? { quietT: s.quietTimed, quietMs: s.quietMs } : {}),
  };
}

export interface CritSummary {
  games: number;
  crit: number;
  critErr: number;
  /** podíl chyb v rozhodujících chvílích (%) */
  errPct: number;
  /** průměrné časy přes partie (vážené počtem tahů); null, když je změřených tahů málo */
  critMs: number | null;
  quietMs: number | null;
}

/** Kolik partií a rozhodujících chvil musí být, aby souhrn v profilu něco tvrdil. */
export const CRIT_MIN_GAMES = 3;
export const CRIT_MIN_MOMENTS = 6;

/** Souhrn přes poslední partie (profil). Bere jen záznamy z verze, která rozhodující chvíle zná. */
export function critSummary(recs: CritRecord[]): CritSummary | null {
  const list = recs.filter((r) => typeof r.critN === 'number');
  let crit = 0;
  let critErr = 0;
  let ct = 0;
  let cs = 0;
  let qt = 0;
  let qs = 0;
  for (const r of list) {
    crit += r.critN ?? 0;
    critErr += Math.min(r.critErr ?? 0, r.critN ?? 0);
    if (r.critT && typeof r.critMs === 'number') {
      ct += r.critT;
      cs += r.critMs * r.critT;
    }
    if (r.quietT && typeof r.quietMs === 'number') {
      qt += r.quietT;
      qs += r.quietMs * r.quietT;
    }
  }
  if (list.length < CRIT_MIN_GAMES || crit < CRIT_MIN_MOMENTS) return null;
  const timed = ct >= 5 && qt >= 10;
  return {
    games: list.length,
    crit,
    critErr,
    errPct: Math.round((critErr / crit) * 100),
    critMs: timed ? Math.round(cs / ct) : null,
    quietMs: timed ? Math.round(qs / qt) : null,
  };
}

/** „v“ / „ve“ před číslovkou v 6. pádě (ve dvou, ve třech, v pěti, ve sedmi…) */
export function vOf(n: number): string {
  const ve = new Set([2, 3, 4, 7, 12, 13, 14, 17, 20]);
  return ve.has(n) || (n > 20 && n < 30) ? 've' : 'v';
}

/** Věta do profilu ze souhrnu. */
export function critSummaryText(s: CritSummary): string {
  const errs = s.critErr
    ? `Chyboval jsi ${vOf(s.critErr)} ${s.critErr} ${zOf(s.crit)} ${s.crit} rozhodujících chvil (${s.errPct} %)`
    : `Nechyboval jsi v žádné ${zOf(s.crit)} ${s.crit} rozhodujících chvil`;
  const time =
    s.critMs !== null && s.quietMs !== null ? ` Přemýšlíš v nich průměrně ${secText(s.critMs)}, ${timeVerdict(s.critMs, s.quietMs)}.` : '';
  const advice =
    s.errPct >= SIGNAL_ERR_PCT
      ? ' Když trenér ukáže „⚑ Tady se rozhoduje“, zpomal a projdi šachy, braní a hrozby.'
      : ' Rozhodující chvíle zvládáš dobře.';
  return `${errs} v posledních ${s.games} partiích.${time}${advice}`;
}

// ---------- signál „Tady se rozhoduje“ v partii s trenérem (s ubývající pomocí) ----------

/** z kolika posledních partií se počítá, jestli hráč signál ještě potřebuje */
export const SIGNAL_GAMES = 5;
/** signál se ukazuje, dokud hráč chybuje aspoň v tolika procentech rozhodujících chvil */
export const SIGNAL_ERR_PCT = 30;

/**
 * Má trenér v partii ukazovat „Tady se rozhoduje“? Ano, dokud z posledních SIGNAL_GAMES partií (se známými
 * rozhodujícími chvílemi) neplyne, že je hráč zvládá: při málo datech (méně než 3 partie nebo 6 chvil)
 * signál svítí, jinak jen když chyboval aspoň v SIGNAL_ERR_PCT % z nich. Záznamy jsou od nejstarších.
 */
export function critSignalNeeded(recs: CritRecord[]): boolean {
  const last = recs.filter((r) => typeof r.critN === 'number').slice(-SIGNAL_GAMES);
  const crit = last.reduce((s, r) => s + (r.critN ?? 0), 0);
  const err = last.reduce((s, r) => s + Math.min(r.critErr ?? 0, r.critN ?? 0), 0);
  if (last.length < CRIT_MIN_GAMES || crit < CRIT_MIN_MOMENTS) return true;
  return (err / crit) * 100 >= SIGNAL_ERR_PCT;
}
