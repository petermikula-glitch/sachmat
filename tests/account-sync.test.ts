// Přihlášení k účtu na zařízení s rozběhnutou synchronizací a slučování dat při „Přidat do účtu“:
// klient src/lib/sync.ts proti skutečné funkci API nad databází v paměti (PGlite).
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { installNetlifyEnv } from './support/netlify-env';

vi.mock('@netlify/database', () => import('./support/netlify-database'));
vi.mock('web-push', () => import('./support/web-push'));

installNetlifyEnv();

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Handler = (req: Request, ctx: unknown) => Promise<Response>;
let handler: Handler;
let sync: typeof import('../src/lib/sync');

/** Úložiště jednoho zařízení: Object.keys() vrací jen uložené klíče, jako u localStorage. */
function makeStorage(): Storage {
  const proto = {
    getItem(this: Record<string, string>, k: string) {
      return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null;
    },
    setItem(this: Record<string, string>, k: string, v: string) {
      this[k] = String(v);
    },
    removeItem(this: Record<string, string>, k: string) {
      delete this[k];
    },
  };
  return Object.create(proto) as Storage;
}

let current: Storage;
function use(dev: Storage) {
  current = dev;
  vi.stubGlobal('localStorage', dev);
}
const get = (k: string) => current.getItem(k);
const set = (k: string, v: unknown) => current.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
const json = (k: string) => JSON.parse(get(k) ?? 'null');

async function api(path: string, token?: string, body?: unknown): Promise<[number, Json]> {
  const req = new Request(`http://localhost/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: { '0': path.split('?')[0] }, waitUntil: () => {} });
  return [res.status, await res.json()];
}

/** Zaznamenané požadavky (cesta, token) a možnost podržet odpověď požadavku na /api/sync. */
interface Gate {
  calls: { path: string; token: string }[];
  /** podrží odpověď dalšího požadavku na /api/sync, dokud se nezavolá release() */
  hold(): { reached: Promise<void>; release: () => void };
}
function server(): Gate {
  const calls: Gate['calls'] = [];
  let held: { reached: () => void; wait: Promise<void> } | null = null;
  vi.stubGlobal('fetch', (async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace(/^\/api\//, '');
    const token = String((init.headers as Record<string, string>)?.authorization ?? '').replace('Bearer ', '');
    calls.push({ path, token });
    const res = await handler(new Request(`http://localhost/api/${path}`, init), { params: { '0': path.split('?')[0] }, waitUntil: () => {} });
    if (held && path.startsWith('sync')) {
      const h = held;
      held = null;
      h.reached();
      await h.wait;
    }
    return res;
  }) as unknown as typeof fetch);
  return {
    calls,
    hold() {
      let release!: () => void;
      let reached!: () => void;
      const r = new Promise<void>((res) => (reached = res));
      const wait = new Promise<void>((res) => (release = res));
      held = { reached, wait };
      return { reached: r, release };
    },
  };
}

let n = 0;
/** Hráč s účtem a daty na serveru; vrací přihlášení pro nové zařízení. */
async function accountWith(data: Record<string, unknown>) {
  const [, p] = await api('player', undefined, { name: 'Účet' });
  const items = Object.entries(data).map(([key, value]) => ({ key, value: JSON.stringify(value) }));
  if (items.length) await api('sync', p.token, { items, base: null });
  const login = `sync${++n}${Math.random().toString(36).slice(2, 6)}`;
  const [s] = await api('account/register', p.token, { login, password: 'tajne-heslo-1' });
  expect(s).toBe(201);
  const [, session] = await api('account/login', undefined, { login, password: 'tajne-heslo-1' });
  return session as { id: string; name: string; login: string; token: string };
}

/** Anonymní hráč (bez účtu) na zařízení se zapnutou synchronizací. */
async function anonDevice(local: Record<string, unknown>) {
  const [, p] = await api('player', undefined, { name: 'Anonym' });
  const dev = makeStorage();
  use(dev);
  set('sachmat.online', { id: p.id, name: p.name, token: p.token });
  set('sachmat.sync', { enabled: true, lastPull: null, hashes: {}, bases: {}, skipped: [], lastOk: null });
  for (const [k, v] of Object.entries(local)) set(k, v);
  return p as { id: string; token: string };
}

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as unknown as Handler;
  use(makeStorage());
  sync = await import('../src/lib/sync');
});

describe('přihlášení během rozběhnuté synchronizace', () => {
  let gate: Gate;
  beforeEach(() => {
    gate = server();
  });

  it('adoptAccount počká na běžící synchronizaci: stará data se nevrátí po smazání a metadata patří novému účtu', async () => {
    const anon = await anonDevice({ 'sachmat.stats': { games: 2 } });
    // na serveru anonymního hráče jsou data z jiného zařízení – stará synchronizace by je stáhla
    await api('sync', anon.token, { items: [{ key: 'sachmat.drill', value: '{"anon":1}' }], base: null });
    const acc = await accountWith({ 'sachmat.settings': { appTheme: 'dark' } });
    const h = gate.hold();
    const old = sync.syncNow().catch(() => false);
    await h.reached;
    let adopted = false;
    const adopt = sync.adoptAccount(acc, 'replace').then(() => (adopted = true));
    await new Promise((r) => setTimeout(r, 30));
    // dokud stará synchronizace běží, identita se nemění
    expect(adopted).toBe(false);
    expect(json('sachmat.online').id).toBe(anon.id);
    h.release();
    await old;
    await adopt;
    expect(json('sachmat.online')).toMatchObject({ id: acc.id, login: acc.login, token: acc.token });
    expect(get('sachmat.drill')).toBeNull();
    expect(get('sachmat.stats')).toBeNull();
    expect(json('sachmat.settings')).toMatchObject({ appTheme: 'dark', onboarded: true });
    const meta = json('sachmat.sync');
    expect(Object.keys(meta.hashes)).not.toContain('sachmat.drill');
    // po převzetí účtu už žádný požadavek se starým tokenem
    const after = gate.calls.slice(gate.calls.findIndex((c) => c.token === acc.token));
    expect(after.every((c) => c.token === acc.token)).toBe(true);
  });

  it('synchronizace, která začala pod starou identitou, po změně identity nic nezapíše ani neodešle', async () => {
    // víc klíčů než jedna dávka (25) → po prvním požadavku by následovaly další
    const local: Record<string, unknown> = {};
    for (let i = 0; i < 30; i++) local[`sachmat.k${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + (i % 26))}`] = { v: i };
    const anon = await anonDevice(local);
    await api('sync', anon.token, { items: [{ key: 'sachmat.remote', value: '{"from":"anon"}' }], base: null });
    const h = gate.hold();
    const old = sync.syncNow();
    await h.reached;
    // identita se změní, aniž by se na synchronizaci čekalo (např. vypršel limit čekání)
    await sync.settleSync(0);
    const fresh = { enabled: true, lastPull: null, hashes: {}, bases: {}, skipped: [], lastOk: null };
    set('sachmat.online', { id: 'jiny', name: 'Jiný', token: 'f'.repeat(64) });
    set('sachmat.sync', fresh);
    h.release();
    expect(await old).toBe(false);
    // stažená hodnota se nezapsala, metadata nového účtu zůstala, druhá dávka se neodeslala
    expect(get('sachmat.remote')).toBeNull();
    expect(json('sachmat.sync')).toEqual(fresh);
    expect(gate.calls.filter((c) => c.path.startsWith('sync'))).toHaveLength(1);
    expect(gate.calls.every((c) => c.token === anon.token)).toBe(true);
  });
});

describe('Přidat do účtu: počítadla', () => {
  beforeEach(() => {
    server();
  });

  it('základ {} = počítadla se sečtou; bez základu platí vyšší hodnota', () => {
    const local = JSON.stringify({ games: 30, puzzlesSolved: 10, puzzleRating: 1100, quizzesDone: ['a'] });
    const remote = JSON.stringify({ games: 50, puzzlesSolved: 5, puzzleRating: 1300, quizzesDone: ['b'] });
    expect(JSON.parse(sync.mergeValue('sachmat.stats', local, remote))).toMatchObject({ games: 50, puzzlesSolved: 10 });
    const sum = JSON.parse(sync.mergeValue('sachmat.stats', local, remote, '{}'));
    expect(sum).toMatchObject({ games: 80, puzzlesSolved: 15, puzzleRating: 1100 });
    expect(sum.quizzesDone.sort()).toEqual(['a', 'b']);
    expect(JSON.parse(sync.mergeValue('sachmat.drill', '{"x":{"ok":2,"best":5}}', '{"x":{"ok":3,"best":4},"y":{"ok":1}}', '{}'))).toEqual({
      x: { ok: 5, best: 5 },
      y: { ok: 1 },
    });
    expect(sync.zeroBase({ a: 1, b: { c: 2, d: 'x' }, e: [1] })).toEqual({ a: 0, b: { c: 0, d: undefined }, e: [] });
  });

  it('data jiného hráče se k účtu přičtou (ne vyšší hodnota)', async () => {
    const acc = await accountWith({ 'sachmat.stats': { games: 3, wins: 2, puzzlesSolved: 7 } });
    use(makeStorage());
    set('sachmat.stats', { games: 1, wins: 0, puzzlesSolved: 2 });
    await sync.adoptAccount(acc, 'merge');
    expect(json('sachmat.stats')).toMatchObject({ games: 4, wins: 2, puzzlesSolved: 9 });
    // sloučená verze odejde do účtu a další synchronizace už nic nepřičte
    await sync.syncNow();
    await sync.syncNow();
    expect(json('sachmat.stats')).toMatchObject({ games: 4, wins: 2, puzzlesSolved: 9 });
    const [, pulled] = await api('sync?since=', acc.token);
    expect(JSON.parse(pulled.items.find((i: Json) => i.key === 'sachmat.stats').value)).toMatchObject({ games: 4, puzzlesSolved: 9 });
  });

  it('stejný hráč znovu přihlášený (odhlášený odjinud): základy zůstanou → přičte se jen to, co přibylo', async () => {
    const acc = await accountWith({ 'sachmat.stats': { games: 10, puzzlesSolved: 20 } });
    use(makeStorage());
    set('sachmat.online', { id: acc.id, name: acc.name, token: acc.token, login: acc.login });
    set('sachmat.sync', { enabled: true, lastPull: null, hashes: {}, bases: {}, skipped: [], lastOk: null });
    await sync.syncNow();
    expect(json('sachmat.stats')).toMatchObject({ games: 10, puzzlesSolved: 20 });
    // tady +1 partie; jinde +2 úlohy (z jiného zařízení stejného účtu)
    set('sachmat.stats', { games: 11, puzzlesSolved: 20 });
    const [, other] = await api('account/login', undefined, { login: acc.login, password: 'tajne-heslo-1' });
    await api('sync', other.token, { items: [{ key: 'sachmat.stats', value: JSON.stringify({ games: 10, puzzlesSolved: 22 }) }], base: new Date().toISOString() });
    // toto zařízení se přihlásí znovu (nový token, stejný hráč)
    const [, again] = await api('account/login', undefined, { login: acc.login, password: 'tajne-heslo-1' });
    await sync.adoptAccount(again, 'merge');
    expect(json('sachmat.stats')).toMatchObject({ games: 11, puzzlesSolved: 22 });
  });
});
