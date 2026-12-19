// Databáze koncovek (Lichess tablebase, do 7 figur): přesný výsledek pozice místo odhadu motoru.
// Funguje jen s připojením; bez něj (nebo při chybě) vrací null a posuzuje se dál motorem.

export type TbVerdict = 'win' | 'draw' | 'loss';

const cache = new Map<string, TbVerdict | null>();
const URL_BASE = 'https://tablebase.lichess.ovh/standard?fen=';
const MAX_PIECES = 7;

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
  const key = fen.split(' ').slice(0, 4).join(' ');
  if (cache.has(key)) return cache.get(key)!;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(URL_BASE + encodeURIComponent(fen.replace(/ /g, '_')).replace(/%2F/g, '/'), { signal: ctrl.signal });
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
