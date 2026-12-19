// Synchronizace dat mezi zařízeními (např. iPhone a iPad) přes server.
// Na iOS má každá aplikace na ploše vlastní úložiště, proto se data posílají na server pod identitou hráče
// a druhé zařízení se připojí jednorázovým kódem. Když se data změní na obou zařízeních, sloučí se.
import { ApiError, identity, register } from './online';

const META = 'sachmat.sync';
/** klíče, které se nesynchronizují (identita zařízení, technické údaje) */
const EXCLUDED = new Set(['sachmat.online', 'sachmat.sync', 'sachmat.build', 'sachmat.puzzleCounter', 'sachmat.installHint']);

interface SyncMeta {
  enabled: boolean;
  /** čas serveru posledního stažení */
  lastPull: string | null;
  /** otisk hodnoty každého klíče při poslední synchronizaci */
  hashes: Record<string, string>;
  lastOk: string | null;
}

function meta(): SyncMeta {
  try {
    return { enabled: false, lastPull: null, hashes: {}, lastOk: null, ...JSON.parse(localStorage.getItem(META) ?? '{}') };
  } catch {
    return { enabled: false, lastPull: null, hashes: {}, lastOk: null };
  }
}
function saveMeta(m: SyncMeta) {
  localStorage.setItem(META, JSON.stringify(m));
}

export function syncEnabled(): boolean {
  return meta().enabled && !!identity();
}
export function lastSync(): string | null {
  return meta().lastOk;
}

/** Rychlý otisk textu (FNV-1a) – stačí na poznání změny. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + ':' + s.length;
}

function syncKeys(): string[] {
  return Object.keys(localStorage).filter((k) => k.startsWith('sachmat.') && !EXCLUDED.has(k));
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const me = identity();
  if (!me) throw new ApiError(401, 'Chybí identita zařízení.');
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${me.token}` },
    });
  } catch {
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  return data as T;
}

// ---------- slučování dat změněných na obou zařízeních ----------

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Obecné sloučení: čísla – větší hodnota (počty jen rostou), objekty – po klíčích, pole – sjednocení. */
export function deepMerge(a: Json, b: Json): Json {
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.every((x) => typeof x !== 'object') && b.every((x) => typeof x !== 'object')) return [...new Set([...a, ...b])];
    return b;
  }
  if (isObj(a) && isObj(b)) {
    const out: Record<string, Json> = { ...a };
    for (const k of Object.keys(b)) out[k] = k in a ? deepMerge(a[k], b[k]) : b[k];
    return out;
  }
  return b ?? a;
}

interface MistakeLike {
  id: string;
  ok?: number;
  fail?: number;
  due?: string;
}
interface RecordLike {
  key?: string;
  date: string;
  accuracy?: number;
  moves?: number;
}

/** Sloučí hodnotu klíče změněnou lokálně (local) i na jiném zařízení (remote). */
export function mergeValue(key: string, local: string, remote: string): string {
  let a: Json, b: Json;
  try {
    a = JSON.parse(local);
    b = JSON.parse(remote);
  } catch {
    return remote;
  }
  switch (key) {
    case 'sachmat.mistakes': {
      if (!Array.isArray(a) || !Array.isArray(b)) return remote;
      const map = new Map<string, MistakeLike>();
      for (const m of [...(a as MistakeLike[]), ...(b as MistakeLike[])]) {
        const prev = map.get(m.id);
        const tries = (x: MistakeLike) => (x.ok ?? 0) + (x.fail ?? 0);
        // vyhrává záznam, který byl víckrát procvičen (nese novější stav opakování)
        if (!prev || tries(m) > tries(prev) || (tries(m) === tries(prev) && (m.due ?? '') > (prev.due ?? ''))) map.set(m.id, m);
      }
      return JSON.stringify([...map.values()].slice(-400));
    }
    case 'sachmat.history': {
      if (!Array.isArray(a) || !Array.isArray(b)) return remote;
      const map = new Map<string, RecordLike>();
      for (const r of [...(a as RecordLike[]), ...(b as RecordLike[])])
        map.set(r.key ?? `${r.date}|${r.accuracy}|${r.moves}`, r);
      return JSON.stringify([...map.values()].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)).slice(-300));
    }
    case 'sachmat.stats': {
      if (!isObj(a) || !isObj(b)) return remote;
      const merged = deepMerge(a, b) as Record<string, Json>;
      // rating úloh není součet – vezmeme ho ze zařízení, kde bylo vyřešeno víc úloh
      const n = (x: Record<string, Json>) => Number(x.puzzlesSolved ?? 0) + Number(x.puzzlesFailed ?? 0);
      const src = n(a) >= n(b) ? a : b;
      merged.puzzleRating = src.puzzleRating;
      merged.puzzleStreak = src.puzzleStreak;
      return JSON.stringify(merged);
    }
    case 'sachmat.themeStats':
    case 'sachmat.drill':
    case 'sachmat.endgames':
    case 'sachmat.kinds':
    case 'sachmat.kindDays':
    case 'sachmat.puzzles':
      return JSON.stringify(deepMerge(a, b));
    default:
      // nastavení, rozehraná partie apod.: platí novější změna z jiného zařízení
      return remote;
  }
}

// ---------- vlastní synchronizace ----------

let running: Promise<boolean> | null = null;

/**
 * Úplná synchronizace: stáhne změny, sloučí je a odešle vlastní.
 * Vrací true, když se změnila data v tomto zařízení (aplikace je pak musí znovu načíst).
 */
export function syncNow(): Promise<boolean> {
  running ??= doSync(true).finally(() => (running = null));
  return running;
}

/** Jen odeslání vlastních změn (bez stahování) – bezpečné kdykoli za běhu aplikace. */
export function pushOnly(): Promise<boolean> {
  running ??= doSync(false).finally(() => (running = null));
  return running;
}

async function doSync(pull: boolean): Promise<boolean> {
  const m = meta();
  if (!m.enabled || !identity()) return false;
  let changedLocal = false;

  // 1) stáhnout změny z ostatních zařízení
  if (pull) {
    const pulled = await call<{ serverTime: string; items: { key: string; value: string }[] }>(
      `sync?since=${encodeURIComponent(m.lastPull ?? '')}`,
    );
    for (const it of pulled.items) {
      if (EXCLUDED.has(it.key)) continue;
      const local = localStorage.getItem(it.key);
      const remoteHash = hash(it.value);
      if (local === null || hash(local) === m.hashes[it.key]) {
        // tady se od poslední synchronizace nic nezměnilo → převezmeme verzi z jiného zařízení
        if (local !== it.value) {
          localStorage.setItem(it.key, it.value);
          changedLocal = true;
        }
      } else if (hash(local) !== remoteHash) {
        // změněno na obou stranách → sloučit; sloučená verze se níže odešle
        const merged = mergeValue(it.key, local, it.value);
        if (merged !== local) {
          localStorage.setItem(it.key, merged);
          changedLocal = true;
        }
      }
      m.hashes[it.key] = remoteHash;
    }
    m.lastPull = pulled.serverTime;
  }

  // 2) odeslat, co se tady změnilo
  const items: { key: string; value: string }[] = [];
  for (const k of syncKeys()) {
    const v = localStorage.getItem(k);
    if (v !== null && hash(v) !== m.hashes[k]) items.push({ key: k, value: v });
  }
  if (items.length) {
    const r = await call<{ saved: string[]; conflicts: string[] }>('sync', {
      method: 'POST',
      body: JSON.stringify({ items, base: m.lastPull }),
    });
    // konflikty (změněné mezitím jinde) se sloučí při příští úplné synchronizaci
    for (const it of items) if (r.saved.includes(it.key)) m.hashes[it.key] = hash(it.value);
  }
  m.lastOk = new Date().toISOString();
  saveMeta(m);
  return changedLocal;
}

/** Zapne synchronizaci na tomto zařízení (případně založí identitu) a odešle data. */
export async function enableSync(): Promise<void> {
  if (!identity()) await register('Hráč');
  const m = meta();
  m.enabled = true;
  saveMeta(m);
  await syncNow();
}

export function disableSync() {
  saveMeta({ enabled: false, lastPull: null, hashes: {}, lastOk: null });
}

export async function createLinkCode(): Promise<{ code: string; expiresAt: string }> {
  await enableSync();
  return call('link', { method: 'POST' });
}

/**
 * Připojí toto zařízení kódem k hráči z jiného zařízení. Identita se převezme,
 * místní data se sloučí s daty z druhého zařízení.
 */
export async function claimLinkCode(code: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/link/claim', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
  } catch {
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  localStorage.setItem('sachmat.online', JSON.stringify({ id: data.id, name: data.name, token: data.token }));
  // prázdné otisky = všechna místní data se berou jako změněná a sloučí se s daty z druhého zařízení
  saveMeta({ enabled: true, lastPull: null, hashes: {}, lastOk: null });
  await syncNow();
}

let started = false;
let hiddenAt = 0;

/**
 * Automatická synchronizace: změny se průběžně odesílají. Stahují se při návratu do aplikace –
 * když přijdou data z jiného zařízení, aplikace se znovu načte (onRemoteChange).
 */
export function startAutoSync(onRemoteChange: () => void) {
  if (started || !syncEnabled()) return;
  started = true;
  const full = () =>
    syncNow()
      .then((changed) => changed && onRemoteChange())
      .catch(() => {});
  const push = () => pushOnly().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      push();
    } else if (Date.now() - hiddenAt > 15_000) full();
  });
  setInterval(() => document.visibilityState === 'visible' && push(), 2 * 60_000);
}

/**
 * Úvodní synchronizace před načtením aplikace. Když nestihne doběhnout do limitu, aplikace se spustí
 * a po jejím dokončení se případně znovu načte (aby nepřepsala novější data starými).
 */
export async function initialSync(onLateChange: () => void, timeoutMs = 1800): Promise<void> {
  if (!syncEnabled()) return;
  let done = false;
  const p = syncNow()
    .catch(() => false)
    .then((changed) => {
      if (done && changed) onLateChange();
      return changed;
    });
  await Promise.race([p, new Promise((r) => setTimeout(r, timeoutMs))]);
  done = true;
}
