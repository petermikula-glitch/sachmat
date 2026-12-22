// Férové online partie: zrušení před začátkem, limit na první tah, jedno pravidlo „partie se počítá“,
// denní limit hodnocených partií a odveta jako nabídka. Skutečná funkce api.mts nad databází v paměti.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { installNetlifyEnv } from './support/netlify-env';
import { pg } from './support/netlify-database';

vi.mock('@netlify/database', () => import('./support/netlify-database'));
vi.mock('web-push', () => import('./support/web-push'));

installNetlifyEnv();

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type P = { id: string; name: string; token: string };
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

let seq = 0;
async function player(name: string): Promise<P> {
  const [s, p] = await call('player', undefined, { name: `${name}${++seq}` });
  expect(s).toBe(201);
  return p as P;
}

/** Založí partii (a je bílý), b se připojí. */
async function newGame(a: P, b: P, opts: Json = {}): Promise<string> {
  const [s, g] = await call('games', a.token, { color: 'w', ...opts });
  expect(s).toBe(201);
  expect((await call(`games/${g.id}/join`, b.token, {}))[0]).toBe(200);
  return g.id;
}

async function playMoves(id: string, white: P, black: P, moves: string[]) {
  let g: Json = (await call(`games/${id}`, white.token))[1];
  const from = g.moves.length;
  for (const [i, u] of moves.entries()) {
    const t = (from + i) % 2 === 0 ? white : black;
    const [s, res] = await call(`games/${id}/move`, t.token, { uci: u, version: g.version, ply: from + i });
    expect(s, JSON.stringify(res)).toBe(200);
    g = res;
  }
  return g;
}

const rating = async (p: P) => {
  const { rating, ratedGames } = (await call('friends', p.token))[1].me;
  return { rating, ratedGames } as { rating: number; ratedGames: number };
};
const friendRow = async (p: P, other: P) => ((await call('friends', p.token))[1].friends as Json[]).find((f) => f.id === other.id);
const row = async (id: string) => (await pg.query<Json>('SELECT * FROM games WHERE id = $1', [id])).rows[0];

const FOOLS = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
/** 20 půltahů bez braní – od téhle délky se partie počítá, ať skončí jakkoli */
const TWENTY = [
  'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3', 'd7d6',
  'e1g1', 'e8g8', 'b1d2', 'a7a6', 'a2a4', 'c8e6', 'h2h3', 'h7h6', 'f1e1', 'f8e8',
];

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as typeof handler;
});

describe('která partie se počítá', () => {
  it('pravidlo: 20 půltahů, nebo mat / pat / čas poté, co oba táhli', async () => {
    const { gameCounts } = await import('../netlify/functions/api.mts');
    const g = (plies: number, reason: string, result: string | null = '1-0') => ({
      white_id: 'a',
      black_id: 'b',
      moves: Array.from({ length: plies }, () => 'a2a3').join(' '),
      result,
      reason,
    });
    expect(gameCounts(g(0, 'resign'))).toBe(false);
    expect(gameCounts(g(2, 'resign'))).toBe(false);
    expect(gameCounts(g(19, 'resign'))).toBe(false);
    expect(gameCounts(g(19, 'agreement', '1/2-1/2'))).toBe(false);
    expect(gameCounts(g(8, 'repetition', '1/2-1/2'))).toBe(false);
    expect(gameCounts(g(20, 'resign'))).toBe(true);
    expect(gameCounts(g(20, 'agreement', '1/2-1/2'))).toBe(true);
    expect(gameCounts(g(4, 'mate'))).toBe(true);
    expect(gameCounts(g(12, 'stalemate', '1/2-1/2'))).toBe(true);
    expect(gameCounts(g(2, 'flag'))).toBe(true);
    expect(gameCounts(g(3, 'timeout'))).toBe(true);
    // před prvním tahem obou se nepočítá nic, ani prohra na čas
    expect(gameCounts(g(1, 'timeout'))).toBe(false);
    expect(gameCounts(g(0, 'flag'))).toBe(false);
    // zrušená partie nemá výsledek; partie sám se sebou se nepočítá
    expect(gameCounts(g(30, 'aborted', null))).toBe(false);
    expect(gameCounts({ ...g(30, 'mate'), black_id: 'a' })).toBe(false);
  });

  it('krátká partie ukončená vzdáním: rating ani vzájemné skóre se nemění', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const id = await newGame(a, b);
    await playMoves(id, a, b, ['e2e4', 'e7e5']);
    const [s, g] = await call(`games/${id}/resign`, b.token, {});
    expect(s).toBe(200);
    expect(g).toMatchObject({ status: 'finished', result: '1-0', reason: 'resign', counted: false, rated: false });
    expect(g.h2h).toEqual({ me: 0, opp: 0, games: 0 });
    expect(await rating(a)).toEqual({ rating: 1200, ratedGames: 0 });
    expect(await rating(b)).toEqual({ rating: 1200, ratedGames: 0 });
    // soupeř zůstává mezi přáteli, jen bez skóre
    expect(await friendRow(a, b)).toMatchObject({ games: 0, myScore: 0, oppScore: 0 });
    // vzdání před prvním tahem se dřív počítalo do vzájemného skóre – už ne
    const id2 = await newGame(a, b);
    await call(`games/${id2}/resign`, a.token, {});
    expect((await call(`games/${id2}`, b.token))[1].h2h).toEqual({ me: 0, opp: 0, games: 0 });
  });

  it('partie na 20 půltahů se počítá, i když skončí vzdáním; krátká partie matem taky', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const id = await newGame(a, b);
    const mid = await playMoves(id, a, b, TWENTY);
    expect(mid.status).toBe('active');
    const [, g] = await call(`games/${id}/resign`, b.token, {});
    expect(g).toMatchObject({ result: '1-0', counted: true, rated: true, ratedToday: 1, ratedCap: 5 });
    expect(g.h2h).toEqual({ me: 0, opp: 1, games: 1 });
    expect(await rating(a)).toEqual({ rating: 1220, ratedGames: 1 });
    expect(await rating(b)).toEqual({ rating: 1180, ratedGames: 1 });
    expect(await friendRow(a, b)).toMatchObject({ games: 1, myScore: 1, oppScore: 0 });

    const id2 = await newGame(a, b);
    const mate = await playMoves(id2, a, b, FOOLS);
    expect(mate).toMatchObject({ result: '0-1', reason: 'mate', counted: true, rated: true });
    expect(await friendRow(a, b)).toMatchObject({ games: 2, myScore: 1, oppScore: 1 });
    expect((await rating(a)).ratedGames).toBe(2);
  });

  it('remíza dohodou po dvou tazích se nepočítá, po dvaceti ano', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const short = await newGame(a, b);
    await playMoves(short, a, b, ['e2e4', 'e7e5']);
    await call(`games/${short}/draw`, a.token, { action: 'offer' });
    expect((await call(`games/${short}/draw`, b.token, { action: 'accept' }))[1]).toMatchObject({ result: '1/2-1/2', counted: false });
    const long = await newGame(a, b);
    await playMoves(long, a, b, TWENTY);
    await call(`games/${long}/draw`, a.token, { action: 'offer' });
    const [, g] = await call(`games/${long}/draw`, b.token, { action: 'accept' });
    expect(g).toMatchObject({ result: '1/2-1/2', counted: true, rated: true });
    expect(g.h2h).toEqual({ me: 0.5, opp: 0.5, games: 1 });
  });

  it('denní limit: šestá partie stejné dvojice se hraje, ale rating nemění (do skóre se počítá)', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    for (let i = 0; i < 5; i++) {
      const g = await playMoves(await newGame(a, b), a, b, FOOLS);
      expect(g).toMatchObject({ rated: true, ratedToday: i + 1 });
    }
    const before = [await rating(a), await rating(b)];
    expect(before.map((r) => r.ratedGames)).toEqual([5, 5]);
    // rozehraná šestá partie už ví, že hodnocená nebude
    const sixth = await newGame(a, b);
    expect((await call(`games/${sixth}`, a.token))[1]).toMatchObject({ ratedToday: 5, ratedCap: 5 });
    const g = await playMoves(sixth, a, b, FOOLS);
    expect(g).toMatchObject({ status: 'finished', counted: true, rated: false, ratedToday: 5 });
    expect(g.h2h).toEqual({ me: 6, opp: 0, games: 6 });
    expect([await rating(a), await rating(b)]).toEqual(before);
    // limit je na dvojici: s jiným soupeřem se hodnotí dál
    const c = await player('Cyril');
    expect(await playMoves(await newGame(a, c), a, c, FOOLS)).toMatchObject({ rated: true, ratedToday: 1 });
    expect((await rating(a)).ratedGames).toBe(6);
    // a na den (UTC): včerejší partie se do dnešního limitu nepočítají
    await pg.query(`UPDATE games SET finished_at = finished_at - INTERVAL '1 day' WHERE white_id = $1 AND black_id = $2`, [a.id, b.id]);
    expect(await playMoves(await newGame(a, b), a, b, FOOLS)).toMatchObject({ rated: true, ratedToday: 1 });
  });

  it('partie dohrané před zavedením pravidla (bez příznaku) platí jako dřív: od dvou půltahů', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const old2 = await newGame(a, b);
    await playMoves(old2, a, b, ['e2e4', 'e7e5']);
    await call(`games/${old2}/resign`, b.token, {});
    const old0 = await newGame(a, b);
    await call(`games/${old0}/resign`, b.token, {});
    // tak vypadají řádky z doby před migrací (a ty, které během nasazení dohraje ještě starý kód)
    await pg.query(`UPDATE games SET counted = NULL, rated = NULL, finished_at = NULL WHERE id IN ($1, $2)`, [old2, old0]);
    const [, g] = await call(`games/${old2}`, a.token);
    expect(g).toMatchObject({ counted: null, rated: null });
    expect(g.h2h).toEqual({ me: 1, opp: 0, games: 1 });
    expect(await friendRow(b, a)).toMatchObject({ games: 1, myScore: 0, oppScore: 1 });
    // dnešní stará partie se započítá i do denního limitu (tehdy rating změnila)
    expect(g.ratedToday).toBe(1);
  });
});

describe('zrušení partie před začátkem', () => {
  it('kterýkoli hráč zruší partii, dokud oba neodehráli první tah: bez výsledku, ratingu i skóre', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const c = await player('Cyril');
    // před prvním tahem – ruší černý (ten, kdo na tahu není)
    const id = await newGame(a, b, { clock: '5+3' });
    const [, live] = await call(`games/${id}`, b.token);
    expect(live).toMatchObject({ status: 'active', canAbort: true });
    expect((await call(`games/${id}`, c.token))[1].canAbort).toBe(false);
    expect((await call(`games/${id}/abort`, c.token, {}))[0]).toBe(409);
    const [s, g] = await call(`games/${id}/abort`, b.token, {});
    expect(s).toBe(200);
    expect(g).toMatchObject({ status: 'finished', result: null, reason: 'aborted', abortedBy: 'b', counted: false, rated: false, canAbort: false });
    expect(g.h2h).toEqual({ me: 0, opp: 0, games: 0 });
    expect(await rating(a)).toEqual({ rating: 1200, ratedGames: 0 });
    expect((await call(`games/${id}/abort`, a.token, {}))[0]).toBe(409);
    expect((await call(`games/${id}/move`, a.token, { uci: 'e2e4', version: g.version, ply: 0 }))[0]).toBe(409);

    // po prvním tahu bílého ještě jde (ruší bílý), po tahu černého už ne
    const id2 = await newGame(a, b);
    await playMoves(id2, a, b, ['e2e4']);
    expect((await call(`games/${id2}/abort`, a.token, {}))[1]).toMatchObject({ status: 'finished', result: null, abortedBy: 'w' });
    const id3 = await newGame(a, b);
    await playMoves(id3, a, b, ['e2e4', 'e7e5']);
    expect((await call(`games/${id3}`, a.token))[1].canAbort).toBe(false);
    expect(await call(`games/${id3}/abort`, a.token, {})).toEqual([409, { error: 'Partie už začala – teď ji můžeš jen vzdát.' }]);
    // zrušená partie nikoho „nevyřadí“ z přátel a nepočítá se
    expect(await friendRow(a, b)).toMatchObject({ games: 0, myScore: 0 });
  });

  it('partie na hodiny: kdo nezačne do 10 minut, tomu se volná partie zruší (při pohledu, při nároku i pozdním tahem)', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const late = (id: string) => pg.query(`UPDATE games SET turn_started_at = NOW() - INTERVAL '11 minutes' WHERE id = $1`, [id]);

    // včas: nárok neprojde, partie běží a limit je vidět
    const id = await newGame(a, b, { clock: '5+3' });
    const [, fresh] = await call(`games/${id}`, b.token);
    const left = new Date(fresh.firstMoveDeadline).getTime() - new Date(fresh.serverTime).getTime();
    expect(left).toBeGreaterThan(9 * 60_000);
    expect(left).toBeLessThanOrEqual(10 * 60_000);
    expect(await call(`games/${id}/claim`, b.token, {})).toEqual([409, { error: 'Soupeři ještě čas nedošel.' }]);
    // po limitu: nárok soupeře partii zruší – bez výsledku
    await late(id);
    const [s, g] = await call(`games/${id}/claim`, b.token, {});
    expect(s).toBe(200);
    expect(g).toMatchObject({ status: 'finished', result: null, reason: 'nostart', abortedBy: 'w', counted: false });

    // stačí, že se na partii kdokoli podívá (dotazování otevřené stránky)
    const id2 = await newGame(a, b, { clock: '5+3' });
    await late(id2);
    expect((await call(`games/${id2}`, a.token))[1]).toMatchObject({ status: 'finished', result: null, reason: 'nostart', abortedBy: 'w' });

    // limit platí i pro první tah černého (běží od tahu bílého); pozdní tah už neprojde
    const id3 = await newGame(a, b, { clock: '5+3' });
    const g3 = await playMoves(id3, a, b, ['e2e4']);
    expect(g3.firstMoveDeadline).toBeTruthy();
    await late(id3);
    const [, lateMove] = await call(`games/${id3}/move`, b.token, { uci: 'e7e5', version: g3.version, ply: 1 });
    expect(lateMove).toMatchObject({ status: 'finished', result: null, reason: 'nostart', abortedBy: 'b', moves: ['e2e4'] });

    // po prvním tahu obou už limit na první tah neplatí – běží hodiny
    const id4 = await newGame(a, b, { clock: '5+3' });
    const g4 = await playMoves(id4, a, b, ['e2e4', 'e7e5']);
    expect(g4).toMatchObject({ firstMoveDeadline: null, canAbort: false });
    expect(g4.clock.running).toBe('w');
    expect(await rating(a)).toEqual({ rating: 1200, ratedGames: 0 });
  });

  it('partie na hodiny založená před změnou (bez limitu) běží dál jako dřív, jen jde zrušit', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const id = await newGame(a, b, { clock: '5+3' });
    await pg.query(`UPDATE games SET first_move_ms = NULL, turn_started_at = NOW() - INTERVAL '3 days' WHERE id = $1`, [id]);
    const [, g] = await call(`games/${id}`, a.token);
    expect(g).toMatchObject({ status: 'active', firstMoveDeadline: null, canAbort: true });
    expect((await call(`games/${id}/claim`, b.token, {}))[0]).toBe(409);
    expect((await call(`games/${id}/abort`, b.token, {}))[1]).toMatchObject({ status: 'finished', result: null, reason: 'aborted' });
  });

  it('partie s limitem na tah: vypršelý limit před prvním tahem partii jen zruší, později je to výhra', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const late = (id: string) => pg.query(`UPDATE games SET turn_started_at = NOW() - INTERVAL '25 hours' WHERE id = $1`, [id]);
    const id = await newGame(a, b, { moveLimitHours: 24 });
    expect((await call(`games/${id}/claim`, b.token, {}))[0]).toBe(409);
    await late(id);
    expect((await call(`games/${id}/claim`, b.token, {}))[1]).toMatchObject({ status: 'finished', result: null, reason: 'nostart', abortedBy: 'w' });

    const id2 = await newGame(a, b, { moveLimitHours: 24 });
    await playMoves(id2, a, b, ['e2e4', 'e7e5']);
    await late(id2);
    const [, won] = await call(`games/${id2}/claim`, b.token, {});
    expect(won).toMatchObject({ status: 'finished', result: '0-1', reason: 'timeout', counted: true, rated: true });
    expect(won.h2h).toEqual({ me: 1, opp: 0, games: 1 });
  });
});

describe('odveta jako nabídka', () => {
  async function finished(a: P, b: P, opts: Json = {}) {
    const id = await newGame(a, b, opts);
    await playMoves(id, a, b, FOOLS);
    return id;
  }

  it('nabídka nic nespustí; přijetím vznikne partie s prohozenými barvami', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const first = await finished(a, b, { moveLimitHours: 24 });
    const [s, offer] = await call(`games/${first}/rematch`, a.token, {});
    expect(s).toBe(201);
    // Anna byla bílá → v odvetě je černá; partie čeká na Báru
    expect(offer).toMatchObject({ status: 'waiting', myColor: 'b', white: null, invited: { id: b.id, me: false }, moveLimitHours: 24, deadline: null });
    expect((await row(offer.id)).turn_started_at).toBeNull();
    // u dohrané partie to vidí oba
    expect((await call(`games/${first}`, a.token))[1]).toMatchObject({ rematchId: offer.id, rematch: { id: offer.id, status: 'waiting', mine: true } });
    expect((await call(`games/${first}`, b.token))[1].rematch).toEqual({ id: offer.id, status: 'waiting', mine: false });
    // druhé klepnutí (i soupeřovo) nezaloží další partii
    expect((await call(`games/${first}/rematch`, a.token, {}))[1].id).toBe(offer.id);
    expect((await call(`games/${first}/rematch`, b.token, {}))[1].id).toBe(offer.id);
    // dokud Bára nepřijme, nedá se v ní táhnout ani si nárokovat výhru – i kdyby čekala týden
    await pg.query(`UPDATE games SET created_at = NOW() - INTERVAL '6 days', updated_at = NOW() - INTERVAL '6 days' WHERE id = $1`, [offer.id]);
    expect((await call(`games/${offer.id}/claim`, a.token, {}))[0]).toBe(409);
    expect((await call(`games/${offer.id}/move`, a.token, { uci: 'e2e4', version: offer.version, ply: 0 }))[0]).toBe(409);
    expect((await call('games', b.token))[1].games.find((x: Json) => x.id === offer.id)).toMatchObject({ status: 'waiting', invited: { me: true } });
    // cizí hráč nabídku přijmout nemůže
    const c = await player('Cyril');
    expect((await call(`games/${offer.id}/join`, c.token, {}))[0]).toBe(403);

    const before = (await row(first)).version;
    const [sj, joined] = await call(`games/${offer.id}/join`, b.token, {});
    expect(sj).toBe(200);
    expect(joined).toMatchObject({ status: 'active', myColor: 'w', white: { id: b.id }, black: { id: a.id } });
    expect(new Date(joined.deadline).getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000);
    // dohraná partie se „pohnula“, takže čekající Anna hned uvidí, že odveta běží
    expect((await row(first)).version).toBeGreaterThan(before);
    expect((await call(`games/${first}`, a.token))[1].rematch).toEqual({ id: offer.id, status: 'active', mine: true });
  });

  it('odmítnutí nabídku smaže a dohraná partie na ni přestane odkazovat', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const first = await finished(a, b, { clock: '5+3' });
    const [, offer] = await call(`games/${first}/rematch`, b.token, {});
    expect(offer).toMatchObject({ status: 'waiting', myColor: 'w', clock: { running: null }, firstMoveDeadline: null });
    expect(await call(`games/${offer.id}/cancel`, a.token, {})).toEqual([200, { deleted: true }]);
    expect((await call(`games/${offer.id}`, b.token))[0]).toBe(404);
    expect((await call(`games/${first}`, b.token))[1]).toMatchObject({ rematchId: null, rematch: null });
    // nikomu se nic nezapočítalo a žádná partie neběží
    const active = await pg.query(`SELECT 1 FROM games WHERE status = 'active' AND (white_id = $1 OR black_id = $1)`, [a.id]);
    expect(active.rows).toHaveLength(0);
    // nabídnout jde znovu; nabídku může stáhnout i ten, kdo ji poslal
    const [, again] = await call(`games/${first}/rematch`, a.token, {});
    expect(again.status).toBe('waiting');
    expect((await call(`games/${again.id}/cancel`, a.token, {}))[0]).toBe(200);
    expect((await call(`games/${first}`, a.token))[1].rematch).toBeNull();
  });

  it('nabídka, která mezitím zmizela (úklid po týdnu), nepřekáží', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const first = await finished(a, b);
    const [, offer] = await call(`games/${first}/rematch`, a.token, {});
    await pg.query('DELETE FROM games WHERE id = $1', [offer.id]);
    expect((await call(`games/${first}`, b.token))[1]).toMatchObject({ rematchId: null, rematch: null });
    const [s, again] = await call(`games/${first}/rematch`, b.token, {});
    expect(s).toBe(201);
    expect(again.id).not.toBe(offer.id);
  });
});

describe('zápas a turnaj', () => {
  async function match(a: P, b: P, opts: Json) {
    // přátelé = už spolu hráli
    await playMoves(await newGame(a, b), a, b, FOOLS);
    const [, e] = await call('events', a.token, { kind: 'match', gamesCount: 2, opponent: b.id, ...opts });
    const [, j] = await call(`events/${e.id}/join`, b.token, {});
    expect(j.games).toHaveLength(1);
    const g = j.games[0];
    const white = g.white.id === a.id ? a : b;
    return { e: j as Json, g: g as Json, white, black: white === a ? b : a };
  }

  it('zrušená partie zápasu se hraje znovu se stejnými barvami; každý ji smí zrušit jen jednou', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const { e, g, white, black } = await match(a, b, { clock: '5+3' });
    const [, mine] = await call(`games/${g.id}`, white.token);
    expect(mine).toMatchObject({ canAbort: true, event: { id: e.id, round: 1 } });
    const [s, aborted] = await call(`games/${g.id}/abort`, white.token, {});
    expect(s).toBe(200);
    expect(aborted).toMatchObject({ status: 'finished', result: null, reason: 'aborted', abortedBy: 'w' });
    // místo ní je v zápase nová 1. partie se stejnými barvami; zrušená v přehledu není
    const [, ev] = await call(`events/${e.id}`, b.token);
    expect(ev.status).toBe('active');
    expect(ev.games).toHaveLength(1);
    const again = ev.games[0];
    expect(again).toMatchObject({ round: 1, status: 'active', white: { id: white.id }, black: { id: black.id } });
    expect(again.id).not.toBe(g.id);
    expect(aborted.rematch).toMatchObject({ id: again.id, status: 'active' });
    expect(ev.standings.map((r: Json) => r.played)).toEqual([0, 0]);
    // bílý už svoje zrušení vybral; černý ho ještě má
    expect((await call(`games/${again.id}`, white.token))[1].canAbort).toBe(false);
    expect((await call(`games/${again.id}/abort`, white.token, {}))[0]).toBe(409);
    expect((await call(`games/${again.id}`, black.token))[1].canAbort).toBe(true);
    const [, second] = await call(`games/${again.id}/abort`, black.token, {});
    const third = second.rematch.id;
    expect((await call(`games/${third}`, black.token))[1].canAbort).toBe(false);
    // vzdát jde vždy: bod do zápasu, ale ne do ratingu ani vzájemného skóre (partie nezačala)
    const before = await rating(white);
    const [, lost] = await call(`games/${third}/resign`, white.token, {});
    expect(lost).toMatchObject({ status: 'finished', counted: false, rated: false });
    expect(await rating(white)).toEqual(before);
    const [, after] = await call(`events/${e.id}`, a.token);
    expect(after.games.map((x: Json) => x.round)).toEqual([1, 2]);
    expect(after.standings.find((r: Json) => r.id === black.id).points).toBe(1);
    // druhá partie má prohozené barvy proti první
    expect(after.games[1]).toMatchObject({ status: 'active', white: { id: black.id }, black: { id: white.id } });
  });

  it('zrušená partie zápasu bez nové partie (nedoběhlý požadavek) se doplní při prvním pohledu – a jen jednou', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const { e, g, white, black } = await match(a, b, { moveLimitHours: 72 });
    // stav, jaký by zůstal po pádu funkce mezi zrušením a založením nové partie
    await pg.query(`UPDATE games SET status = 'finished', result = NULL, reason = 'aborted', aborted_by = 'w', version = version + 1 WHERE id = $1`, [g.id]);
    expect((await call(`events/${e.id}`, a.token))[1].games).toHaveLength(0);
    const [seen1, seen2] = await Promise.all([call(`games/${g.id}`, white.token), call(`games/${g.id}`, black.token)]);
    const [, ev] = await call(`events/${e.id}`, a.token);
    expect(ev.games).toHaveLength(1);
    expect(ev.games[0]).toMatchObject({ round: 1, status: 'active', white: { id: white.id }, black: { id: black.id } });
    expect((await call(`games/${g.id}`, white.token))[1].rematch).toMatchObject({ id: ev.games[0].id, status: 'active' });
    expect([seen1[0], seen2[0]]).toEqual([200, 200]);
    const all = await pg.query(`SELECT 1 FROM games WHERE event_id = $1`, [e.id]);
    expect(all.rows).toHaveLength(2);
  });

  it('zápas na hodiny: kdo nezačne do 10 minut, partii prohrává (jen když si soupeř výhru vezme)', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const { e, g, white, black } = await match(a, b, { clock: '5+3' });
    expect((await call(`games/${g.id}/claim`, black.token, {}))[0]).toBe(409);
    await pg.query(`UPDATE games SET turn_started_at = NOW() - INTERVAL '11 minutes' WHERE id = $1`, [g.id]);
    // pouhý pohled partii zápasu neukončí – soupeř může počkat a pozdní tah normálně projde
    const [, seen] = await call(`games/${g.id}`, white.token);
    expect(seen.status).toBe('active');
    expect(new Date(seen.firstMoveDeadline).getTime()).toBeLessThan(Date.now());
    const before = await rating(black);
    const [s, won] = await call(`games/${g.id}/claim`, black.token, {});
    expect(s).toBe(200);
    expect(won).toMatchObject({ status: 'finished', result: '0-1', reason: 'timeout', counted: false, rated: false });
    expect(await rating(black)).toEqual(before);
    const [, ev] = await call(`events/${e.id}`, a.token);
    expect(ev.standings.find((r: Json) => r.id === black.id).points).toBe(1);
    expect(ev.games).toHaveLength(2);

    // ve druhé partii přijde první tah pozdě, ale soupeř si výhru nevzal → hraje se dál
    const g2 = ev.games[1];
    await pg.query(`UPDATE games SET turn_started_at = NOW() - INTERVAL '11 minutes' WHERE id = $1`, [g2.id]);
    const [, v] = await call(`games/${g2.id}`, black.token);
    const [sm, moved] = await call(`games/${g2.id}/move`, black.token, { uci: 'e2e4', version: v.version, ply: 0 });
    expect(sm).toBe(200);
    expect(moved).toMatchObject({ status: 'active', moves: ['e2e4'] });
  });

  it('pořadatel turnaje má v „Moje partie“ jen partie, ve kterých hraje', async () => {
    const [a, b, c, d] = [await player('Anna'), await player('Bára'), await player('Cyril'), await player('Dana')];
    const [, e] = await call('events', a.token, { kind: 'tournament', name: 'Turnaj', moveLimitHours: 72 });
    for (const p of [b, c, d]) await call(`events/${e.id}/join`, p.token, {});
    const [, t] = await call(`events/${e.id}/start`, a.token, {});
    expect(t.games).toHaveLength(6);
    const [, list] = await call('games', a.token);
    expect(list.games).toHaveLength(3);
    expect(list.games.every((g: Json) => g.myColor)).toBe(true);
    // vlastní pozvánka, která ještě čeká na soupeře, v seznamu zůstává
    const [, waiting] = await call('games', a.token, { color: 'w' });
    expect((await call('games', a.token))[1].games.map((g: Json) => g.id)).toContain(waiting.id);
  });
});

describe('odveta: souběh přijetí a stažení', () => {
  it('nabídku, kterou soupeř právě přijal, už stáhnout nejde a odkaz z dohrané partie zůstává', async () => {
    const a = await player('Anna');
    const b = await player('Bára');
    const first = await newGame(a, b);
    await playMoves(first, a, b, FOOLS);
    const [, offer] = await call(`games/${first}/rematch`, a.token, {});
    expect((await call(`games/${offer.id}/join`, b.token, {}))[0]).toBe(200);
    expect(await call(`games/${offer.id}/cancel`, a.token, {})).toEqual([409, { error: 'Partii už nelze zrušit.' }]);
    expect((await call(`games/${first}`, a.token))[1].rematch).toEqual({ id: offer.id, status: 'active', mine: true });
  });
});
