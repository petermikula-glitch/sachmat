// Úložiště aplikace. Malé věci zůstávají v localStorage (čte se okamžitě), velké seznamy
// (archiv partií, historie, moje chyby, deník zahájení) bydlí v IndexedDB, kde je místa řádově víc.
// Navenek se chová stejně jako localStorage: čtení je okamžité z paměti, zápis do IndexedDB doběhne na pozadí.
// V IndexedDB jsou i automatické zálohy všech dat (jednou týdně, poslední tři).

/** klíče, které mohou narůst do stovek kB */
export const BIG_KEYS = new Set(['sachmat.archive', 'sachmat.archiveAll', 'sachmat.history', 'sachmat.mistakes', 'sachmat.openingLog']);

const DB_NAME = 'sachmat';
const KV = 'kv';
const SNAP = 'snapshots';
const SNAP_KEEP = 3;
const SNAP_EVERY_DAYS = 7;

export interface Snapshot {
  /** den vytvoření (RRRR-MM-DD) */
  day: string;
  at: number;
  /** kolik položek záloha obsahuje a jak je velká (znaků) */
  keys: number;
  size: number;
}

let db: IDBDatabase | null = null;
const mem = new Map<string, string>();
let queue: Promise<unknown> = Promise.resolve();
const problemListeners = new Set<(kind: StorageProblem) => void>();
let lastProblem: StorageProblem | null = null;

/** 'full' = zápis se nevešel, 'idb' = velké úložiště není dostupné nebo selhalo */
export type StorageProblem = 'full' | 'idb';

function ls(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Nahlásí potíž s úložištěm (zobrazí se hráči). */
export function reportStorageProblem(kind: StorageProblem) {
  lastProblem = kind;
  for (const f of problemListeners) f(kind);
}
export function onStorageProblem(f: (kind: StorageProblem) => void): () => void {
  problemListeners.add(f);
  if (lastProblem) f(lastProblem);
  return () => problemListeners.delete(f);
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(KV)) d.createObjectStore(KV);
      if (!d.objectStoreNames.contains(SNAP)) d.createObjectStore(SNAP);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
  });
}

function write(store: string, op: (s: IDBObjectStore) => void): Promise<void> {
  const d = db;
  if (!d) return Promise.resolve();
  const p = new Promise<void>((res, rej) => {
    const tx = d.transaction(store, 'readwrite');
    op(tx.objectStore(store));
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
  const guarded = p.catch((e) => {
    console.error('Zápis do úložiště selhal', e);
    reportStorageProblem((e as DOMException | null)?.name === 'QuotaExceededError' ? 'full' : 'idb');
  });
  queue = queue.then(() => guarded);
  return guarded;
}

/**
 * Spustí se jednou při startu, dřív než se načte stav aplikace.
 * `merge` sloučí dvě verze téhož klíče (když velký klíč zůstal i v localStorage, třeba po starší verzi aplikace).
 */
export async function kvInit(merge?: (key: string, a: string, b: string) => string): Promise<void> {
  if (db || typeof indexedDB === 'undefined') return;
  try {
    db = await Promise.race([
      openDb(),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
    ]);
    const tx = db.transaction(KV, 'readonly');
    const s = tx.objectStore(KV);
    const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
    keys.forEach((k, i) => {
      if (typeof k === 'string' && typeof vals[i] === 'string') mem.set(k, vals[i] as string);
    });
  } catch (e) {
    // bez IndexedDB (soukromé okno, chyba prohlížeče) zůstává všechno v localStorage jako dřív
    console.warn('IndexedDB není k dispozici, data zůstávají v localStorage', e);
    db = null;
    mem.clear();
    return;
  }
  // velké klíče z localStorage přestěhovat (první spuštění nové verze, obnova ze zálohy, starší verze aplikace)
  const l = ls();
  if (!l) return;
  for (const k of BIG_KEYS) {
    const old = l.getItem(k);
    if (old === null) continue;
    const cur = mem.get(k);
    let next = old;
    if (cur !== undefined && cur !== old && merge) {
      try {
        next = merge(k, cur, old);
      } catch {
        next = old;
      }
    }
    mem.set(k, next);
    await write(KV, (s) => s.put(next, k));
    if (!lastProblem) l.removeItem(k);
  }
}

function big(key: string): boolean {
  return !!db && BIG_KEYS.has(key);
}

/** Je k dispozici velké úložiště (IndexedDB)? Bez něj je všechno v localStorage a velké seznamy musí zůstat malé. */
export function hasBigStore(): boolean {
  return !!db;
}

export const kv = {
  getItem(key: string): string | null {
    if (big(key)) return mem.get(key) ?? null;
    return ls()?.getItem(key) ?? null;
  },
  /** Jako localStorage.setItem: když se malá položka nevejde, vyhodí výjimku. */
  setItem(key: string, value: string): void {
    if (big(key)) {
      mem.set(key, value);
      void write(KV, (s) => s.put(value, key));
      return;
    }
    ls()?.setItem(key, value);
  },
  removeItem(key: string): void {
    if (big(key)) {
      mem.delete(key);
      void write(KV, (s) => s.delete(key));
      return;
    }
    ls()?.removeItem(key);
  },
  /** všechny klíče (malé i velké) */
  keys(): string[] {
    const l = ls();
    const out = new Set<string>(l ? Object.keys(l) : []);
    if (db) for (const k of mem.keys()) out.add(k);
    return [...out];
  },
};

/** Počká, až doběhnou rozpracované zápisy (před obnovením stránky). */
export function kvFlush(): Promise<void> {
  return queue.then(() => undefined);
}

/** Všechna data aplikace jako text (klíč → uložená hodnota). */
export function dumpAll(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of kv.keys()) {
    if (!k.startsWith('sachmat.')) continue;
    const v = kv.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

/** Nahradí všechna data aplikace (obnova ze zálohy). */
export async function replaceAll(data: Record<string, string>): Promise<void> {
  for (const k of kv.keys()) if (k.startsWith('sachmat.')) kv.removeItem(k);
  for (const [k, v] of Object.entries(data)) if (k.startsWith('sachmat.') && typeof v === 'string') kv.setItem(k, v);
  await kvFlush();
}

/**
 * Smaže z tohoto zařízení všechna data aplikace: localStorage, sessionStorage i IndexedDB včetně
 * automatických záloh (odhlášení z půjčeného počítače). Data jiných stránek nechává být.
 */
export async function wipeAll(): Promise<void> {
  const l = ls();
  if (l) for (const k of Object.keys(l)) if (k.startsWith('sachmat.')) l.removeItem(k);
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('sachmat')) sessionStorage.removeItem(k);
  } catch {
    /* bez sessionStorage */
  }
  mem.clear();
  if (db) {
    await write(KV, (s) => s.clear());
    await write(SNAP, (s) => s.clear());
  }
  await kvFlush();
}

// ---------- automatické zálohy v zařízení ----------

function dayOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Které zálohy smazat, aby zůstalo `keep` nejnovějších (čistá funkce kvůli testům). */
export function snapshotsToDrop(days: string[], keep = SNAP_KEEP): string[] {
  return [...days].sort().slice(0, Math.max(0, days.length - keep));
}

/** Je čas na další automatickou zálohu? */
export function snapshotDue(days: string[], now: number, every = SNAP_EVERY_DAYS): boolean {
  if (!days.length) return true;
  const last = [...days].sort().at(-1)!;
  const [y, m, d] = last.split('-').map(Number);
  return now - new Date(y, m - 1, d).getTime() >= every * 86_400_000;
}

export async function listSnapshots(): Promise<Snapshot[]> {
  if (!db) return [];
  try {
    const s = db.transaction(SNAP, 'readonly').objectStore(SNAP);
    const all = (await req(s.getAll())) as { day: string; at: number; data: Record<string, string> }[];
    return all
      .map((x) => ({ day: x.day, at: x.at, keys: Object.keys(x.data).length, size: Object.values(x.data).reduce((n, v) => n + v.length, 0) }))
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

/** Uloží zálohu všech dat, pokud je čas (nebo `force`) a je co zálohovat. Vrací true, když zálohu vytvořila. */
export async function autoSnapshot(now = Date.now(), force = false): Promise<boolean> {
  if (!db) return false;
  const data = dumpAll();
  // prázdná nebo právě založená aplikace se nezálohuje – přepsala by smysluplnou starší zálohu
  const size = Object.values(data).reduce((n, v) => n + v.length, 0);
  if (size < 2000) return false;
  const days = (await listSnapshots()).map((s) => s.day);
  if (!force && !snapshotDue(days, now)) return false;
  const day = dayOf(now);
  await write(SNAP, (s) => s.put({ day, at: now, data }, day));
  const drop = snapshotsToDrop([...new Set([...days, day])]);
  if (drop.length) await write(SNAP, (s) => drop.forEach((d) => s.delete(d)));
  return true;
}

/** Obnoví data ze zálohy daného dne. Vrací false, když záloha neexistuje. */
export async function restoreSnapshot(day: string): Promise<boolean> {
  if (!db) return false;
  const s = db.transaction(SNAP, 'readonly').objectStore(SNAP);
  const snap = (await req(s.get(day))) as { data: Record<string, string> } | undefined;
  if (!snap?.data) return false;
  await replaceAll(snap.data);
  return true;
}

/** Kolik místa aplikace zabírá a kolik jí prohlížeč dovolí (bajty), pokud to prohlížeč umí říct. */
export async function storageEstimate(): Promise<{ usage: number; quota: number; persisted: boolean } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e || typeof e.usage !== 'number' || typeof e.quota !== 'number') return null;
    const persisted = (await navigator.storage?.persisted?.()) ?? false;
    return { usage: e.usage, quota: e.quota, persisted };
  } catch {
    return null;
  }
}
