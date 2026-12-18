// API pro online partie mezi přáteli.
// Hráč nemá účet: zařízení si při prvním použití vytvoří hráče a dostane tajný token,
// který posílá v hlavičce Authorization. V databázi je uložen jen jeho hash.
import type { Config, Context } from '@netlify/functions';
import { getDatabase } from '@netlify/database';
import { Chess } from 'chess.js';

const db = getDatabase();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LONG_POLL_MS = 20_000;

interface Player {
  id: string;
  name: string;
}

interface GameRow {
  id: string;
  creator_id: string;
  white_id: string | null;
  black_id: string | null;
  start_fen: string;
  moves: string;
  fen: string;
  status: 'waiting' | 'active' | 'finished';
  result: string | null;
  reason: string | null;
  draw_offer: 'w' | 'b' | null;
  rematch_id: string | null;
  version: number;
  updated_at: string | Date;
  white_name?: string | null;
  black_name?: string | null;
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function randomCode(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256(s: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanName(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 24);
  if (!s) throw new HttpError(400, 'Zadej přezdívku.');
  return s;
}

async function auth(req: Request): Promise<Player> {
  const h = req.headers.get('authorization') ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!/^[0-9a-f]{64}$/.test(token)) throw new HttpError(401, 'Chybí přihlášení hráče.');
  const rows = await db.sql<Player>`
    UPDATE players SET last_seen = NOW() WHERE token_hash = ${await sha256(token)} RETURNING id, name`;
  if (!rows.length) throw new HttpError(401, 'Neznámý hráč.');
  return rows[0];
}

async function loadGame(id: string): Promise<GameRow> {
  const rows = await db.sql<GameRow>`
    SELECT g.*, w.name AS white_name, b.name AS black_name
    FROM games g
    LEFT JOIN players w ON w.id = g.white_id
    LEFT JOIN players b ON b.id = g.black_id
    WHERE g.id = ${id.toUpperCase()}`;
  if (!rows.length) throw new HttpError(404, 'Partie s tímto kódem neexistuje.');
  return rows[0];
}

function view(g: GameRow, me: Player) {
  const myColor = g.white_id === me.id ? 'w' : g.black_id === me.id ? 'b' : null;
  return {
    id: g.id,
    startFen: g.start_fen,
    moves: g.moves ? g.moves.split(' ') : [],
    fen: g.fen,
    status: g.status,
    result: g.result,
    reason: g.reason,
    drawOffer: g.draw_offer,
    rematchId: g.rematch_id,
    version: g.version,
    white: g.white_id ? { id: g.white_id, name: g.white_name ?? '?' } : null,
    black: g.black_id ? { id: g.black_id, name: g.black_name ?? '?' } : null,
    myColor,
    isCreator: g.creator_id === me.id,
    updatedAt: new Date(g.updated_at).toISOString(),
  };
}

function replay(g: GameRow): Chess {
  const c = new Chess(g.start_fen);
  for (const u of g.moves ? g.moves.split(' ') : []) {
    c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
  }
  return c;
}

/** Zapíše změnu jen tehdy, když mezitím nikdo jiný partii nezměnil (optimistický zámek). */
async function saveIfVersion(g: GameRow, patch: Partial<GameRow>): Promise<void> {
  const next = { ...g, ...patch };
  const rows = await db.sql`
    UPDATE games SET
      white_id = ${next.white_id}, black_id = ${next.black_id},
      moves = ${next.moves}, fen = ${next.fen}, status = ${next.status},
      result = ${next.result}, reason = ${next.reason}, draw_offer = ${next.draw_offer},
      rematch_id = ${next.rematch_id},
      version = version + 1, updated_at = NOW()
    WHERE id = ${g.id} AND version = ${g.version}
    RETURNING id`;
  if (!rows.length) throw new HttpError(409, 'Partie se mezitím změnila, načítám znovu.');
}

async function newGameId(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const id = randomCode(6);
    const rows = await db.sql`SELECT 1 FROM games WHERE id = ${id}`;
    if (!rows.length) return id;
  }
  throw new HttpError(500, 'Nepodařilo se vytvořit kód partie.');
}

function endState(c: Chess): { status: 'active' | 'finished'; result: string | null; reason: string | null } {
  if (c.isCheckmate()) return { status: 'finished', result: c.turn() === 'w' ? '0-1' : '1-0', reason: 'mate' };
  if (c.isStalemate()) return { status: 'finished', result: '1/2-1/2', reason: 'stalemate' };
  if (c.isInsufficientMaterial()) return { status: 'finished', result: '1/2-1/2', reason: 'insufficient' };
  if (c.isThreefoldRepetition()) return { status: 'finished', result: '1/2-1/2', reason: 'repetition' };
  if (c.isDraw()) return { status: 'finished', result: '1/2-1/2', reason: 'fifty' };
  return { status: 'active', result: null, reason: null };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function handle(req: Request, parts: string[]): Promise<Response> {
  const method = req.method;
  const body = method === 'POST' ? await req.json().catch(() => ({})) : {};

  // POST /api/player – nový hráč (nebo změna jména)
  if (parts[0] === 'player' && method === 'POST') {
    const name = cleanName(body.name);
    if (req.headers.get('authorization')) {
      const me = await auth(req);
      await db.sql`UPDATE players SET name = ${name} WHERE id = ${me.id}`;
      return Response.json({ id: me.id, name });
    }
    const token = randomToken();
    const [p] = await db.sql<Player>`
      INSERT INTO players (token_hash, name) VALUES (${await sha256(token)}, ${name}) RETURNING id, name`;
    return Response.json({ id: p.id, name: p.name, token }, { status: 201 });
  }

  const me = await auth(req);

  // GET /api/games – moje partie
  if (parts[0] === 'games' && parts.length === 1 && method === 'GET') {
    const rows = await db.sql<GameRow>`
      SELECT g.*, w.name AS white_name, b.name AS black_name
      FROM games g
      LEFT JOIN players w ON w.id = g.white_id
      LEFT JOIN players b ON b.id = g.black_id
      WHERE (g.white_id = ${me.id} OR g.black_id = ${me.id} OR g.creator_id = ${me.id})
        AND (g.status <> 'finished' OR g.updated_at > NOW() - INTERVAL '14 days')
      ORDER BY g.updated_at DESC
      LIMIT 50`;
    return Response.json({ games: rows.map((g) => view(g, me)) });
  }

  // POST /api/games – založit partii {color: 'w'|'b'|'random'}
  if (parts[0] === 'games' && parts.length === 1 && method === 'POST') {
    const color = body.color === 'b' ? 'b' : body.color === 'w' ? 'w' : Math.random() < 0.5 ? 'w' : 'b';
    const id = await newGameId();
    await db.sql`
      INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen)
      VALUES (${id}, ${me.id}, ${color === 'w' ? me.id : null}, ${color === 'b' ? me.id : null}, ${START}, ${START})`;
    return Response.json(view(await loadGame(id), me), { status: 201 });
  }

  if (parts[0] !== 'games' || !parts[1]) throw new HttpError(404, 'Neznámá adresa.');
  const id = parts[1].toUpperCase();
  const action = parts[2];

  // GET /api/games/:id?since=N – stav partie (long-poll: čeká na změnu až 20 s)
  if (!action && method === 'GET') {
    const since = Number(new URL(req.url).searchParams.get('since') ?? '-1');
    const deadline = Date.now() + LONG_POLL_MS;
    let g = await loadGame(id);
    while (g.version <= since && Date.now() < deadline && !req.signal.aborted) {
      await sleep(1200);
      const rows = await db.sql<{ version: number }>`SELECT version FROM games WHERE id = ${id}`;
      if (rows.length && rows[0].version > since) g = await loadGame(id);
    }
    return Response.json(view(g, me));
  }

  if (method !== 'POST') throw new HttpError(405, 'Nepovolená metoda.');
  const g = await loadGame(id);
  const myColor = g.white_id === me.id ? 'w' : g.black_id === me.id ? 'b' : null;

  switch (action) {
    case 'join': {
      if (myColor) return Response.json(view(g, me));
      if (g.status !== 'waiting') throw new HttpError(409, 'Partie už má oba hráče.');
      await saveIfVersion(g, {
        white_id: g.white_id ?? me.id,
        black_id: g.black_id ?? me.id,
        status: 'active',
      });
      break;
    }
    case 'move': {
      if (!myColor) throw new HttpError(403, 'V této partii nehraješ.');
      if (g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      if (Number(body.version) !== g.version) throw new HttpError(409, 'Partie se mezitím změnila.');
      const c = replay(g);
      if (c.turn() !== myColor) throw new HttpError(409, 'Nejsi na tahu.');
      const uci = String(body.uci ?? '');
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new HttpError(400, 'Neplatný tah.');
      try {
        c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
      } catch {
        throw new HttpError(400, 'Nepovolený tah.');
      }
      const end = endState(c);
      await saveIfVersion(g, {
        moves: g.moves ? `${g.moves} ${uci}` : uci,
        fen: c.fen(),
        ...end,
        // tahem se nabídka remízy soupeře ruší
        draw_offer: null,
      });
      break;
    }
    case 'resign': {
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Nelze se vzdát.');
      await saveIfVersion(g, { status: 'finished', result: myColor === 'w' ? '0-1' : '1-0', reason: 'resign' });
      break;
    }
    case 'draw': {
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      const what = body.action;
      if (what === 'offer') await saveIfVersion(g, { draw_offer: myColor });
      else if (what === 'accept') {
        if (!g.draw_offer || g.draw_offer === myColor) throw new HttpError(409, 'Žádná nabídka remízy.');
        await saveIfVersion(g, { status: 'finished', result: '1/2-1/2', reason: 'agreement', draw_offer: null });
      } else if (what === 'decline') await saveIfVersion(g, { draw_offer: null });
      else throw new HttpError(400, 'Neznámá akce.');
      break;
    }
    case 'cancel': {
      if (g.creator_id !== me.id || g.status !== 'waiting') throw new HttpError(409, 'Partii už nelze zrušit.');
      await db.sql`DELETE FROM games WHERE id = ${g.id} AND status = 'waiting'`;
      return Response.json({ deleted: true });
    }
    case 'rematch': {
      if (!myColor || g.status !== 'finished') throw new HttpError(409, 'Odvetu lze nabídnout až po partii.');
      if (g.rematch_id) return Response.json(view(await loadGame(g.rematch_id), me));
      const newId = await newGameId();
      // barvy se prohodí
      await db.sql`
        INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen, status)
        VALUES (${newId}, ${me.id}, ${g.black_id}, ${g.white_id}, ${START}, ${START}, 'active')`;
      try {
        await saveIfVersion(g, { rematch_id: newId });
      } catch (e) {
        await db.sql`DELETE FROM games WHERE id = ${newId}`;
        throw e;
      }
      return Response.json(view(await loadGame(newId), me), { status: 201 });
    }
    default:
      throw new HttpError(404, 'Neznámá akce.');
  }
  return Response.json(view(await loadGame(id), me));
}

export default async (req: Request, context: Context) => {
  const parts = (context.params['0'] ?? new URL(req.url).pathname.replace(/^\/api\/?/, ''))
    .split('/')
    .filter(Boolean);
  try {
    return await handle(req, parts);
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'Chyba serveru, zkus to za chvíli.' }, { status: 500 });
  }
};

export const config: Config = {
  path: '/api/*',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 300 },
};
