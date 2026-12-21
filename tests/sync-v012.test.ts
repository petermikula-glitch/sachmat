// Synchronizace mezi zařízeními (v0.12): klient src/lib/sync.ts proti skutečné funkci /api/sync
// nad databází v paměti (PGlite) + pravidla slučování. Regrese: zařízení si vlastní starší
// odeslanou verzi nesmí stáhnout zpět a přepsat jí novější místní data.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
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
type Handler = (req: Request, ctx: unknown) => Promise<Response>;
let handler: Handler;
let sync: typeof import('../src/lib/sync');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

/** fetch → skutečná funkce API */
function realServer(): typeof fetch {
  return (async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace(/^\/api\//, '');
    const req = new Request(`http://localhost/api/${path}`, init);
    return handler(req, { params: { '0': path.split('?')[0] }, waitUntil: () => {} });
  }) as unknown as typeof fetch;
}

/**
 * Server v0.11 (před opravou): jeden společný `base`, žádné časy zápisu v odpovědi.
 * Stejná pravidla jako tehdejší SQL: zápis projde jen když updated_at <= base.
 */
function oldServer() {
  let clock = 1_700_000_000_000;
  const tick = () => (clock += 7);
  const rows = new Map<string, { value: string; updatedAt: number }>();
  const fetchFn = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(String(url), 'http://x');
    if ((init.method ?? 'GET') === 'GET') {
      const now = tick();
      const s = u.searchParams.get('since');
      const since = s ? Date.parse(s) : 0;
      const items = [...rows]
        .filter(([, r]) => r.updatedAt > since)
        .map(([key, r]) => ({ key, value: r.value, updatedAt: new Date(r.updatedAt).toISOString() }));
      return Response.json({ serverTime: new Date(now).toISOString(), items });
    }
    const body = JSON.parse(String(init.body));
    const base = body.base ? Date.parse(body.base) : 0;
    const saved: string[] = [];
    const conflicts: string[] = [];
    for (const it of body.items as { key: string; value: string }[]) {
      const row = rows.get(it.key);
      if (!row || row.updatedAt <= base) {
        rows.set(it.key, { value: it.value, updatedAt: tick() });
        saved.push(it.key);
      } else conflicts.push(it.key);
    }
    return Response.json({ saved, conflicts });
  }) as unknown as typeof fetch;
  return { fetchFn, rows };
}

async function api(path: string, token?: string, body?: unknown, ctx: Json = {}): Promise<[number, Json]> {
  const req = new Request(`http://localhost/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: { '0': path.split('?')[0] }, waitUntil: () => {}, ...ctx });
  return [res.status, await res.json()];
}

/** Nové zařízení se zapnutou synchronizací (stejný hráč = stejný token). */
function device(identity: Json): Storage {
  const dev = makeStorage();
  dev.setItem('sachmat.online', JSON.stringify(identity));
  dev.setItem('sachmat.sync', JSON.stringify({ enabled: true, lastPull: null, hashes: {}, lastOk: null }));
  return dev;
}

async function serverValue(token: string, key: string): Promise<string | undefined> {
  const [, r] = await api('sync?since=', token);
  return (r.items as { key: string; value: string }[]).find((x) => x.key === key)?.value;
}

const game = (n: number) => ({ startFen: 'start', myColor: 'w', moves: Array.from({ length: n }, (_, i) => `m${i}`), result: null });

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as unknown as Handler;
  use(makeStorage());
  sync = await import('../src/lib/sync');
});

describe('synchronizace proti serveru', () => {
  let me: Json;
  beforeEach(async () => {
    const [s, p] = await api('player', undefined, { name: 'Sync' });
    expect(s).toBe(201);
    me = p;
    vi.stubGlobal('fetch', realServer());
  });

  it('vlastní odeslaná verze se nestáhne zpět přes novější místní data', async () => {
    const a = device(me);
    use(a);
    set('sachmat.game', game(2));
    set('sachmat.settings', { level: 2 });
    expect(await sync.syncNow()).toBe(false);

    // hraju dál, průběžné odesílání (každé 2 minuty)
    set('sachmat.game', game(10));
    set('sachmat.settings', { level: 3 });
    await sync.pushOnly();
    expect(JSON.parse((await serverValue(me.token, 'sachmat.game'))!).moves).toHaveLength(10);

    // další změny a další odeslání – nesmí skončit jako věčný konflikt
    set('sachmat.game', game(30));
    set('sachmat.settings', { level: 5 });
    await sync.pushOnly();
    expect(JSON.parse((await serverValue(me.token, 'sachmat.game'))!).moves).toHaveLength(30);

    // ještě jedna místní změna, která se odeslat nestihla, a návrat do aplikace = úplná synchronizace
    set('sachmat.game', game(31));
    const changed = await sync.syncNow();
    expect(changed).toBe(false);
    expect(json('sachmat.game').moves).toHaveLength(31);
    expect(json('sachmat.settings')).toEqual({ level: 5 });
    expect(JSON.parse((await serverValue(me.token, 'sachmat.game'))!).moves).toHaveLength(31);
  });

  it('změna z druhého zařízení se převezme a nepřepíše se naslepo', async () => {
    const a = device(me);
    const b = device(me);
    use(a);
    set('sachmat.settings', { level: 2 });
    set('sachmat.course', { lessons: { l1: { status: 'started', practice: 3, tries: 0 } } });
    await sync.syncNow();

    use(b);
    expect(await sync.syncNow()).toBe(true);
    expect(json('sachmat.settings')).toEqual({ level: 2 });
    await sleep(5);
    // B splní lekci, A mezitím jen procvičuje
    set('sachmat.course', { lessons: { l1: { status: 'passed', practice: 4, tries: 1, best: 9, passedAt: '2026-12-20' } }, active: '2026-12-20' });
    set('sachmat.settings', { level: 4 });
    await sync.pushOnly();
    await sleep(5);

    use(a);
    set('sachmat.course', { lessons: { l1: { status: 'started', practice: 7, tries: 0 }, l2: { status: 'started', practice: 1, tries: 0 } }, active: '2026-12-21' });
    // A o změně na B neví → jeho zápis kurzu je konflikt a na serveru zůstává verze B
    await sync.pushOnly();
    expect(JSON.parse((await serverValue(me.token, 'sachmat.course'))!).lessons.l1.status).toBe('passed');

    // úplná synchronizace: sloučení (splněno + víc procvičování), nastavení z B (A ho neměnil)
    expect(await sync.syncNow()).toBe(true);
    const c = json('sachmat.course');
    expect(c.lessons.l1).toMatchObject({ status: 'passed', practice: 7, tries: 1, best: 9, passedAt: '2026-12-20' });
    expect(c.lessons.l2).toMatchObject({ status: 'started', practice: 1 });
    expect(c.active).toBe('2026-12-21');
    expect(json('sachmat.settings')).toEqual({ level: 4 });
    // stažená data ukončí synchronizaci hned (aplikace se obnoví); sloučená verze se odešle při další
    await sync.syncNow();
    // sloučená verze je i na serveru a B ji převezme
    expect(JSON.parse((await serverValue(me.token, 'sachmat.course'))!).lessons.l1.practice).toBe(7);
    use(b);
    expect(await sync.syncNow()).toBe(true);
    expect(json('sachmat.course').lessons.l2.practice).toBe(1);
    // a další synchronizace už nic nemění (žádné přelévání tam a zpět)
    expect(await sync.syncNow()).toBe(false);
    use(a);
    expect(await sync.syncNow()).toBe(false);
  });

  it('příliš velká hodnota se přeskočí a ostatní se uloží', async () => {
    const a = device(me);
    use(a);
    set('sachmat.settings', { level: 1 });
    set('sachmat.journal', 'x'.repeat(1_500_001));
    await sync.syncNow();
    expect(await serverValue(me.token, 'sachmat.settings')).toBe('{"level":1}');
    expect(await serverValue(me.token, 'sachmat.journal')).toBeUndefined();
    expect(sync.syncSkipped()).toEqual(['sachmat.journal']);

    // server: velká položka neodmítne celou dávku (i pro klienta, který ji pošle)
    const [s, r] = await api('sync', me.token, {
      items: [
        { key: 'sachmat.plans', value: '{"p1":true}' },
        { key: 'sachmat.journal', value: 'x'.repeat(1_500_001) },
      ],
      base: null,
    });
    expect(s).toBe(200);
    expect(r.saved).toEqual(['sachmat.plans']);
    expect(r.rejected).toEqual(['sachmat.journal']);
    expect(typeof r.times['sachmat.plans']).toBe('string');
  });

  it('počítadlo úloh se synchronizuje a slučuje jako maximum', async () => {
    const a = device(me);
    const b = device(me);
    use(a);
    set('sachmat.puzzleCounter', '120');
    await sync.syncNow();
    use(b);
    set('sachmat.puzzleCounter', '40');
    expect(await sync.syncNow()).toBe(true);
    expect(get('sachmat.puzzleCounter')).toBe('120');
  });

  it('klient v0.11 (jen společný base) funguje dál', async () => {
    const [, r1] = await api('sync', me.token, { items: [{ key: 'sachmat.settings', value: '{"level":1}' }], base: null });
    expect(r1.saved).toEqual(['sachmat.settings']);
    const [, pulled] = await api('sync?since=', me.token);
    await sleep(5);
    // druhý zápis se stejným (starým) base je konflikt, s časem stažení projde
    const [, r2] = await api('sync', me.token, { items: [{ key: 'sachmat.settings', value: '{"level":2}' }], base: null });
    expect(r2.conflicts).toEqual(['sachmat.settings']);
    const [, r3] = await api('sync', me.token, { items: [{ key: 'sachmat.settings', value: '{"level":3}' }], base: pulled.serverTime });
    expect(r3.saved).toEqual(['sachmat.settings']);
  });
});

describe('synchronizace jedním požadavkem (v0.14)', () => {
  it('úplná synchronizace je jedna cesta na server: stažení i odeslání naráz', async () => {
    const [, me] = await api('player', undefined, { name: 'Jednou' });
    const server = realServer();
    const calls: string[] = [];
    vi.stubGlobal('fetch', ((url: string, init: RequestInit = {}) => {
      calls.push(`${init.method ?? 'GET'} ${url}`);
      return server(url, init);
    }) as unknown as typeof fetch);
    const a = device(me);
    const b = device(me);
    use(a);
    set('sachmat.settings', { level: 2 });
    set('sachmat.stats', { games: 3 });
    expect(await sync.syncNow()).toBe(false);
    expect(calls).toEqual(['POST /api/sync']);

    // druhé zařízení: jedním požadavkem odešle svoje a dostane cizí
    calls.length = 0;
    use(b);
    set('sachmat.journal', [{ d: '2026-12-19', t: 'x' }]);
    expect(await sync.syncNow()).toBe(true);
    expect(calls).toEqual(['POST /api/sync']);
    expect(json('sachmat.settings')).toEqual({ level: 2 });
    expect(JSON.parse((await serverValue(me.token, 'sachmat.journal'))!)).toHaveLength(1);

    // nic nového na žádné straně: pořád jen jeden požadavek a žádná změna
    calls.length = 0;
    use(a);
    expect(await sync.syncNow()).toBe(true); // deník z b
    calls.length = 0;
    expect(await sync.syncNow()).toBe(false);
    expect(calls).toEqual(['POST /api/sync']);
  });

  it('klíč změněný na obou zařízeních se sloučí, žádná strana nepřepíše druhou', async () => {
    const [, me] = await api('player', undefined, { name: 'Oba' });
    vi.stubGlobal('fetch', realServer());
    const a = device(me);
    const b = device(me);
    use(a);
    set('sachmat.stats', { games: 1, puzzlesSolved: 5 });
    await sync.syncNow();
    use(b);
    await sync.syncNow();
    set('sachmat.stats', { games: 4, puzzlesSolved: 5 });
    await sync.syncNow();
    use(a);
    set('sachmat.stats', { games: 1, puzzlesSolved: 9 });
    expect(await sync.syncNow()).toBe(true); // konflikt → sloučeno místně
    expect(json('sachmat.stats')).toMatchObject({ games: 4, puzzlesSolved: 9 });
    await sync.syncNow(); // sloučená verze odejde
    expect(JSON.parse((await serverValue(me.token, 'sachmat.stats'))!)).toMatchObject({ games: 4, puzzlesSolved: 9 });
  });
});

describe('počítadla ze dvou zařízení se sčítají (v0.15)', () => {
  it('úlohy vyřešené na dvou zařízeních zvlášť se sečtou, rekordy a ratingy ne', async () => {
    const [, me] = await api('player', undefined, { name: 'Součet' });
    vi.stubGlobal('fetch', realServer());
    const a = device(me);
    const b = device(me);
    const day = '2026-12-20';
    use(a);
    set('sachmat.stats', { games: 2, puzzlesSolved: 10, puzzlesFailed: 4, puzzleRating: 1200, stormBest: 12, days: { [day]: { puzzles: 3, games: 1 } } });
    set('sachmat.drill', { days: { [day]: { ok: 5, fail: 1, ms: 9000 } }, best: 7 });
    await sync.syncNow();
    use(b);
    await sync.syncNow();
    expect(json('sachmat.stats').puzzlesSolved).toBe(10);

    // obě zařízení trénují bez spojení
    use(a);
    set('sachmat.stats', { games: 3, puzzlesSolved: 13, puzzlesFailed: 4, puzzleRating: 1230, stormBest: 15, days: { [day]: { puzzles: 6, games: 2 } } });
    set('sachmat.drill', { days: { [day]: { ok: 9, fail: 1, ms: 15000 } }, best: 9 });
    use(b);
    set('sachmat.stats', { games: 2, puzzlesSolved: 14, puzzlesFailed: 6, puzzleRating: 1180, stormBest: 13, days: { [day]: { puzzles: 9, games: 1 }, '2026-12-21': { puzzles: 2, games: 0 } } });
    set('sachmat.drill', { days: { [day]: { ok: 6, fail: 3, ms: 14000 } }, best: 8 });

    // A odešle, B sloučí a odešle, A převezme
    use(a);
    await sync.syncNow();
    use(b);
    expect(await sync.syncNow()).toBe(true);
    const sb = json('sachmat.stats');
    expect(sb).toMatchObject({ games: 3, puzzlesSolved: 17, puzzlesFailed: 6, stormBest: 15 });
    expect(sb.days[day]).toEqual({ puzzles: 12, games: 2 });
    expect(sb.days['2026-12-21']).toEqual({ puzzles: 2, games: 0 });
    // rating úloh se nesčítá: platí ze zařízení s víc vyřešenými úlohami
    expect([1180, 1230]).toContain(sb.puzzleRating);
    const db = json('sachmat.drill');
    expect(db.days[day]).toEqual({ ok: 10, fail: 3, ms: 20000 });
    expect(db.best).toBe(9);
    await sync.syncNow();
    use(a);
    await sync.syncNow();
    expect(json('sachmat.stats').puzzlesSolved).toBe(17);
    expect(json('sachmat.drill').days[day].ok).toBe(10);

    // další kolo: nic se nezapočítá dvakrát
    set('sachmat.stats', { ...json('sachmat.stats'), puzzlesSolved: 18 });
    await sync.syncNow();
    use(b);
    await sync.syncNow();
    expect(json('sachmat.stats').puzzlesSolved).toBe(18);
    await sync.syncNow();
    use(a);
    await sync.syncNow();
    expect(json('sachmat.stats').puzzlesSolved).toBe(18);
  });

  it('bez společného základu (první sloučení) platí vyšší hodnota jako dřív', () => {
    const out = JSON.parse(sync.mergeValue('sachmat.stats', JSON.stringify({ puzzlesSolved: 13, games: 1 }), JSON.stringify({ puzzlesSolved: 14, games: 3 })));
    expect(out).toMatchObject({ puzzlesSolved: 14, games: 3 });
  });

  it('sumMerge: součet přírůstků, rekordy vyšší, pokles počítadla nesčítá', () => {
    expect(sync.sumMerge({ n: 13, best: 9, d: { x: 2 } }, { n: 14, best: 8, d: { x: 5, y: 1 } }, { n: 10, best: 7, d: { x: 1 } })).toEqual({ n: 17, best: 9, d: { x: 6, y: 1 } });
    expect(sync.sumMerge({ n: 3 }, { n: 14 }, { n: 10 })).toEqual({ n: 14 });
    expect(sync.sumMerge({ drillBest: { a: 5 } }, { drillBest: { a: 7 } }, { drillBest: { a: 4 } })).toEqual({ drillBest: { a: 7 } });
    expect(sync.sumMerge({ list: ['a'] }, { list: ['b'] }, { list: [] })).toEqual({ list: ['a', 'b'] });
  });

  it('sumMerge: text (ne počítadlo) – platí strana změněná od základu, místní změna má přednost', () => {
    expect(sync.sumMerge({ n: 3, last: 'a' }, { n: 4, last: 'z' }, { n: 2, last: 'z' })).toEqual({ n: 5, last: 'a' });
    expect(sync.sumMerge({ last: 'z' }, { last: 'b' }, { last: 'z' })).toEqual({ last: 'b' });
    expect(sync.sumMerge({ last: 'a' }, { last: 'b' }, { last: 'z' })).toEqual({ last: 'a' });
    expect(sync.sumMerge({ on: false }, { on: true }, { on: true })).toEqual({ on: false });
    // klíč, který v základu není: verze z jiného zařízení (jako dřív)
    expect(sync.sumMerge({ last: 'a' }, { last: 'b' }, {})).toEqual({ last: 'b' });
  });
});

describe('synchronizace proti serveru v0.11 (bez časů zápisu)', () => {
  it('místní novější data se nevrátí ke starší odeslané verzi', async () => {
    const old = oldServer();
    vi.stubGlobal('fetch', old.fetchFn);
    const a = device({ id: 'p', name: 'x', token: 'a'.repeat(64) });
    use(a);
    set('sachmat.game', game(2));
    set('sachmat.settings', { level: 2 });
    await sync.syncNow();
    set('sachmat.game', game(10));
    set('sachmat.settings', { level: 3 });
    await sync.pushOnly();
    set('sachmat.game', game(30));
    set('sachmat.settings', { level: 5 });
    await sync.pushOnly();
    expect(await sync.syncNow()).toBe(false);
    expect(json('sachmat.game').moves).toHaveLength(30);
    expect(json('sachmat.settings')).toEqual({ level: 5 });
    // po úplné synchronizaci je novější verze i na serveru
    expect(JSON.parse(old.rows.get('sachmat.game')!.value).moves).toHaveLength(30);
  });
});

describe('slučování hodnot', () => {
  const m = (key: string, local: unknown, remote: unknown) => JSON.parse(sync.mergeValue(key, JSON.stringify(local), JSON.stringify(remote)));

  it('kurz: splněná lekce vyhrává, počty jsou maxima, dřívější datum splnění, novější diagnostika', () => {
    const out = m(
      'sachmat.course',
      {
        lessons: { a: { status: 'passed', practice: 2, tries: 3, best: 7, passedAt: '2026-12-10' }, b: { status: 'started', practice: 5, tries: 0 } },
        active: '2026-12-10',
        diagnosis: { date: '2026-12-01', rating: 1000, level: 1 },
      },
      {
        lessons: { a: { status: 'passed', practice: 6, tries: 1, best: 9, passedAt: '2026-12-05' }, c: { status: 'started', practice: 1, tries: 0 } },
        active: '2026-12-08',
        diagnosis: { date: '2026-12-09', rating: 1300, level: 2 },
      },
    );
    expect(out.lessons.a).toEqual({ status: 'passed', practice: 6, tries: 3, best: 9, passedAt: '2026-12-05' });
    expect(out.lessons.b.practice).toBe(5);
    expect(out.lessons.c.practice).toBe(1);
    expect(out.active).toBe('2026-12-10');
    expect(out.diagnosis.rating).toBe(1300);
  });

  it('repertoár: vyšší krabička, při shodě pozdější termín', () => {
    const out = m(
      'sachmat.rep',
      { x: { box: 3, due: '2026-12-20' }, y: { box: 2, due: '2026-12-25' }, z: { box: 1, due: '2026-12-01' } },
      { x: { box: 1, due: '2026-12-30' }, y: { box: 2, due: '2026-12-28' }, w: { box: 4, due: '2027-01-05' } },
    );
    expect(out).toEqual({ x: { box: 3, due: '2026-12-20' }, y: { box: 2, due: '2026-12-28' }, z: { box: 1, due: '2026-12-01' }, w: { box: 4, due: '2027-01-05' } });
  });

  it('plány, hádej tah, technika, hodnocení, myšlení', () => {
    expect(m('sachmat.plans', { a: true, b: false }, { a: false, b: false, c: true })).toEqual({ a: true, b: false, c: true });
    const g = m(
      'sachmat.guess',
      { g1: { date: '2026-12-01', points: 30, max: 60, exact: 5, moves: 20 }, g2: { date: '2026-12-02', points: 10, max: 60, exact: 1, moves: 20 } },
      { g1: { date: '2026-12-05', points: 20, max: 60, exact: 3, moves: 20 }, g2: { date: '2026-12-06', points: 50, max: 60, exact: 9, moves: 20 } },
    );
    expect(g.g1.points).toBe(30);
    expect(g.g2.points).toBe(50);
    expect(
      m(
        'sachmat.technique',
        { win: { tries: 5, ok: 3 }, hold: { tries: 1, ok: 1 }, seen: { win: [1, 2], hold: [] } },
        { win: { tries: 2, ok: 2 }, hold: { tries: 4, ok: 2 }, seen: { win: [2, 3], hold: [7] } },
      ),
    ).toEqual({ win: { tries: 5, ok: 3 }, hold: { tries: 4, ok: 2 }, seen: { win: [1, 2, 3], hold: [7] } });
    const e = m('sachmat.evalStats', { total: 4, ok: 2, points: 30, missed: { kral: 2 }, seen: [1, 2] }, { total: 6, ok: 1, points: 20, missed: { kral: 1, centrum: 3 }, seen: [2, 9] });
    expect(e).toEqual({ total: 6, ok: 2, points: 30, missed: { kral: 2, centrum: 3 }, seen: [1, 2, 9] });
    expect(m('sachmat.thinking', { threatAsked: 5, threatOk: 2 }, { threatAsked: 3, threatOk: 3, whyAsked: 1 })).toEqual({ threatAsked: 5, threatOk: 3, whyAsked: 1 });
  });

  it('Woodpecker: stejná sada → dál rozpracované cykly; různé sady → místní', () => {
    const set = (cycles: unknown[], ids = ['a', 'b', 'c']) => ({ set: { size: ids.length, ids, rating: 1200, cycles } });
    const fin = { started: '2026-12-01', finished: '2026-12-02', ms: 1000, pos: 3, solved: 3, failed: [] };
    const out = m(
      'sachmat.woodpecker',
      set([{ started: '2026-12-01', ms: 400, pos: 1, solved: 1, failed: [] }]),
      set([fin, { started: '2026-12-03', ms: 100, pos: 2, solved: 2, failed: [] }]),
    );
    expect(out.set.cycles).toHaveLength(2);
    expect(out.set.cycles[0].finished).toBe('2026-12-02');
    expect(out.set.cycles[1].pos).toBe(2);
    const other = m('sachmat.woodpecker', set([fin], ['x', 'y']), set([fin, fin]));
    expect(other.set.ids).toEqual(['x', 'y']);
    expect(m('sachmat.woodpecker', { set: null }, set([fin])).set.ids).toEqual(['a', 'b', 'c']);
    expect(m('sachmat.woodpecker', set([fin]), { set: null }).set.cycles).toHaveLength(1);
  });

  it('deník a chyby podle zahájení: sjednocení bez duplicit', () => {
    const j = m(
      'sachmat.journal',
      [
        { id: '1', date: '2026-12-01', text: 'A', source: 'den' },
        { id: '2', date: '2026-12-03', text: 'C', source: 'den' },
      ],
      [
        { id: '9', date: '2026-12-01', text: 'A', source: 'den', recall: 'ano' },
        { id: '8', date: '2026-12-02', text: 'B', source: 'partie' },
      ],
    );
    expect(j.map((x: Json) => x.text)).toEqual(['A', 'B', 'C']);
    expect(j[0]).toMatchObject({ id: '1', recall: 'ano' });
    const mk = (date: string, san: string) => ({ date, kind: 'visici', san, moveNo: 7 });
    const o = m('sachmat.openingMemory', { Italská: [mk('2026-12-01', 'Jf3'), mk('2026-12-04', 'Sc4')] }, { Italská: [mk('2026-12-01', 'Jf3'), mk('2026-12-02', 'd4')], Sicilská: [mk('2026-12-03', 'c5')] });
    expect(o['Italská'].map((x: Json) => x.san)).toEqual(['Jf3', 'd4', 'Sc4']);
    expect(o['Sicilská']).toHaveLength(1);
  });

  it('nové klíče: resume, profileLog, typicalDone, bookPos, puzzleCounter', () => {
    expect(m('sachmat.resume', { a: { t: 5, v: 'L' }, b: { t: 9, v: 'L' } }, { a: { t: 7, v: 'R' }, b: { t: 2, v: 'R' }, c: { t: 1, v: 'R' } })).toEqual({
      a: { t: 7, v: 'R' },
      b: { t: 9, v: 'L' },
      c: { t: 1, v: 'R' },
    });
    expect(m('sachmat.profileLog', { '2026-12-01': 'L1', '2026-12-02': 'L2' }, { '2026-12-02': 'R2', '2026-12-03': 'R3' })).toEqual({
      '2026-12-01': 'L1',
      '2026-12-02': 'L2',
      '2026-12-03': 'R3',
    });
    expect(m('sachmat.typicalDone', ['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(m('sachmat.bookPos', { k1: 300, k2: 10 }, { k1: 120, k2: 90, k3: 5 })).toEqual({ k1: 300, k2: 90, k3: 5 });
    expect(sync.mergeValue('sachmat.puzzleCounter', '15', '40')).toBe('40');
    expect(sync.mergeValue('sachmat.puzzleCounter', '50', '40')).toBe('50');
  });

  it('moje chyby: nejnovější se neztratí, stejná pozice jen jednou', () => {
    const mk = (i: number, added: string, extra: Json = {}) => ({ id: `m${i}`, fen: `pos${i} w - - 0 1`, added, ok: 0, fail: 0, due: added, ...extra });
    const local = Array.from({ length: 300 }, (_, i) => mk(i, '2026-12-20'));
    const remote = Array.from({ length: 300 }, (_, i) => mk(1000 + i, '2026-11-01'));
    const out = m('sachmat.mistakes', local, remote);
    expect(out).toHaveLength(400);
    // nové místní chyby zůstaly všechny a jsou první
    expect(out.slice(0, 300).map((x: Json) => x.id)).toEqual(local.map((x) => x.id));
    // stejná pozice přidaná na obou zařízeních pod jiným id: zůstane víckrát procvičený záznam
    const dup = m('sachmat.mistakes', [mk(1, '2026-12-01')], [{ ...mk(1, '2026-12-02'), id: 'jine', ok: 2 }]);
    expect(dup).toHaveLength(1);
    expect(dup[0]).toMatchObject({ id: 'jine', ok: 2 });
  });

  it('rozehraná partie: pokračování vyhrává, jiná partie = verze z druhého zařízení', () => {
    expect(m('sachmat.game', game(12), game(8)).moves).toHaveLength(12);
    expect(m('sachmat.game', game(8), game(12)).moves).toHaveLength(12);
    const other = { ...game(3), moves: ['x1', 'x2', 'x3'] };
    expect(m('sachmat.game', game(12), other).moves).toEqual(['x1', 'x2', 'x3']);
  });

  it('nečekaný tvar dat nikdy nevyhodí chybu – platí verze z jiného zařízení', () => {
    const keys = ['course', 'rep', 'plans', 'guess', 'technique', 'evalStats', 'woodpecker', 'journal', 'openingMemory', 'thinking', 'resume', 'profileLog', 'typicalDone', 'bookPos', 'puzzleCounter', 'mistakes', 'history', 'stats', 'game', 'settings'];
    const shapes: unknown[] = [null, 5, 'x', [], [1, null, 'a'], {}, { lessons: 5, set: 'x', a: null, b: [null] }, [{ id: null }, null]];
    for (const k of keys)
      for (const a of shapes)
        for (const b of shapes) {
          const remote = JSON.stringify(b);
          let out = '';
          expect(() => (out = sync.mergeValue(`sachmat.${k}`, JSON.stringify(a), remote))).not.toThrow();
          expect(() => JSON.parse(out)).not.toThrow();
        }
    expect(sync.mergeValue('sachmat.course', 'není json', '{"lessons":{}}')).toBe('{"lessons":{}}');
    expect(sync.mergeValue('sachmat.puzzleFilter', 'vse', 'mat1')).toBe('mat1');
  });
});

describe('zakládání hráčů a limit na adresu', () => {
  it('z jedné adresy jen omezený počet nových hráčů denně', async () => {
    const ctx = { ip: '203.0.113.7' };
    let last = 0;
    for (let i = 0; i < 21; i++) [last] = await api('player', undefined, { name: `Hráč ${i}` }, ctx);
    expect(last).toBe(429);
    // jiná adresa není dotčená, stejně tak změna jména existujícího hráče
    const [s, p] = await api('player', undefined, { name: 'Jiný' }, { ip: '203.0.113.8' });
    expect(s).toBe(201);
    const [s2] = await api('player', p.token, { name: 'Nové jméno' }, ctx);
    expect(s2).toBe(200);
  });
});
