// „Toto zařízení bylo odhlášeno“: pozná se jen ze skutečné odpovědi 401 na zařízení přihlášeném k účtu
// (úvodní synchronizace, Online), ne bez připojení ani u hráče bez účtu; pak se synchronizace dál nezkouší.
// Klient src/lib/sync.ts a online.ts proti skutečné funkci API nad databází v paměti (PGlite).
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { installNetlifyEnv } from './support/netlify-env';

vi.mock('@netlify/database', () => import('./support/netlify-database'));
vi.mock('web-push', () => import('./support/web-push'));

installNetlifyEnv();

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Handler = (req: Request, ctx: unknown) => Promise<Response>;
let handler: Handler;
let sync: typeof import('../src/lib/sync');
let online: typeof import('../src/lib/online');
let so: typeof import('../src/lib/signedOut');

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

let storage: Storage;
const set = (k: string, v: unknown) => storage.setItem(k, JSON.stringify(v));

async function api(path: string, token?: string, body?: unknown): Promise<[number, Json]> {
  const req = new Request(`http://localhost/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: { '0': path.split('?')[0] }, waitUntil: () => {} });
  return [res.status, await res.json()];
}

/** požadavky, které zařízení poslalo; `offline` = fetch selže jako bez připojení */
let calls: string[] = [];
let offline = false;
function server() {
  calls = [];
  offline = false;
  vi.stubGlobal('fetch', (async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace(/^\/api\//, '');
    calls.push(path);
    if (offline) throw new TypeError('Failed to fetch');
    return handler(new Request(`http://localhost/api/${path}`, init), { params: { '0': path.split('?')[0] }, waitUntil: () => {} });
  }) as unknown as typeof fetch);
}

/** Zařízení s danou identitou a zapnutou synchronizací. */
function device(identity: Record<string, unknown>) {
  storage = makeStorage();
  vi.stubGlobal('localStorage', storage);
  set('sachmat.online', identity);
  set('sachmat.sync', { enabled: true, lastPull: null, hashes: {}, bases: {}, skipped: [], lastOk: null });
  set('sachmat.stats', { games: 1 });
}

let n = 0;
async function accountDevice() {
  const [, p] = await api('player', undefined, { name: 'Hráč' });
  const login = `odhl${++n}${Math.random().toString(36).slice(2, 6)}`;
  await api('account/register', p.token, { login, password: 'tajne-heslo-1' });
  device({ id: p.id, name: p.name, token: p.token, login });
  return { ...p, login } as { id: string; name: string; token: string; login: string };
}

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as unknown as Handler;
  storage = makeStorage();
  vi.stubGlobal('localStorage', storage);
  so = await import('../src/lib/signedOut');
  sync = await import('../src/lib/sync');
  online = await import('../src/lib/online');
});

beforeEach(() => {
  so.clearSignedOut();
  server();
});

describe('kdy je zařízení „odhlášené“', () => {
  it('jen 401, jen s účtem, jen pro token, který zařízení pořád používá', () => {
    const me = { token: 't1', login: 'anna' };
    expect(so.isSignedOutResponse(401, 't1', me)).toBe(true);
    expect(so.isSignedOutResponse(0, 't1', me)).toBe(false);
    expect(so.isSignedOutResponse(403, 't1', me)).toBe(false);
    expect(so.isSignedOutResponse(500, 't1', me)).toBe(false);
    expect(so.isSignedOutResponse(401, 't1', { token: 't1' })).toBe(false);
    expect(so.isSignedOutResponse(401, 't0', me)).toBe(false);
    expect(so.isSignedOutResponse(401, null, me)).toBe(false);
    expect(so.isSignedOutResponse(401, 't1', null)).toBe(false);
  });

  it('odběratelé se dozví o odhlášení i o novém přihlášení', () => {
    const seen: boolean[] = [];
    const off = so.onSignedOut((on) => seen.push(on));
    expect(so.noteResponse(401, 'x', { token: 'x', login: 'a' })).toBe(true);
    so.noteResponse(401, 'x', { token: 'x', login: 'a' });
    so.clearSignedOut();
    off();
    so.noteResponse(401, 'x', { token: 'x', login: 'a' });
    expect(seen).toEqual([true, false]);
  });
});

describe('úvodní synchronizace na odhlášeném zařízení', () => {
  it('401 → odhlášeno a další synchronizace už nic neposílá', async () => {
    const a = await accountDevice();
    // na jiném zařízení: přihlášení a „Odhlásit všechna ostatní“
    const [, other] = await api('account/login', undefined, { login: a.login, password: 'tajne-heslo-1' });
    expect((await api('account/logout-others', other.token, { password: 'tajne-heslo-1' }))[0]).toBe(200);
    const err = await sync.syncNow().catch((e) => e);
    expect(err).toBeInstanceOf(online.ApiError);
    expect(err.status).toBe(401);
    expect(so.isSignedOut()).toBe(true);
    expect(calls).toHaveLength(1);
    // automatika (odeslání změn, stažení při návratu) už server nezatěžuje
    expect(await sync.pushOnly()).toBe(false);
    expect(await sync.syncNow()).toBe(false);
    expect(calls).toHaveLength(1);
    // data v zařízení zůstala
    expect(storage.getItem('sachmat.stats')).toBe('{"games":1}');

    // nové přihlášení: zase se synchronizuje
    const [, again] = await api('account/login', undefined, { login: a.login, password: 'tajne-heslo-1' });
    await sync.adoptAccount(again, 'merge');
    expect(so.isSignedOut()).toBe(false);
    expect(calls.length).toBeGreaterThan(1);
    expect(await sync.syncNow()).toBeTypeOf('boolean');
  });

  it('bez připojení se nic neděje (status 0 není odhlášení) a synchronizace to zkusí příště', async () => {
    await accountDevice();
    offline = true;
    const err = await sync.syncNow().catch((e) => e);
    expect(err.status).toBe(0);
    expect(so.isSignedOut()).toBe(false);
    offline = false;
    await sync.syncNow();
    expect(calls.length).toBe(2);
  });

  it('hráč bez účtu: neplatný token odhlášení neukáže', async () => {
    const [, p] = await api('player', undefined, { name: 'Anonym' });
    device({ id: p.id, name: p.name, token: p.token });
    expect((await api('player/forget', p.token, {}))[1]).toEqual({ deleted: 'deleted' });
    const err = await sync.syncNow().catch((e) => e);
    expect(err.status).toBe(401);
    expect(so.isSignedOut()).toBe(false);
  });

  it('401 z Online (seznam partií) na přihlášeném zařízení taky znamená odhlášeno', async () => {
    const a = await accountDevice();
    const [, other] = await api('account/login', undefined, { login: a.login, password: 'tajne-heslo-1' });
    // jedno konkrétní zařízení odhlášené ze seznamu zařízení
    const [, list] = await api('account/devices', other.token);
    const mine = list.devices.find((d: Json) => !d.current);
    expect((await api(`account/devices/${mine.id}/logout`, other.token, { password: 'tajne-heslo-1' }))[0]).toBe(200);
    await expect(online.api.myGames()).rejects.toMatchObject({ status: 401 });
    expect(so.isSignedOut()).toBe(true);
  });
});
