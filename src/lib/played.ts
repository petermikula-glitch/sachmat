// Kdy se partie opravdu hrála. Partie odehraná v aplikaci má v historii den dohrání. Partie hraná jinde
// (Lichess, Chess.com, vlastní zápis) se rozebírá dodatečně – do týdenních čísel a vývoje za 30 dní
// patří podle dne, kdy se hrála, ne podle dne rozboru. Čistá logika bez úložiště.

export interface PlayedRecord {
  date: string;
  source: string;
  key?: string;
  /** u partie hrané jinde: `date` je den, kdy se partie hrála (záznamy ze starších verzí tu mají den rozboru) */
  dated?: boolean;
  /** čas dohrání (ms), když je známý */
  at?: number;
}

/**
 * Je v `date` den, kdy se partie hrála? Partie z aplikace ano vždy. Partie hraná jinde jen s příznakem
 * `dated` – starší importy mají v `date` den rozboru (hromadný import starých partií by jinak zkreslil
 * aktuální týden), a proto se do čísel podle data nepočítají.
 */
export function hasPlayedDate(g: { source: string; dated?: boolean }): boolean {
  return g.source !== 'import' || g.dated === true;
}

/** Den (místní čas, YYYY-MM-DD) z času v ms. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Vloží záznam do seznamu seřazeného podle dne (od nejstaršího): za poslední záznam se stejným nebo
 * dřívějším dnem. Dnešní partie tak přijde na konec, stará importovaná partie mezi partie své doby –
 * „posledních deset partií“ zůstává posledních deset podle toho, kdy se hrály.
 */
export function insertByDate<T extends { date: string }>(list: T[], rec: T): void {
  let i = list.length;
  while (i > 0 && list[i - 1].date > rec.date) i--;
  list.splice(i, 0, rec);
}

/**
 * Doplní den partie importům ze starší verze, u kterých ho teď známe (klíč partie → den, případně čas dohrání).
 * Seznam upraví na místě a nechá seřazený podle dne. Vrací true, když se něco změnilo.
 */
export function applyPlayedDates<T extends PlayedRecord>(list: T[], known: ReadonlyMap<string, { date: string; at?: number }>): boolean {
  let changed = false;
  for (const r of list) {
    if (r.source !== 'import' || r.dated || !r.key) continue;
    const k = known.get(r.key);
    if (!k || !/^\d{4}-\d{2}-\d{2}$/.test(k.date)) continue;
    r.date = k.date;
    r.dated = true;
    // čas rozboru není čas partie: buď skutečný čas dohrání, nebo nic
    if (typeof k.at === 'number') r.at = k.at;
    else delete r.at;
    changed = true;
  }
  if (changed) {
    const sorted = list.map((r, i) => ({ r, i })).sort((a, b) => (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : a.i - b.i));
    sorted.forEach((x, i) => (list[i] = x.r));
  }
  return changed;
}
