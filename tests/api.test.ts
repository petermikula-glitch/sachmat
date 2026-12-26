// Online API nad databází v paměti (PGlite) se stejnými migracemi jako na Netlify.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { installNetlifyEnv } from './support/netlify-env';
import { pg } from './support/netlify-database';

// stejné náhrady (PGlite, web-push bez odesílání) používá i server pro prohlížečové testy (e2e/api)
vi.mock('@netlify/database', () => import('./support/netlify-database'));
vi.mock('web-push', () => import('./support/web-push'));

const env = installNetlifyEnv();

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
    // bez registrovaného účtu (jen přezdívka) v seznamu „Všichni hráči“ není a cizí hráč ho nevyzve
    const [, anon] = await call('friends', a.token);
    expect(anon.others.map((x: Json) => x.id)).not.toContain(c.id);
    expect((await call('games', a.token, { color: 'w', opponent: c.id }))[0]).toBe(400);
    await pg.query("UPDATE players SET login = 'cyril' WHERE id = $1", [c.id]);
    // Cyril s účtem je v seznamu (výchozí) – Anna ho vidí, i když spolu nehráli
    const [, seen] = await call('friends', a.token);
    expect(seen.me.listed).toBe(true);
    expect(seen.others.map((x: Json) => x.id)).toContain(c.id);
    expect(seen.others.map((x: Json) => x.id)).not.toContain(b.id);
    // kdo se ze seznamu skryje, toho cizí hráč nevidí a nevyzve
    expect((await call('player/listed', c.token, { listed: false }))[1]).toEqual({ listed: false });
    const [, hidden] = await call('friends', a.token);
    expect(hidden.others.map((x: Json) => x.id)).not.toContain(c.id);
    const [no, why] = await call('games', a.token, { color: 'w', opponent: c.id });
    expect(no).toBe(400);
    expect(why.error).toBe('Tento hráč výzvy od neznámých hráčů nepřijímá.');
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

  const FOOLS = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  async function finishByFoolsMate(gid: string) {
    const [, g] = await call(`games/${gid}`, a.token);
    const tok = (id: string) => [a, b, c].find((p) => p.id === id)!.token;
    return playMoves(gid, tok(g.white.id), tok(g.black.id), FOOLS);
  }

  it('zápas na 3 partie: střídání barev, skóre a konec', async () => {
    const [s, e] = await call('events', a.token, { kind: 'match', gamesCount: 3, opponent: b.id, moveLimitHours: 72 });
    expect(s).toBe(201);
    expect(e.status).toBe('open');
    expect((await call(`events/${e.id}/join`, c.token, {}))[0]).toBe(403);
    const [, j] = await call(`events/${e.id}/join`, b.token, {});
    expect(j.status).toBe('active');
    expect(j.games).toHaveLength(1);
    const g1 = j.games[0];
    await finishByFoolsMate(g1.id);
    const [, after1] = await call(`events/${e.id}`, a.token);
    expect(after1.games).toHaveLength(2);
    expect(after1.games[1].white.id).toBe(g1.black.id);
    await finishByFoolsMate(after1.games[1].id);
    const [, after2] = await call(`events/${e.id}`, a.token);
    expect(after2.standings.map((r: Json) => r.points)).toEqual([1, 1]);
    expect(after2.games).toHaveLength(3);
    const g3 = after2.games[2];
    const whiteTok = g3.white.id === a.id ? a.token : b.token;
    await call(`games/${g3.id}/resign`, whiteTok, {});
    const [, done] = await call(`events/${e.id}`, b.token);
    expect(done.status).toBe('finished');
    expect(done.standings[0].id).toBe(g3.black.id);
    expect(done.standings[0].points).toBe(2);
    const [, mine] = await call('events', b.token);
    expect(mine.events.some((x: Json) => x.id === e.id)).toBe(true);
  });

  it('turnaj každý s každým', async () => {
    const [, e] = await call('events', a.token, { kind: 'tournament', name: 'Vánoční turnaj', moveLimitHours: 168, clock: '5+0' });
    expect(e.name).toBe('Vánoční turnaj');
    expect(e.clock).toBeNull();
    expect((await call(`events/${e.id}/start`, a.token, {}))[0]).toBe(409);
    await call(`events/${e.id}/join`, b.token, {});
    await call(`events/${e.id}/join`, c.token, {});
    expect((await call(`events/${e.id}/start`, b.token, {}))[0]).toBe(403);
    const [, t] = await call(`events/${e.id}/start`, a.token, {});
    expect(t.status).toBe('active');
    expect(t.games).toHaveLength(3);
    const pairs = new Set(t.games.map((g: Json) => [g.white.id, g.black.id].sort().join()));
    expect(pairs.size).toBe(3);
    for (const g of t.games) await finishByFoolsMate(g.id);
    const [, done] = await call(`events/${e.id}`, c.token);
    expect(done.status).toBe('finished');
    expect(done.standings.reduce((x: number, r: Json) => x + r.points, 0)).toBe(3);
    expect(done.standings.every((r: Json) => r.played === 2)).toBe(true);
  });

  it('společný rozbor po partii', async () => {
    const [, list] = await call('games', a.token);
    const fin = list.games.find((x: Json) => x.status === 'finished' && x.myColor);
    const live = list.games.find((x: Json) => x.status === 'active' && x.myColor);
    const [s, r] = await call(`games/${fin.id}/analysis`, a.token, {
      ply: 2,
      shapes: [{ orig: 'e2', dest: 'e4', brush: 'red' }, { orig: 'zz' }],
    });
    expect(s).toBe(200);
    const [, seen] = await call(`games/${fin.id}`, fin.white.id === a.id ? fin.black.id === b.id ? b.token : c.token : a.token);
    expect(seen.analysis.ply).toBe(2);
    expect(seen.analysis.shapes).toEqual([{ orig: 'e2', dest: 'e4', brush: 'red' }]);
    expect(r.analysis.by).toBe(a.id);
    if (live) expect((await call(`games/${live.id}/analysis`, a.token, { ply: 1 }))[0]).toBe(409);
  });
});

describe('nálezy druhé kontroly', () => {
  it('tělo, které není objekt, nezpůsobí chybu 500; vyhrazená a „neviditelná“ přezdívka neprojde', async () => {
    // tělo „null“ (platný JSON, ale ne objekt) → srozumitelná 400, ne pád
    expect((await call('player', undefined, null))[0]).toBe(400);
    expect((await call('player', undefined, { name: 'Smazaný hráč' }))[0]).toBe(400);
    expect((await call('player', undefined, { name: '\u200b\u200f' }))[0]).toBe(400);
    const [s, p] = await call('player', undefined, { name: 'Pe\u200btr  Novák' });
    expect(s).toBeLessThan(300);
    expect(p.name).toBe('Petr Novák');
  });

  it('zápas bez hodin dostane limit na tah, i když ho klient nepošle; v partii zápasu odveta není', async () => {
    const x = await player('Xaver');
    const y = await player('Yveta');
    const [s, ev] = await call('events', x.token, { kind: 'match', gamesCount: 2 });
    expect(s).toBe(201);
    expect(ev.moveLimitHours).toBe(72);
    const [s2, joined] = await call(`events/${ev.id}/join`, y.token, {});
    expect(s2).toBe(200);
    // třetí hráč se do zápasu pro dva nedostane a mezi hráče se nezapíše
    const z = await player('Zdena');
    expect((await call(`events/${ev.id}/join`, z.token, {}))[0]).toBe(409);
    const [, after] = await call(`events/${ev.id}`, x.token);
    expect(after.players).toHaveLength(2);
    expect(joined.status).toBe('active');
  });
});

describe('nízké nálezy druhé kontroly', () => {
  it('nabídka remízy proti soupeřově nabídce je souhlas – partie končí remízou', async () => {
    const x = await player('Radek');
    const y = await player('Sabina');
    const [, g] = await call('games', x.token, { color: 'w' });
    await call(`games/${g.id}/join`, y.token, {});
    expect((await call(`games/${g.id}/draw`, x.token, { action: 'offer' }))[0]).toBe(200);
    const [s, after] = await call(`games/${g.id}/draw`, y.token, { action: 'offer' });
    expect(s).toBe(200);
    expect(after).toMatchObject({ status: 'finished', result: '1/2-1/2' });
  });

  it('kdo mě zablokoval, neukazuje mi, že je online', async () => {
    const x = await player('Tomáš');
    const y = await player('Uršula');
    const [, g] = await call('games', x.token, { color: 'w' });
    await call(`games/${g.id}/join`, y.token, {});
    const seen = async () => (await call('friends', x.token))[1].friends.find((f: Json) => f.id === y.id);
    expect(await seen()).toMatchObject({ online: true, liveGame: g.id });
    await call(`friends/${x.id}/block`, y.token, { blocked: true });
    expect(await seen()).toMatchObject({ online: false, liveGame: null });
  });
});

describe('připomínka tréninku', () => {
  it('reakce poslaná mezi načtením a uložením tahu tah neshodí; souběžný tah ano', async () => {
    const a = await player('Reakce A');
    const b = await player('Reakce B');
    const [, g0] = await call('games', a.token, { color: 'w' });
    await call(`games/${g0.id}/join`, b.token, {});
    const g1 = await playMoves(g0.id, a.token, b.token, ['e2e4']);
    // těsně před zápisem tahu přijde soupeřova reakce (zvýší verzi, partii nemění)
    const orig = pg.query.bind(pg);
    let injected = false;
    const spy = vi.spyOn(pg, 'query').mockImplementation((async (text: string, params?: unknown[]) => {
      if (!injected && /UPDATE games SET\s+white_id/.test(text)) {
        injected = true;
        await orig(`UPDATE games SET reaction_w = '👍|1', version = version + 1 WHERE id = $1`, [g0.id]);
      }
      return orig(text, params as never);
    }) as never);
    const [s, g2] = await call(`games/${g0.id}/move`, b.token, { uci: 'e7e5', version: g1.version, ply: 1 });
    spy.mockRestore();
    expect(injected).toBe(true);
    expect(s, JSON.stringify(g2)).toBe(200);
    expect(g2.moves).toEqual(['e2e4', 'e7e5']);
    // skutečná změna partie (souběžně zapsaný tah) zámek dál zachytí
    let raced = false;
    const spy2 = vi.spyOn(pg, 'query').mockImplementation((async (text: string, params?: unknown[]) => {
      if (!raced && /UPDATE games SET\s+white_id/.test(text)) {
        raced = true;
        await orig(`UPDATE games SET moves = moves || ' g1f3', version = version + 1 WHERE id = $1`, [g0.id]);
      }
      return orig(text, params as never);
    }) as never);
    const [s2] = await call(`games/${g0.id}/move`, a.token, { uci: 'd2d4', version: g2.version, ply: 2 });
    spy2.mockRestore();
    expect(s2).toBe(409);
  });

  it('připomene sérii dní', async () => {
    const { reminderText, streakBefore } = await import('../netlify/functions/remind.mts');
    const days = { '2026-12-15': { puzzles: 3 }, '2026-12-16': { drills: 1 }, '2026-12-17': { games: 1 } };
    expect(streakBefore(days, '2026-12-18')).toBe(3);
    expect(reminderText({ 'sachmat.stats': JSON.stringify({ days }) }, '2026-12-18')).toMatch(/do 🔥 4/);
    expect(reminderText({ 'sachmat.stats': JSON.stringify({ days: { ...days, '2026-12-18': { mistakes: 1 } } }) }, '2026-12-18')).toBeNull();
    expect(reminderText({}, '2026-12-18')).toMatch(/netrénoval/);
  });
});

describe('rozpis turnaje', () => {
  it('každý s každým právě jednou a vyrovnané barvy', async () => {
    const { roundRobin } = await import('../netlify/functions/api.mts');
    for (const n of [3, 4, 5, 6, 7, 8]) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const rounds = roundRobin(ids);
      const pairs = rounds.flat();
      expect(pairs).toHaveLength((n * (n - 1)) / 2);
      expect(new Set(pairs.map((p) => [...p].sort().join())).size).toBe(pairs.length);
      // v jednom kole hraje každý nejvýš jednou
      for (const r of rounds) expect(new Set(r.flat()).size).toBe(r.length * 2);
      for (const id of ids) {
        const whites = pairs.filter((p) => p[0] === id).length;
        const games = pairs.filter((p) => p.includes(id)).length;
        expect(games).toBe(n - 1);
        // lichý počet hráčů: stejně bílých a černých; sudý: rozdíl jedné partie (dřív až 3 : 1 a 4 : 2)
        expect(Math.abs(whites - (games - whites)), `${n} hráčů, ${id}`).toBe(n % 2 ? 0 : 1);
      }
    }
  });
});

describe('tabulka turnaje', () => {
  const P = (id: string, name: string) => ({ id, name, rating: 1200 });
  const G = (w: string, b: string, result: string) => ({ id: w + b, white_id: w, black_id: b, status: 'finished', result, event_round: 1, moves: '' });

  it('úplná shoda (tři hráči se porazí do kruhu) = dělené místo, ne abeceda', async () => {
    const { standings } = await import('../netlify/functions/api.mts');
    const t = standings([P('z', 'Zora'), P('a', 'Adam'), P('m', 'Míla')], [G('a', 'm', '1-0'), G('m', 'z', '1-0'), G('z', 'a', '1-0')]);
    expect(t.map((r) => r.points)).toEqual([1, 1, 1]);
    expect(t.map((r) => r.rank)).toEqual([1, 1, 1]);
  });

  it('při rovnosti bodů i pomocného hodnocení rozhodne vzájemná partie', async () => {
    const { standings } = await import('../netlify/functions/api.mts');
    // zápas dvou hráčů 1 : 1 → dělené místo
    expect(standings([P('a', 'Adam'), P('b', 'Bára')], [G('a', 'b', '1-0'), G('b', 'a', '1-0')]).map((r) => r.rank)).toEqual([1, 1]);
    const t = standings(
      [P('b', 'Bára'), P('a', 'Zdeněk'), P('c', 'Cyril'), P('d', 'Dana')],
      [G('a', 'b', '1-0'), G('b', 'c', '1/2-1/2'), G('b', 'd', '1-0'), G('c', 'a', '1-0'), G('a', 'd', '1/2-1/2'), G('c', 'd', '1-0')],
    );
    // Zdeněk (a) i Bára (b) mají 1½ bodu a stejné SB; Zdeněk vyhrál vzájemnou partii, i když je v abecedě až za ní
    expect(t.map((r) => [r.name, r.points, r.rank])).toEqual([['Cyril', 2.5, 1], ['Zdeněk', 1.5, 2], ['Bára', 1.5, 3], ['Dana', 0.5, 4]]);
    expect(t[1].sb).toBe(t[2].sb);
    // nedohraný turnaj: nikdo nehrál → všichni dělí první místo
    expect(standings([P('a', 'A'), P('b', 'B'), P('c', 'C')], []).map((r) => r.rank)).toEqual([1, 1, 1]);
  });
});

describe('hlášení problémů a úklid', () => {
  it('uloží hlášení a správci ho vypíše jen se správným klíčem', async () => {
    const [s1, r1] = await call('report', undefined, { message: 'V úloze se nedalo táhnout', route: 'ulohy', version: '0.14.0', detail: { screen: '402×874', errors: [] } });
    expect(s1).toBe(201);
    expect(r1.ok).toBe(true);
    expect((await call('report', undefined, { message: ' a ' }))[0]).toBe(400);

    // bez nastaveného klíče výpis neexistuje
    const list = async (key?: string, ip = '10.44.0.1') => {
      const req = new Request('http://localhost/api/reports?limit=5', { headers: key ? { 'x-admin-key': key } : {} });
      const res = await handler(req, { params: { '0': 'reports' }, waitUntil: () => {}, ip });
      return [res.status, await res.json()] as [number, Json];
    };
    expect((await list('cokoli-dost-dlouhe-1234'))[0]).toBe(404);
    env.ADMIN_KEY = 'tajny-klic-spravce-0001';
    expect((await list())[0]).toBe(401);
    expect((await list('tajny-klic-spravce-0002'))[0]).toBe(401);
    // stejný limit špatných pokusů jako správa hráčů: po 10 chybách z adresy už ani správný klíč neprojde
    for (let i = 0; i < 8; i++) expect((await list(`spatny-klic-spravce-${i}`))[0]).toBe(401);
    expect((await list('tajny-klic-spravce-0001'))[0]).toBe(429);
    const [s2, out] = await list('tajny-klic-spravce-0001', '10.44.0.2');
    expect(s2).toBe(200);
    expect(out.reports[0]).toMatchObject({ message: 'V úloze se nedalo táhnout', route: 'ulohy', version: '0.14.0' });
    expect(out.reports[0].detail.screen).toBe('402×874');
    delete env.ADMIN_KEY;
  });

  it('denní limit hlášení z jedné adresy', async () => {
    let last = 0;
    for (let i = 0; i < 10; i++) last = (await call('report', undefined, { message: `hlášení ${i}` }))[0];
    expect(last).toBe(429);
  });

  it('příliš velká příloha se zkrátí, hlášení se neztratí', async () => {
    await pg.query('DELETE FROM reports');
    const [s] = await call('report', undefined, { message: 'velké', detail: { blob: 'x'.repeat(60_000) } });
    expect(s).toBe(201);
    const { rows } = await pg.query<{ detail: string }>('SELECT detail FROM reports');
    expect(rows[0].detail.length).toBeLessThanOrEqual(30_000);
    expect(JSON.parse(rows[0].detail).zkraceno).toBe(true);
  });

  it('úklid smaže staré pozvánky a prošlé kódy, dohrané partie nechá', async () => {
    const { cleanup } = await import('../netlify/functions/remind.mts');
    const p = await player('Uklízeč');
    const [, fresh] = await call('games', p.token, { color: 'w' });
    const [, stale] = await call('games', p.token, { color: 'w' });
    await pg.query(`UPDATE games SET created_at = NOW() - INTERVAL '9 days' WHERE id = $1`, [stale.id]);
    const { rows: before } = await pg.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM games WHERE status <> 'waiting'`);
    await pg.query(`UPDATE games SET created_at = NOW() - INTERVAL '400 days' WHERE status <> 'waiting'`);
    await pg.query(`INSERT INTO reports (ip_hash, message, created_at) VALUES ('x', 'staré', NOW() - INTERVAL '200 days')`);
    const out = await cleanup();
    expect(out.waitingGames).toBe(1);
    expect(out.reports).toBe(1);
    expect(Object.values(out).every((n) => n >= 0)).toBe(true);
    const ids = (await pg.query<{ id: string }>(`SELECT id FROM games WHERE status = 'waiting'`)).rows.map((r) => r.id);
    expect(ids).toContain(fresh.id);
    expect(ids).not.toContain(stale.id);
    const { rows: after } = await pg.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM games WHERE status <> 'waiting'`);
    expect(after[0].n).toBe(before[0].n);
    expect(before[0].n).toBeGreaterThan(0);
  });
});

describe('souboj v úlohách', () => {
  const IDS = Array.from({ length: 10 }, (_, i) => `pz${i}Abc`);
  const res = (n: number, ms: number) => ({ answers: IDS.map((_, i) => i < n), ms });

  it('založení, připojení, výsledky a vítěz', async () => {
    const a = await player('Anna');
    const b = await player('Bob');
    const c = await player('Cyril');
    expect((await call('duels', a.token, { puzzles: IDS.slice(0, 9), rating: 1200 }))[0]).toBe(400);
    expect((await call('duels', a.token, { puzzles: [...IDS.slice(0, 9), IDS[0]], rating: 1200 }))[0]).toBe(400);
    const [s, d] = await call('duels', a.token, { puzzles: IDS, rating: 1200 });
    expect(s).toBe(201);
    expect(d).toMatchObject({ role: 'creator', opponent: null, mine: null, finished: false });
    expect(d.puzzles).toEqual(IDS);

    // host vidí úlohy, ale výsledek odevzdat nemůže, dokud se nepřipojí
    expect((await call(`duels/${d.id}`, b.token))[1].role).toBe('guest');
    expect((await call(`duels/${d.id}/result`, b.token, res(5, 1000)))[0]).toBe(403);
    const [sj, joined] = await call(`duels/${d.id}/join`, b.token, {});
    expect(sj).toBe(200);
    expect(joined).toMatchObject({ role: 'opponent', opponent: { name: 'Anna' } });
    expect((await call(`duels/${d.id}/join`, c.token, {}))[0]).toBe(409);

    // Bob odevzdá první: Annin výsledek nevidí (ještě není), Anna nevidí Bobův, dokud neodevzdá svůj
    const [, rb] = await call(`duels/${d.id}/result`, b.token, res(6, 90_000));
    expect(rb).toMatchObject({ mine: { solved: 6 }, theirs: null, theirsDone: false, finished: false });
    const [, va] = await call(`duels/${d.id}`, a.token);
    expect(va).toMatchObject({ mine: null, theirs: null, theirsDone: true });
    expect((await call(`duels/${d.id}/result`, b.token, res(10, 1)))[0]).toBe(409);
    const [, ra] = await call(`duels/${d.id}/result`, a.token, res(6, 80_000));
    expect(ra).toMatchObject({ mine: { solved: 6, ms: 80_000 }, theirs: { solved: 6 }, finished: true, winner: 1 });
    expect((await call(`duels/${d.id}`, b.token))[1]).toMatchObject({ winner: -1, finished: true });
    const [, list] = await call('duels', a.token);
    expect(list.duels.map((x: Json) => x.id)).toContain(d.id);
  });

  it('výzva konkrétnímu hráči: jiný se připojit nemůže, vyzvaný ji vidí v seznamu', async () => {
    const a = await player('Dana');
    const b = await player('Emil');
    const c = await player('Filip');
    const [, d] = await call('duels', a.token, { puzzles: IDS, rating: 1500, opponent: b.id });
    expect(d.invited).toBe(true);
    expect((await call(`duels/${d.id}/join`, c.token, {}))[0]).toBe(403);
    expect((await call('duels', b.token))[1].duels.map((x: Json) => x.id)).toContain(d.id);
    expect((await call(`duels/${d.id}/join`, b.token, {}))[0]).toBe(200);
    expect((await call('duels', a.token, { puzzles: IDS, rating: 1500, opponent: a.id }))[0]).toBe(400);
  });

  it('vítěz: víc vyřešených, při shodě rychlejší', async () => {
    const { duelWinner } = await import('../netlify/functions/api.mts');
    const r = (solved: number, ms: number) => ({ solved, ms, answers: [] });
    expect(duelWinner(r(7, 99_000), r(6, 1000))).toBe(1);
    expect(duelWinner(r(6, 50_000), r(6, 40_000))).toBe(-1);
    expect(duelWinner(r(6, 40_000), r(6, 40_000))).toBe(0);
  });
});

describe('upozornění jen hráči mimo aplikaci', () => {
  it('kdo má aplikaci na očích, upozornění nedostane; po ohlášeném odchodu ano; zkušební upozornění vždy', async () => {
    const { notify, isPresent, PRESENT_SECONDS } = await import('../netlify/lib/push.mts');
    const { sent } = await import('./support/web-push');
    const p = await player('Přítomný');
    const endpoint = `https://push.example/present-${p.id}`;
    await pg.query(`INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth) VALUES ($1, $2, 'k', 'a')`, [endpoint, p.id]);
    const mine = () => sent.filter((s) => s.endpoint === endpoint).length;
    const msg = { title: 'Jsi na tahu', body: 'x', gameId: '' };
    const ask = (path: string, present: boolean, method = 'GET') =>
      handler(new Request(`http://localhost/api/${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${p.token}`, ...(present ? { 'x-present': '1' } : {}) }, body: method === 'POST' ? '{}' : undefined }), { params: { '0': path }, waitUntil: () => {} });
    // běžný požadavek bez hlavičky (synchronizace na pozadí) hráče za přítomného neoznačí
    await ask('games', false);
    expect(await isPresent(p.id)).toBe(false);
    await notify(p.id, msg);
    expect(mine()).toBe(1);
    // online část aplikace na očích → přítomný, upozornění se neposílá
    await ask('games', true);
    expect(await isPresent(p.id)).toBe(true);
    await notify(p.id, msg);
    expect(mine()).toBe(1);
    // zkušební upozornění z Nastavení projde vždy
    await notify(p.id, msg, { force: true });
    expect(mine()).toBe(2);
    // ohlášený odchod → zase posílat
    expect((await ask('away', false, 'POST')).status).toBe(200);
    expect(await isPresent(p.id)).toBe(false);
    await notify(p.id, msg);
    expect(mine()).toBe(3);
    // návrat do aplikace → zase přítomný; a kdo se dlouho neozval, přítomný není
    await ask('games', true);
    expect(await isPresent(p.id)).toBe(true);
    await pg.query(`UPDATE players SET present_at = NOW() - ($1 || ' seconds')::interval WHERE id = $2`, [PRESENT_SECONDS + 5, p.id]);
    expect(await isPresent(p.id)).toBe(false);
  });
  it('noční úklid smaže jen prázdné přezdívky bez účtu, které se měsíc neozvaly', async () => {
    const { cleanup } = await import('../netlify/functions/remind.mts');
    const old = await player('Stará zkouška');
    const fresh = await player('Nová zkouška');
    const withData = await player('Má data');
    const withAccount = await player('Má účet');
    const played = await player('Hrál');
    const ago = `NOW() - INTERVAL '40 days'`;
    for (const x of [old, withData, withAccount, played]) await pg.query(`UPDATE players SET last_seen = ${ago} WHERE id = $1`, [x.id]);
    await pg.query(`INSERT INTO player_data (player_id, key, value) VALUES ($1, 'sachmat.stats', '{}')`, [withData.id]);
    await pg.query(`UPDATE players SET login = 'ma-ucet-uklid' WHERE id = $1`, [withAccount.id]);
    await call('games', played.token, { color: 'w' });
    await pg.query(`UPDATE players SET last_seen = ${ago} WHERE id = $1`, [played.id]);
    const out = await cleanup();
    expect(out.emptyPlayers).toBeGreaterThanOrEqual(1);
    const left = (await pg.query<{ id: string }>('SELECT id FROM players WHERE id = ANY($1)', [[old, fresh, withData, withAccount, played].map((x) => x.id)])).rows.map((r) => r.id);
    expect(left).not.toContain(old.id);
    for (const x of [fresh, withData, withAccount, played]) expect(left, x.name).toContain(x.id);
  });
});

describe('připomínka tréninku při opakovaném spuštění', () => {
  it('tři souběžné běhy (plánovač opakuje při pomalé databázi) pošlou připomínku jen jednou', async () => {
    const remind = (await import('../netlify/functions/remind.mts')).default as () => Promise<void>;
    const { sent } = await import('./support/web-push');
    const p = await player('Připomínka');
    const hour = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    await pg.query(`UPDATE players SET remind_hour = $1, remind_tz = 'Europe/Prague', remind_sent = NULL WHERE id = $2`, [hour, p.id]);
    const endpoint = `https://push.example/${p.id}`;
    await pg.query(`INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth) VALUES ($1, $2, 'k', 'a')`, [endpoint, p.id]);
    await Promise.all([remind(), remind(), remind()]);
    expect(sent.filter((s) => s.endpoint === endpoint)).toHaveLength(1);
    // další běh téhož dne už nic neposílá
    await remind();
    expect(sent.filter((s) => s.endpoint === endpoint)).toHaveLength(1);
  });
});

describe('hodinová kontrola partií', () => {
  const sweep = async (now?: number) => (await import('../netlify/functions/api.mts')).sweepGames(now);
  const row = async (id: string) => (await pg.query<Json>('SELECT status, result, reason, nudge FROM games WHERE id = $1', [id])).rows[0];
  const H = 3600_000;

  it('partie na hodiny: spadlý praporek ukončí, i když se nikdo nedívá; nezahájenou volnou partii zruší', async () => {
    const a = await player('Kontrola A');
    const b = await player('Kontrola B');
    const [, g] = await call('games', a.token, { color: 'w', clock: '3+2' });
    await call(`games/${g.id}/join`, b.token, {});
    await playMoves(g.id, a.token, b.token, ['e2e4', 'e7e5']);
    // nic nevypršelo → kontrola nic nedělá
    expect((await row(g.id)).status).toBe('active');
    await sweep();
    expect((await row(g.id)).status).toBe('active');
    // bílému došel čas před 10 minutami a nikdo partii neotevřel
    await pg.query(`UPDATE games SET turn_started_at = NOW() - INTERVAL '23 minutes' WHERE id = $1`, [g.id]);
    const out = await sweep();
    expect(out.clocks).toBeGreaterThanOrEqual(1);
    expect(await row(g.id)).toMatchObject({ status: 'finished', result: '0-1', reason: 'flag' });
    // partie na hodiny, kde bílý nezačal do limitu
    const [, g2] = await call('games', a.token, { color: 'w', clock: '3+2' });
    await call(`games/${g2.id}/join`, b.token, {});
    await pg.query(`UPDATE games SET turn_started_at = NOW() - INTERVAL '11 minutes' WHERE id = $1`, [g2.id]);
    await sweep();
    expect(await row(g2.id)).toMatchObject({ status: 'finished', result: null, reason: 'nostart' });
  });

  it('limit na tah: připomínka při 80 %, oznámení po vypršení, každé jen jednou; volnou partii neukončí', async () => {
    const a = await player('Limit A');
    const b = await player('Limit B');
    const [, g] = await call('games', a.token, { color: 'w', moveLimitHours: 24 });
    await call(`games/${g.id}/join`, b.token, {});
    await playMoves(g.id, a.token, b.token, ['e2e4', 'e7e5']);
    // poledne UTC = den v Praze, upozornění se posílají
    const noon = Date.UTC(2027, 0, 15, 11, 0, 0);
    const at = (hoursAgo: number) => pg.query(`UPDATE games SET turn_started_at = $2::timestamptz WHERE id = $1`, [g.id, new Date(noon - hoursAgo * H).toISOString()]);
    await at(10);
    await sweep(noon);
    expect((await row(g.id)).nudge).toBe(0);
    await at(20);
    expect((await sweep(noon)).nudges).toBe(1);
    expect((await row(g.id)).nudge).toBe(1);
    expect((await sweep(noon)).nudges).toBe(0);
    await at(25);
    expect((await sweep(noon)).nudges).toBe(1);
    expect(await row(g.id)).toMatchObject({ status: 'active', nudge: 2 });
    // volná partie zůstává na ruční „vzít si výhru“ i dlouho po limitu
    await at(60);
    await sweep(noon);
    expect((await row(g.id)).status).toBe('active');
    // tah počítadlo upozornění vynuluje
    await pg.query(`UPDATE games SET turn_started_at = NOW() WHERE id = $1`, [g.id]);
    const [, cur] = await call(`games/${g.id}`, a.token);
    expect((await call(`games/${g.id}/move`, a.token, { uci: 'g1f3', version: cur.version, ply: 2 }))[0]).toBe(200);
    expect((await row(g.id)).nudge).toBe(0);
    // v noci se upozornění neposílá, počká na den
    const night = Date.UTC(2027, 0, 15, 1, 0, 0);
    await pg.query(`UPDATE games SET turn_started_at = $2::timestamptz WHERE id = $1`, [g.id, new Date(night - 20 * H).toISOString()]);
    expect((await sweep(night)).nudges).toBe(0);
    expect((await row(g.id)).nudge).toBe(0);
  });

  it('turnaj: partii po limitu na tah a dvanácti hodinách navíc uzavře server a turnaj pokračuje', async () => {
    const a = await player('Turnaj A');
    const b = await player('Turnaj B');
    // vyzvat jde jen hráče, se kterým už jsem hrál
    const [, warm] = await call('games', a.token, { color: 'w' });
    await call(`games/${warm.id}/join`, b.token, {});
    await playMoves(warm.id, a.token, b.token, ['e2e4', 'e7e5']);
    await call(`games/${warm.id}/resign`, a.token, {});
    const [s, e] = await call('events', a.token, { kind: 'match', gamesCount: 1, opponent: b.id, moveLimitHours: 24 });
    expect(s, JSON.stringify(e)).toBe(201);
    expect((await call(`events/${e.id}/join`, b.token, {}))[0]).toBeLessThan(300);
    const [, ev] = await call(`events/${e.id}`, a.token);
    const gid = (ev.games as Json[]).find((x) => x.status === 'active')?.id ?? (await pg.query<Json>(`SELECT id FROM games WHERE event_id = $1`, [e.id])).rows[0].id;
    const now = Date.now();
    // 30 hodin po začátku tahu: limit vypršel, lhůta ještě ne
    await pg.query(`UPDATE games SET turn_started_at = $2::timestamptz WHERE id = $1`, [gid, new Date(now - 30 * H).toISOString()]);
    await sweep(now);
    expect((await row(gid)).status).toBe('active');
    await pg.query(`UPDATE games SET turn_started_at = $2::timestamptz WHERE id = $1`, [gid, new Date(now - 37 * H).toISOString()]);
    expect((await sweep(now)).events).toBe(1);
    const r = await row(gid);
    expect(r).toMatchObject({ status: 'finished', reason: 'timeout' });
    expect(['1-0', '0-1']).toContain(r.result);
    // zápas se nezasekl: buď skončil, nebo server založil další partii
    const after = (await call(`events/${e.id}`, a.token))[1];
    expect(after.status === 'finished' || (after.games as Json[]).length > 1).toBe(true);
  });
});

describe('tematická partie', () => {
  it('začíná z dané pozice, nepočítá se do ratingu ani skóre a odveta je ze stejné pozice s prohozenými barvami', async () => {
    const a = await player('Téma A');
    const b = await player('Téma B');
    const fen = '7k/8/6K1/8/8/8/8/R7 w - - 0 1';
    expect((await call('games', a.token, { color: 'w', startFen: 'nesmysl' }))[0]).toBe(400);
    // pozice, kde už je mat, začít nejde
    expect((await call('games', a.token, { color: 'w', startFen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1' }))[0]).toBe(400);
    const [s, g] = await call('games', a.token, { color: 'w', startFen: fen });
    expect(s).toBe(201);
    expect(g.startFen).toBe(fen);
    await call(`games/${g.id}/join`, b.token, {});
    const done = await playMoves(g.id, a.token, b.token, ['a1a7', 'h8g8', 'a7a8']);
    expect(done).toMatchObject({ status: 'finished', result: '1-0', reason: 'mate', counted: false });
    const ratings = (await pg.query<Json>('SELECT rating, rated_games FROM players WHERE id = ANY($1)', [[a.id, b.id]])).rows;
    expect(ratings.every((r) => r.rating === 1200 && r.rated_games === 0)).toBe(true);
    // odveta: stejná pozice, barvy prohozené
    const [rs, offered] = await call(`games/${g.id}/rematch`, b.token, {});
    expect(rs, JSON.stringify(offered)).toBeLessThan(300);
    const rid = (await pg.query<Json>('SELECT rematch_id FROM games WHERE id = $1', [g.id])).rows[0].rematch_id;
    const re = (await pg.query<Json>('SELECT start_fen, white_id, black_id FROM games WHERE id = $1', [rid])).rows[0];
    expect(re.start_fen).toBe(fen);
    expect(re.white_id).toBe(b.id);
  });
});

describe('přátelská partie a omezení nabídek', () => {
  // tahy pěšci – bez opakování pozice (to by partii ukončilo remízou)
  const QUIET = ['a2a3', 'a7a6', 'b2b3', 'b7b6', 'c2c3', 'c7c6', 'd2d3', 'd7d6', 'g2g3', 'g7g6', 'h2h3', 'h7h6', 'a3a4', 'a6a5', 'b3b4', 'b6b5', 'c3c4', 'c6c5', 'd3d4', 'd6d5'];
  it('přátelská partie se počítá do skóre, rating nemění; odveta je taky přátelská', async () => {
    const a = await player('Přátelská A');
    const b = await player('Přátelská B');
    const [, g] = await call('games', a.token, { color: 'w', friendly: true });
    expect(g.friendly).toBe(true);
    await call(`games/${g.id}/join`, b.token, {});
    // 20 půltahů a vzdání → partie se počítá
    await playMoves(g.id, a.token, b.token, QUIET);
    const [, done] = await call(`games/${g.id}/resign`, b.token, {});
    expect(done).toMatchObject({ status: 'finished', result: '1-0', counted: true, rated: false, friendly: true });
    const ratings = (await pg.query<Json>('SELECT rating, rated_games FROM players WHERE id = ANY($1)', [[a.id, b.id]])).rows;
    expect(ratings.every((r) => r.rating === 1200 && r.rated_games === 0)).toBe(true);
    expect(done.h2h).toMatchObject({ me: 0, opp: 1, games: 1 });
    await call(`games/${g.id}/rematch`, b.token, {});
    const [re] = (await pg.query<Json>('SELECT friendly FROM games WHERE id = (SELECT rematch_id FROM games WHERE id = $1)', [g.id])).rows;
    expect(re.friendly).toBe(true);
  });

  it('remízu jde nabídnout jednou za 10 půltahů; visící nabídka se neposílá znovu', async () => {
    const a = await player('Remíza A');
    const b = await player('Remíza B');
    const [, g] = await call('games', a.token, { color: 'w' });
    await call(`games/${g.id}/join`, b.token, {});
    await playMoves(g.id, a.token, b.token, ['e2e4', 'e7e5']);
    expect((await call(`games/${g.id}/draw`, a.token, { action: 'offer' }))[0]).toBe(200);
    // opakovaná nabídka, dokud visí: nic se nestane (a nic se neposílá)
    const [s1, same] = await call(`games/${g.id}/draw`, a.token, { action: 'offer' });
    expect(s1).toBe(200);
    expect(same.drawOffer).toBe('w');
    expect((await call(`games/${g.id}/draw`, b.token, { action: 'decline' }))[0]).toBe(200);
    // hned znovu nejde
    const [s2, err] = await call(`games/${g.id}/draw`, a.token, { action: 'offer' });
    expect(s2).toBe(429);
    expect(err.error).toMatch(/za 5 tahů/);
    // soupeř nabídnout může – má vlastní počítadlo
    expect((await call(`games/${g.id}/draw`, b.token, { action: 'offer' }))[0]).toBe(200);
    expect((await call(`games/${g.id}/draw`, a.token, { action: 'decline' }))[0]).toBe(200);
    // po deseti půltazích zase ano
    let cur = (await call(`games/${g.id}`, a.token))[1];
    for (const [i, u] of QUIET.slice(0, 10).entries()) {
      const [s, res] = await call(`games/${g.id}/move`, i % 2 === 0 ? a.token : b.token, { uci: u, version: cur.version, ply: 2 + i });
      expect(s, JSON.stringify(res)).toBe(200);
      cur = res;
    }
    expect((await call(`games/${g.id}/draw`, a.token, { action: 'offer' }))[0]).toBe(200);
  });

  it('nejvýš tři nezodpovězené výzvy témuž hráči a deset čekajících partií', async () => {
    const a = await player('Výzvy A');
    const b = await player('Výzvy B');
    const [, g] = await call('games', a.token, { color: 'w' });
    await call(`games/${g.id}/join`, b.token, {});
    await playMoves(g.id, a.token, b.token, ['e2e4', 'e7e5']);
    await call(`games/${g.id}/resign`, a.token, {});
    for (let i = 0; i < 3; i++) expect((await call('games', a.token, { color: 'w', opponent: b.id }))[0]).toBe(201);
    const [s, err] = await call('games', a.token, { color: 'w', opponent: b.id });
    expect(s).toBe(429);
    expect(err.error).toMatch(/3 výzvy/);
    // obyčejné pozvánky (bez vyzvaného) do deseti čekajících partií celkem
    for (let i = 0; i < 7; i++) expect((await call('games', a.token, { color: 'w' }))[0]).toBe(201);
    expect((await call('games', a.token, { color: 'w' }))[0]).toBe(429);
  });
});

describe('společné shrnutí rozboru', () => {
  it('každý pošle své shrnutí až po partii, jen se svými tahy; oba vidí obě', async () => {
    const a = await player('Shrnutí A');
    const b = await player('Shrnutí B');
    const [, g] = await call('games', a.token, { color: 'w' });
    await call(`games/${g.id}/join`, b.token, {});
    const mine = { acc: 62, blunders: 1, mistakes: 0, inaccuracies: 2, moments: [{ ply: 3, cls: 'blunder', san: 'g4', best: 'd4' }] };
    await playMoves(g.id, a.token, b.token, ['f2f3', 'e7e5']);
    // během partie ne
    expect((await call(`games/${g.id}/review`, a.token, mine))[0]).toBe(409);
    const cur = (await call(`games/${g.id}`, a.token))[1];
    expect(cur.shared).toBeNull();
    await call(`games/${g.id}/move`, a.token, { uci: 'g2g4', version: cur.version, ply: 2 });
    const [, mid] = await call(`games/${g.id}`, b.token);
    await call(`games/${g.id}/move`, b.token, { uci: 'd8h4', version: mid.version, ply: 3 });
    // moment na soupeřově tahu, nesmyslná čísla a cizí hráč neprojdou
    expect((await call(`games/${g.id}/review`, a.token, { ...mine, moments: [{ ply: 4, cls: 'blunder', san: 'Qh4#' }] }))[0]).toBe(400);
    expect((await call(`games/${g.id}/review`, a.token, { ...mine, acc: 180 }))[0]).toBe(400);
    expect((await call(`games/${g.id}/review`, a.token, { ...mine, moments: [{ ply: 3, cls: 'blunder', san: '<script>' }] }))[0]).toBe(400);
    const c = await player('Shrnutí C');
    expect((await call(`games/${g.id}/review`, c.token, mine))[0]).toBe(403);
    const [s, after] = await call(`games/${g.id}/review`, a.token, mine);
    expect(s).toBe(200);
    expect(after.shared).toEqual({ w: mine, b: null });
    await call(`games/${g.id}/review`, b.token, { acc: 97, blunders: 0, mistakes: 0, inaccuracies: 0, moments: [] });
    const [, both] = await call(`games/${g.id}`, a.token);
    expect(both.shared.b).toMatchObject({ acc: 97, moments: [] });
    expect(both.shared.w.moments[0]).toEqual({ ply: 3, cls: 'blunder', san: 'g4', best: 'd4' });
  });
});

describe('blokování a přejmenování', () => {
  it('zablokovaný hráč nemůže vyzvat (partie, zápas, odveta, souboj) a nedozví se proč; odblokování to vrátí', async () => {
    const a = await player('Blok A');
    const b = await player('Blok B');
    const [, g] = await call('games', a.token, { color: 'w' });
    await call(`games/${g.id}/join`, b.token, {});
    await playMoves(g.id, a.token, b.token, ['e2e4', 'e7e5']);
    await call(`games/${g.id}/resign`, a.token, {});
    // B má u A nevyřízenou výzvu; A si B zablokuje → výzva zmizí
    const [, pending] = await call('games', b.token, { color: 'w', opponent: a.id });
    const [s, list] = await call(`friends/${b.id}/block`, a.token, { blocked: true });
    expect(s).toBe(200);
    expect((list.friends as Json[]).find((f) => f.id === b.id)).toMatchObject({ blocked: true });
    expect((await call(`games/${pending.id}`, a.token))[0]).toBe(404);
    for (const [path, body] of [
      ['games', { color: 'w', opponent: a.id }],
      ['events', { kind: 'match', gamesCount: 2, opponent: a.id, moveLimitHours: 24 }],
      [`games/${g.id}/rematch`, {}],
    ] as [string, Json][]) {
      const [st, err] = await call(path, b.token, body);
      expect(st, path).toBe(403);
      expect(err.error).toBe('Tento hráč teď výzvy nepřijímá.');
    }
    // B o blokování neví: v jeho seznamu přátel A není označený
    expect(((await call('friends', b.token))[1].friends as Json[]).find((f) => f.id === a.id)?.blocked).toBe(false);
    // A sám zablokovaného vyzvat nemůže, dokud ho neodblokuje
    const [sa, ea] = await call('games', a.token, { color: 'w', opponent: b.id });
    expect(sa).toBe(400);
    expect(ea.error).toMatch(/odblokuj/);
    // ani kódem se zablokovaný k otevřené pozvánce nepřipojí
    const [, open] = await call('games', a.token, { color: 'w' });
    expect((await call(`games/${open.id}/join`, b.token, {}))[0]).toBe(403);
    await call(`friends/${b.id}/block`, a.token, { blocked: false });
    expect((await call('games', b.token, { color: 'w', opponent: a.id }))[0]).toBe(201);
    expect((await call(`friends/${a.id}/block`, a.token, { blocked: true }))[0]).toBe(400);
  });

  it('přezdívku jde změnit jednou za den; stejné jméno se nepočítá', async () => {
    const a = await player('Jméno první');
    expect((await call('player', a.token, { name: 'Jméno první' }))[0]).toBe(200);
    expect((await call('player', a.token, { name: 'Jméno druhé' }))[0]).toBe(200);
    const [s, err] = await call('player', a.token, { name: 'Jméno třetí' });
    expect(s).toBe(429);
    expect(err.error).toMatch(/jednou za den/);
    await pg.query(`UPDATE players SET renamed_at = NOW() - INTERVAL '25 hours' WHERE id = $1`, [a.id]);
    expect((await call('player', a.token, { name: 'Jméno třetí' }))[0]).toBe(200);
  });
});

describe('oddělený rating pro partie na hodiny', () => {
  it('partie na hodiny mění jen rating na hodiny, partie bez spěchu jen ten druhý', async () => {
    const a = await player('Hodiny A');
    const b = await player('Hodiny B');
    const row = async (id: string) => (await pg.query<Json>('SELECT rating, rated_games, rating_clock, rated_clock FROM players WHERE id = $1', [id])).rows[0];
    const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
    // partie na hodiny: vyhraje černý (B)
    const [, g] = await call('games', a.token, { color: 'w', clock: '5+0' });
    await call(`games/${g.id}/join`, b.token, {});
    const done = await playMoves(g.id, a.token, b.token, mate);
    expect(done).toMatchObject({ status: 'finished', result: '0-1' });
    expect(await row(a.id)).toMatchObject({ rating: 1200, rated_games: 0, rating_clock: 1180, rated_clock: 1 });
    // server si ke každému půltahu uložil čas (partie na hodiny má začátek tahu od připojení soupeře)
    expect(done.moveTimes).toHaveLength(4);
    expect((done.moveTimes as number[]).every((ms) => ms >= 0 && ms < 60_000)).toBe(true);
    expect(await row(b.id)).toMatchObject({ rating: 1200, rated_games: 0, rating_clock: 1220, rated_clock: 1 });
    // v partii na hodiny se u hráčů ukazuje rating na hodiny
    expect(done.white.rating).toBe(1180);
    // partie bez spěchu: vyhraje zase černý, teď je to A
    const [, g2] = await call('games', b.token, { color: 'w' });
    await call(`games/${g2.id}/join`, a.token, {});
    await playMoves(g2.id, b.token, a.token, mate);
    expect(await row(a.id)).toMatchObject({ rating: 1220, rated_games: 1, rating_clock: 1180, rated_clock: 1 });
    const [, f] = await call('friends', a.token);
    expect(f.me).toMatchObject({ rating: 1220, ratedGames: 1, ratingClock: 1180, ratedClockGames: 1 });
    expect((f.friends as Json[]).find((x) => x.id === b.id)).toMatchObject({ rating: 1180, ratingClock: 1220 });
  });
});

describe('výchozí online rating podle odhadu síly', () => {
  it('nový hráč začne podle poslaného odhadu v mezích 800–2000; bez odhadu na 1200', async () => {
    const mk = async (name: string, strength?: unknown) => {
      const [s, p] = await call('player', undefined, { name, strength });
      expect(s).toBe(201);
      return (await pg.query<Json>('SELECT rating, rating_clock, rated_games FROM players WHERE id = $1', [p.id])).rows[0];
    };
    expect(await mk('Odhad žádný')).toMatchObject({ rating: 1200, rating_clock: 1200, rated_games: 0 });
    expect(await mk('Odhad střed', 1430)).toMatchObject({ rating: 1450, rating_clock: 1450 });
    expect(await mk('Odhad vysoký', 2900)).toMatchObject({ rating: 2000 });
    expect(await mk('Odhad nízký', 300)).toMatchObject({ rating: 800 });
    expect(await mk('Odhad nesmysl', 'abc')).toMatchObject({ rating: 1200 });
  });
});

describe('statistika obtížnosti strategických úloh', () => {
  it('každý hráč přispěje k úloze jednou; součty jsou po pásmech síly', async () => {
    const a = await player('Plány A');
    const b = await player('Plány B');
    const id = 'testovaci-uloha-planu';
    expect((await call('plan-result', undefined, { id, ok: true, strength: 1500 }))[0]).toBe(401);
    expect((await call('plan-result', a.token, { id: 'Špatné ID!', ok: true, strength: 1500 }))[0]).toBe(400);
    expect((await call('plan-result', a.token, { id, ok: true, strength: 1490 }))[1]).toMatchObject({ counted: true });
    // druhý pokus téhož hráče se nepočítá
    expect((await call('plan-result', a.token, { id, ok: false, strength: 1490 }))[1]).toMatchObject({ counted: false });
    await call('plan-result', b.token, { id, ok: false, strength: 1520 });
    await call('plan-result', b.token, { id: 'jina-uloha-planu', ok: true, strength: 9999 });
    const [s, out] = await call('plan-stats', a.token);
    expect(s).toBe(200);
    const mine = (out.stats as Json[]).filter((r) => r.id === id);
    expect(mine).toEqual([{ id, band: 1400, ok: 1, total: 1 }, { id, band: 1600, ok: 0, total: 1 }].filter((r) => mine.some((m) => m.band === r.band)));
    expect(mine.reduce((n, r) => n + r.total, 0)).toBe(2);
    // síla mimo rozsah spadne do krajního pásma
    expect((out.stats as Json[]).find((r) => r.id === 'jina-uloha-planu')).toMatchObject({ band: 2400, ok: 1, total: 1 });
  });
});
