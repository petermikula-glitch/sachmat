// Online API nad databází v paměti (PGlite) se stejnými migracemi jako na Netlify.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const { pg } = vi.hoisted(() => ({ pg: { db: null as unknown as import('@electric-sql/pglite').PGlite } }));

vi.mock('@netlify/database', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  pg.db = new PGlite();
  const dir = 'netlify/database/migrations';
  const ready = (async () => {
    for (const d of readdirSync(dir).sort()) await pg.db.exec(readFileSync(`${dir}/${d}/migration.sql`, 'utf8'));
  })();
  return {
    getDatabase: () => ({
      sql: async (strings: TemplateStringsArray, ...vals: unknown[]) => {
        await ready;
        let text = strings[0];
        vals.forEach((_, i) => (text += '$' + (i + 1) + strings[i + 1]));
        return (await pg.db.query(text, vals)).rows;
      },
    }),
  };
});
vi.mock('web-push', () => {
  const m = { generateVAPIDKeys: () => ({ publicKey: 'x', privateKey: 'y' }), sendNotification: async () => ({}) };
  return { ...m, default: m };
});

(globalThis as unknown as { Netlify: unknown }).Netlify = { env: { get: () => undefined } };

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let handler: (req: Request, ctx: unknown) => Promise<Response>;

async function call(path: string, token?: string, body?: unknown): Promise<[number, Json]> {
  const req = new Request(`http://localhost/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: { '0': path.split('?')[0] }, waitUntil: () => {} });
  return [res.status, await res.json()];
}

async function player(name: string) {
  const [s, p] = await call('player', undefined, { name });
  expect(s).toBe(201);
  return p as { id: string; name: string; token: string };
}

async function playMoves(id: string, white: string, black: string, moves: string[]) {
  let g: Json = (await call(`games/${id}`, white))[1];
  for (const [i, u] of moves.entries()) {
    const t = i % 2 === 0 ? white : black;
    const [s, res] = await call(`games/${id}/move`, t, { uci: u, version: g.version, ply: i });
    expect(s, JSON.stringify(res)).toBe(200);
    g = res;
  }
  return g;
}

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as typeof handler;
});

describe('online API', () => {
  let a: Awaited<ReturnType<typeof player>>;
  let b: Awaited<ReturnType<typeof player>>;
  let c: Awaited<ReturnType<typeof player>>;
  let first = '';

  it('registrace hráčů a nová partie', async () => {
    a = await player('Anna');
    b = await player('Bára');
    c = await player('Cyril');
    const [s, g] = await call('games', a.token, { color: 'w' });
    expect(s).toBe(201);
    expect(g.status).toBe('waiting');
    expect(g.myColor).toBe('w');
    first = g.id;
    const [s2, j] = await call(`games/${first}/join`, b.token, {});
    expect(s2).toBe(200);
    expect(j.status).toBe('active');
    expect(j.myColor).toBe('b');
  });

  it('nelegální tah odmítne, legální přijme', async () => {
    const [, g] = await call(`games/${first}`, a.token);
    const [bad] = await call(`games/${first}/move`, a.token, { uci: 'e2e5', version: g.version, ply: 0 });
    expect(bad).toBeGreaterThanOrEqual(400);
    const [notMine] = await call(`games/${first}/move`, b.token, { uci: 'e7e5', version: g.version, ply: 0 });
    expect(notMine).toBeGreaterThanOrEqual(400);
  });

  it('mat ukončí partii a upraví rating obou hráčů', async () => {
    const g = await playMoves(first, a.token, b.token, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(g.status).toBe('finished');
    expect(g.result).toBe('0-1');
    const [, fa] = await call('friends', a.token);
    const [, fb] = await call('friends', b.token);
    expect(fa.me.rating).toBeLessThan(1200);
    expect(fb.me.rating).toBeGreaterThan(1200);
    expect(fa.me.rating + fb.me.rating).toBe(2400);
    expect(fa.friends).toHaveLength(1);
    expect(fa.friends[0]).toMatchObject({ name: 'Bára', games: 1, myScore: 0, oppScore: 1 });
  });

  it('rychlé zprávy a reakce', async () => {
    const [s, g] = await call(`games/${first}/react`, a.token, { emoji: 'Dobrá partie!' });
    expect(s).toBe(200);
    expect(g.reactions.w).toMatch(/^Dobrá partie!\|\d+$/);
    const [bad] = await call(`games/${first}/react`, b.token, { emoji: 'cokoli jiného' });
    expect(bad).toBe(400);
  });

  it('výzva příteli: cizí se nepřipojí, vyzvaný ano', async () => {
    const [no] = await call('games', a.token, { color: 'w', opponent: c.id });
    expect(no).toBe(400);
    const [s, g] = await call('games', a.token, { color: 'b', clock: '5+3', opponent: b.id });
    expect(s).toBe(201);
    expect(g.invited).toMatchObject({ name: 'Bára', me: false });
    const [, list] = await call('games', b.token);
    expect(list.games.some((x: Json) => x.id === g.id && x.invited.me)).toBe(true);
    const [foreign] = await call(`games/${g.id}/join`, c.token, {});
    expect(foreign).toBe(403);
    const [ok, j] = await call(`games/${g.id}/join`, b.token, {});
    expect(ok).toBe(200);
    expect(j.myColor).toBe('w');
    expect(j.clock).toBeTruthy();
  });

  it('odmítnutí výzvy', async () => {
    const [, g] = await call('games', b.token, { color: 'w', opponent: a.id });
    const [s, r] = await call(`games/${g.id}/cancel`, a.token, {});
    expect(s).toBe(200);
    expect(r.deleted).toBe(true);
    const [gone] = await call(`games/${g.id}`, b.token);
    expect(gone).toBe(404);
  });

  it('sledování: divák vidí partii, ale nemůže táhnout', async () => {
    const [, list] = await call('games', a.token);
    const live = list.games.find((x: Json) => x.status === 'active');
    expect(live).toBeTruthy();
    const [, fc] = await call('friends', c.token);
    expect(fc.friends).toHaveLength(0);
    const [, fa] = await call('friends', a.token);
    expect(fa.friends[0].liveGame).toBe(live.id);
    const [s, v] = await call(`games/${live.id}`, c.token);
    expect(s).toBe(200);
    expect(v.myColor).toBeNull();
    const [m] = await call(`games/${live.id}/move`, c.token, { uci: 'e2e4', version: v.version, ply: 0 });
    expect(m).toBe(403);
  });
});
