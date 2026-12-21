// Účet (jméno + heslo) nad databází v paměti (PGlite) se stejnými migracemi jako na Netlify.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { installNetlifyEnv } from './support/netlify-env';
import { query } from './support/netlify-database';
import { createHash } from 'node:crypto';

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
    expect((await call('account', p.token))[1]).toEqual({ login: null, otherDevices: 0 });
    const login = uniq('anna');
    const [s, r] = await call('account/register', p.token, { login, password: 'sachy-1234' });
    expect(s).toBe(201);
    expect(r.login).toBe(login);
    expect(r.recoveryCode).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/);
    expect(r.otherDevices).toBe(0);
    expect((await call('account', p.token))[1]).toEqual({ login, otherDevices: 0 });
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
    expect((await call('account', p.token))[1]).toEqual({ login: null, otherDevices: 0 });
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

  it('po 10 chybách na jedno jméno z jedné adresy 429 (i se správným heslem); jiný účet to nezablokuje', async () => {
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

describe('účet: limity pokusů nejdou zneužít k zablokování majitele', () => {
  it('chyby útočníka z jiných adres majiteli nevadí: přihlášení, změna hesla, odhlášení ostatních i obnova projdou', async () => {
    const a = await account(uniq('obet'));
    // 10 chyb z deseti různých adres a dalších 10 z jedné adresy
    for (let i = 0; i < 10; i++) expect((await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' }, `2.2.2.${i}`))[0]).toBe(401);
    for (let i = 0; i < 10; i++) expect((await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' }, '3.3.3.3'))[0]).toBe(401);
    // útočníkova adresa je pro toto jméno zablokovaná (i se správným heslem)…
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '3.3.3.3'))[0]).toBe(429);
    // …majitel z vlastní adresy ne
    const [ls, l] = await call('account/login', undefined, { login: a.login, password: a.password }, '1.1.1.1');
    expect(ls).toBe(200);
    expect((await call('account/password', l.token, { currentPassword: a.password, newPassword: 'nove-heslo-77', logoutOthers: false }, '1.1.1.1'))[0]).toBe(200);
    expect((await call('account/recovery-code', l.token, { password: 'nove-heslo-77' }, '1.1.1.1'))[0]).toBe(200);
    expect((await call('account/logout-others', l.token, { password: 'nove-heslo-77' }, '1.1.1.1'))[0]).toBe(200);
    // obnova kódem nemá limit na jméno
    const [rc, r] = await call('account/recovery-code', l.token, { password: 'nove-heslo-77' }, '1.1.1.1');
    expect(rc).toBe(200);
    expect((await call('account/recover', undefined, { login: a.login, recoveryCode: r.recoveryCode, newPassword: 'nove-heslo-88' }, '1.1.1.1'))[0]).toBe(200);
  });

  it('úspěšné přihlášení vynuluje chyby jen pro svou adresu; pojistka 100 chyb na jméno ze všech adres', async () => {
    const a = await account(uniq('pojistka'));
    for (let i = 0; i < 9; i++) await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' }, '4.4.4.4');
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '4.4.4.4'))[0]).toBe(200);
    for (let i = 0; i < 10; i++) expect((await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' }, '4.4.4.4'))[0]).toBe(401);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '4.4.4.4'))[0]).toBe(429);
    // celkem nad 100 chyb ze všech adres → jméno se na čtvrthodinu zablokuje všude (útočník s mnoha adresami)
    const key = createHash('sha256').update(`auth:login:${a.login}`).digest('hex');
    await query("INSERT INTO auth_attempts (kind, key) SELECT 'login', $1 FROM generate_series(1, 100)", [key]);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '5.5.5.5'))[0]).toBe(429);
    await query("UPDATE auth_attempts SET at = at - INTERVAL '16 minutes'");
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '5.5.5.5'))[0]).toBe(200);
  });

  it('adresy IPv6 se počítají po sítích /64', async () => {
    const { ipKey } = await import('../netlify/functions/api.mts');
    expect(ipKey('1.2.3.4')).toBe('1.2.3.4');
    expect(ipKey('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(ipKey('2001:db8:1:2::1')).toBe('2001:db8:1:2::/64');
    expect(ipKey('2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:1:2::/64');
    expect(ipKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(ipKey('[2001:db8:1:2::5]')).toBe('2001:db8:1:2::/64');
    expect(ipKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(ipKey(undefined)).toBeNull();
    // útočník, který mění adresy v jedné síti /64, má jeden společný limit
    const a = await account(uniq('ipv6'));
    for (let i = 1; i <= 10; i++) await call('account/login', undefined, { login: a.login, password: 'spatne-heslo' }, `2001:db8:7:7::${i.toString(16)}`);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '2001:db8:7:7::ff'))[0]).toBe(429);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '2001:db8:7:8::1'))[0]).toBe(200);
  });

  it('ověření hesla u změn účtu má limit na token zařízení – útočník s jiným tokenem ho nevyčerpá', async () => {
    const a = await account(uniq('potvrzeni'));
    const [, other] = await call('account/login', undefined, { login: a.login, password: a.password });
    for (let i = 0; i < 10; i++) expect((await call('account/logout-others', other.token, { password: 'spatne-heslo' }))[0]).toBe(403);
    expect((await call('account/logout-others', other.token, { password: a.password }))[0]).toBe(429);
    // majitel na svém zařízení může dál (i přihlásit se odjinud)
    expect((await call('account/recovery-code', a.token, { password: a.password }))[0]).toBe(200);
    expect((await call('account/login', undefined, { login: a.login, password: a.password }, '6.6.6.6'))[0]).toBe(200);
    expect((await call('account/logout-others', a.token, { password: a.password }))[0]).toBe(200);
    expect((await call('account', other.token))[0]).toBe(401);
  });

  it('obnova kódem: jen limit na adresu', async () => {
    const a = await account(uniq('obnova'));
    const ip = '7.7.7.7';
    for (let i = 0; i < 20; i++)
      expect((await call('account/recover', undefined, { login: a.login, recoveryCode: 'AAAAA-AAAAA-AAAAA-AAAAA', newPassword: 'nove-heslo-11' }, ip))[0]).toBe(401);
    expect((await call('account/recover', undefined, { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'nove-heslo-11' }, ip))[0]).toBe(429);
    // z jiné adresy kód projde – a chyby z adresy útočníka nezablokovaly ani přihlášení
    expect((await call('account/recover', undefined, { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'nove-heslo-11' }, '7.7.7.8'))[0]).toBe(200);
    expect((await call('account/login', undefined, { login: a.login, password: 'nove-heslo-11' }, ip))[0]).toBe(200);
  });

  it('neznámé jméno se ověřuje proti pevnému otisku (stejně dlouho jako existující účet)', async () => {
    const a = await account(uniq('cas'));
    const time = async (login: string, ip: string) => {
      const t = performance.now();
      expect((await call('account/login', undefined, { login, password: 'spatne-heslo' }, ip))[0]).toBe(401);
      return performance.now() - t;
    };
    const unknown = await time(uniq('nikdo'), '8.8.8.1');
    const known = await time(a.login, '8.8.8.2');
    expect(unknown).toBeGreaterThan(known * 0.4);
  });
});

describe('účet: odhlášení ostatních po změně hesla, obnově a propojení', () => {
  it('obnova heslem odhlásí všechna dosavadní zařízení (i ta propojená kódem) a zruší jejich upozornění', async () => {
    const a = await account(uniq('unik'));
    const [, atk] = await call('account/login', undefined, { login: a.login, password: a.password }, '9.1.1.1');
    const [, lc] = await call('link', atk.token, { password: a.password });
    const [, atk2] = await call('link/claim', undefined, { code: lc.code });
    const [, pending] = await call('link', atk.token, { password: a.password });
    await query('INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth) VALUES ($1, $2, $3, $3)', [`https://push.example/atk-${a.id}`, a.id, 'x']);
    const [s, r] = await call('account/recover', undefined, { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'cerstve-heslo-9' });
    expect(s).toBe(200);
    expect((await call('account', r.token))[0]).toBe(200);
    for (const t of [a.token, atk.token, atk2.token]) expect((await call('account', t))[0]).toBe(401);
    expect((await call('link/claim', undefined, { code: pending.code }))[0]).toBe(404);
    expect(await query('SELECT 1 FROM push_subscriptions WHERE player_id = $1', [a.id])).toHaveLength(0);
  });

  it('změna hesla odhlásí ostatní zařízení (výchozí); s logoutOthers: false je nechá', async () => {
    const a = await account(uniq('heslozmena'));
    const login = async (pw: string) => (await call('account/login', undefined, { login: a.login, password: pw }))[1].token as string;
    const b = await login(a.password);
    const [s, r] = await call('account/password', a.token, { currentPassword: a.password, newPassword: 'druhe-heslo-2' });
    expect(s).toBe(200);
    expect(r).toEqual({ ok: true, loggedOut: true });
    expect((await call('account', b))[0]).toBe(401);
    expect((await call('account', a.token))[0]).toBe(200);
    const c = await login('druhe-heslo-2');
    const [s2, r2] = await call('account/password', a.token, { currentPassword: 'druhe-heslo-2', newPassword: 'treti-heslo-3', logoutOthers: false });
    expect(s2).toBe(200);
    expect(r2.loggedOut).toBe(false);
    expect((await call('account', c))[0]).toBe(200);
  });

  it('kód pro propojení zařízení chce u hráče s účtem heslo (bez účtu ne)', async () => {
    const p = await player('Bez účtu');
    expect((await call('link', p.token, {}))[0]).toBe(200);
    const a = await account(uniq('propojeni'));
    const [s1, e1] = await call('link', a.token, {});
    expect(s1).toBe(400);
    expect(e1.error).toBe('Zadej heslo.');
    expect((await call('link', a.token, { password: 'spatne-heslo' }))[0]).toBe(403);
    const [s3, r3] = await call('link', a.token, { password: a.password });
    expect(s3).toBe(200);
    expect(r3.code).toMatch(/^[A-Z0-9]{6}$/);
  });

  it('účet založený na propojeném zařízení: odpověď i ostatní zařízení vědí o dalších zařízeních a o účtu', async () => {
    const orig = await player('Původní');
    const [, lc] = await call('link', orig.token, {});
    const [, paired] = await call('link/claim', undefined, { code: lc.code });
    const [before] = [(await call('account', paired.token))[1]];
    expect(before).toEqual({ login: null, otherDevices: 1 });
    const login = uniq('sparovane');
    const [s, r] = await call('account/register', paired.token, { login, password: 'moje-heslo-12' });
    expect(s).toBe(201);
    expect(r.otherDevices).toBe(1);
    // původní zařízení po obnovení uvidí, že k datům patří účet
    expect((await call('account', orig.token))[1]).toEqual({ login, otherDevices: 1 });
  });
});

describe('účet: pravidla hesla a jména na serveru', () => {
  it('běžné heslo odmítne při založení, změně i obnově', async () => {
    const p = await player('Běžné');
    const [s, r] = await call('account/register', p.token, { login: uniq('bezne'), password: 'Heslo123' });
    expect(s).toBe(400);
    expect(r.error).toBe('Tohle heslo je moc běžné, zvol jiné.');
    const a = await account(uniq('bezne'));
    expect((await call('account/password', a.token, { currentPassword: a.password, newPassword: 'qwertz123' }))[1].error).toBe('Tohle heslo je moc běžné, zvol jiné.');
    expect((await call('account/recover', undefined, { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'šachmat123' }))[1].error).toBe(
      'Tohle heslo je moc běžné, zvol jiné.',
    );
  });

  it('jméno: jen vyjmenovaná písmena; široká písmena a ligatury se sjednotí (NFKC)', async () => {
    const p = await player('Znaky');
    const [bad, e] = await call('account/register', p.token, { login: `ɑnna${n}`, password: 'dlouhe-heslo-1' });
    expect(bad).toBe(400);
    expect(e.error).toContain('jen písmena');
    const base = uniq('ｏﬀice');
    const [s, r] = await call('account/register', p.token, { login: base, password: 'dlouhe-heslo-1' });
    expect(s).toBe(201);
    expect(r.login).toBe(base.normalize('NFKC'));
    expect((await call('account/login', undefined, { login: base.normalize('NFKC').toUpperCase(), password: 'dlouhe-heslo-1' }))[0]).toBe(200);
  });
});
