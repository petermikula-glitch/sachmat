// Napojení na Lichess / Chess.com: jednou denně se podívá, jestli má hráč nové partie k rozboru.
// Volá veřejná API přímo z prohlížeče (stejně jako obrazovka importu); nic se neposílá na náš server.
import { today } from './store.svelte';
import { history, setPlayedDates } from './training.svelte';
import { localDay } from './played';
import { fromChesscom, fromLichess, type OutsideRating } from './outsideRating';

export interface ImportState {
  platform?: 'lichess' | 'chesscom';
  user?: string;
  /** od kdy se partie počítají jako „nové“ (ms) – nastaví se při zadání jména */
  since?: number;
  lastCheck?: string;
  /** kolik nových, ještě nerozebraných partií bylo při poslední kontrole */
  fresh?: number;
  /** automatický rozbor: kolik partií se dnes už rozebralo samo (lib/autoImport) */
  auto?: { day: string; count: number };
  /** rating hráče na té platformě (lib/outsideRating) – zdroj odhadu síly */
  rating?: OutsideRating | null;
}

const KEY = 'sachmat.import';

function load(): ImportState {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export const importState = $state<ImportState>(load());

export function saveImportState(patch: Partial<ImportState>) {
  Object.assign(importState, patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(importState));
  } catch {
    /* plné úložiště */
  }
}

/** Zapamatuje účet; při změně jména se „nové partie“ počítají od posledních 7 dní. */
export function rememberAccount(platform: 'lichess' | 'chesscom', user: string) {
  const changed = importState.user?.toLowerCase() !== user.toLowerCase() || importState.platform !== platform;
  saveImportState({ platform, user, ...(changed || !importState.since ? { since: Date.now() - 7 * 86_400_000, fresh: 0, lastCheck: undefined, ...(changed ? { rating: null } : {}) } : {}) });
}

/** Klíče a časy posledních partií (bez tahů – jen pro spočítání nových). */
async function recentKeys(s: ImportState): Promise<{ key: string; ts: number }[]> {
  const name = s.user!.trim();
  if (s.platform === 'chesscom') {
    const res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`);
    if (!res.ok) return [];
    const archives: string[] = (await res.json()).archives ?? [];
    const last = archives.at(-1);
    if (!last) return [];
    const r = await fetch(last);
    if (!r.ok) return [];
    return ((await r.json()).games ?? [])
      .filter((g: { rules?: string }) => g.rules === 'chess')
      .map((g: { uuid?: string; url?: string; end_time?: number }) => ({ key: `import-chesscom-${g.uuid ?? g.url}`, ts: (g.end_time ?? 0) * 1000 }));
  }
  const res = await fetch(
    `https://lichess.org/api/games/user/${encodeURIComponent(name)}?max=15&moves=false&since=${Math.floor(s.since ?? 0)}&perfType=bullet,blitz,rapid,classical,correspondence`,
    { headers: { Accept: 'application/x-ndjson' } },
  );
  if (!res.ok) return [];
  return (await res.text())
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l))
    .filter((g) => g.variant === 'standard')
    .map((g) => ({ key: `import-lichess-${g.id}`, ts: g.createdAt ?? 0 }));
}

/** Rating hráče na platformě (veřejné API, bez přihlášení). Chyba sítě = null. */
export async function fetchRating(s: ImportState): Promise<OutsideRating | null> {
  if (!s.user || !s.platform) return null;
  const name = encodeURIComponent(s.user.trim());
  try {
    const res = await fetch(s.platform === 'lichess' ? `https://lichess.org/api/user/${name}` : `https://api.chess.com/pub/player/${name.toLowerCase()}/stats`);
    if (!res.ok) return null;
    const json = await res.json();
    return s.platform === 'lichess' ? fromLichess(json, Date.now()) : fromChesscom(json, Date.now());
  } catch {
    return null;
  }
}

let checking: Promise<number> | null = null;

/** Jednou denně zjistí počet nových nerozebraných partií. Chyby sítě tiše ignoruje. */
export function checkNewGames(force = false): Promise<number> {
  if (!importState.user || !importState.platform) return Promise.resolve(0);
  if (!force && importState.lastCheck === today()) return Promise.resolve(importState.fresh ?? 0);
  checking ??= (async () => {
    try {
      const done = new Set(history.map((h) => h.key));
      const list = await recentKeys(importState);
      // partie rozebrané ve starší verzi mají v historii den rozboru – tady je den, kdy se hrály
      setPlayedDates(new Map(list.filter((g) => g.ts > 0).map((g) => [g.key, { date: localDay(g.ts), at: g.ts }])));
      const fresh = list.filter((g) => g.ts >= (importState.since ?? 0) && !done.has(g.key)).length;
      saveImportState({ fresh, lastCheck: today(), rating: (await fetchRating(importState)) ?? importState.rating ?? null });
      return fresh;
    } catch {
      return importState.fresh ?? 0;
    } finally {
      checking = null;
    }
  })();
  return checking;
}
