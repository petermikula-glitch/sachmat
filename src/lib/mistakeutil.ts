// Moje chyby: čisté pomocné funkce (bez úložiště), aby šly testovat.

/** Pozice bez ohledu na čísla tahů – podle ní se pozná „stejná chyba“. */
export function posKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

/** pozice → den, kdy ji hráč z Mých chyb odstranil */
export type Removed = Record<string, string>;

/**
 * Vyřadí pozice, které hráč odstranil. Bez toho by se smazaná pozice při synchronizaci vrátila
 * z druhého zařízení. Pozice přidaná až po dni odstranění (stejná chyba znovu) zůstává.
 */
export function dropRemoved<T extends { fen: string; added?: string }>(list: T[], removed: Removed): T[] {
  return list.filter((m) => {
    const day = removed[posKey(m.fen)];
    return !day || (m.added ?? '') > day;
  });
}

/** Zapíše odstranění a drží jen posledních `max` záznamů. */
export function markRemoved(removed: Removed, fen: string, day: string, max = 500): Removed {
  const out = { ...removed, [posKey(fen)]: day };
  const keys = Object.keys(out);
  if (keys.length > max) for (const k of keys.sort((a, b) => (out[a] < out[b] ? -1 : 1)).slice(0, keys.length - max)) delete out[k];
  return out;
}
