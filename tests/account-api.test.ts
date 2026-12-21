// Účet (jméno + heslo) nad databází v paměti (PGlite) se stejnými migracemi jako na Netlify.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { installNetlifyEnv } from './support/netlify-env';
import { query } from './support/netlify-database';

vi.mock('@netlify/database', () => import('./support/netlify-database'));
vi.mock('web-push', () => import('./support/web-push'));

installNetlifyEnv();

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let handler: (req: Request, ctx: unknown) => Promise<Response>;

async function call(path: string, token?: string, body?: unknown, ip?: string): Promise<[number, Json]> {
  const req = new Request(`http://localhost/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: { '0': path.split('?')[0] }, waitUntil: () => {}, ip });
  return [res.status, await res.json()];
}

async function player(name: string) {
  const [s, p] = await call('player', undefined, { name });
  expect(s).toBe(201);
  return p as { id: string; name: string; token: string };
}

let n = 0;
/** jedinečné jméno účtu pro každý test (databáze je společná) */
const uniq = (base: string) => `${base}${++n}${Math.random().toString(36).slice(2, 6)}`;

async function account(login: string, password = 'tajne-heslo-1') {
  const p = await player('Hráč');
  const [s, r] = await call('account/register', p.token, { login, password });
  expect(s, JSON.stringify(r)).toBe(201);
  return { ...p, login: r.login as string, recoveryCode: r.recoveryCode as string, password };
}

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as typeof handler;
});

describe('účet: založení', () => {
  it('připojí jméno a heslo k hráči zařízení a vrátí záchranný kód; data hráče zůstávají', async () => {
    const p = await player('Anna');
    await call('sync', p.token, { items: [{ key: 'sachmat.stats', value: '{"games":3}' }], base: null });
    const [none] = await call('account', p.token);
    expect(none).toBe(200);
    expect((await call('account', p.token))[1]).toEqual({ login: null });
    const login = uniq('anna');
    const [s, r] = await call('account/register', p.token, { login, password: 'sachy-1234' });
    expect(s).toBe(201);
    expect(r.login).toBe(login);
    expect(r.recoveryCode).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/);
    expect((await call('account', p.token))[1]).toEqual({ login });
    // v databázi jen otisky
    const [row] = await query<Json>('SELECT login, pw_hash, recovery_hash FROM players WHERE id = $1', [p.id]);
    expect(row.pw_hash).toMatch(/^scrypt\$131072\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(row.pw_hash).not.toContain('sachy-1234');
    expect(row.recovery_hash).toMatch(/^[0-9a-f]{64}$/);
    // přihlášení odjinud vidí stejná data
    const [ls, l] = await call('account/login', undefined, { login, password: 'sachy-1234' });
    expect(ls).toBe(200);
    expect(l).toMatchObject({ id: p.id, name: 'Anna', login });
    expect(l.token).toMatch(/^[0-9a-f]{64}$/);
    const [, pulled] = await call('sync?since=', l.token);
    expect(pulled.items.map((i: Json) => i.key)).toContain('sachmat.stats');
  });

  it('obsazené jméno a druhý účet téhož hráče odmítne (409)', async () => {
    const a = await account(uniq('obsazene'));
    const b = await player('Bára');
    const [s, r] = await call('account/register', b.token, { login: a.login.toUpperCase(), password: 'jine-heslo-9' });
    expect(s).toBe(409);
    expect(r.error).toBe('Toto jméno už někdo používá.');
    const [s2, r2] = await call('account/register', a.token, { login: uniq('druhy'), password: 'jine-heslo-9' });
    expect(s2).toBe(409);
    expect(r2.error).toContain('už je přihlášené');
    const [s3] = await call('account/register', undefined, { login: uniq('bez'), password: 'jine-heslo-9' });
    expect(s3).toBe(401);
  });

  it('jméno se sjednotí: velikost písmen, mezery na krajích, složené znaky', async () => {
    const base = uniq('tomáš');
    const p = await player('Tomáš');
    const [s, r] = await call('account/register', p.token, { login: `  ${base.toUpperCase().normalize('NFD')} `, password: 'heslo-heslo' });
    expect(s).toBe(201);
    expect(r.login).toBe(base);
    for (const variant of [base, base.toUpperCase(), ` ${base} `, base.normalize('NFD')]) {
      const [ls, l] = await call('account/login', undefined, { login: variant, password: 'heslo-heslo' });
      expect(ls, variant).toBe(200);
      expect(l.id).toBe(p.id);
    }
    // bez háčku je to jiné jméno
    const [other] = await call('account/login', undefined, { login: base.replace('á', 'a'), password: 'heslo-heslo' });
    expect(other).toBe(401);
  });

  it('pravidla jména a hesla', async () => {
    const p = await player('Pravidla');
    const bad = async (login: string, password: string) => (await call('account/register', p.token, { login, password }))[1].error;
    expect(await bad('ab', 'dlouhe-heslo')).toContain('aspoň 3');
    expect(await bad('a'.repeat(31), 'dlouhe-heslo')).toContain('nejvýš 30');
    expect(await bad('jan novak', 'dlouhe-heslo')).toContain('bez mezer');
    expect(await bad('Иван', 'dlouhe-heslo')).toContain('jen písmena');
    expect(await bad(uniq('kratke'), 'kratke')).toContain('aspoň 8');
    expect(await bad(uniq('dlouhe'), 'x'.repeat(201))).toContain('nejvýš 200');
    const login = uniq('stejne');
    expect(await bad(login, login.toUpperCase())).toBe('Heslo nesmí být stejné jako jméno.');
    expect((await call('account', p.token))[1]).toEqual({ login: null });
  });
});

describe('účet: přihlášení', () => {
  it('špatné heslo i neznámé jméno dostanou stejnou obecnou chybu', async () => {
    const a = await account(uniq('pepa'));
    const [s1, r1] = await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' });
    const [s2, r2] = await call('account/login', undefined, { login: uniq('nikdo'), password: 'spatne-heslo' });
    expect([s1, s2]).toEqual([401, 401]);
    expect(r1.error).toBe('Špatné jméno nebo heslo.');
    expect(r2.error).toBe(r1.error);
    const [s3, r3] = await call('account/login', undefined, { login: a.login, password: '' });
    expect(s3).toBe(400);
    expect(r3.error).toBe('Zadej jméno i heslo.');
  });

  it('po 10 chybách na jedno jméno 429 (i se správným heslem); jiný účet to nezablokuje', async () => {
    const a = await account(uniq('limit'));
    const b = await account(uniq('soused'));
    for (let i = 0; i < 10; i++) expect((await call('account/login', undefined, { login: a.login, password: `spatne-${i}-heslo` }))[0]).toBe(401);
    const [s, r] = await call('account/login', undefined, { login: a.login, password: a.password });
    expect(s).toBe(429);
    expect(r.error).toBe('Příliš mnoho pokusů, zkus to za chvíli.');
    expect((await call('account/login', undefined, { login: b.login, password: b.password }))[0]).toBe(200);
    // po čtvrthodině se zase dá přihlásit
    await query("UPDATE auth_attempts SET at = at - INTERVAL '16 minutes'");
    expect((await call('account/login', undefined, { login: a.login, password: a.password }))[0]).toBe(200);
  });

  it('úspěšné přihlášení vynuluje chyby; limit 30 chyb z jedné adresy platí přes různá jména', async () => {
    const a = await account(uniq('adresa'));
    const ip = `10.0.${n}.${Math.floor(Math.random() * 200)}`;
    for (let i = 0; i < 9; i++) await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' }, ip);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, ip))[0]).toBe(200);
    expect((await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' }, ip))[0]).toBe(401);
    // dalších 20 chyb z téže adresy na neexistující jména → celkem 30 chyb z adresy
    for (let i = 0; i < 20; i++) await call('account/login', undefined, { login: uniq('x'), password: 'spatne-heslo' }, ip);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, ip))[0]).toBe(429);
    // z jiné adresy to jde
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '10.9.9.9'))[0]).toBe(200);
  });
});

describe('účet: záchranný kód a změny', () => {
  it('obnova hesla kódem: kód se vymění, starý přestane platit, staré heslo taky', async () => {
    const a = await account(uniq('zapomnel'));
    // kód jde zadat malými písmeny, s mezerami a s O místo nuly
    const typed = a.recoveryCode.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o');
    const [s, r] = await call('account/recover', undefined, { login: a.login, recoveryCode: typed, newPassword: 'nove-heslo-2' });
    expect(s, JSON.stringify(r)).toBe(200);
    expect(r).toMatchObject({ id: a.id, login: a.login });
    expect(r.token).toMatch(/^[0-9a-f]{64}$/);
    expect(r.recoveryCode).not.toBe(a.recoveryCode);
    const [again, e] = await call('account/recover', undefined, { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'dalsi-heslo-3' });
    expect(again).toBe(401);
    expect(e.error).toBe('Špatné jméno nebo záchranný kód.');
    expect((await call('account/login', undefined, { login: a.login, password: a.password }))[0]).toBe(401);
    expect((await call('account/login', undefined, { login: a.login, password: 'nove-heslo-2' }))[0]).toBe(200);
    // nový kód funguje; slabé nové heslo se odmítne dřív, než se kód použije
    const [weak] = await call('account/recover', undefined, { login: a.login, recoveryCode: r.recoveryCode, newPassword: 'kratke' });
    expect(weak).toBe(400);
    expect((await call('account/recover', undefined, { login: a.login, recoveryCode: r.recoveryCode, newPassword: 'treti-heslo-4' }))[0]).toBe(200);
    // neznámé jméno: stejná chyba
    expect((await call('account/recover', undefined, { login: uniq('nikdo'), recoveryCode: r.recoveryCode, newPassword: 'treti-heslo-4' }))[1].error).toBe(
      'Špatné jméno nebo záchranný kód.',
    );
  });

  it('změna hesla vyžaduje současné heslo', async () => {
    const a = await account(uniq('zmena'));
    const [bad, e] = await call('account/password', a.token, { currentPassword: 'spatne-heslo', newPassword: 'nove-heslo-5' });
    expect(bad).toBe(403);
    expect(e.error).toBe('Heslo nesouhlasí.');
    const [weak] = await call('account/password', a.token, { currentPassword: a.password, newPassword: 'kratke' });
    expect(weak).toBe(400);
    const [ok] = await call('account/password', a.token, { currentPassword: a.password, newPassword: 'nove-heslo-5' });
    expect(ok).toBe(200);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }))[0]).toBe(401);
    expect((await call('account/login', undefined, { login: a.login, password: 'nove-heslo-5' }))[0]).toBe(200);
    // hráč bez účtu nemá co měnit
    const p = await player('Bez účtu');
    expect((await call('account/password', p.token, { currentPassword: 'x', newPassword: 'nove-heslo-5' }))[0]).toBe(400);
  });

  it('nový záchranný kód (s heslem) zneplatní starý', async () => {
    const a = await account(uniq('kod'));
    expect((await call('account/recovery-code', a.token, { password: 'spatne-heslo' }))[0]).toBe(403);
    const [s, r] = await call('account/recovery-code', a.token, { password: a.password });
    expect(s).toBe(200);
    expect(r.recoveryCode).not.toBe(a.recoveryCode);
    expect((await call('account/recover', undefined, { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'nove-heslo-6' }))[0]).toBe(401);
    expect((await call('account/recover', undefined, { login: a.login, recoveryCode: r.recoveryCode, newPassword: 'nove-heslo-6' }))[0]).toBe(200);
  });
});

describe('účet: odhlášení', () => {
  it('odhlášení zneplatní token tohoto zařízení – druhotný i původní; účet zůstane dostupný přihlášením', async () => {
    const a = await account(uniq('odhlas'));
    const [, l] = await call('account/login', undefined, { login: a.login, password: a.password });
    // druhotné zařízení se odhlásí
    expect((await call('account/logout', l.token, {}))[0]).toBe(200);
    expect((await call('account', l.token))[0]).toBe(401);
    expect((await call('account', a.token))[0]).toBe(200);
    // původní zařízení se odhlásí
    expect((await call('account/logout', a.token, {}))[0]).toBe(200);
    expect((await call('account', a.token))[0]).toBe(401);
    // účet i data pořád existují
    const [s, again] = await call('account/login', undefined, { login: a.login, password: a.password });
    expect(s).toBe(200);
    expect(again.id).toBe(a.id);
    // hráč bez účtu se odhlásit nemůže (přišel by o data)
    const p = await player('Bez účtu');
    expect((await call('account/logout', p.token, {}))[0]).toBe(400);
    expect((await call('account', p.token))[0]).toBe(200);
  });

  it('odhlášení ostatních zařízení (s heslem): zůstane jen toto', async () => {
    const a = await account(uniq('ostatni'));
    const login = async () => (await call('account/login', undefined, { login: a.login, password: a.password }))[1].token as string;
    const [b, c] = [await login(), await login()];
    await query('INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth) VALUES ($1, $2, $3, $3), ($4, $2, $3, $3)', [
      `https://push.example/b-${a.id}`,
      a.id,
      'x',
      `https://push.example/c-${a.id}`,
    ]);
    expect((await call('account/logout-others', b, { password: 'spatne-heslo' }))[0]).toBe(403);
    const [s, r] = await call('account/logout-others', b, { password: a.password, endpoint: `https://push.example/b-${a.id}` });
    expect(s).toBe(200);
    expect(r).toEqual({ ok: true });
    expect((await call('account', b))[0]).toBe(200);
    expect((await call('account', c))[0]).toBe(401);
    expect((await call('account', a.token))[0]).toBe(401);
    const subs = await query<Json>('SELECT endpoint FROM push_subscriptions WHERE player_id = $1', [a.id]);
    expect(subs.map((x) => x.endpoint)).toEqual([`https://push.example/b-${a.id}`]);
    // i z původního zařízení
    const d = await login();
    const [s2] = await call('account/logout-others', d, { password: a.password });
    expect(s2).toBe(200);
    expect((await call('account', b))[0]).toBe(401);
    expect((await call('account', d))[0]).toBe(200);
  });
});
