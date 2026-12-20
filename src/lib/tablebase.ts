// Databáze koncovek (Lichess tablebase, do 7 figur): přesný výsledek pozice místo odhadu motoru.
// Funguje jen s připojením; bez něj (nebo při chybě) vrací null a posuzuje se dál motorem.

export type TbVerdict = 'win' | 'draw' | 'loss';

const cache = new Map<string, TbVerdict | null>();
const URL_BASE = 'https://tablebase.lichess.ovh/standard?fen=';
/** nejvíc figur (včetně králů), pro které databáze zná přesný výsledek */
export const MAX_PIECES = 7;

const urlFor = (fen: string) => URL_BASE + encodeURIComponent(fen.replace(/ /g, '_')).replace(/%2F/g, '/');
const keyOf = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

export function pieceCount(fen: string): number {
  return (fen.split(' ')[0].match(/[a-zA-Z]/g) ?? []).length;
}

/**
 * Převede kategorii z databáze (pohled strany na tahu) na výhru / remízu / prohru.
 * „Prokletá výhra“ a „požehnaná prohra“ jsou kvůli pravidlu 50 tahů remízy; nejisté kategorie = neznámo.
 */
export function verdictOf(category: unknown): TbVerdict | null {
  switch (category) {
    case 'win':
      return 'win';
    case 'loss':
      return 'loss';
    case 'draw':
    case 'cursed-win':
    case 'blessed-loss':
      return 'draw';
    default:
      return null;
  }
}

/** Výsledek z pohledu hráče `me`, když databáze říká `v` pro stranu na tahu `turn`. */
export function forPlayer(v: TbVerdict, turn: 'w' | 'b', me: 'w' | 'b'): TbVerdict {
  if (turn === me || v === 'draw') return v;
  return v === 'win' ? 'loss' : 'win';
}

/**
 * Přesný výsledek pozice z pohledu strany na tahu, nebo null (moc figur, bez připojení, chyba, vypršel čas).
 */
export async function tbProbe(fen: string, timeoutMs = 2500): Promise<TbVerdict | null> {
  if (pieceCount(fen) > MAX_PIECES) return null;
  const key = keyOf(fen);
  if (cache.has(key)) return cache.get(key)!;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(urlFor(fen), { signal: ctrl.signal });
    if (!res.ok) return null;
    const v = verdictOf(((await res.json()) as { category?: unknown }).category);
    cache.set(key, v);
    return v;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Tah z databáze: kategorie i vzdálenosti platí z pohledu strany, která je na tahu PO tomto tahu. */
export interface TbMove {
  uci: string;
  san?: string;
  category?: unknown;
  /** půltahy do proměny / braní (se znaménkem) */
  dtz?: number | null;
  /** půltahy do matu (se znaménkem); u pozic se 6–7 figurami často chybí */
  dtm?: number | null;
  checkmate?: boolean;
}

/** Celá odpověď databáze na pozici: výsledek strany na tahu a všechny její tahy. */
export interface TbPosition {
  category?: unknown;
  dtz?: number | null;
  dtm?: number | null;
  moves: TbMove[];
}

/**
 * Proč databáze neodpověděla: bez připojení / moc dotazů (zpomal) / chyba spojení nebo serveru /
 * pozici databáze nezná (moc figur, nepřípustná pozice).
 */
export type TbProblem = 'offline' | 'limit' | 'error' | 'unknown';
export type TbAnswer = { ok: true; pos: TbPosition } | { ok: false; reason: TbProblem };

/**
 * Celá odpověď databáze (výsledek + tahy). Na rozdíl od `tbProbe` říká i důvod, proč odpověď není –
 * hromadné prohledávání partií podle něj pozná, kdy má přestat.
 */
export async function tbLookup(fen: string, timeoutMs = 6000): Promise<TbAnswer> {
  if (pieceCount(fen) > MAX_PIECES) return { ok: false, reason: 'unknown' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, reason: 'offline' };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(urlFor(fen), { signal: ctrl.signal });
    if (res.status === 429) return { ok: false, reason: 'limit' };
    if (res.status === 400 || res.status === 404) return { ok: false, reason: 'unknown' };
    if (!res.ok) return { ok: false, reason: 'error' };
    const data = (await res.json()) as Partial<TbPosition> | null;
    if (!data || typeof data !== 'object') return { ok: false, reason: 'error' };
    const pos: TbPosition = { category: data.category, dtz: data.dtz ?? null, dtm: data.dtm ?? null, moves: Array.isArray(data.moves) ? data.moves : [] };
    // trenažér se na stejnou pozici už ptát nemusí
    const v = verdictOf(pos.category);
    if (v) cache.set(keyOf(fen), v);
    return { ok: true, pos };
  } catch {
    return { ok: false, reason: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error' };
  } finally {
    clearTimeout(t);
  }
}
