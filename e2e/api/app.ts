// Testovací server API: převádí požadavky HTTP na volání funkce netlify/functions/api.mts (stejně jako Netlify)
// a přidává pár adres /__e2e/* pro testy (stav serveru, dotaz do databáze, „odeslaná“ upozornění).
// Načítá ho e2e/api/server.mjs; samotné testy s ním mluví přes pomůcky v e2e/helpers.ts.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { installNetlifyEnv } from '../../tests/support/netlify-env';
import { query } from '../../tests/support/netlify-database';
import { sent } from '../../tests/support/web-push';
import { requests as aiRequests } from '../../tests/support/anthropic';
import { AI_CODE, ADMIN_KEY } from './constants';

// Proměnné prostředí funkce. Nic tajného: AI i upozornění jsou nahrazené (viz server.mjs).
installNetlifyEnv({
  URL: 'http://localhost',
  AI_ACCESS_CODES: `e2e:${AI_CODE}`,
  ANTHROPIC_API_KEY: 'e2e',
  // databázi sdílí všechny testy – společný denní limit AI jim nesmí dojít
  AI_DAILY_LIMIT_TOTAL: '1000000',
  // správa hráčů (#/sprava) – klíč zná jen testovací server a testy
  ADMIN_KEY,
});

type Handler = (req: Request, context: unknown) => Promise<Response>;
// až po nastavení prostředí – funkce z něj čte už při načtení
const handler = (await import('../../netlify/functions/api.mts')).default as Handler;

const started = Date.now();
/** práce, kterou funkce nechala doběhnout po odpovědi (context.waitUntil – typicky odeslání upozornění) */
const background = new Set<Promise<unknown>>();
/** počet právě obsluhovaných požadavků na /api/* (čekání na tah soupeře trvá až 20 s) */
let open = 0;

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function send(res: ServerResponse, response: Response) {
  const headers: Record<string, string> = {};
  response.headers.forEach((v, k) => (headers[k] = v));
  res.writeHead(response.status, headers);
  if (response.body) {
    const reader = response.body.getReader();
    // klient odešel uprostřed odpovědi (zrušený dotaz na AI) → přestat číst
    res.on('close', () => void reader.cancel().catch(() => {}));
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.writableEnded && !res.destroyed) res.write(value);
    }
  }
  res.end();
}

/** /api/* → funkce, se stejným kontextem, jaký jí dává Netlify (params, waitUntil, ip). */
async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  // zrušený požadavek (stránka odešla, klient přerušil čekání na tah) se musí dozvědět i funkce
  const abort = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abort.abort();
  });
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const request = new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? new Uint8Array(await readBody(req)) : undefined,
    signal: abort.signal,
  });
  const context = {
    params: { '0': url.pathname.replace(/^\/api\/?/, '') },
    // Adresa klienta jen na vyžádání (hlavička x-forwarded-for): limit zakládání hráčů se počítá na adresu
    // a testy běžící souběžně z jednoho počítače by si ho navzájem vyčerpaly.
    ip: headers.get('x-forwarded-for')?.split(',')[0].trim() || undefined,
    waitUntil: (p: Promise<unknown>) => {
      const tracked = Promise.resolve(p).catch((e) => console.error('waitUntil', e));
      background.add(tracked);
      void tracked.finally(() => background.delete(tracked));
    },
  };
  open++;
  try {
    await send(res, await handler(request, context));
  } finally {
    open--;
  }
}

/** /__e2e/* – pomocné adresy pro testy. */
async function control(req: IncomingMessage, res: ServerResponse, url: URL) {
  const json = (data: unknown, status = 200) => send(res, Response.json(data, { status }));
  const what = url.pathname.replace(/^\/__e2e\/?/, '');
  if (what === 'health') return json({ ok: true, started, pid: process.pid, open });
  // POST /__e2e/sql {text, params} – přímý dotaz do databáze (příprava stavu, který přes aplikaci trvá dlouho)
  if (what === 'sql' && req.method === 'POST') {
    const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
    try {
      return json({ rows: await query(String(body.text ?? ''), Array.isArray(body.params) ? body.params : []) });
    } catch (e) {
      return json({ error: (e as Error).message }, 400);
    }
  }
  // GET /__e2e/push?endpoint=… – upozornění, která by server odeslal (nejdřív doběhne rozdělaná práce na pozadí)
  if (what === 'push') {
    await Promise.all(background);
    const endpoint = url.searchParams.get('endpoint');
    return json({ sent: endpoint ? sent.filter((s) => s.endpoint === endpoint) : sent });
  }
  // GET /__e2e/ai – dotazy, které by odešly AI trenérovi
  if (what === 'ai') return json({ requests: aiRequests });
  return json({ error: 'Neznámá adresa testovacího serveru.' }, 404);
}

export function start(port: number): Promise<Server> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const run = url.pathname.startsWith('/__e2e') ? control : url.pathname.startsWith('/api') ? api : null;
    if (!run) {
      res.writeHead(404).end();
      return;
    }
    run(req, res, url).catch((e) => {
      console.error(e);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Chyba testovacího serveru.' }));
    });
  });
  // jen místní smyčka: server umí libovolné SQL, na síť nepatří
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
