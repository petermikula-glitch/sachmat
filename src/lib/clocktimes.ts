// Čas na tah u partií z Lichess a Chess.com: z údajů hodin (zbývající čas po každém tahu) dopočítá,
// kolik hráč nad tahem strávil. Čistá logika bez sítě a úložiště. Chybějící nebo neúplné údaje
// znamenají prostě „bez časů“ (undefined) – rozbor partie se tím nemění.

/** tempo partie ve vteřinách: základní čas a přídavek za tah */
export interface TimeControl {
  initial: number;
  increment: number;
}

/**
 * Tempo z hlavičky PGN `TimeControl` nebo z pole `time_control` Chess.com: „600+5“, „180“.
 * Korespondenční partie („1/259200“ = tah za tři dny), partie bez hodin („-“, „?“) a složená tempa
 * („40/7200:3600“) vrací null – čas na tah u nich nedává smysl nebo nejde spolehlivě dopočítat.
 */
export function parseTimeControl(tc: unknown): TimeControl | null {
  if (typeof tc !== 'string') return null;
  const m = /^(\d+(?:\.\d+)?)(?:\+(\d+(?:\.\d+)?))?$/.exec(tc.trim());
  if (!m) return null;
  const initial = Number(m[1]);
  const increment = m[2] ? Number(m[2]) : 0;
  if (!(initial > 0) && !(increment > 0)) return null;
  return { initial, increment };
}

/** Zbývající čas (ms) z komentáře `[%clk 0:09:58.3]`; null, když v textu není. */
export function parseClk(text: string): number | null {
  const m = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\s*\]/.exec(text);
  if (!m) return null;
  const ms = Math.round((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000);
  return Number.isFinite(ms) ? ms : null;
}

/** Hodnota hlavičky PGN (`[TimeControl "600+5"]`), nebo null. */
export function pgnHeader(pgn: string, name: string): string | null {
  const m = new RegExp(`\\[\\s*${name}\\s+"([^"]*)"\\s*\\]`).exec(pgn);
  return m ? m[1] : null;
}

const RESULT = /^(1-0|0-1|1\/2-1\/2|\*)$/;

/**
 * Údaje hodin z PGN: zbývající čas (ms) po každém půltahu hlavní varianty (null, kde komentář chybí).
 * Čte komentáře `{ [%clk 0:05:00] }` (Lichess) i `{[%clk 0:09:58.3]}` (Chess.com).
 */
export function pgnClocks(pgn: string): (number | null)[] {
  // hlavičky pryč – zbyde zápis tahů
  const body = pgn.replace(/^\s*\[\s*\w+\s+".*"\s*\]\s*$/gm, ' ');
  const out: (number | null)[] = [];
  let depth = 0;
  for (const m of body.matchAll(/\{([^}]*)\}|\(|\)|[^\s{}()]+/g)) {
    const tok = m[0];
    if (tok === '(') depth++;
    else if (tok === ')') depth = Math.max(0, depth - 1);
    else if (depth) continue;
    else if (tok[0] === '{') {
      const clk = parseClk(m[1]);
      if (clk !== null && out.length && out[out.length - 1] === null) out[out.length - 1] = clk;
    } else {
      // „12.“, „12...“ i „12.e4“ bez mezery; značky hodnocení ($1, !?) a výsledek nejsou tahy
      const mv = tok.replace(/^\d+\.+/, '');
      if (!mv || mv[0] === '$' || RESULT.test(mv) || /^[!?]+$/.test(mv)) continue;
      out.push(null);
    }
  }
  return out;
}

/**
 * Čas strávený nad každým půltahem (ms) ze zbývajících časů po tazích:
 * strávený čas = předchozí stav hodin téhož hráče + přídavek − stav po tahu; u prvního tahu hráče
 * základní čas − stav po tahu. Záporné hodnoty (vyrovnání zpoždění sítě) se zaokrouhlí na nulu.
 * Půltah bez údaje (nebo bez předchozího údaje téhož hráče) má null.
 * Vrací undefined, když tempo není známé nebo není změřený žádný tah.
 */
export function spentTimes(clocks: readonly (number | null | undefined)[] | null | undefined, tc: TimeControl | null, plies: number): (number | null)[] | undefined {
  if (!tc || !Array.isArray(clocks) || !clocks.length) return undefined;
  const inc = tc.increment * 1000;
  const init = tc.initial * 1000;
  const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const out: (number | null)[] = [];
  let any = false;
  for (let i = 0; i < plies; i++) {
    const cur = clocks[i];
    if (!valid(cur)) {
      out.push(null);
      continue;
    }
    let spent: number | null;
    if (i < 2) {
      // první tah hráče: některé servery přídavek připíšou hned (stav je pak nad základním časem)
      spent = init - cur;
      if (spent < 0) spent += inc;
    } else {
      const prev = clocks[i - 2];
      spent = valid(prev) ? prev + inc - cur : null;
    }
    if (spent !== null) {
      spent = Math.max(0, Math.round(spent));
      any = true;
    }
    out.push(spent);
  }
  return any ? out : undefined;
}

/** Údaje hodin z PGN, jen když sedí na počet tahů partie (jinak by se časy přiřadily jiným tahům). */
function alignedPgnClocks(pgn: string, plies: number): (number | null)[] | null {
  const clocks = pgnClocks(pgn);
  return clocks.length === plies ? clocks : null;
}

/** Nechá jen časy vlastních tahů (soupeřovy = null), jak je čeká rozbor tempa. `first` = kdo táhl první půltah. */
export function ownTimes(spent: (number | null)[] | undefined, myColor: 'w' | 'b', first: 'w' | 'b' = 'w'): (number | null)[] | undefined {
  if (!spent) return undefined;
  const mine = myColor === first ? 0 : 1;
  const out = spent.map((t, i) => (i % 2 === mine ? t : null));
  return out.some((t) => t !== null) ? out : undefined;
}

/** Stav hodin před vlastními tahy a základní čas partie – pro rozpoznání časové tísně (lib/tempo troubleStats). */
export interface ClockBefore {
  /** kolik času (ms) měl hráč na hodinách, když na tah přišel; soupeřovy tahy a neznámé = null */
  before: (number | null)[];
  /** základní čas partie (ms) */
  initialMs: number;
}

/**
 * Stav hodin hráče před každým jeho tahem: před prvním tahem základní čas, jinak stav po jeho předchozím tahu
 * (včetně přídavku, který server připsal). Vrací undefined, když tempo nebo údaje hodin chybí.
 */
export function clockBefore(clocks: readonly (number | null | undefined)[] | null | undefined, tc: TimeControl | null, plies: number, myColor: 'w' | 'b', first: 'w' | 'b' = 'w'): ClockBefore | undefined {
  if (!tc || !Array.isArray(clocks) || !clocks.length || !(tc.initial > 0)) return undefined;
  const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const mine = myColor === first ? 0 : 1;
  const initialMs = tc.initial * 1000;
  const before: (number | null)[] = [];
  let any = false;
  for (let i = 0; i < plies; i++) {
    if (i % 2 !== mine) {
      before.push(null);
      continue;
    }
    const v = i < 2 ? initialMs : clocks[i - 2];
    if (valid(v)) any = true;
    before.push(valid(v) ? v : null);
  }
  return any ? { before, initialMs } : undefined;
}

/** partie z Lichess (JSON s `clocks=true`); stačí pole, která se čtou */
export interface LichessClockGame {
  speed?: string;
  /** zbývající čas v setinách vteřiny po každém půltahu */
  clocks?: unknown;
  clock?: { initial?: unknown; increment?: unknown } | null;
  pgn?: string;
  /** `berserk: true` = hráč si v turnaji půlil čas a vzdal se přídavku */
  players?: { white?: { berserk?: unknown } | null; black?: { berserk?: unknown } | null } | null;
}

/**
 * Časy vlastních tahů partie z Lichess. Bere pole `clocks` (setiny vteřiny), jinak komentáře `[%clk]` v PGN.
 * Korespondenční partie a partie bez hodin vrací undefined – stejně jako partie, kde hráč zvolil „berserk“
 * (jeho hodiny pak neodpovídají tempu partie a časy by vyšly špatně).
 */
export function lichessTimes(g: LichessClockGame, plies: number, myColor: 'w' | 'b', first: 'w' | 'b' = 'w'): (number | null)[] | undefined {
  const c = lichessClocks(g, plies, myColor);
  return c ? ownTimes(spentTimes(c.clocks, c.tc, plies), myColor, first) : undefined;
}

/** Tempo a stavy hodin (ms po každém půltahu) partie z Lichess; null = bez hodin, korespondenční nebo berserk. */
function lichessClocks(g: LichessClockGame, plies: number, myColor: 'w' | 'b'): { tc: TimeControl; clocks: (number | null)[] | null } | null {
  if (!g || g.speed === 'correspondence') return null;
  if (g.players?.[myColor === 'w' ? 'white' : 'black']?.berserk) return null;
  let tc: TimeControl | null = null;
  const c = g.clock;
  if (c && typeof c.initial === 'number' && c.initial >= 0 && Number.isFinite(c.initial)) {
    const increment = typeof c.increment === 'number' && c.increment >= 0 && Number.isFinite(c.increment) ? c.increment : 0;
    if (c.initial > 0 || increment > 0) tc = { initial: c.initial, increment };
  }
  tc ??= typeof g.pgn === 'string' ? parseTimeControl(pgnHeader(g.pgn, 'TimeControl')) : null;
  if (!tc) return null;
  let clocks: (number | null)[] | null = null;
  if (Array.isArray(g.clocks) && g.clocks.length) clocks = g.clocks.map((v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v * 10 : null));
  else if (typeof g.pgn === 'string') clocks = alignedPgnClocks(g.pgn, plies);
  return { tc, clocks };
}

/** Stav hodin před vlastními tahy partie z Lichess (pro časovou tíseň). */
export function lichessClockBefore(g: LichessClockGame, plies: number, myColor: 'w' | 'b', first: 'w' | 'b' = 'w'): ClockBefore | undefined {
  const c = lichessClocks(g, plies, myColor);
  return c ? clockBefore(c.clocks, c.tc, plies, myColor, first) : undefined;
}

/** partie z Chess.com (měsíční archiv); stačí pole, která se čtou */
export interface ChessComClockGame {
  pgn?: string;
  /** „600+5“, „180“, u korespondenčních „1/259200“ */
  time_control?: unknown;
  time_class?: string;
}

/** Časy vlastních tahů partie z Chess.com (komentáře `[%clk]` v PGN). Korespondenční („daily“) partie vrací undefined. */
export function chesscomTimes(g: ChessComClockGame, plies: number, myColor: 'w' | 'b', first: 'w' | 'b' = 'w'): (number | null)[] | undefined {
  if (!g || g.time_class === 'daily' || typeof g.pgn !== 'string') return undefined;
  const tc = parseTimeControl(g.time_control) ?? parseTimeControl(pgnHeader(g.pgn, 'TimeControl'));
  if (!tc) return undefined;
  return ownTimes(spentTimes(alignedPgnClocks(g.pgn, plies), tc, plies), myColor, first);
}

/** Stav hodin před vlastními tahy partie z Chess.com (pro časovou tíseň). */
export function chesscomClockBefore(g: ChessComClockGame, plies: number, myColor: 'w' | 'b', first: 'w' | 'b' = 'w'): ClockBefore | undefined {
  if (!g || g.time_class === 'daily' || typeof g.pgn !== 'string') return undefined;
  const tc = parseTimeControl(g.time_control) ?? parseTimeControl(pgnHeader(g.pgn, 'TimeControl'));
  return clockBefore(alignedPgnClocks(g.pgn, plies), tc, plies, myColor, first);
}
