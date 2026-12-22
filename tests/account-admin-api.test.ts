// Přihlášená zařízení, smazání účtu / hráče a správa hráčů nad databází v paměti (PGlite) se stejnými migracemi
// jako na Netlify (skutečná funkce netlify/functions/api.mts).
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { installNetlifyEnv } from './support/netlify-env';
import { query, pg } from './support/netlify-database';
import { UA } from './support/user-agents';

vi.mock('@netlify/database', () => import('./support/netlify-database'));
vi.mock('web-push', () => import('./support/web-push'));

const env = installNetlifyEnv();

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let handler: (req: Request, ctx: unknown) => Promise<Response>;

interface Opts {
  token?: string;
  body?: unknown;
  ip?: string;
  ua?: string;
  admin?: string;
}

async function call(path: string, o: Opts = {}): Promise<[number, Json]> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  if (o.ua) headers['user-agent'] = o.ua;
  if (o.admin !== undefined) headers['x-admin-key'] = o.admin;
  const req = new Request(`http://localhost/api/${path}`, {
    method: o.body === undefined ? 'GET' : 'POST',
    headers,
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const res = await handler(req, { params: { '0': path.split('?')[0] }, waitUntil: () => {}, ip: o.ip });
  return [res.status, await res.json()];
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

async function player(name: string, ua?: string) {
  const [s, p] = await call('player', { body: { name }, ua });
  expect(s).toBe(201);
  return p as { id: string; name: string; token: string };
}

let n = 0;
const uniq = (base: string) => `${base}${++n}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = 'tajne-heslo-1';

async function account(login = uniq('ucet'), ua: string = UA.iphoneSafari) {
  const p = await player('Hráč', ua);
  const [s, r] = await call('account/register', { token: p.token, body: { login, password: PASSWORD } });
  expect(s, JSON.stringify(r)).toBe(201);
  return { ...p, login: r.login as string, recoveryCode: r.recoveryCode as string };
}

async function loginToken(login: string, ua = UA.windowsChrome, password = PASSWORD): Promise<string> {
  const [s, r] = await call('account/login', { body: { login, password }, ua });
  expect(s, JSON.stringify(r)).toBe(200);
  return r.token;
}

const count = async (table: string, where: string, params: unknown[]) =>
  (await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${table} WHERE ${where}`, params))[0].n;

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as typeof handler;
});

describe('přihlášená zařízení', () => {
  it('seznam: jen vlastní zařízení, popisek z User-Agent, „toto zařízení“, bez tokenů a otisků', async () => {
    const a = await account();
    const pc = await loginToken(a.login, UA.windowsChrome);
    const other = await account(uniq('cizi'), UA.androidChrome);
    const [s, r] = await call('account/devices', { token: a.token });
    expect(s).toBe(200);
    expect(r.devices).toHaveLength(2);
    expect(r.devices[0]).toMatchObject({ label: 'iPhone · Safari', current: true });
    expect(r.devices[1]).toMatchObject({ label: 'Windows · Chrome', current: false });
    for (const d of r.devices) {
      expect(Object.keys(d).sort()).toEqual(['createdAt', 'current', 'id', 'label', 'lastSeenAt']);
      expect(d.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(JSON.stringify(d)).not.toContain(sha(a.token));
    }
    const [, fromPc] = await call('account/devices', { token: pc });
    expect(fromPc.devices.map((d: Json) => [d.label, d.current])).toEqual([
      ['Windows · Chrome', true],
      ['iPhone · Safari', false],
    ]);
    // cizí účet vidí jen svoje zařízení
    const [, theirs] = await call('account/devices', { token: other.token });
    expect(theirs.devices.map((d: Json) => d.label)).toEqual(['Android · Chrome']);
    expect(theirs.devices.map((d: Json) => d.id)).not.toContain(r.devices[0].id);
    // hráč bez účtu seznam nemá (400), bez tokenu 401
    const anon = await player('Bez účtu');
    expect((await call('account/devices', { token: anon.token }))[0]).toBe(400);
    expect((await call('account/devices'))[0]).toBe(401);
  });

  it('propojení kódem a obnova hesla dostanou popisek; neznámý prohlížeč → „Neznámé zařízení“', async () => {
    const a = await account();
    const [, lc] = await call('link', { token: a.token, body: { password: PASSWORD } });
    const [, paired] = await call('link/claim', { body: { code: lc.code }, ua: UA.ipad });
    await call('account/login', { body: { login: a.login, password: PASSWORD }, ua: 'curl/8.5.0' });
    const [, r] = await call('account/devices', { token: a.token });
    expect(r.devices.map((d: Json) => d.label).sort()).toEqual(['iPad · Safari', 'iPhone · Safari', 'Neznámé zařízení'].sort());
    expect((await call('account', { token: paired.token }))[0]).toBe(200);
    const [, rec] = await call('account/recover', { body: { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'nove-heslo-77' }, ua: UA.macSafari });
    const [, after] = await call('account/devices', { token: rec.token });
    expect(after.devices.map((d: Json) => [d.label, d.current])).toEqual([['Mac · Safari', true]]);
  });

  it('„naposledy aktivní“ se zapisuje nejvýš jednou za 10 minut', async () => {
    const a = await account();
    const hash = sha(a.token);
    const seen = async () => (await query<{ t: Date }>('SELECT last_seen_at AS t FROM player_tokens WHERE token_hash = $1', [hash]))[0].t;
    await query("UPDATE player_tokens SET last_seen_at = NOW() - INTERVAL '5 minutes' WHERE token_hash = $1", [hash]);
    const before = await seen();
    await call('account', { token: a.token });
    await call('sync?since=', { token: a.token });
    expect(new Date(await seen()).getTime()).toBe(new Date(before).getTime());
    await query("UPDATE player_tokens SET last_seen_at = NOW() - INTERVAL '11 minutes' WHERE token_hash = $1", [hash]);
    await call('account', { token: a.token });
    expect(Date.now() - new Date(await seen()).getTime()).toBeLessThan(60_000);
    // hráč (přátelé vidí „online“) se zapisuje dál při každém požadavku
    await query("UPDATE players SET last_seen = NOW() - INTERVAL '1 hour' WHERE id = $1", [a.id]);
    await call('account', { token: a.token });
    const [p] = await query<{ t: Date }>('SELECT last_seen AS t FROM players WHERE id = $1', [a.id]);
    expect(Date.now() - new Date(p.t).getTime()).toBeLessThan(60_000);
  });

  it('odhlášení jednoho zařízení: s heslem, jen cizí zařízení vlastního účtu, zruší i jeho upozornění', async () => {
    const a = await account();
    const pc = await loginToken(a.login, UA.windowsChrome);
    const tablet = await loginToken(a.login, UA.ipad);
    const other = await account();
    await call('push/subscribe', { token: pc, body: { subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/pc-${a.id}`, keys: { p256dh: 'x', auth: 'y' } } } });
    await call('push/subscribe', { token: tablet, body: { subscription: { endpoint: `https://web.push.apple.com/tab-${a.id}`, keys: { p256dh: 'x', auth: 'y' } } } });
    const [, list] = await call('account/devices', { token: a.token });
    const pcId = list.devices.find((d: Json) => d.label === 'Windows · Chrome').id;
    const meId = list.devices.find((d: Json) => d.current).id;
    expect((await call(`account/devices/${pcId}/logout`, { token: a.token, body: {} }))[0]).toBe(400);
    expect((await call(`account/devices/${pcId}/logout`, { token: a.token, body: { password: 'spatne-heslo' } }))[0]).toBe(403);
    // cizí účet zařízení neodhlásí (a nepozná, že existuje)
    const [s404, e404] = await call(`account/devices/${pcId}/logout`, { token: other.token, body: { password: PASSWORD } });
    expect([s404, e404.error]).toEqual([404, 'Zařízení nenalezeno.']);
    expect((await call('account/devices/nesmysl/logout', { token: a.token, body: { password: PASSWORD } }))[0]).toBe(404);
    // vlastní zařízení se odhlašuje jinak
    expect((await call(`account/devices/${meId}/logout`, { token: a.token, body: { password: PASSWORD } }))[0]).toBe(400);
    const [s, r] = await call(`account/devices/${pcId}/logout`, { token: a.token, body: { password: PASSWORD } });
    expect([s, r]).toEqual([200, { ok: true }]);
    expect((await call('account', { token: pc }))[0]).toBe(401);
    expect((await call('account', { token: tablet }))[0]).toBe(200);
    expect((await call('account', { token: a.token }))[0]).toBe(200);
    const subs = await query<{ endpoint: string }>('SELECT endpoint FROM push_subscriptions WHERE player_id = $1', [a.id]);
    expect(subs.map((x) => x.endpoint)).toEqual([`https://web.push.apple.com/tab-${a.id}`]);
    const [, after] = await call('account/devices', { token: a.token });
    expect(after.devices.map((d: Json) => d.label).sort()).toEqual(['iPad · Safari', 'iPhone · Safari']);
    // hráč bez účtu nemá heslo → nejde
    const anon = await player('Anonym');
    expect((await call(`account/devices/${pcId}/logout`, { token: anon.token, body: { password: 'x' } }))[0]).toBe(400);
  });

  it('původní token u hráče (starší zařízení) se při prvním použití přestěhuje do seznamu zařízení', async () => {
    const token = 'ab'.repeat(32);
    const [p] = await query<{ id: string }>("INSERT INTO players (token_hash, name, login) VALUES ($1, 'Starší', $2) RETURNING id", [sha(token), uniq('starsi')]);
    expect((await call('remind', { token, ua: UA.androidChrome }))[0]).toBe(200);
    expect(await count('player_tokens', 'token_hash = $1 AND player_id = $2', [sha(token), p.id])).toBe(1);
    expect((await query<Json>('SELECT token_hash FROM players WHERE id = $1', [p.id]))[0].token_hash).toBeNull();
    const rows = await query<Json>('SELECT label, last_seen_at FROM player_tokens WHERE player_id = $1', [p.id]);
    expect(rows).toEqual([expect.objectContaining({ label: 'Android · Chrome' })]);
    expect(rows[0].last_seen_at).not.toBeNull();
  });

  it('starší odběry upozornění bez tokenu zařízení se zruší s odhlášením jednoho zařízení (aplikace je ohlásí znovu)', async () => {
    const a = await account();
    const pc = await loginToken(a.login);
    const ep = (x: string) => `https://fcm.googleapis.com/fcm/send/${x}-${a.id}`;
    await call('push/subscribe', { token: a.token, body: { subscription: { endpoint: ep('telefon'), keys: { p256dh: 'x', auth: 'y' } } } });
    await call('push/subscribe', { token: pc, body: { subscription: { endpoint: ep('pc'), keys: { p256dh: 'x', auth: 'y' } } } });
    await query('INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth) VALUES ($1, $2, $3, $3)', [ep('stary'), a.id, 'x']);
    expect((await call('account/logout', { token: pc, body: {} }))[0]).toBe(200);
    const subs = await query<{ endpoint: string }>('SELECT endpoint FROM push_subscriptions WHERE player_id = $1', [a.id]);
    expect(subs.map((x) => x.endpoint)).toEqual([ep('telefon')]);
    // znovu ohlášený odběr (po spuštění aplikace) dostane token zařízení
    await call('push/subscribe', { token: a.token, body: { subscription: { endpoint: ep('telefon'), keys: { p256dh: 'x', auth: 'y' } } } });
    expect(await count('push_subscriptions', 'endpoint = $1 AND token_hash = $2', [ep('telefon'), sha(a.token)])).toBe(1);
  });

  it('seznam zařízení upozorní na nepřestěhovaný původní token; „odhlásit ostatní“ ho zruší', async () => {
    const a = await account();
    expect((await call('account/devices', { token: a.token }))[1]).not.toHaveProperty('legacy');
    await query('UPDATE players SET token_hash = $1 WHERE id = $2', [sha('7e'.repeat(32)), a.id]);
    const [, r] = await call('account/devices', { token: a.token });
    expect(r.legacy).toBe(true);
    expect(r.devices).toHaveLength(1);
    await call('account/logout-others', { token: a.token, body: { password: PASSWORD } });
    expect((await call('account/devices', { token: a.token }))[1]).not.toHaveProperty('legacy');
  });

  it('souběžné první použití původního tokenu: obě žádosti projdou, token je jen v player_tokens', async () => {
    const token = '5c'.repeat(32);
    const [p] = await query<{ id: string }>("INSERT INTO players (token_hash, name, login) VALUES ($1, 'Souběh', $2) RETURNING id", [sha(token), uniq('soubeh')]);
    const res = await Promise.all([call('account', { token }), call('account', { token }), call('remind', { token })]);
    expect(res.map((x) => x[0])).toEqual([200, 200, 200]);
    expect(await count('player_tokens', 'token_hash = $1 AND player_id = $2', [sha(token), p.id])).toBe(1);
    expect((await query<Json>('SELECT token_hash FROM players WHERE id = $1', [p.id]))[0].token_hash).toBeNull();
  });

  it('odhlášení ostatních zruší i nepřestěhovaný původní token', async () => {
    const a = await account();
    const legacy = 'cd'.repeat(32);
    await query('UPDATE players SET token_hash = $1 WHERE id = $2', [sha(legacy), a.id]);
    expect((await call('account/logout-others', { token: a.token, body: { password: PASSWORD } }))[0]).toBe(200);
    expect((await query<Json>('SELECT token_hash FROM players WHERE id = $1', [a.id]))[0].token_hash).toBeNull();
    expect((await call('account', { token: legacy }))[0]).toBe(401);
    expect((await call('account', { token: a.token }))[0]).toBe(200);
  });

  it('migrace jde spustit znovu: tokeny hráčů bez účtu přestěhuje hned, u účtů ne (může tam být nepoužívaný otisk)', async () => {
    const anon = 'ef'.repeat(32);
    const acc = '12'.repeat(32);
    const [a] = await query<{ id: string }>("INSERT INTO players (token_hash, name) VALUES ($1, 'Anonym') RETURNING id", [sha(anon)]);
    const [b] = await query<{ id: string }>("INSERT INTO players (token_hash, name, login) VALUES ($1, 'Účet', $2) RETURNING id", [sha(acc), uniq('mig')]);
    await pg.exec(readFileSync(new URL('../netlify/database/migrations/20261227090000_devices/migration.sql', import.meta.url), 'utf8'));
    expect(await count('player_tokens', 'player_id = $1', [a.id])).toBe(1);
    expect((await query<Json>('SELECT token_hash FROM players WHERE id = $1', [a.id]))[0].token_hash).toBeNull();
    expect(await count('player_tokens', 'player_id = $1', [b.id])).toBe(0);
    expect((await query<Json>('SELECT token_hash FROM players WHERE id = $1', [b.id]))[0].token_hash).toBe(sha(acc));
    // přestěhovaný token dál funguje a doplní se mu popisek
    expect((await call('account', { token: anon, ua: UA.macSafari }))[0]).toBe(200);
    expect((await query<Json>('SELECT label FROM player_tokens WHERE token_hash = $1', [sha(anon)]))[0].label).toBe('Mac · Safari');
  });
});

/** Partie mezi dvěma hráči přímo v databázi (rychlejší než přes API). */
async function game(id: string, white: string, black: string, status: string, extra = '') {
  await query(
    `INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen, status, moves, result, turn_started_at)
     VALUES ($1, $2, $2, $3, $4, $4, $5, $6, $7, NOW())`,
    [
      id,
      white,
      black,
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      status,
      status === 'waiting' ? '' : 'e2e4 e7e5',
      status === 'finished' ? '1-0' : null,
    ],
  );
  if (extra) await query(extra, [id]);
}

describe('smazání účtu', () => {
  it('chce jméno účtu a heslo; smaže všechno hráčovo, soupeři zůstane historie (Smazaný hráč)', async () => {
    const a = await account();
    const b = await account();
    const pc = await loginToken(a.login);
    // data, upozornění, kód pro propojení, počítadlo AI, otisk pokusu o heslo
    await call('sync', { token: a.token, body: { items: [{ key: 'sachmat.stats', value: '{"games":3}' }], base: null } });
    await call('push/subscribe', { token: a.token, body: { subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/del-${a.id}`, keys: { p256dh: 'x', auth: 'y' } } } });
    await call('link', { token: a.token, body: { password: PASSWORD } });
    await query('INSERT INTO ai_usage (player_id, count) VALUES ($1, 3)', [a.id]);
    await call('remind', { token: a.token, body: { hour: 18, tz: 'Europe/Prague' } });
    // sdílená historie a rozdělané věci
    const g = (s: string) => `${s}${a.id.slice(0, 5).toUpperCase()}`;
    await game(g('F'), a.id, b.id, 'finished');
    // rozehraná partie na 20 půltahů (od té délky se počítá do ratingu, i když skončí vzdáním)
    const TWENTY = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 b1d2 a7a6 a2a4 c8e6 h2h3 h7h6 f1e1 f8e8';
    await game(g('A'), b.id, a.id, 'active', `UPDATE games SET moves = '${TWENTY}' WHERE id = $1`);
    await game(g('W'), a.id, a.id, 'waiting', 'UPDATE games SET black_id = NULL WHERE id = $1');
    await game(g('I'), b.id, b.id, 'waiting', `UPDATE games SET black_id = NULL, invited_id = '${a.id}' WHERE id = $1`);
    await query("INSERT INTO duels (id, creator_id, opponent_id, puzzles, creator_result, opponent_result, finished_at) VALUES ($1, $2, $3, '[]', '{}', '{}', NOW())", [g('D'), a.id, b.id]);
    await query("INSERT INTO duels (id, creator_id, opponent_id, puzzles) VALUES ($1, $2, $3, '[]')", [g('U'), b.id, a.id]);
    await query("INSERT INTO events (id, kind, name, creator_id) VALUES ($1, 'match', 'Otevřený', $2)", [g('O'), a.id]);
    await query('INSERT INTO event_players (event_id, player_id) VALUES ($1, $2)', [g('O'), a.id]);
    await query("INSERT INTO events (id, kind, name, creator_id, status, games_count) VALUES ($1, 'match', 'Běžící', $2, 'active', 3)", [g('M'), b.id]);
    await query('INSERT INTO event_players (event_id, player_id) VALUES ($1, $2), ($1, $3)', [g('M'), a.id, b.id]);
    await game(g('E'), a.id, b.id, 'active', `UPDATE games SET event_id = '${g('M')}', event_round = 1 WHERE id = $1`);

    // potvrzení: jméno účtu, pak heslo (špatné heslo se počítá do limitu)
    expect((await call('account/delete', { token: a.token, body: { login: 'jiny', password: PASSWORD } }))[0]).toBe(400);
    expect((await call('account/delete', { token: a.token, body: { login: a.login, password: 'spatne-heslo' } }))[0]).toBe(403);
    expect(await count('auth_attempts', "kind = 'confirm'", [])).toBeGreaterThan(0);
    const confirmKey = sha(`auth:confirm:${a.id}|${sha(a.token)}`);
    expect(await count('auth_attempts', 'key = $1', [confirmKey])).toBe(1);
    // hráč bez účtu nebo cizí token
    expect((await call('account/delete', { token: b.token, body: { login: a.login, password: PASSWORD } }))[0]).toBe(400);

    const [s, r] = await call('account/delete', { token: a.token, body: { login: a.login.toUpperCase(), password: PASSWORD } });
    expect([s, r]).toEqual([200, { ok: true, deleted: 'anonymized' }]);

    // všechno, co patřilo jen hráči, je pryč
    for (const t of ['player_tokens', 'player_data', 'push_subscriptions', 'link_codes', 'ai_usage']) expect(await count(t, 'player_id = $1', [a.id]), t).toBe(0);
    expect(await count('auth_attempts', 'key = $1', [confirmKey])).toBe(0);
    const [row] = await query<Json>('SELECT * FROM players WHERE id = $1', [a.id]);
    expect(row).toMatchObject({ name: 'Smazaný hráč', login: null, pw_hash: null, recovery_hash: null, token_hash: null, remind_hour: null, pw_temp: null });
    expect(row.deleted_at).not.toBeNull();
    // přihlásit se nejde, tokeny neplatí
    for (const t of [a.token, pc]) expect((await call('account', { token: t }))[0]).toBe(401);
    expect((await call('account/login', { body: { login: a.login, password: PASSWORD } }))[0]).toBe(401);
    // jméno účtu je volné
    expect((await call('account/register', { token: (await player('Nový')).token, body: { login: a.login, password: 'jine-heslo-55' } }))[0]).toBe(201);

    // soupeř: dohraná partie a souboj zůstaly, rozehraná je vzdaná (soupeř vyhrál), pozvánky a nedohrané věci zmizely
    const games = await query<Json>('SELECT id, status, result, reason FROM games WHERE id = ANY($1) ORDER BY id', [[g('F'), g('A'), g('W'), g('I'), g('E')]]);
    expect(Object.fromEntries(games.map((x) => [x.id, [x.status, x.result, x.reason]]))).toEqual({
      [g('F')]: ['finished', '1-0', null],
      [g('A')]: ['finished', '1-0', 'resign'],
      [g('E')]: ['finished', '0-1', 'resign'],
    });
    expect(await count('duels', 'id = $1', [g('D')])).toBe(1);
    expect(await count('duels', 'id = $1', [g('U')])).toBe(0);
    expect(await count('events', 'id = $1', [g('O')])).toBe(0);
    expect((await query<Json>('SELECT status FROM events WHERE id = $1', [g('M')]))[0].status).toBe('finished');
    // zápas po vzdání nezaložil další partii se smazaným hráčem
    expect(await count('games', 'event_id = $1', [g('M')])).toBe(1);
    const [, mine] = await call('games', { token: b.token });
    const fin = mine.games.find((x: Json) => x.id === g('F'));
    expect(fin.white.name).toBe('Smazaný hráč');
    // mezi přáteli smazaný hráč není a vyzvat ho nejde
    const [, fr] = await call('friends', { token: b.token });
    expect(fr.friends.map((f: Json) => f.id)).not.toContain(a.id);
    expect((await call('games', { token: b.token, body: { color: 'w', opponent: a.id } }))[0]).toBe(400);
    expect((await call('duels', { token: b.token, body: { puzzles: Array.from({ length: 10 }, (_, i) => `p${i}xx`), opponent: a.id } }))[0]).toBe(400);
    // rating soupeře: vzdaná partie na 20 půltahů se započítala, krátká partie zápasu (2 půltahy) ne
    const [bRow] = await query<Json>('SELECT rated_games FROM players WHERE id = $1', [b.id]);
    expect(bRow.rated_games).toBe(1);
    expect(Object.fromEntries((await query<Json>('SELECT id, counted, rated FROM games WHERE id = ANY($1)', [[g('A'), g('E')]])).map((x) => [x.id, [x.counted, x.rated]]))).toEqual({
      [g('A')]: [true, true],
      [g('E')]: [false, false],
    });
  });

  it('smazaný hráč (deleted_at) se nepřihlásí zbylým tokenem ani kódem pro propojení', async () => {
    const a = await account();
    const [, lc] = await call('link', { token: a.token, body: { password: PASSWORD } });
    const legacy = '9a'.repeat(32);
    await query('UPDATE players SET deleted_at = NOW(), token_hash = $1 WHERE id = $2', [sha(legacy), a.id]);
    // token v player_tokens i nepřestěhovaný původní token neplatí
    expect((await call('account', { token: a.token }))[0]).toBe(401);
    expect((await call('account', { token: legacy }))[0]).toBe(401);
    expect(await count('player_tokens', 'token_hash = $1', [sha(legacy)])).toBe(0);
    // kód pro propojení nové zařízení nepřipojí
    const [s, r] = await call('link/claim', { body: { code: lc.code } });
    expect([s, r.error]).toEqual([404, 'Kód neplatí. Vytvoř na druhém zařízení nový.']);
    expect(await count('player_tokens', 'player_id = $1', [a.id])).toBe(1);
  });

  it('smazání nejdřív najednou zruší přihlášení, účet i data – pak uklízí sdílené věci', async () => {
    const a = await account();
    const b = await account();
    const pc = await loginToken(a.login);
    await call('sync', { token: a.token, body: { items: [{ key: 'sachmat.stats', value: '{"games":1}' }], base: null } });
    const [, lc] = await call('link', { token: a.token, body: { password: PASSWORD } });
    await game(`F${a.id.slice(0, 5).toUpperCase()}`, a.id, b.id, 'finished');
    const [s, r] = await call('account/delete', { token: pc, body: { login: a.login, password: PASSWORD } });
    expect([s, r.deleted]).toEqual([200, 'anonymized']);
    expect((await call('link/claim', { body: { code: lc.code } }))[0]).toBe(404);
    for (const t of [a.token, pc]) expect((await call('account', { token: t }))[0]).toBe(401);
    for (const t of ['player_tokens', 'player_data', 'link_codes']) expect(await count(t, 'player_id = $1', [a.id]), t).toBe(0);
    // podruhé už smazat nejde (hráč neexistuje)
    expect((await call('account/delete', { token: pc, body: { login: a.login, password: PASSWORD } }))[0]).toBe(401);
  });

  it('bez sdílené historie se hráč smaže celý', async () => {
    const a = await account();
    await call('sync', { token: a.token, body: { items: [{ key: 'sachmat.stats', value: '{}' }], base: null } });
    const [s, r] = await call('account/delete', { token: a.token, body: { login: a.login, password: PASSWORD } });
    expect([s, r.deleted]).toEqual([200, 'deleted']);
    expect(await count('players', 'id = $1', [a.id])).toBe(0);
    expect(await count('player_data', 'player_id = $1', [a.id])).toBe(0);
  });

  it('ověření hesla při mazání má limit (10 chyb na zařízení)', async () => {
    const a = await account();
    for (let i = 0; i < 10; i++) expect((await call('account/delete', { token: a.token, body: { login: a.login, password: `spatne-${i}` } }))[0]).toBe(403);
    expect((await call('account/delete', { token: a.token, body: { login: a.login, password: PASSWORD } }))[0]).toBe(429);
    expect(await count('players', 'id = $1', [a.id])).toBe(1);
  });
});

describe('„Smazat všechna data“ (POST /api/player/forget)', () => {
  it('hráč bez účtu jen na tomto zařízení: smaže se celý', async () => {
    const p = await player('Sám');
    await call('sync', { token: p.token, body: { items: [{ key: 'sachmat.stats', value: '{}' }], base: null } });
    const [s, r] = await call('player/forget', { token: p.token, body: {} });
    expect([s, r]).toEqual([200, { deleted: 'deleted' }]);
    expect(await count('players', 'id = $1', [p.id])).toBe(0);
    expect((await call('account', { token: p.token }))[0]).toBe(401);
  });

  it('hráč bez účtu s propojeným zařízením: odhlásí se jen toto, data zůstanou druhému', async () => {
    const p = await player('Dvě zařízení');
    const [, lc] = await call('link', { token: p.token, body: {} });
    const [, second] = await call('link/claim', { body: { code: lc.code } });
    await call('sync', { token: p.token, body: { items: [{ key: 'sachmat.stats', value: '{}' }], base: null } });
    const [s, r] = await call('player/forget', { token: second.token, body: {} });
    expect([s, r]).toEqual([200, { deleted: 'device' }]);
    expect((await call('account', { token: second.token }))[0]).toBe(401);
    expect((await call('account', { token: p.token }))[0]).toBe(200);
    expect(await count('player_data', 'player_id = $1', [p.id])).toBe(1);
  });

  it('zařízení s účtem: jen odhlášení – účet bez hesla smazat nejde', async () => {
    const a = await account();
    const [s, r] = await call('player/forget', { token: a.token, body: {} });
    expect([s, r]).toEqual([200, { deleted: 'device' }]);
    expect((await call('account', { token: a.token }))[0]).toBe(401);
    expect(await loginToken(a.login)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('správa hráčů (ADMIN_KEY)', () => {
  const KEY = 'klic-spravce-pro-testy-0001';

  it('bez nastaveného klíče žádná adresa neexistuje (404), ani se správným klíčem', async () => {
    delete env.ADMIN_KEY;
    for (const path of ['admin/stats', 'admin/accounts', 'admin/log']) expect((await call(path, { admin: KEY }))[0], path).toBe(404);
    env.ADMIN_KEY = 'kratky';
    expect((await call('admin/stats', { admin: 'kratky' }))[0]).toBe(404);
    delete env.ADMIN_KEY;
  });

  it('špatný klíč 401, po 10 chybách z jedné adresy 429 i se správným; jiná adresa projde', async () => {
    env.ADMIN_KEY = KEY;
    const ip = `10.9.${n++ % 250}.7`;
    expect((await call('admin/stats', { ip }))[0]).toBe(401);
    for (let i = 0; i < 9; i++) expect((await call('admin/stats', { admin: `${KEY}x`, ip }))[0]).toBe(401);
    const [s, r] = await call('admin/stats', { admin: KEY, ip });
    expect([s, r.error]).toEqual([429, 'Příliš mnoho pokusů, zkus to za chvíli.']);
    expect((await call('admin/stats', { admin: KEY, ip: '10.8.8.8' }))[0]).toBe(200);
    // správným klíčem se limit nevyčerpá
    for (let i = 0; i < 12; i++) expect((await call('admin/stats', { admin: KEY, ip: '10.8.8.9' }))[0]).toBe(200);
    delete env.ADMIN_KEY;
  });

  it('přehled a seznam účtů: počty, hledání, stránky – bez hesel a otisků', async () => {
    env.ADMIN_KEY = KEY;
    const ip = '10.7.7.7';
    const tag = uniq('spr');
    const accs = [];
    for (let i = 0; i < 3; i++) accs.push(await account(`${tag}-${i}`));
    await loginToken(accs[0].login);
    const [s, st] = await call('admin/stats', { admin: KEY, ip });
    expect(s).toBe(200);
    expect(Object.keys(st).sort()).toEqual(['accounts', 'active30', 'active7', 'deleted', 'devices', 'players']);
    expect(st.accounts).toBeGreaterThanOrEqual(3);
    expect(st.players).toBeGreaterThanOrEqual(st.accounts);
    expect(st.active7).toBeLessThanOrEqual(st.active30);
    expect(st.devices).toBeGreaterThanOrEqual(4);
    const [s2, list] = await call(`admin/accounts?q=${encodeURIComponent(tag.toUpperCase())}`, { admin: KEY, ip });
    expect(s2).toBe(200);
    expect(list.total).toBe(3);
    expect(list.accounts.map((x: Json) => x.login).sort()).toEqual(accs.map((x) => x.login).sort());
    const first = list.accounts.find((x: Json) => x.login === accs[0].login);
    expect(first).toMatchObject({ name: 'Hráč', devices: 2, mustChangePassword: false });
    expect(Object.keys(first).sort()).toEqual(['createdAt', 'devices', 'id', 'lastSeen', 'login', 'mustChangePassword', 'name']);
    expect(JSON.stringify(list)).not.toMatch(/scrypt|hash|token/i);
    // zástupné znaky v hledání se berou doslova
    expect((await call('admin/accounts?q=%25', { admin: KEY, ip }))[1].accounts.every((x: Json) => x.login.includes('%'))).toBe(true);
    // stránky po 20
    const [, p0] = await call('admin/accounts', { admin: KEY, ip });
    expect(p0.pageSize).toBe(20);
    expect(p0.accounts.length).toBeLessThanOrEqual(20);
    if (p0.total > 20) {
      const [, p1] = await call('admin/accounts?page=1', { admin: KEY, ip });
      expect(p1.accounts[0].id).not.toBe(p0.accounts[0].id);
    }
    // hráči bez účtu v seznamu nejsou
    const anon = await player(tag);
    expect((await call(`admin/accounts?q=${tag}`, { admin: KEY, ip }))[1].accounts.map((x: Json) => x.id)).not.toContain(anon.id);
    delete env.ADMIN_KEY;
  });

  it('obnovit heslo: dočasné heslo platí na jedno přihlášení a vynutí změnu; nový záchranný kód; zařízení odhlášena', async () => {
    env.ADMIN_KEY = KEY;
    const ip = '10.6.6.6';
    const a = await account();
    const pc = await loginToken(a.login);
    expect((await call(`admin/accounts/${a.id}/reset-password`, { admin: 'spatny-klic-xxxxxxxx', ip, body: {} }))[0]).toBe(401);
    const [s, r] = await call(`admin/accounts/${a.id}/reset-password`, { admin: KEY, ip, body: {} });
    expect(s).toBe(200);
    expect(r.login).toBe(a.login);
    expect(r.tempPassword).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(r.recoveryCode).toMatch(/^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$/);
    // všechna zařízení odhlášená, staré heslo ani starý kód neplatí
    for (const t of [a.token, pc]) expect((await call('account', { token: t }))[0]).toBe(401);
    expect((await call('account/login', { body: { login: a.login, password: PASSWORD } }))[0]).toBe(401);
    expect((await call('account/recover', { body: { login: a.login, recoveryCode: a.recoveryCode, newPassword: 'nove-heslo-x1' } }))[0]).toBe(401);
    // v seznamu je vidět, že čeká na změnu hesla
    const [, list] = await call(`admin/accounts?q=${a.login}`, { admin: KEY, ip });
    expect(list.accounts[0].mustChangePassword).toBe(true);
    // přihlášení dočasným heslem: jednou
    const [ls, l] = await call('account/login', { body: { login: a.login, password: r.tempPassword }, ua: UA.androidChrome });
    expect(ls).toBe(200);
    expect(l.mustChangePassword).toBe(true);
    const [again] = await call('account/login', { body: { login: a.login, password: r.tempPassword } });
    expect(again).toBe(401);
    expect((await call('account', { token: l.token }))[1]).toEqual({ login: a.login, otherDevices: 0, mustChangePassword: true });
    // změna hesla (současné = dočasné) příznak zruší
    const [cs, cr] = await call('account/password', { token: l.token, body: { currentPassword: r.tempPassword, newPassword: 'vlastni-heslo-9' } });
    expect(cs).toBe(200);
    expect((await call('account', { token: l.token }))[1]).toEqual({ login: a.login, otherDevices: 0 });
    expect(await loginToken(a.login, UA.macSafari, 'vlastni-heslo-9')).toMatch(/^[0-9a-f]{64}$/);
    // záchranný kód z vlastního hesla funguje (ten od správce se tím vyměnil)
    const [rs, rr] = await call('account/recover', { body: { login: a.login, recoveryCode: cr.recoveryCode, newPassword: 'jeste-jine-heslo' } });
    expect(rs).toBe(200);
    expect(rr.recoveryCode).not.toBe(cr.recoveryCode);
    // obnova kódem zruší i příznak dočasného hesla (po další obnově správcem)
    const [, r2] = await call(`admin/accounts/${a.id}/reset-password`, { admin: KEY, ip, body: {} });
    const [, rec] = await call('account/recover', { body: { login: a.login, recoveryCode: r2.recoveryCode, newPassword: 'moje-dalsi-heslo' } });
    expect((await call('account', { token: rec.token }))[1].mustChangePassword).toBeUndefined();
    delete env.ADMIN_KEY;
  });

  it('vlastní heslo po dočasném: nový záchranný kód (ten od správce neplatí); běžná změna hesla kód nemění', async () => {
    env.ADMIN_KEY = KEY;
    const ip = '10.6.6.7';
    const a = await account();
    const [, r] = await call(`admin/accounts/${a.id}/reset-password`, { admin: KEY, ip, body: {} });
    const [, l] = await call('account/login', { body: { login: a.login, password: r.tempPassword } });
    const [cs, cr] = await call('account/password', { token: l.token, body: { currentPassword: r.tempPassword, newPassword: 'vlastni-heslo-8' } });
    expect(cs).toBe(200);
    expect(cr.recoveryCode).toMatch(/^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}$/);
    expect(cr.recoveryCode).not.toBe(r.recoveryCode);
    // kód, který viděl správce, už neplatí; nový ano
    expect((await call('account/recover', { body: { login: a.login, recoveryCode: r.recoveryCode, newPassword: 'jine-heslo-11' } }))[0]).toBe(401);
    // další (běžná) změna hesla kód nevrací ani nemění
    const [, again] = await call('account/password', { token: l.token, body: { currentPassword: 'vlastni-heslo-8', newPassword: 'vlastni-heslo-9' } });
    expect(again).not.toHaveProperty('recoveryCode');
    const [rs] = await call('account/recover', { body: { login: a.login, recoveryCode: cr.recoveryCode, newPassword: 'jine-heslo-12' } });
    expect(rs).toBe(200);
    delete env.ADMIN_KEY;
  });

  it('dočasné heslo platí jen 72 hodin', async () => {
    env.ADMIN_KEY = KEY;
    const ip = '10.6.6.8';
    const a = await account();
    const [, r] = await call(`admin/accounts/${a.id}/reset-password`, { admin: KEY, ip, body: {} });
    await query("UPDATE players SET pw_changed_at = NOW() - INTERVAL '73 hours' WHERE id = $1", [a.id]);
    const [s, e] = await call('account/login', { body: { login: a.login, password: r.tempPassword } });
    expect(s).toBe(401);
    expect(e.error).toContain('Dočasné heslo od správce už neplatí');
    expect(await count('player_tokens', 'player_id = $1', [a.id])).toBe(0);
    // ani podruhé (a špatné heslo dál hlásí obecnou chybu)
    expect((await call('account/login', { body: { login: a.login, password: r.tempPassword } }))[1].error).toBe('Špatné jméno nebo heslo.');
    // čerstvé dočasné heslo projde
    const [, r2] = await call(`admin/accounts/${a.id}/reset-password`, { admin: KEY, ip, body: {} });
    await query("UPDATE players SET pw_changed_at = NOW() - INTERVAL '71 hours' WHERE id = $1", [a.id]);
    expect((await call('account/login', { body: { login: a.login, password: r2.tempPassword } }))[0]).toBe(200);
    delete env.ADMIN_KEY;
  });

  it('odhlásit všechna zařízení, smazat účet (s potvrzením jménem) a záznam akcí', async () => {
    env.ADMIN_KEY = KEY;
    const ip = '10.5.5.5';
    const a = await account();
    const pc = await loginToken(a.login);
    const [s, r] = await call(`admin/accounts/${a.id}/logout-all`, { admin: KEY, ip, body: {} });
    expect([s, r]).toEqual([200, { ok: true }]);
    for (const t of [a.token, pc]) expect((await call('account', { token: t }))[0]).toBe(401);
    expect(await count('player_tokens', 'player_id = $1', [a.id])).toBe(0);
    // přihlásit se jde dál
    await loginToken(a.login);
    // neznámý nebo neplatný účet
    expect((await call('admin/accounts/nesmysl/logout-all', { admin: KEY, ip, body: {} }))[0]).toBe(404);
    const anon = await player('Bez účtu');
    expect((await call(`admin/accounts/${anon.id}/logout-all`, { admin: KEY, ip, body: {} }))[0]).toBe(404);
    // smazání: jméno jako potvrzení
    expect((await call(`admin/accounts/${a.id}/delete`, { admin: KEY, ip, body: { login: 'jiny' } }))[0]).toBe(400);
    const [ds, dr] = await call(`admin/accounts/${a.id}/delete`, { admin: KEY, ip, body: { login: a.login } });
    expect([ds, dr]).toEqual([200, { ok: true, deleted: 'deleted' }]);
    expect(await count('players', 'id = $1', [a.id])).toBe(0);
    expect((await call(`admin/accounts/${a.id}/delete`, { admin: KEY, ip, body: { login: a.login } }))[0]).toBe(404);
    // záznam: kdo (otisk adresy, ne adresa), co, komu; u smazaného účtu se jméno zapomene
    const [, log] = await call('admin/log', { admin: KEY, ip });
    const mine = log.log.filter((x: Json) => x.at && ['logout-all', 'delete'].includes(x.action)).slice(0, 2);
    expect(mine.map((x: Json) => x.action)).toEqual(['delete', 'logout-all']);
    expect(mine[0].who).toMatch(/^[0-9a-f]{12}$/);
    expect(JSON.stringify(log)).not.toContain(ip);
    expect(await count('admin_log', 'target_id = $1 AND target_login IS NOT NULL', [a.id])).toBe(0);
    delete env.ADMIN_KEY;
  });
});
