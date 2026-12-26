// Sdílené funkce pro Web Push (používá API i plánovaná připomínka tréninku).
import { getDatabase } from '@netlify/database';
import { generateVAPIDKeys, sendNotification } from 'web-push';

const db = getDatabase();

export interface TurnInfo {
  moves: string;
  start_fen: string;
  white_id: string | null;
  black_id: string | null;
}


// Odběry přijímáme jen od skutečných push služeb prohlížečů (ochrana před zneužitím serveru k požadavkům jinam).
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

export interface Vapid {
  publicKey: string;
  privateKey: string;
}
let vapidCache: Vapid | null = null;

/** Klíče VAPID: při prvním použití se vygenerují a uloží do databáze (nikde jinde nejsou). */
export async function vapid(): Promise<Vapid> {
  if (vapidCache) return vapidCache;
  const rows = await db.sql<{ value: string }>`SELECT value FROM app_secrets WHERE name = 'vapid'`;
  if (rows.length) return (vapidCache = JSON.parse(rows[0].value));
  const keys = generateVAPIDKeys();
  await db.sql`INSERT INTO app_secrets (name, value) VALUES ('vapid', ${JSON.stringify(keys)}) ON CONFLICT (name) DO NOTHING`;
  const again = await db.sql<{ value: string }>`SELECT value FROM app_secrets WHERE name = 'vapid'`;
  return (vapidCache = JSON.parse(again[0].value));
}

export function turnOf(g: TurnInfo): 'w' | 'b' {
  const n = g.moves ? g.moves.split(' ').length : 0;
  return (n % 2 === 0) === (g.start_fen.split(' ')[1] === 'w') ? 'w' : 'b';
}

/** Kolik aktivních partií čeká na tah hráče (pro odznak na ikoně). */
async function pendingCount(playerId: string): Promise<number> {
  const rows = await db.sql<TurnInfo>`
    SELECT * FROM games WHERE status = 'active' AND (white_id = ${playerId} OR black_id = ${playerId})`;
  return rows.filter((g) => (turnOf(g) === 'w' ? g.white_id : g.black_id) === playerId).length;
}

/**
 * Jak dlouho po posledním požadavku se hráč počítá za přítomného v aplikaci. Otevřená partie se ptá serveru bez
 * přestávky (čekání na tah drží požadavek nejdéle 20 s), takže hráč u partie je „viděn“ pořád.
 */
export const PRESENT_SECONDS = 25;

/**
 * Je hráč právě v aplikaci? Online část aplikace, kterou má na očích, se ozvala v posledních vteřinách (hlavička
 * x-present → players.present_at) a zařízení od té doby neohlásilo odchod
 * (POST /api/away při skrytí aplikace). Takovému hráči se upozornění neposílá: dřív ho zahazoval až service worker
 * v telefonu, a Safari webu za opakovaně nezobrazená upozornění odebírá povolení (docs/audit-2026-12/online.md A4).
 */
export async function isPresent(playerId: string): Promise<boolean> {
  try {
    const [r] = await db.sql<{ present: boolean }>`
      SELECT COALESCE(present_at > NOW() - ${`${PRESENT_SECONDS} seconds`}::interval AND (away_at IS NULL OR away_at < present_at), FALSE) AS present
      FROM players WHERE id = ${playerId}`;
    return !!r?.present;
  } catch (e) {
    // když to nejde zjistit, raději upozornit
    console.error('isPresent', e);
    return false;
  }
}

/**
 * Pošle upozornění na všechna zařízení hráče. Neplatné odběry smaže. Hráči, který je právě v aplikaci, se
 * neposílá (`force` = poslat vždy, např. zkušební upozornění z Nastavení).
 */
export async function notify(playerId: string | null, msg: { title: string; body: string; gameId: string; url?: string }, opts: { force?: boolean } = {}) {
  if (!playerId) return;
  if (!opts.force && (await isPresent(playerId))) return;
  const subs = await db.sql<{ endpoint: string; p256dh: string; auth: string }>`
    SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE player_id = ${playerId}`;
  if (!subs.length) return;
  const keys = await vapid();
  const payload = JSON.stringify({
    ...msg,
    url: msg.url ?? (msg.gameId ? `/#/online/${msg.gameId}` : '/#/online'),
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

