// Archiv partií a synchronizace. V zařízení je archiv celý (až 200 partií, v IndexedDB). Jedna partie
// s rozborem má kolem 17 kB (44 tahů; delší nebo chybovější i 30 kB), 200 partií tedy 3–6 MB – a položka
// synchronizace smí mít nejvýš 1,5 MB (MAX_VALUE v sync.ts, SYNC_MAX_VALUE na serveru). Větší položku by
// synchronizace celou přeskočila. Proto:
//  - `sachmat.archive` (synchronizuje se) drží nejnovější partie, které se do limitu vejdou (zhruba 60–70),
//  - `sachmat.archiveAll` (jen v zařízení) drží celý archiv – starší partie zůstávají tam, kde vznikly,
//  - `sachmat.archiveRemoved` (synchronizuje se) si pamatuje odstraněné partie, aby se z druhého zařízení nevracely.
// Čistá logika bez úložiště.

/** rozpočet synchronizované části archivu ve znacích JSON – s rezervou pod limitem 1 500 000 */
export const ARCHIVE_SYNC_CHARS = 1_200_000;
/** kolik partií si zařízení pamatuje (s IndexedDB); bez ní (jen localStorage) platí původních 30 */
export const ARCHIVE_MAX = 200;
export const ARCHIVE_MAX_SMALL = 30;
/** kolik odstraněných partií si pamatovat */
const REMOVED_KEEP = 300;

export interface SyncGame {
  id: string;
  /** čas uložení (ms) – podle něj se řadí a ořezává */
  at?: number;
  reviews?: unknown;
  evals?: unknown;
}

/** id → čas odstranění (ms) */
export type RemovedGames = Record<string, number>;

const at = (g: SyncGame) => (typeof g.at === 'number' && Number.isFinite(g.at) ? g.at : 0);

/** „Bohatost“ záznamu: verze s grafem a s více rozebranými tahy vyhrává nad chudší verzí téže partie. */
export function richness(g: SyncGame): number {
  return (Array.isArray(g.evals) ? 1 : 0) + (Array.isArray(g.reviews) ? g.reviews.filter(Boolean).length : 0);
}

/** Od nejnověji uložené; u stejného času zůstává původní pořadí. */
export function newestFirst<T extends SyncGame>(games: T[]): T[] {
  return games.map((g, i) => ({ g, i })).sort((x, y) => at(y.g) - at(x.g) || x.i - y.i).map((x) => x.g);
}

/** JSON každé partie zvlášť (jedna serializace poslouží pro měření i pro uložení). */
export function gameJsons(games: SyncGame[]): string[] {
  return games.map((g) => JSON.stringify(g));
}

/**
 * JSON partií od začátku seznamu, které se vejdou do rozpočtu synchronizace (délka JSON pole včetně čárek
 * a závorek). `jsons` = už hotové serializace (jinak se serializuje jen tolik partií, kolik je potřeba).
 * První partie se bere vždy – sama o sobě je řádově menší než rozpočet.
 */
export function syncedJsons(games: SyncGame[], budget = ARCHIVE_SYNC_CHARS, jsons?: string[]): string[] {
  const out: string[] = [];
  let size = 2;
  for (let i = 0; i < games.length; i++) {
    const j = jsons?.[i] ?? JSON.stringify(games[i]);
    const next = size + j.length + (i ? 1 : 0);
    if (i && next > budget) break;
    size = next;
    out.push(j);
  }
  return out;
}

export const toJsonArray = (jsons: string[]) => `[${jsons.join(',')}]`;

const isGame = (g: unknown): g is SyncGame => !!g && typeof g === 'object' && typeof (g as SyncGame).id === 'string';

/**
 * Sloučení synchronizované části archivu změněné na obou zařízeních: sjednocení podle id (u téže partie
 * verze s rozborem; při shodě místní), od nejnovějších, nejvýš ARCHIVE_MAX a jen kolik se vejde do rozpočtu.
 * Co se nevejde, nemizí – každé zařízení má své partie dál v `sachmat.archiveAll`.
 * Vrací undefined, když data nemají tvar seznamu (platí pak verze z jiného zařízení).
 */
export function mergeSyncedArchive(local: unknown, remote: unknown, budget = ARCHIVE_SYNC_CHARS): SyncGame[] | undefined {
  if (!Array.isArray(local) || !Array.isArray(remote)) return undefined;
  const byId = new Map<string, SyncGame>();
  for (const g of [...remote, ...local]) {
    if (!isGame(g)) continue;
    const prev = byId.get(g.id);
    if (!prev || richness(g) >= richness(prev)) byId.set(g.id, g);
  }
  const sorted = newestFirst([...byId.values()]).slice(0, ARCHIVE_MAX);
  return sorted.slice(0, syncedJsons(sorted, budget).length);
}

/** Zapíše odstranění partie; drží jen posledních pár set záznamů. */
export function markRemovedGame(removed: RemovedGames, id: string, now: number): RemovedGames {
  const out: RemovedGames = { ...removed, [id]: now };
  const keys = Object.keys(out);
  if (keys.length > REMOVED_KEEP) {
    keys.sort((a, b) => out[a] - out[b]);
    for (const k of keys.slice(0, keys.length - REMOVED_KEEP)) delete out[k];
  }
  return out;
}

/** Je partie odstraněná? Jen když byla uložená před odstraněním – později znovu uložená (rozebraná) platí. */
export function isRemovedGame(g: SyncGame, removed: RemovedGames): boolean {
  const t = removed[g.id];
  return typeof t === 'number' && t >= at(g);
}

export interface ResolvedArchive<T> {
  /** celý archiv od nejnověji uložené partie */
  games: T[];
  /** kolik partií od začátku se synchronizuje */
  synced: number;
  /** je potřeba přepsat `sachmat.archiveAll` / `sachmat.archive` (obsah se proti uloženému změnil) */
  writeAll: boolean;
  writeSynced: boolean;
}

/**
 * Při startu složí archiv z celé místní kopie (`all`, null = ještě neexistuje) a synchronizované části (`synced` –
 * mohla ji mezitím přepsat synchronizace: nové partie z jiného zařízení, nebo naopak méně partií, protože se
 * jich do limitu vejde míň). Odstraněné partie vypustí. Nic nezahazuje jen proto, že to v synchronizované
 * části chybí.
 */
export function resolveArchive<T extends SyncGame>(
  all: T[] | null,
  synced: T[],
  removed: RemovedGames,
  max = ARCHIVE_MAX,
  budget = ARCHIVE_SYNC_CHARS,
): ResolvedArchive<T> {
  const byId = new Map<string, T>();
  let writeAll = all === null && synced.length > 0;
  /** partie, u kterých je místní verze bohatší než synchronizovaná */
  const localRicher = new Set<string>();
  for (const g of all ?? []) if (!byId.has(g.id)) byId.set(g.id, g);
  for (const g of synced) {
    const prev = byId.get(g.id);
    if (!prev) {
      byId.set(g.id, g);
      continue;
    }
    const d = richness(g) - richness(prev);
    if (d < 0) localRicher.add(g.id);
    else {
      // při shodě platí synchronizovaná verze (na té se zařízení shodla)
      if (d > 0) writeAll = true;
      byId.set(g.id, g);
    }
  }
  const games = newestFirst([...byId.values()].filter((g) => !isRemovedGame(g, removed))).slice(0, max);
  const ids = games.map((g) => g.id);
  if (all !== null && (ids.length !== all.length || ids.some((id, i) => all[i].id !== id))) writeAll = true;
  const count = syncedJsons(games, budget).length;
  const head = ids.slice(0, count);
  const writeSynced = head.length !== synced.length || head.some((id, i) => synced[i].id !== id) || head.some((id) => localRicher.has(id));
  return { games, synced: count, writeAll, writeSynced };
}
