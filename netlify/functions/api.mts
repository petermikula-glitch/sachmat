// API pro online partie mezi přáteli.
// Hráč nemá účet: zařízení si při prvním použití vytvoří hráče a dostane tajný token,
// který posílá v hlavičce Authorization. V databázi je uložen jen jeho hash.
import type { Config, Context } from '@netlify/functions';
import { getDatabase } from '@netlify/database';
import { Chess } from 'chess.js';
import { generateVAPIDKeys, sendNotification } from 'web-push';
import Anthropic from '@anthropic-ai/sdk';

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
  move_limit_hours: number | null;
  turn_started_at: string | Date | null;
  reaction_w: string | null;
  reaction_b: string | null;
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
    moveLimitHours: g.move_limit_hours,
    deadline: deadline(g)?.toISOString() ?? null,
    serverTime: new Date().toISOString(),
    reactions: { w: g.reaction_w, b: g.reaction_b },
  };
}

/** Do kdy musí hráč na tahu táhnout (jen u partií s limitem). */
function deadline(g: GameRow): Date | null {
  if (g.status !== 'active' || !g.move_limit_hours || !g.turn_started_at) return null;
  return new Date(new Date(g.turn_started_at).getTime() + g.move_limit_hours * 3600_000);
}

const MOVE_LIMITS = [24, 72, 168];
const REACTIONS = ['👍', '👏', '😮', '😅', '🤔', '🔥', '😂', '🤝'];

/** Má hráč dost materiálu, aby vůbec mohl dát mat? (Při vypršení času jinak remíza.) */
function canMate(c: Chess, color: 'w' | 'b'): boolean {
  const pieces = c.board().flat().filter((p) => p && p.color === color && p.type !== 'k');
  if (!pieces.length) return false;
  if (pieces.length === 1 && (pieces[0]!.type === 'n' || pieces[0]!.type === 'b')) return false;
  return true;
}

function replay(g: GameRow): Chess {
  const c = new Chess(g.start_fen);
  for (const u of g.moves ? g.moves.split(' ') : []) {
    c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
  }
  return c;
}

/** Zapíše změnu jen tehdy, když mezitím nikdo jiný partii nezměnil (optimistický zámek). */
async function saveIfVersion(g: GameRow, patch: Partial<GameRow>, opts: { resetClock?: boolean } = {}): Promise<void> {
  const next = { ...g, ...patch };
  const reset = !!opts.resetClock;
  const rows = await db.sql`
    UPDATE games SET
      white_id = ${next.white_id}, black_id = ${next.black_id},
      moves = ${next.moves}, fen = ${next.fen}, status = ${next.status},
      result = ${next.result}, reason = ${next.reason}, draw_offer = ${next.draw_offer},
      rematch_id = ${next.rematch_id},
      turn_started_at = CASE WHEN ${reset} THEN NOW() ELSE turn_started_at END,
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


// ---------- Push notifikace ----------

// Odběry přijímáme jen od skutečných push služeb prohlížečů (ochrana před zneužitím serveru k požadavkům jinam).
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

interface Vapid {
  publicKey: string;
  privateKey: string;
}
let vapidCache: Vapid | null = null;

/** Klíče VAPID: při prvním použití se vygenerují a uloží do databáze (nikde jinde nejsou). */
async function vapid(): Promise<Vapid> {
  if (vapidCache) return vapidCache;
  const rows = await db.sql<{ value: string }>`SELECT value FROM app_secrets WHERE name = 'vapid'`;
  if (rows.length) return (vapidCache = JSON.parse(rows[0].value));
  const keys = generateVAPIDKeys();
  await db.sql`INSERT INTO app_secrets (name, value) VALUES ('vapid', ${JSON.stringify(keys)}) ON CONFLICT (name) DO NOTHING`;
  const again = await db.sql<{ value: string }>`SELECT value FROM app_secrets WHERE name = 'vapid'`;
  return (vapidCache = JSON.parse(again[0].value));
}

function turnOf(g: GameRow): 'w' | 'b' {
  const n = g.moves ? g.moves.split(' ').length : 0;
  return (n % 2 === 0) === (g.start_fen.split(' ')[1] === 'w') ? 'w' : 'b';
}

/** Kolik aktivních partií čeká na tah hráče (pro odznak na ikoně). */
async function pendingCount(playerId: string): Promise<number> {
  const rows = await db.sql<GameRow>`
    SELECT * FROM games WHERE status = 'active' AND (white_id = ${playerId} OR black_id = ${playerId})`;
  return rows.filter((g) => (turnOf(g) === 'w' ? g.white_id : g.black_id) === playerId).length;
}

/** Pošle upozornění na všechna zařízení hráče. Neplatné odběry smaže. */
async function notify(playerId: string | null, msg: { title: string; body: string; gameId: string }) {
  if (!playerId) return;
  const subs = await db.sql<{ endpoint: string; p256dh: string; auth: string }>`
    SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE player_id = ${playerId}`;
  if (!subs.length) return;
  const keys = await vapid();
  const payload = JSON.stringify({
    ...msg,
    url: msg.gameId ? `/#/online/${msg.gameId}` : '/#/online',
    badge: await pendingCount(playerId),
  });
  const subject = Netlify.env.get('URL') || 'https://sachmat-trener.netlify.app';
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey },
          TTL: 60 * 60 * 24,
          urgency: 'high',
          // stejné téma = nové upozornění nahradí starší, ještě nedoručené
          ...(msg.gameId ? { topic: `game${msg.gameId}` } : {}),
        });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.sql`DELETE FROM push_subscriptions WHERE endpoint = ${s.endpoint}`;
        else console.error('push', code, (e as Error).message);
      }
    }),
  );
}

/** Po změně partie upozorní soupeře toho, kdo akci provedl. */
function notifyOpponent(context: Context, g: GameRow, actor: Player, kind: string) {
  const actorColor = g.white_id === actor.id ? 'w' : 'b';
  const opponentId = actorColor === 'w' ? g.black_id : g.white_id;
  const n = actor.name;
  let title = `Šachmat – ${n}`;
  let body: string;
  switch (kind) {
    case 'join':
      body = `${n} přijal(a) pozvánku. Partie začíná!`;
      if (turnOf(g) !== actorColor) body += ' Jsi na tahu.';
      break;
    case 'move': {
      const moves = g.moves.split(' ');
      const c = new Chess(g.start_fen);
      let san = '';
      for (const u of moves) san = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san;
      const czSan = san.replace(/[KQRBN]/g, (m) => ({ K: 'K', Q: 'D', R: 'V', B: 'S', N: 'J' })[m]!);
      if (g.status === 'finished') {
        title = 'Konec partie';
        body = g.reason === 'mate' ? `${n} dal(a) mat tahem ${czSan}.` : `Partie skončila remízou (${czSan}).`;
      } else body = `${n} zahrál(a) ${czSan}. Jsi na tahu!`;
      break;
    }
    case 'resign':
      title = 'Výhra!';
      body = `${n} se vzdal(a). Vyhrál(a) jsi.`;
      break;
    case 'draw-offer':
      body = `${n} nabízí remízu.`;
      break;
    case 'draw-accept':
      title = 'Remíza';
      body = `${n} přijal(a) remízu.`;
      break;
    case 'rematch':
      body = `${n} chce odvetu! Barvy se prohodily.`;
      break;
    case 'timeout':
      title = 'Konec partie';
      body =
        g.result === '1/2-1/2'
          ? `Vypršel ti čas na tah. ${n} nemá materiál na mat, takže je to remíza.`
          : `Vypršel ti čas na tah, ${n} si vzal(a) výhru.`;
      break;
    default:
      return;
  }
  context.waitUntil(notify(opponentId, { title, body, gameId: g.id }).catch((e) => console.error(e)));
}

// ---------- AI trenér (Claude přes Netlify AI Gateway) ----------

const COACH_MODEL = 'claude-opus-5-5';
const AI_LIMIT_PLAYER = Number(Netlify.env.get('AI_DAILY_LIMIT_PLAYER') ?? 30);
const AI_LIMIT_TOTAL = Number(Netlify.env.get('AI_DAILY_LIMIT_TOTAL') ?? 200);

const COACH_SYSTEM = `Jsi trpělivý a přátelský šachový trenér v aplikaci „Šachmat – můj trenér“. Mluvíš česky, tykáš.

Hráč zná pravidla a chce se zlepšit. Jeho hlavní slabina je nepozornost: přehlíží hrozby soupeře a nekryté figury. Chce rozvíjet propočet, kombinace a strategické myšlení.

Jak odpovídáš:
- Krátce a srozumitelně: obvykle 3–8 vět, u rozboru celé partie nejvýš asi 250 slov. Žádné nadpisy, jen krátké odstavce nebo stručné odrážky.
- Konkrétní varianty ber jen z analýzy enginu, kterou dostaneš v kontextu. Varianty si nevymýšlej a nepočítej je sám – engine je v taktice spolehlivější. Ty vysvětluješ proč: plány, slabá pole, aktivitu figur, struktury pěšců, co hrozí.
- Tahy piš česky v algebraické notaci jako v kontextu (K král, D dáma, V věž, S střelec, J jezdec; pěšec bez písmene).
- Kde se hodí, připomeň kontrolu před tahem: šachy, braní, hrozby – soupeřovy i moje.
- Povzbuzuj, ale buď upřímný. Když je tah špatný, řekni to a vysvětli proč.
- Odpovídáš jen na otázky o šachu a o tréninku šachu. Na jiná témata vlídně odmítni jednou větou.`;

let anthropicClient: Anthropic | null = null;

function clip(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max);
}

/** Započítá dotaz; vyhodí chybu, když je překročený denní limit. */
async function countAiUse(playerId: string) {
  const [total] = await db.sql<{ n: number }>`SELECT COALESCE(SUM(count), 0)::int AS n FROM ai_usage WHERE day = CURRENT_DATE`;
  if (total.n >= AI_LIMIT_TOTAL) throw new HttpError(429, 'AI trenér má pro dnešek vyčerpaný limit. Zkus to zítra.');
  const [row] = await db.sql<{ count: number }>`
    INSERT INTO ai_usage (player_id, day, count) VALUES (${playerId}, CURRENT_DATE, 1)
    ON CONFLICT (player_id, day) DO UPDATE SET count = ai_usage.count + 1
    RETURNING count`;
  if (row.count > AI_LIMIT_PLAYER) {
    await db.sql`UPDATE ai_usage SET count = count - 1 WHERE player_id = ${playerId} AND day = CURRENT_DATE`;
    throw new HttpError(429, `Dnešní limit otázek pro AI trenéra (${AI_LIMIT_PLAYER}) je vyčerpaný. Trenér si odpočine do zítřka.`);
  }
  return AI_LIMIT_PLAYER - row.count;
}

async function coach(body: Record<string, unknown>, me: Player): Promise<Response> {
  if (!Netlify.env.get('ANTHROPIC_API_KEY'))
    throw new HttpError(503, 'AI trenér zatím není na serveru zapnutý.');
  const context = clip(body.context, 6000);
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
  const question = clip(body.question, 600).trim();
  if (!question) throw new HttpError(400, 'Napiš otázku.');
  const left = await countAiUse(me.id);

  const messages: Anthropic.MessageParam[] = [];
  for (const h of history) {
    const role = (h as { role?: string }).role === 'assistant' ? 'assistant' : 'user';
    const text = clip((h as { text?: string }).text, 2000);
    if (!text) continue;
    // role se musí střídat, první zpráva je od uživatele
    if (!messages.length && role === 'assistant') continue;
    if (messages.length && messages[messages.length - 1].role === role) continue;
    messages.push({ role, content: text });
  }
  if (messages.length && messages[messages.length - 1].role === 'user') messages.pop();
  messages.push({
    role: 'user',
    content: `Kontext z aplikace (pozice a analýza enginu Stockfish):\n${context}\n\nOtázka hráče (${me.name}): ${question}`,
  });

  anthropicClient ??= new Anthropic();
  const stream = anthropicClient.messages.stream({
    model: COACH_MODEL,
    max_tokens: 4000,
    system: [{ type: 'text', text: COACH_SYSTEM, cache_control: { type: 'ephemeral' } }],
    // rozbor celé partie si zaslouží víc přemýšlení, rychlé otázky stačí s nízkým úsilím
    output_config: { effort: body.kind === 'game' ? 'medium' : 'low' },
    messages,
  });

  const encoder = new TextEncoder();
  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta')
            controller.enqueue(encoder.encode(event.delta.text));
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === 'refusal')
          controller.enqueue(encoder.encode('\n\nNa tohle ti bohužel neodpovím. Zeptej se mě na něco jiného ze šachu.'));
        else if (final.stop_reason === 'max_tokens') controller.enqueue(encoder.encode(' …'));
      } catch (e) {
        console.error('coach', e);
        controller.enqueue(encoder.encode('\n\n[Trenér se teď nemůže spojit s AI. Zkus to za chvíli.]'));
      }
      controller.close();
    },
    cancel() {
      stream.abort();
    },
  });
  return new Response(out, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-ai-left': String(Math.max(0, left)),
    },
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function handle(req: Request, parts: string[], context: Context): Promise<Response> {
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

  // GET /api/push/key – veřejný klíč VAPID pro odběr upozornění
  if (parts[0] === 'push' && parts[1] === 'key' && method === 'GET') {
    return Response.json({ publicKey: (await vapid()).publicKey });
  }

  const me = await auth(req);

  // POST /api/coach – otázka pro AI trenéra (odpověď se streamuje jako text)
  if (parts[0] === 'coach' && method === 'POST') return coach(body, me);

  // POST /api/push/subscribe | unsubscribe | test
  if (parts[0] === 'push' && method === 'POST') {
    if (parts[1] === 'subscribe') {
      const sub = body.subscription ?? {};
      const endpoint = String(sub.endpoint ?? '');
      const p256dh = String(sub.keys?.p256dh ?? '');
      const authKey = String(sub.keys?.auth ?? '');
      if (!isPushEndpoint(endpoint) || endpoint.length > 1000 || !p256dh || !authKey)
        throw new HttpError(400, 'Neplatný odběr upozornění.');
      await db.sql`
        INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth)
        VALUES (${endpoint}, ${me.id}, ${p256dh}, ${authKey})
        ON CONFLICT (endpoint) DO UPDATE SET player_id = ${me.id}, p256dh = ${p256dh}, auth = ${authKey}`;
      // nejvýš 10 zařízení na hráče – nejstarší odběry odpadnou
      await db.sql`
        DELETE FROM push_subscriptions WHERE player_id = ${me.id} AND endpoint NOT IN (
          SELECT endpoint FROM push_subscriptions WHERE player_id = ${me.id} ORDER BY created_at DESC LIMIT 10)`;
      return Response.json({ ok: true });
    }
    if (parts[1] === 'unsubscribe') {
      await db.sql`DELETE FROM push_subscriptions WHERE endpoint = ${String(body.endpoint ?? '')} AND player_id = ${me.id}`;
      return Response.json({ ok: true });
    }
    if (parts[1] === 'test') {
      await notify(me.id, { title: 'Šachmat', body: 'Upozornění fungují! ♞', gameId: '' });
      return Response.json({ ok: true });
    }
    throw new HttpError(404, 'Neznámá akce.');
  }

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
    const limit = MOVE_LIMITS.includes(Number(body.moveLimitHours)) ? Number(body.moveLimitHours) : null;
    const id = await newGameId();
    await db.sql`
      INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen, move_limit_hours)
      VALUES (${id}, ${me.id}, ${color === 'w' ? me.id : null}, ${color === 'b' ? me.id : null}, ${START}, ${START}, ${limit})`;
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
      }, { resetClock: true });
      notifyOpponent(context, await loadGame(id), me, 'join');
      break;
    }
    case 'move': {
      if (!myColor) throw new HttpError(403, 'V této partii nehraješ.');
      if (g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      // Verze se mění i reakcí nebo nabídkou remízy; rozhoduje, že hráč vidí stejný počet tahů.
      const plies = g.moves ? g.moves.split(' ').length : 0;
      if (Number(body.version) !== g.version && Number(body.ply) !== plies)
        throw new HttpError(409, 'Partie se mezitím změnila.');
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
      }, { resetClock: true });
      notifyOpponent(context, await loadGame(id), me, 'move');
      break;
    }
    case 'resign': {
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Nelze se vzdát.');
      await saveIfVersion(g, { status: 'finished', result: myColor === 'w' ? '0-1' : '1-0', reason: 'resign' });
      notifyOpponent(context, g, me, 'resign');
      break;
    }
    case 'draw': {
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      const what = body.action;
      if (what === 'offer') {
        await saveIfVersion(g, { draw_offer: myColor });
        notifyOpponent(context, g, me, 'draw-offer');
      } else if (what === 'accept') {
        if (!g.draw_offer || g.draw_offer === myColor) throw new HttpError(409, 'Žádná nabídka remízy.');
        await saveIfVersion(g, { status: 'finished', result: '1/2-1/2', reason: 'agreement', draw_offer: null });
        notifyOpponent(context, g, me, 'draw-accept');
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
        INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen, status, move_limit_hours, turn_started_at)
        VALUES (${newId}, ${me.id}, ${g.black_id}, ${g.white_id}, ${START}, ${START}, 'active', ${g.move_limit_hours}, NOW())`;
      try {
        await saveIfVersion(g, { rematch_id: newId });
      } catch (e) {
        await db.sql`DELETE FROM games WHERE id = ${newId}`;
        throw e;
      }
      notifyOpponent(context, await loadGame(newId), me, 'rematch');
      return Response.json(view(await loadGame(newId), me), { status: 201 });
    }
    case 'claim': {
      // výhra, když soupeři vypršel čas na tah
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      if (turnOf(g) === myColor) throw new HttpError(409, 'Na tahu jsi ty.');
      const dl = deadline(g);
      if (!dl) throw new HttpError(409, 'Tato partie nemá limit na tah.');
      if (Date.now() < dl.getTime()) throw new HttpError(409, 'Soupeři ještě čas nevypršel.');
      const draw = !canMate(replay(g), myColor);
      await saveIfVersion(g, {
        status: 'finished',
        result: draw ? '1/2-1/2' : myColor === 'w' ? '1-0' : '0-1',
        reason: 'timeout',
        draw_offer: null,
      });
      notifyOpponent(context, await loadGame(id), me, 'timeout');
      break;
    }
    case 'react': {
      if (!myColor) throw new HttpError(403, 'V této partii nehraješ.');
      const emoji = String(body.emoji ?? '');
      if (!REACTIONS.includes(emoji)) throw new HttpError(400, 'Neznámá reakce.');
      const prev = Number((myColor === 'w' ? g.reaction_w : g.reaction_b)?.split('|')[1] ?? 0);
      if (Date.now() - prev < 2000) throw new HttpError(429, 'Pomaleji s reakcemi 🙂');
      const value = `${emoji}|${Date.now()}`;
      // reakce nemění partii, jen zvýší verzi, aby se soupeři hned ukázala
      if (myColor === 'w') await db.sql`UPDATE games SET reaction_w = ${value}, version = version + 1 WHERE id = ${g.id}`;
      else await db.sql`UPDATE games SET reaction_b = ${value}, version = version + 1 WHERE id = ${g.id}`;
      break;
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
    return await handle(req, parts, context);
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
