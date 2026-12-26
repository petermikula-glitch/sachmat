// API pro online partie mezi přáteli.
// Zařízení si při prvním použití vytvoří hráče a dostane tajný token, který posílá v hlavičce Authorization.
// V databázi je uložen jen jeho hash. Hráč si k tomu může založit účet (jméno a heslo) a přihlásit se
// na jakémkoli zařízení – každé přihlášené zařízení dostane vlastní token (viz „Účet“ níže).
import type { Config, Context } from '@netlify/functions';
import { getDatabase } from '@netlify/database';
import { Chess } from 'chess.js';
import Anthropic from '@anthropic-ai/sdk';
import { isPushEndpoint, notify, turnOf, vapid } from '../lib/push.mts';
import { roundRobin, standings, type EventGame } from '../lib/tournament.mts';
import { scrypt as scryptCb, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { deviceLabel, UNKNOWN_DEVICE, type DeviceInfo } from '../../src/lib/devices.ts';
import {
  normalizeLogin,
  loginProblem,
  normalizePassword,
  passwordProblem,
  PASSWORD_MAX,
  newRecoveryCode,
  formatRecoveryCode,
  normalizeRecoveryCode,
  LOGIN_MAX,
} from '../../src/lib/accountRules.ts';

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
  clock_initial_ms: number | null;
  clock_increment_ms: number | null;
  clock_w_ms: number | null;
  clock_b_ms: number | null;
  version: number;
  updated_at: string | Date;
  invited_id?: string | null;
  white_name?: string | null;
  black_name?: string | null;
  white_avatar?: string | null;
  black_avatar?: string | null;
  white_rating?: number | null;
  black_rating?: number | null;
  invited_name?: string | null;
  event_id?: string | null;
  event_round?: number | null;
  analysis?: string | null;
  /** kdo partii zrušil před začátkem (zrušená partie: status 'finished', result null) */
  aborted_by?: 'w' | 'b' | null;
  /** žádost o vrácení tahu: kdo žádá, kolik půltahů a při jakém počtu půltahů partie byla podána */
  takeback_by?: 'w' | 'b' | null;
  takeback_plies?: number | null;
  takeback_ply?: number | null;
  takeback_n_w?: number | null;
  takeback_n_b?: number | null;
  /** limit na první tah v partii na hodiny (null = bez limitu – partie založené před zavedením) */
  first_move_ms?: number | null;
  /** počítá se do vzájemného skóre / do ratingu (null = dohráno před zavedením pravidla) */
  counted?: boolean | null;
  /** která upozornění k běžícímu tahu už odešla (hodinová kontrola, sweepGames) */
  nudge?: number | null;
  /** přátelská partie: do vzájemného skóre ano, rating nemění */
  friendly?: boolean | null;
  /** shrnutí rozboru každého hráče (JSON) – společné shrnutí po partii */
  review_w?: string | null;
  review_b?: string | null;
  /** čas na každý půltah v ms (mezerou oddělené; -1 = neznámý) */
  move_ms?: string | null;
  /** půltah poslední nabídky remízy každého hráče */
  draw_ply_w?: number | null;
  draw_ply_b?: number | null;
  rated?: boolean | null;
  finished_at?: string | Date | null;
  /** stav partie, na kterou ukazuje rematch_id (nabídka odvety čeká / už se hraje) */
  rematch_status?: 'waiting' | 'active' | 'finished' | null;
  rematch_creator?: string | null;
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
    // řídicí znaky, neviditelné mezery a znaky měnící směr textu – přezdívka je nadpis upozornění u soupeře
    .replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  if (!s) throw new HttpError(400, 'Zadej přezdívku.');
  if (s.toLocaleLowerCase('cs') === DELETED_NAME.toLocaleLowerCase('cs')) throw new HttpError(400, 'Tahle přezdívka je vyhrazená.');
  return s;
}

/** Jak často se u zařízení zapisuje „naposledy vidět“ (seznam přihlášených zařízení) – ne při každém požadavku. */
const DEVICE_SEEN_EVERY_MS = 10 * 60_000;

const userAgent = (req: Request) => req.headers.get('user-agent');

async function auth(req: Request): Promise<Player> {
  const token = bearer(req);
  if (!/^[0-9a-f]{64}$/.test(token)) throw new HttpError(401, 'Chybí přihlášení hráče.');
  const hash = await sha256(token);
  // hráč má aplikaci na očích (online část se ptá serveru) – takovému se neposílají upozornění (lib/push isPresent)
  const present = req.headers.get('x-present') === '1';
  // Token každého zařízení je v player_tokens. Jeden dotaz: najde zařízení a zapíše hráči „naposledy online“
  // (přátelé vidí, kdo je online – proto při každém požadavku, jako dřív).
  const find = () => db.sql<Player & { seen: Date | null; label: string }>`
    WITH t AS (SELECT player_id, last_seen_at, label FROM player_tokens WHERE token_hash = ${hash})
    UPDATE players p SET last_seen = NOW(), present_at = CASE WHEN ${present} THEN NOW() ELSE p.present_at END
    FROM t WHERE p.id = t.player_id AND p.deleted_at IS NULL
    RETURNING p.id, p.name, t.last_seen_at AS seen, t.label`;
  let rows = await find();
  // starší zařízení má token ještě u hráče (players.token_hash) → přestěhuje se a hledá se znovu
  // (znovu i když ho mezitím přestěhoval souběžný požadavek stejného zařízení)
  if (!rows.length) {
    await adoptLegacyToken(hash, userAgent(req));
    rows = await find();
  }
  if (!rows.length) throw new HttpError(401, 'Neznámý hráč.');
  const me = rows[0];
  // „naposledy vidět“ u zařízení nejvýš jednou za 10 minut (a popisek, když ho zařízení ještě nemá)
  if (!me.seen || Date.now() - new Date(me.seen).getTime() > DEVICE_SEEN_EVERY_MS || !me.label)
    await db.sql`
      UPDATE player_tokens SET last_seen_at = NOW(), label = CASE WHEN label = '' THEN ${deviceLabel(userAgent(req))} ELSE label END
      WHERE token_hash = ${hash}`;
  return { id: me.id, name: me.name };
}

/**
 * Původní token zařízení, které hráče založilo, býval přímo u hráče (players.token_hash). Při prvním použití
 * se přestěhuje do player_tokens – jedním dotazem (smazání u hráče a zápis do player_tokens najednou), takže
 * se souběžné požadavky nepředběhnou a token nezůstane na dvou místech. Vrací, jestli takový token existoval.
 */
async function adoptLegacyToken(hash: string, ua: string | null): Promise<boolean> {
  const rows = await db.sql<{ id: string }>`
    WITH m AS (
      UPDATE players SET token_hash = NULL WHERE token_hash = ${hash} AND deleted_at IS NULL RETURNING id, created_at
    )
    INSERT INTO player_tokens (token_hash, player_id, created_at, label, last_seen_at)
    SELECT ${hash}, id, created_at, ${deviceLabel(ua)}, NOW() FROM m
    ON CONFLICT (token_hash) DO NOTHING
    RETURNING player_id AS id`;
  return rows.length > 0;
}

async function loadGame(id: string): Promise<GameRow> {
  const rows = await db.sql<GameRow>`
    SELECT g.*, w.name AS white_name, b.name AS black_name, w.avatar AS white_avatar, b.avatar AS black_avatar,
      CASE WHEN g.clock_initial_ms IS NULL THEN w.rating ELSE w.rating_clock END AS white_rating,
      CASE WHEN g.clock_initial_ms IS NULL THEN b.rating ELSE b.rating_clock END AS black_rating,
      i.name AS invited_name, r.status AS rematch_status, r.creator_id AS rematch_creator
    FROM games g
    LEFT JOIN players w ON w.id = g.white_id
    LEFT JOIN players b ON b.id = g.black_id
    LEFT JOIN players i ON i.id = g.invited_id
    LEFT JOIN games r ON r.id = g.rematch_id
    WHERE g.id = ${id.toUpperCase()}`;
  if (!rows.length) throw new HttpError(404, 'Partie s tímto kódem neexistuje.');
  return rows[0];
}

const pliesOf = (g: Pick<GameRow, 'moves'>) => (g.moves ? g.moves.split(' ').length : 0);

function view(g: GameRow, me: Player) {
  const myColor = g.white_id === me.id ? 'w' : g.black_id === me.id ? 'b' : null;
  // nabídka odvety (nebo opakovaná partie zápasu); odkaz na partii, která už neexistuje, se neukazuje
  const rematch =
    g.rematch_id && g.rematch_status ? { id: g.rematch_id, status: g.rematch_status, mine: g.rematch_creator === me.id } : null;
  return {
    id: g.id,
    startFen: g.start_fen,
    moves: g.moves ? g.moves.split(' ') : [],
    fen: g.fen,
    status: g.status,
    result: g.result,
    reason: g.reason,
    drawOffer: g.draw_offer,
    rematchId: rematch?.id ?? null,
    rematch,
    version: g.version,
    white: g.white_id ? { id: g.white_id, name: g.white_name ?? '?', rating: g.white_rating ?? null, avatar: g.white_avatar ?? null } : null,
    black: g.black_id ? { id: g.black_id, name: g.black_name ?? '?', rating: g.black_rating ?? null, avatar: g.black_avatar ?? null } : null,
    myColor,
    invited: g.invited_id ? { id: g.invited_id, name: g.invited_name ?? '?', me: g.invited_id === me.id } : null,
    isCreator: g.creator_id === me.id,
    updatedAt: new Date(g.updated_at).toISOString(),
    moveLimitHours: g.move_limit_hours,
    deadline: deadline(g)?.toISOString() ?? null,
    // partie na hodiny před prvním tahem obou hráčů: do kdy musí hráč na tahu začít
    firstMoveDeadline: firstMoveDeadline(g)?.toISOString() ?? null,
    // partie ještě nezačala (méně než 2 půltahy) → kterýkoli hráč ji může zrušit (v zápase jen jednou, viz extras)
    canAbort: !!myColor && notStarted(g),
    abortedBy: g.aborted_by ?? null,
    friendly: !!g.friendly,
    // dohraná partie: počítá se do vzájemného skóre / do ratingu? (null = dohráno před zavedením pravidla)
    counted: g.status === 'finished' ? (g.counted ?? null) : null,
    rated: g.status === 'finished' ? (g.rated ?? null) : null,
    serverTime: new Date().toISOString(),
    reactions: { w: g.reaction_w, b: g.reaction_b },
    // žádost o vrácení tahu (platí jen pro pozici, ve které byla podána) a kolik žádostí hráči ještě zbývá
    takeback: g.status === 'active' && g.takeback_by && g.takeback_ply === pliesOf(g) ? { by: g.takeback_by, plies: g.takeback_plies ?? 1 } : null,
    takebacksLeft: myColor ? Math.max(0, TAKEBACKS_PER_GAME - ((myColor === 'w' ? g.takeback_n_w : g.takeback_n_b) ?? 0)) : 0,
    event: g.event_id ? { id: g.event_id, round: g.event_round ?? null } : null,
    analysis: parseAnalysis(g.analysis),
    // čas na každý půltah (ms; -1 = neznámý) – pro shrnutí „kde kdo přemýšlel a kde spěchal“
    moveTimes: g.move_ms ? g.move_ms.split(' ').map(Number) : [],
    // shrnutí rozboru obou hráčů (každý posílá své) – jen u dohrané partie
    shared: g.status === 'finished' ? { w: parseShared(g.review_w), b: parseShared(g.review_b) } : null,
    clock:
      g.clock_initial_ms != null
        ? {
            initialMs: g.clock_initial_ms,
            incrementMs: g.clock_increment_ms ?? 0,
            w: Math.max(0, g.clock_w_ms ?? 0),
            b: Math.max(0, g.clock_b_ms ?? 0),
            running: clockRunning(g),
            turnStartedAt: g.turn_started_at ? new Date(g.turn_started_at).toISOString() : null,
          }
        : null,
  };
}

// ---------- hodiny (partie na čas) ----------

/** Tempa: minuty na partii + sekundy přidané za každý tah. */
const TIME_CONTROLS: Record<string, [number, number]> = {
  '3+2': [3, 2],
  '5+0': [5, 0],
  '5+3': [5, 3],
  '10+0': [10, 0],
  '10+5': [10, 5],
  '15+10': [15, 10],
  '30+0': [30, 0],
};
/** tolerance na zpoždění sítě při odeslání tahu */
const LAG_GRACE_MS = 400;

/** Čí hodiny běží. Hodiny se spustí až po prvním tahu obou hráčů. */
function clockRunning(g: GameRow): 'w' | 'b' | null {
  if (g.status !== 'active' || g.clock_initial_ms == null || !g.turn_started_at) return null;
  const plies = g.moves ? g.moves.split(' ').length : 0;
  if (plies < 2) return null;
  return turnOf(g);
}

/**
 * Limit na první tah v partii na hodiny. Hodiny se spouštějí až po prvním tahu obou hráčů – bez tohoto limitu
 * by šlo partii (a s ní celý zápas) navždy zablokovat tím, že hráč nezačne hrát.
 * Běží hráči na tahu od připojení soupeře (bílý), resp. od prvního tahu bílého (černý).
 */
const FIRST_MOVE_MS = 10 * 60_000;

/** Partie běží, ale ještě opravdu nezačala: oba hráči nemají odehraný první tah. */
const notStarted = (g: GameRow) => g.status === 'active' && pliesOf(g) < 2;

/** Do kdy musí hráč na tahu zahrát svůj první tah (jen partie na hodiny založené s limitem). */
function firstMoveDeadline(g: GameRow): Date | null {
  if (!notStarted(g) || g.clock_initial_ms == null || g.first_move_ms == null || !g.turn_started_at) return null;
  return new Date(new Date(g.turn_started_at).getTime() + g.first_move_ms);
}

/** Zruší partii, která ještě nezačala: bez výsledku, nepočítá se nikam. */
async function abortGame(g: GameRow, by: 'w' | 'b', reason: 'aborted' | 'nostart'): Promise<void> {
  await saveIfVersion(g, { status: 'finished', result: null, reason, draw_offer: null, aborted_by: by });
}

/**
 * Hráč na tahu nezačal hrát včas → volná partie se zruší (bez výsledku). Vrací true, když je partie zrušená
 * (nebo ji mezitím změnil někdo jiný). Partie zápasu se neruší – tam si soupeř může vzít výhru (claim).
 */
async function noStart(g: GameRow, context: Context): Promise<boolean> {
  const idle = turnOf(g);
  try {
    await abortGame(g, idle, 'nostart');
  } catch (e) {
    if (e instanceof HttpError && e.status === 409) return true;
    throw e;
  }
  context.waitUntil(
    notify(idle === 'w' ? g.white_id : g.black_id, {
      title: 'Partie zrušena',
      body: 'První tah nepřišel včas, partie se zrušila. Nic se nepočítá.',
      gameId: g.id,
    }).catch((e) => console.error(e)),
  );
  return true;
}

/** Vypršel limit na první tah ve volné partii na hodiny? (Partie zápasu čeká na soupeřovo „vzít si výhru“.) */
function firstMoveOverdue(g: GameRow, now = Date.now(), grace = 0): boolean {
  if (g.event_id) return false;
  const dl = firstMoveDeadline(g);
  return !!dl && now > dl.getTime() + grace;
}

/** Co má server u partie vyřídit sám, jakmile se na ni někdo podívá: spadlý praporek, nezahájená partie. */
async function expireIfDue(g: GameRow, context: Context): Promise<boolean> {
  if (firstMoveOverdue(g)) return noStart(g, context);
  return flagIfExpired(g, context);
}

/** Zbývající čas obou hráčů v daném okamžiku (může být záporný). */
function clockLeft(g: GameRow, now = Date.now()): { w: number; b: number } {
  const left = { w: g.clock_w_ms ?? 0, b: g.clock_b_ms ?? 0 };
  const run = clockRunning(g);
  if (run) left[run] -= now - new Date(g.turn_started_at!).getTime();
  return left;
}

/** Zastavené hodiny pro konec partie (vzdání, remíza). */
function frozenClock(g: GameRow, now = Date.now()): Partial<GameRow> {
  if (g.clock_initial_ms == null) return {};
  const l = clockLeft(g, now);
  return { clock_w_ms: Math.max(0, Math.round(l.w)), clock_b_ms: Math.max(0, Math.round(l.b)) };
}

/** Když hráči na tahu došel čas, partie končí (výhra soupeře, nebo remíza, když soupeř nemá materiál na mat). */
async function flagIfExpired(g: GameRow, context: Context): Promise<boolean> {
  const run = clockRunning(g);
  if (!run) return false;
  const now = Date.now();
  if (clockLeft(g, now)[run] > 0) return false;
  const winner = run === 'w' ? 'b' : 'w';
  const draw = !canMate(replay(g), winner);
  try {
    await saveIfVersion(g, {
      status: 'finished',
      result: draw ? '1/2-1/2' : winner === 'w' ? '1-0' : '0-1',
      reason: 'flag',
      draw_offer: null,
      ...frozenClock(g, now),
    });
  } catch (e) {
    if (e instanceof HttpError && e.status === 409) return true; // někdo jiný to mezitím zapsal
    throw e;
  }
  const loser = run === 'w' ? g.white_id : g.black_id;
  const fresh = await loadGame(g.id);
  const winnerName = (winner === 'w' ? fresh.white_name : fresh.black_name) ?? 'Soupeř';
  context.waitUntil(
    notify(loser, {
      title: 'Konec partie',
      body: draw ? 'Došel ti čas, ale soupeř nemá materiál na mat – remíza.' : `Došel ti čas. ${winnerName} vyhrál(a).`,
      gameId: g.id,
    }).catch((e) => console.error(e)),
  );
  return true;
}

// ---------- která partie se počítá ----------
// Jedno pravidlo pro rating i vzájemné skóre (dřív se rating počítal od 2 půltahů a skóre i ze vzdání před 1. tahem):
// partie se počítá, když má výsledek a buď aspoň 20 půltahů (10 tahů každého), nebo skončila matem, patem
// či na čas (praporek, vypršelý limit na tah) poté, co oba hráči táhli. Krátké partie ukončené vzdáním nebo
// dohodou se nepočítají – jinak jde rating nahnat za pár vteřin.
// Do tabulky zápasu a turnaje se dál počítá každá dohraná partie (standings).

/** od kolika půltahů se partie počítá bez ohledu na způsob konce */
const COUNT_PLIES = 20;
/** konce, po kterých se počítá i kratší partie (když už oba hráči táhli) */
const COUNT_ENDINGS = ['mate', 'stalemate', 'flag', 'timeout'];
/** nejvýš tolik hodnocených partií stejné dvojice za den (UTC); další se hrají, ale rating nemění */
const RATED_PER_DAY = 5;

/** Tematická partie: začala z jiné pozice než z výchozího postavení (rozmístění figur a strana na tahu). */
const thematic = (g: { start_fen?: string | null }) => !!g.start_fen && g.start_fen.split(' ').slice(0, 2).join(' ') !== START.split(' ').slice(0, 2).join(' ');

export function gameCounts(g: Pick<GameRow, 'white_id' | 'black_id' | 'moves' | 'result' | 'reason'> & { start_fen?: string | null }): boolean {
  if (!g.result || !g.white_id || !g.black_id || g.white_id === g.black_id) return false;
  // tematická partie je cvičení z dohodnuté pozice – do ratingu ani do vzájemného skóre nepatří
  if (thematic(g)) return false;
  const plies = pliesOf(g);
  return plies >= COUNT_PLIES || (plies >= 2 && COUNT_ENDINGS.includes(g.reason ?? ''));
}

/**
 * Vzájemné skóre dvou hráčů z partií, které se počítají (výhra 1, remíza ½), a kolik hodnocených partií
 * spolu dnes (UTC) už dohráli. Partie dohrané před zavedením pravidla (counted NULL) platí podle tehdejšího
 * pravidla ratingu: aspoň 2 půltahy.
 */
async function pairStats(g: GameRow, me: Player) {
  if (!g.white_id || !g.black_id || (g.white_id !== me.id && g.black_id !== me.id)) return null;
  const opp = g.white_id === me.id ? g.black_id : g.white_id;
  const rows = await db.sql<{ result: string; white_id: string; counted: boolean; rated: boolean; today: boolean }>`
    SELECT result, white_id, COALESCE(counted, moves LIKE '% %') AS counted, COALESCE(rated, moves LIKE '% %') AS rated,
      (COALESCE(finished_at, updated_at) AT TIME ZONE 'UTC')::date = (NOW() AT TIME ZONE 'UTC')::date AS today
    FROM games
    WHERE status = 'finished' AND result IS NOT NULL
      AND ((white_id = ${me.id} AND black_id = ${opp}) OR (white_id = ${opp} AND black_id = ${me.id}))`;
  let mine = 0;
  let theirs = 0;
  let games = 0;
  for (const r of rows) {
    if (!r.counted) continue;
    games++;
    if (r.result === '1/2-1/2') {
      mine += 0.5;
      theirs += 0.5;
    } else if ((r.result === '1-0') === (r.white_id === me.id)) mine++;
    else theirs++;
  }
  return { h2h: { me: mine, opp: theirs, games }, ratedToday: rows.filter((r) => r.rated && r.today).length };
}

/** Už hráč tuhle partii zápasu / turnaje jednou zrušil? (Zrušená partie se hraje znovu se stejnými barvami.) */
async function abortedBefore(g: GameRow, color: 'w' | 'b'): Promise<boolean> {
  if (!g.event_id) return false;
  const rows = await db.sql`
    SELECT 1 FROM games
    WHERE event_id = ${g.event_id} AND event_round = ${g.event_round ?? null} AND white_id = ${g.white_id} AND black_id = ${g.black_id}
      AND status = 'finished' AND result IS NULL AND aborted_by = ${color} LIMIT 1`;
  return rows.length > 0;
}

/** Údaje k partii, které se dopočítávají dotazem (jen pro její hráče): skóre, denní limit, možnost zrušení. */
/** kolikrát smí hráč v jedné partii požádat o vrácení tahu */
const TAKEBACKS_PER_GAME = 3;
/** nejdelší zpráva v chatu partie a kolik jich partie ukazuje */
const CHAT_MAX_CHARS = 200;
const CHAT_SHOWN = 60;
/** kolik zpráv smí jeden hráč v jedné partii poslat */
const CHAT_PER_PLAYER = 300;

/** Posledních pár zpráv partie, od nejstarší. */
async function chatOf(gameId: string): Promise<{ id: number; c: 'w' | 'b'; t: string; at: string }[]> {
  const rows = await db.sql<{ id: string | number; color: 'w' | 'b'; body: string; created_at: Date | string }>`
    SELECT id, color, body, created_at FROM game_chat WHERE game_id = ${gameId} ORDER BY id DESC LIMIT ${CHAT_SHOWN}`;
  return rows.reverse().map((r) => ({ id: Number(r.id), c: r.color, t: r.body, at: new Date(r.created_at).toISOString() }));
}

async function extras(g: GameRow, me: Player) {
  const pair = await pairStats(g, me);
  const myColor = g.white_id === me.id ? 'w' : g.black_id === me.id ? 'b' : null;
  const out: Record<string, unknown> = { h2h: pair?.h2h ?? null, ratedToday: pair?.ratedToday ?? null, ratedCap: RATED_PER_DAY, countPlies: COUNT_PLIES };
  // v zápase a turnaji smí každý hráč tutéž partii zrušit jen jednou
  if (myColor && g.event_id && notStarted(g) && (await abortedBefore(g, myColor))) out.canAbort = false;
  // chat vidí jen oba hráči partie (ne diváci)
  if (myColor) out.chat = await chatOf(g.id);
  return out;
}

async function gameResponse(id: string, me: Player, status = 200) {
  const g = await loadGame(id);
  return Response.json({ ...view(g, me), ...(await extras(g, me)) }, { status });
}

/** Do kdy musí hráč na tahu táhnout (jen u partií s limitem). */
function deadline(g: GameRow): Date | null {
  if (g.status !== 'active' || !g.move_limit_hours || !g.turn_started_at) return null;
  return new Date(new Date(g.turn_started_at).getTime() + g.move_limit_hours * 3600_000);
}

const MOVE_LIMITS = [24, 72, 168];
/** nejvíc různých strategických úloh ve statistice obtížnosti */
const PLAN_STATS_IDS = 400;
/** nejvíc různých strategických úloh, které smí do statistiky poslat jeden hráč */
const PLAN_SEEN_PER_PLAYER = 200;
/** nejvíc upozornění s pozvánkou (výzva, odveta, zápas) od jednoho hráče druhému za čtvrt hodiny */
const INVITE_PUSHES = 5;
/** nejvíc pokusů o připojení zařízení kódem z jedné adresy za čtvrt hodiny */
const LINK_CLAIMS_PER_IP = 10;
/** v jakém rozsahu smí nový hráč začít podle odhadu síly z aplikace */
const SEED_MIN = 800;
const SEED_MAX = 2000;
/** kolik půltahů musí uběhnout, než hráč smí znovu nabídnout remízu */
const DRAW_OFFER_GAP = 10;
/** nejvíc otevřených výzev téhož hráče témuž soupeři a nejvíc čekajících partií jednoho hráče */
const OPEN_CHALLENGES_PER_TARGET = 3;
const OPEN_WAITING_GAMES = 10;
const REACTIONS = ['👍', '👏', '😮', '😅', '🤔', '🔥', '😂', '🤝'];
/** rychlé zprávy (bez volného textu – nic nevhodného se nedá napsat) */
const QUICK_MESSAGES = [
  'Dobrou hru!',
  'Pěkný tah!',
  'Dobrá partie!',
  'Ještě jednu?',
  'Díky!',
  'Přemýšlím…',
  'Musím na chvíli odejít',
  'Ups 😅',
];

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

/**
 * Zapíše změnu jen tehdy, když mezitím nikdo jiný partii nezměnil (optimistický zámek).
 * Zámek hlídá stav partie – tahy, stav, hráče, nabídku remízy a odvetu – ne číslo verze. Verzi zvyšuje i reakce
 * nebo společný rozbor, které na partii nic nemění; dřív tak soupeřova reakce poslaná ve špatnou chvíli shodila
 * hráči platný tah a ten ho musel zahrát znovu, zatímco mu běžel čas (docs/audit-2026-12/online.md A3).
 * Verze zůstává jen jako signál změny pro dotazování.
 */
async function saveIfVersion(
  g: GameRow,
  patch: Partial<GameRow>,
  opts: { resetClock?: boolean; now?: number } = {},
): Promise<void> {
  const next = { ...g, ...patch };
  const reset = !!opts.resetClock;
  const finishing = g.status !== 'finished' && next.status === 'finished';
  // při konci partie se jednou provždy zapíše, jestli se počítá (viz gameCounts)
  const counted = finishing ? gameCounts(next) : (g.counted ?? null);
  // čas zápisu bereme z funkce (stejné hodiny jako při odpočtu), ne z databáze
  const nowIso = new Date(opts.now ?? Date.now()).toISOString();
  const rows = await db.sql`
    UPDATE games SET
      white_id = ${next.white_id}, black_id = ${next.black_id},
      moves = ${next.moves}, fen = ${next.fen}, status = ${next.status},
      result = ${next.result}, reason = ${next.reason}, draw_offer = ${next.draw_offer},
      rematch_id = ${next.rematch_id},
      clock_w_ms = ${next.clock_w_ms}, clock_b_ms = ${next.clock_b_ms},
      turn_started_at = CASE WHEN ${reset} THEN ${nowIso}::timestamptz ELSE turn_started_at END,
      nudge = CASE WHEN ${reset} THEN 0 ELSE nudge END,
      aborted_by = ${next.aborted_by ?? null}, counted = ${counted},
      rated = CASE WHEN ${finishing && (!counted || !!next.friendly)} THEN FALSE ELSE rated END,
      finished_at = CASE WHEN ${finishing} THEN NOW() ELSE finished_at END,
      version = version + 1, updated_at = NOW()
    WHERE id = ${g.id} AND moves = ${g.moves} AND status = ${g.status}
      AND white_id::text IS NOT DISTINCT FROM ${g.white_id}::text AND black_id::text IS NOT DISTINCT FROM ${g.black_id}::text
      AND draw_offer::text IS NOT DISTINCT FROM ${g.draw_offer}::text AND rematch_id::text IS NOT DISTINCT FROM ${g.rematch_id}::text
    RETURNING id`;
  if (!rows.length) throw new HttpError(409, 'Partie se mezitím změnila, načítám znovu.');
  // partie právě skončila → přepočítat rating obou hráčů (díky zámku verze jen jednou)
  if (finishing && next.result) {
    // přátelská partie rating nemění (do vzájemného skóre se počítá dál) – `rated = FALSE` už zapsal dotaz výše.
    // Chyba při přepočtu ratingu nesmí zastavit zápas: další partie se založit musí (druhá kontrola, V6).
    if (counted && !next.friendly) await rateGame(next).catch((e) => console.error('rateGame', g.id, e));
    if (next.event_id) await advanceEvent(next.event_id);
  }
}

/**
 * Partie, která se počítá, změní rating – nejvýš ale RATED_PER_DAY partií stejné dvojice za den (UTC).
 * Další partie téhož dne se počítají do vzájemného skóre, rating už nemění.
 */
async function rateGame(g: GameRow) {
  const [row] = await db.sql<{ rated: boolean }>`
    UPDATE games SET rated = (
      SELECT COUNT(*) < ${RATED_PER_DAY}::int FROM games o
      WHERE o.id <> ${g.id} AND o.status = 'finished' AND o.result IS NOT NULL
        AND ((o.white_id = ${g.white_id} AND o.black_id = ${g.black_id}) OR (o.white_id = ${g.black_id} AND o.black_id = ${g.white_id}))
        AND COALESCE(o.rated, o.moves LIKE '% %')
        AND (COALESCE(o.finished_at, o.updated_at) AT TIME ZONE 'UTC')::date = (NOW() AT TIME ZONE 'UTC')::date)
    WHERE id = ${g.id} RETURNING rated`;
  if (row?.rated) await updateRatings(g);
}

/**
 * Elo mezi přáteli. Které partie rating mění, rozhoduje gameCounts a denní limit (rateGame).
 * K = 40 pro prvních 10 partií, pak 24.
 */
async function updateRatings(g: GameRow) {
  if (!g.white_id || !g.black_id || g.white_id === g.black_id) return;
  // partie na hodiny a partie bez spěchu mají každá svůj rating
  const clock = g.clock_initial_ms != null;
  const ps = clock
    ? await db.sql<{ id: string; rating: number; rated_games: number }>`
        SELECT id, rating_clock AS rating, rated_clock AS rated_games FROM players WHERE id IN (${g.white_id}, ${g.black_id})`
    : await db.sql<{ id: string; rating: number; rated_games: number }>`
        SELECT id, rating, rated_games FROM players WHERE id IN (${g.white_id}, ${g.black_id})`;
  const w = ps.find((p) => p.id === g.white_id);
  const b = ps.find((p) => p.id === g.black_id);
  if (!w || !b) return;
  const sw = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5;
  const ew = 1 / (1 + Math.pow(10, (b.rating - w.rating) / 400));
  const k = (n: number) => (n < 10 ? 40 : 24);
  const dw = Math.round(k(w.rated_games) * (sw - ew));
  const db_ = Math.round(k(b.rated_games) * (1 - sw - (1 - ew)));
  if (clock) {
    await db.sql`UPDATE players SET rating_clock = GREATEST(100, rating_clock + ${dw}), rated_clock = rated_clock + 1 WHERE id = ${w.id}`;
    await db.sql`UPDATE players SET rating_clock = GREATEST(100, rating_clock + ${db_}), rated_clock = rated_clock + 1 WHERE id = ${b.id}`;
  } else {
    await db.sql`UPDATE players SET rating = GREATEST(100, rating + ${dw}), rated_games = rated_games + 1 WHERE id = ${w.id}`;
    await db.sql`UPDATE players SET rating = GREATEST(100, rating + ${db_}), rated_games = rated_games + 1 WHERE id = ${b.id}`;
  }
}

/** Přátelé = hráči, se kterými jsem hrál(a) (nebo mě vyzvali). Skóre jen z partií, které se počítají (gameCounts). */
/** kolik pozvánek smí jeden hráč přijmout */
const INVITES_PER_GUEST = 50;

/** kolik hráčů nejvýš ukáže seznam „Všichni hráči“ (naposledy aktivní napřed) */
const OTHERS_LIMIT = 100;

async function friends(me: Player) {
  const rows = await db.sql<{
    id: string;
    name: string;
    rating: number;
    rated_games: number;
    rating_clock: number;
    rated_clock: number;
    avatar: string | null;
    last_seen: string | Date;
    games: number;
    my_score: number;
    live_game: string | null;
    blocks_me: boolean;
  }>`
    WITH mine AS (
      SELECT g.*, CASE WHEN g.white_id = ${me.id} THEN g.black_id ELSE g.white_id END AS opp
      FROM games g
      WHERE (g.white_id = ${me.id} OR g.black_id = ${me.id}) AND g.white_id IS NOT NULL AND g.black_id IS NOT NULL
    )
    SELECT p.id, p.name, p.rating, p.rated_games, p.rating_clock, p.rated_clock, p.avatar, p.last_seen,
      COUNT(*) FILTER (WHERE m.status = 'finished' AND m.result IS NOT NULL AND COALESCE(m.counted, m.moves LIKE '% %'))::int AS games,
      COALESCE(SUM(CASE WHEN m.status <> 'finished' OR m.result IS NULL OR NOT COALESCE(m.counted, m.moves LIKE '% %') THEN 0
        WHEN m.result = '1/2-1/2' THEN 0.5
        WHEN (m.result = '1-0') = (m.white_id = ${me.id}) THEN 1 ELSE 0 END), 0)::float AS my_score,
      (SELECT g2.id FROM games g2 WHERE g2.status = 'active' AND (g2.white_id = p.id OR g2.black_id = p.id)
        ORDER BY g2.updated_at DESC LIMIT 1) AS live_game,
      EXISTS (SELECT 1 FROM blocks b WHERE b.player_id = p.id AND b.blocked_id = ${me.id}) AS blocks_me
    FROM mine m JOIN players p ON p.id = m.opp
    WHERE p.id <> ${me.id} AND p.deleted_at IS NULL
    GROUP BY p.id
    ORDER BY MAX(m.updated_at) DESC
    LIMIT 50`;
  const [self] = await db.sql<{ rating: number; rated_games: number; rating_clock: number; rated_clock: number; avatar: string | null; listed: boolean }>`
    SELECT rating, rated_games, rating_clock, rated_clock, avatar, listed FROM players WHERE id = ${me.id}`;
  // Všichni hráči: jen kdo má registrovaný účet (ne jednorázové přezdívky bez účtu), nechal se v seznamu (výchozí),
  // není mezi přáteli výš a nezablokoval mě. Naposledy aktivní napřed.
  const known = rows.map((r) => r.id);
  const others = await db.sql<{ id: string; name: string; rating: number; rated_games: number; rating_clock: number; rated_clock: number; avatar: string | null; last_seen: string | Date }>`
    SELECT p.id, p.name, p.rating, p.rated_games, p.rating_clock, p.rated_clock, p.avatar, p.last_seen
    FROM players p
    WHERE p.id <> ${me.id} AND p.deleted_at IS NULL AND p.name <> ''
      AND ((p.listed AND p.login IS NOT NULL) OR EXISTS (SELECT 1 FROM invites i WHERE (i.inviter_id = p.id AND i.guest_id = ${me.id}) OR (i.inviter_id = ${me.id} AND i.guest_id = p.id)))
      AND NOT (p.id = ANY(${known}::uuid[]))
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.player_id = p.id AND b.blocked_id = ${me.id})
    ORDER BY p.last_seen DESC NULLS LAST
    LIMIT ${OTHERS_LIMIT}`;
  const blocked = new Set((await db.sql<{ blocked_id: string }>`SELECT blocked_id FROM blocks WHERE player_id = ${me.id}`).map((r) => r.blocked_id));
  const now = Date.now();
  return {
    me: { id: me.id, name: me.name, rating: self?.rating ?? 1200, ratedGames: self?.rated_games ?? 0, ratingClock: self?.rating_clock ?? 1200, ratedClockGames: self?.rated_clock ?? 0, listed: self?.listed ?? true, avatar: self?.avatar ?? null },
    friends: rows.map((r) => ({
      id: r.id,
      name: r.name,
      rating: r.rating,
      ratedGames: r.rated_games,
      ratingClock: r.rating_clock,
      avatar: r.avatar,
      ratedClockGames: r.rated_clock,
      // kdo mě zablokoval, neukazuje mi, že je online, ani kód své rozehrané partie
      online: !r.blocks_me && now - new Date(r.last_seen).getTime() < 3 * 60_000,
      games: r.games,
      myScore: r.my_score,
      oppScore: r.games - r.my_score,
      liveGame: r.blocks_me ? null : r.live_game,
      blocked: blocked.has(r.id),
    })),
    others: others.map((r) => ({
      id: r.id,
      name: r.name,
      rating: r.rating,
      ratedGames: r.rated_games,
      ratingClock: r.rating_clock,
      ratedClockGames: r.rated_clock,
      avatar: r.avatar,
      online: now - new Date(r.last_seen).getTime() < 3 * 60_000,
      blocked: blocked.has(r.id),
    })),
  };
}

// ---------- blokování ----------

/**
 * Smím tohoto hráče vyzvat? Když mě zablokoval, výzva neprojde (a nic se mu neposílá); zpráva neříká proč –
 * blokovaný se nemá dozvědět, že je blokovaný. Když jsem ho zablokoval já, řeknu to rovnou.
 */
/** Vyzvat jde přítele (už jsme spolu hráli), hráče ze seznamu „Všichni hráči“ (má účet a nechal se v něm) nebo toho, s kým mě spojila pozvánka. */
async function assertChallengeable(me: Player, opp: string) {
  const known = await db.sql`
    SELECT 1 FROM games WHERE (white_id = ${me.id} AND black_id = ${opp}) OR (white_id = ${opp} AND black_id = ${me.id}) LIMIT 1`;
  const [p] = await db.sql<{ listed: boolean }>`SELECT (listed AND login IS NOT NULL) AS listed FROM players WHERE id = ${opp} AND deleted_at IS NULL`;
  if (!p) throw new HttpError(400, 'Tento hráč už aplikaci nepoužívá.');
  if (known.length || p.listed) return;
  // spojení pozvánkou (jeden druhému poslal odkaz a ten ho potvrdil)
  const invited = await db.sql`
    SELECT 1 FROM invites WHERE (inviter_id = ${opp} AND guest_id = ${me.id}) OR (inviter_id = ${me.id} AND guest_id = ${opp}) LIMIT 1`;
  if (!invited.length) throw new HttpError(400, 'Tento hráč výzvy od neznámých hráčů nepřijímá.');
}

async function assertCanInvite(me: Player, opp: string) {
  const rows = await db.sql<{ player_id: string }>`
    SELECT player_id FROM blocks WHERE (player_id = ${opp} AND blocked_id = ${me.id}) OR (player_id = ${me.id} AND blocked_id = ${opp})`;
  if (rows.some((r) => r.player_id === me.id)) throw new HttpError(400, 'Tohoto hráče máš zablokovaného. Nejdřív ho odblokuj.');
  if (rows.length) throw new HttpError(403, 'Tento hráč teď výzvy nepřijímá.');
}

// ---------- zápasy a turnaje ----------

interface EventRow {
  id: string;
  kind: 'match' | 'tournament';
  name: string;
  creator_id: string;
  status: 'open' | 'active' | 'finished';
  games_count: number;
  clock: string | null;
  move_limit_hours: number | null;
  invited_id: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

const MAX_TOURNAMENT_PLAYERS = 8;
const MATCH_LENGTHS = [2, 3, 4, 5, 6];

/** Uložené shrnutí rozboru hráče, nebo null. */
function parseShared(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Ověří shrnutí rozboru od klienta: čísla v mezích, momenty jen na hráčových tazích. Vrací text k uložení. */
function cleanShared(body: Record<string, unknown>, g: GameRow, color: 'w' | 'b'): string {
  const int = (v: unknown, max: number) => {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n) || n < 0 || n > max) throw new HttpError(400, 'Neplatné shrnutí rozboru.');
    return n;
  };
  const plies = pliesOf(g);
  const whiteStarts = g.start_fen.split(' ')[1] === 'w';
  // tah, po kterém vznikla pozice `ply`, zahrál bílý, když je (ply − 1) sudé a začínal bílý (a naopak)
  const moverOf = (ply: number) => (((ply - 1) % 2 === 0) === whiteStarts ? 'w' : 'b');
  const SAN = /^[A-Za-z0-9+#=\-]{2,8}$/;
  const moments = (Array.isArray(body.moments) ? body.moments : []).slice(0, 5).map((m: unknown) => {
    const o = (m ?? {}) as Record<string, unknown>;
    const ply = int(o.ply, plies);
    const cls = String(o.cls);
    const san = String(o.san ?? '');
    const best = o.best == null ? null : String(o.best);
    if (ply < 1 || moverOf(ply) !== color || !['blunder', 'mistake', 'inaccuracy'].includes(cls) || !SAN.test(san) || (best !== null && !SAN.test(best)))
      throw new HttpError(400, 'Neplatné shrnutí rozboru.');
    return { ply, cls, san, best };
  });
  return JSON.stringify({ acc: int(body.acc, 100), blunders: int(body.blunders, 200), mistakes: int(body.mistakes, 200), inaccuracies: int(body.inaccuracies, 200), moments });
}

function parseAnalysis(raw: string | null | undefined) {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as { ply: number; shapes: { orig: string; dest?: string; brush: string }[]; by: string; at: number };
  } catch {
    return null;
  }
}

async function loadEvent(id: string): Promise<EventRow> {
  const rows = await db.sql<EventRow>`SELECT * FROM events WHERE id = ${id.toUpperCase()}`;
  if (!rows.length) throw new HttpError(404, 'Zápas nebo turnaj s tímto kódem neexistuje.');
  return rows[0];
}

async function newEventId(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const id = randomCode(6);
    const rows = await db.sql`SELECT 1 FROM events WHERE id = ${id}`;
    if (!rows.length) return id;
  }
  throw new HttpError(500, 'Nepodařilo se vytvořit kód.');
}

/** Založí rovnou rozehranou partii mezi dvěma hráči (zápas, turnaj). */
async function insertActiveGame(e: EventRow, white: string, black: string, round: number, newId?: string): Promise<string> {
  const tc = e.clock ? TIME_CONTROLS[e.clock] : undefined;
  const clockMs = tc ? tc[0] * 60_000 : null;
  const incMs = tc ? tc[1] * 1000 : null;
  const id = newId ?? (await newGameId());
  await db.sql`
    INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen, status, move_limit_hours, turn_started_at,
      clock_initial_ms, clock_increment_ms, clock_w_ms, clock_b_ms, event_id, event_round, first_move_ms)
    VALUES (${id}, ${e.creator_id}, ${white}, ${black}, ${START}, ${START}, 'active', ${e.move_limit_hours}, NOW(),
      ${clockMs}, ${incMs}, ${clockMs}, ${clockMs}, ${e.id}, ${round}, ${clockMs != null ? FIRST_MOVE_MS : null})`;
  return id;
}

// rozpis a tabulka turnaje: netlify/lib/tournament.mts (znovu vyvezeno kvůli testům)
export { roundRobin, standings };


async function eventView(e: EventRow, me: Player) {
  const players = await db.sql<{ id: string; name: string; rating: number }>`
    SELECT p.id, p.name, p.rating FROM event_players ep JOIN players p ON p.id = ep.player_id
    WHERE ep.event_id = ${e.id} ORDER BY ep.joined_at`;
  const games = await db.sql<EventGame>`
    SELECT id, white_id, black_id, status, result, event_round, moves FROM games
    WHERE event_id = ${e.id} AND NOT (status = 'finished' AND result IS NULL)
    ORDER BY event_round, id`;
  const name = new Map(players.map((p) => [p.id, p.name]));
  const [inv] = e.invited_id ? await db.sql<{ name: string }>`SELECT name FROM players WHERE id = ${e.invited_id}` : [];
  return {
    id: e.id,
    kind: e.kind,
    name: e.name,
    status: e.status,
    gamesCount: e.games_count,
    clock: e.clock,
    moveLimitHours: e.move_limit_hours,
    isCreator: e.creator_id === me.id,
    joined: players.some((p) => p.id === me.id),
    invited: e.invited_id ? { id: e.invited_id, name: inv?.name ?? '?', me: e.invited_id === me.id } : null,
    players,
    games: games.map((g) => ({
      id: g.id,
      round: g.event_round,
      white: { id: g.white_id, name: name.get(g.white_id) ?? '?' },
      black: { id: g.black_id, name: name.get(g.black_id) ?? '?' },
      status: g.status,
      result: g.result,
      plies: g.moves ? g.moves.split(' ').length : 0,
      mine: g.white_id === me.id || g.black_id === me.id,
    })),
    standings: standings(players, games),
    createdAt: new Date(e.created_at).toISOString(),
  };
}

/**
 * Partie zápasu nebo turnaje zrušená před začátkem se hraje znovu se stejnými barvami (zrušená se v tabulce
 * ani v seznamu partií neukazuje). Vrací kód nové partie; když zápas mezitím skončil, nic nezakládá.
 */
async function replayEventGame(g: GameRow): Promise<string | null> {
  if (!g.event_id || !g.white_id || !g.black_id) return null;
  const [e] = await db.sql<EventRow>`SELECT * FROM events WHERE id = ${g.event_id}`;
  if (!e || e.status !== 'active') return null;
  const id = await newGameId();
  // Nejdřív si zrušená partie „zabere“ kód nové (stejné pole jako u odvety – hráč, který ji má otevřenou, se
  // dostane dál), teprve pak se nová založí. Ze souběžných požadavků tak uspěje jen jeden a partie nevznikne dvakrát.
  const claimed = await db.sql`
    UPDATE games SET rematch_id = ${id}, version = version + 1
    WHERE id = ${g.id} AND rematch_id IS NOT DISTINCT FROM ${g.rematch_id ?? null} RETURNING id`;
  if (!claimed.length) return null;
  await insertActiveGame(e, g.white_id, g.black_id, g.event_round ?? 1, id);
  return id;
}

/**
 * Zrušená partie zápasu bez nové partie (požadavek, který ji rušil, nedoběhl) by zápas zastavila – nová se
 * proto založí dodatečně, jakmile se na zrušenou partii někdo podívá.
 */
async function replayIfMissing(g: GameRow): Promise<boolean> {
  if (!g.event_id || g.status !== 'finished' || g.result || g.rematch_status) return false;
  return !!(await replayEventGame(g));
}

/**
 * Po skončení partie: v zápase založí další partii (nebo zápas ukončí), turnaj ukončí po poslední partii.
 * Partie zrušené před začátkem (bez výsledku) se nepočítají – místo nich se hraje nová (replayEventGame).
 */
async function advanceEvent(eventId: string) {
  const e = await loadEvent(eventId);
  if (e.status !== 'active') return;
  const games = await db.sql<EventGame>`
    SELECT id, white_id, black_id, status, result, event_round, moves FROM games
    WHERE event_id = ${e.id} AND NOT (status = 'finished' AND result IS NULL) ORDER BY event_round`;
  if (games.some((g) => g.status !== 'finished')) return;
  if (e.kind === 'tournament') {
    await db.sql`UPDATE events SET status = 'finished', updated_at = NOW() WHERE id = ${e.id} AND status = 'active'`;
    return;
  }
  const players = await db.sql<{ id: string; name: string; rating: number }>`
    SELECT p.id, p.name, p.rating FROM event_players ep JOIN players p ON p.id = ep.player_id WHERE ep.event_id = ${e.id}`;
  const table = standings(players, games);
  const half = e.games_count / 2;
  const decided = table.some((r) => r.points > half);
  if (decided || games.length >= e.games_count) {
    await db.sql`UPDATE events SET status = 'finished', updated_at = NOW() WHERE id = ${e.id} AND status = 'active'`;
    const winner = table[0].points > table[1]?.points ? table[0] : null;
    const body = winner
      ? `${winner.name} vyhrál(a) zápas ${fmtScore(table[0].points)} : ${fmtScore(table[1].points)}.`
      : `Zápas skončil nerozhodně ${fmtScore(table[0].points)} : ${fmtScore(table[1].points)}.`;
    await Promise.all(players.map((p) => notify(p.id, { title: `Konec zápasu ${e.name}`, body, gameId: '', url: `/#/online/z/${e.id}` }).catch(() => {})));
    return;
  }
  // další partie: barvy se prohodí
  const last = games[games.length - 1];
  const round = games.length + 1;
  const exists = await db.sql`
    SELECT 1 FROM games WHERE event_id = ${e.id} AND event_round = ${round} AND NOT (status = 'finished' AND result IS NULL)`;
  if (exists.length) return;
  const gid = await insertActiveGame(e, last.black_id, last.white_id, round);
  const score = `${table[0].name} ${fmtScore(table[0].points)} : ${fmtScore(table[1].points)} ${table[1].name}`;
  await Promise.all(
    players.map((p) =>
      notify(p.id, { title: `Zápas ${e.name}: ${round}. partie`, body: `Stav ${score}. ${round}. partie začíná, barvy se prohodily.`, gameId: gid }).catch(() => {}),
    ),
  );
}

const fmtScore = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n) || ''}½`);

async function eventRoutes(req: Request, parts: string[], body: Record<string, unknown>, me: Player, context: Context): Promise<Response> {
  const method = req.method;
  // GET /api/events – moje zápasy a turnaje
  if (parts.length === 1 && method === 'GET') {
    const rows = await db.sql<EventRow>`
      SELECT e.* FROM events e
      WHERE (e.creator_id = ${me.id} OR e.invited_id = ${me.id}
        OR EXISTS (SELECT 1 FROM event_players ep WHERE ep.event_id = e.id AND ep.player_id = ${me.id}))
        AND (e.status <> 'finished' OR e.updated_at > NOW() - INTERVAL '30 days')
      ORDER BY e.updated_at DESC LIMIT 30`;
    return Response.json({ events: await Promise.all(rows.map((e) => eventView(e, me))) });
  }
  // POST /api/events – založit zápas {kind:'match', gamesCount, clock|moveLimitHours, opponent?} nebo turnaj {kind:'tournament', name, moveLimitHours}
  if (parts.length === 1 && method === 'POST') {
    const kind = body.kind === 'tournament' ? 'tournament' : 'match';
    const tc = kind === 'match' && typeof body.clock === 'string' && TIME_CONTROLS[body.clock] ? String(body.clock) : null;
    // v turnaji běží všechny partie najednou – hodiny by nedávaly smysl, jen limit na tah
    // bez hodin vždy limit na tah (výchozí 72 h): partii bez jakéhokoli času hodinová kontrola nevidí a jeden
    // nepřítomný hráč by zablokoval celý zápas nebo turnaj (druhá kontrola, S9)
    const limit = tc ? null : MOVE_LIMITS.includes(Number(body.moveLimitHours)) ? Number(body.moveLimitHours) : 72;
    const count = kind === 'match' ? (MATCH_LENGTHS.includes(Number(body.gamesCount)) ? Number(body.gamesCount) : 3) : 1;
    let invited: string | null = null;
    if (kind === 'match' && body.opponent) {
      const opp = String(body.opponent);
      if (!/^[0-9a-f-]{36}$/i.test(opp) || opp === me.id) throw new HttpError(400, 'Neplatný hráč.');
      await assertChallengeable(me, opp);
      await assertCanInvite(me, opp);
      invited = opp;
    }
    const rawName = String(body.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
    const name = rawName || (kind === 'match' ? `Zápas na ${count} partie` : `Turnaj ${new Date().toLocaleDateString('cs-CZ')}`);
    const [{ n: openEvents }] = await db.sql<{ n: number }>`SELECT COUNT(*)::int AS n FROM events WHERE creator_id = ${me.id} AND status = 'open'`;
    if (openEvents >= OPEN_WAITING_GAMES) throw new HttpError(429, 'Máš otevřeno příliš mnoho zápasů a turnajů. Některý nejdřív zruš.');
    const id = await newEventId();
    await db.sql`
      INSERT INTO events (id, kind, name, creator_id, games_count, clock, move_limit_hours, invited_id)
      VALUES (${id}, ${kind}, ${name}, ${me.id}, ${count}, ${tc}, ${limit}, ${invited})`;
    await db.sql`INSERT INTO event_players (event_id, player_id) VALUES (${id}, ${me.id})`;
    if (invited && (await invitePushAllowed(me.id, invited)))
      context.waitUntil(
        notify(invited, { title: 'Výzva na zápas', body: `${me.name} tě vyzývá na zápas na ${count} partie.`, gameId: '', url: `/#/online/z/${id}` }).catch(
          (e) => console.error(e),
        ),
      );
    return Response.json(await eventView(await loadEvent(id), me), { status: 201 });
  }
  const e = await loadEvent(parts[1]);
  const action = parts[2];
  if (!action && method === 'GET') return Response.json(await eventView(e, me));
  if (method !== 'POST') throw new HttpError(405, 'Nepovolená metoda.');
  const joined = (await db.sql`SELECT 1 FROM event_players WHERE event_id = ${e.id} AND player_id = ${me.id}`).length > 0;
  switch (action) {
    case 'join': {
      if (joined) break;
      if (e.status !== 'open') throw new HttpError(409, 'Přihlášky už jsou uzavřené.');
      if (e.invited_id && e.invited_id !== me.id) throw new HttpError(403, 'Tahle výzva je pro jiného hráče.');
      // zápas jeden na jednoho: zablokovaný hráč se k autorovi nepřipojí (do turnaje pro víc hráčů ano)
      if (e.kind === 'match') await assertCanInvite(me, e.creator_id);
      // Souběh dvou připojení (druhá kontrola, S10): místo „spočítat a pak vložit“ rozhoduje jeden dotaz.
      // Zápas: kdo první přepne stav z open na active, ten hraje; druhý dostane „plno“ a mezi hráče se nezapíše.
      // Turnaj: hráč se vloží jen, dokud je jich pod stropem.
      if (e.kind === 'match') {
        // zápas začíná hned, jakmile jsou dva – barvy první partie losem
        const upd = await db.sql`UPDATE events SET status = 'active', updated_at = NOW() WHERE id = ${e.id} AND status = 'open' RETURNING id`;
        if (!upd.length) throw new HttpError(409, 'Už je plno.');
        await db.sql`INSERT INTO event_players (event_id, player_id) VALUES (${e.id}, ${me.id}) ON CONFLICT DO NOTHING`;
        if (upd.length) {
          const [w, b] = Math.random() < 0.5 ? [e.creator_id, me.id] : [me.id, e.creator_id];
          const gid = await insertActiveGame(e, w, b, 1);
          context.waitUntil(
            notify(e.creator_id, { title: `Zápas ${e.name}`, body: `${me.name} přijal(a) zápas. 1. partie začíná!`, gameId: gid }).catch(() => {}),
          );
        }
      } else {
        const added = await db.sql`
          INSERT INTO event_players (event_id, player_id)
          SELECT ${e.id}, ${me.id} WHERE (SELECT COUNT(*) FROM event_players WHERE event_id = ${e.id}) < ${MAX_TOURNAMENT_PLAYERS}
          ON CONFLICT DO NOTHING RETURNING player_id`;
        if (!added.length) throw new HttpError(409, 'Už je plno.');
        context.waitUntil(
          notify(e.creator_id, { title: `Turnaj ${e.name}`, body: `${me.name} se přihlásil(a) do turnaje.`, gameId: '', url: `/#/online/z/${e.id}` }).catch(
            () => {},
          ),
        );
      }
      break;
    }
    case 'start': {
      if (e.kind !== 'tournament' || e.creator_id !== me.id) throw new HttpError(403, 'Turnaj může spustit jen pořadatel.');
      if (e.status !== 'open') throw new HttpError(409, 'Turnaj už běží.');
      const ps = await db.sql<{ player_id: string }>`SELECT player_id FROM event_players WHERE event_id = ${e.id} ORDER BY joined_at`;
      if (ps.length < 3) throw new HttpError(409, 'Na turnaj jsou potřeba aspoň 3 hráči.');
      const upd = await db.sql`UPDATE events SET status = 'active', updated_at = NOW() WHERE id = ${e.id} AND status = 'open' RETURNING id`;
      if (!upd.length) break;
      const rounds = roundRobin(ps.map((p) => p.player_id));
      for (const [r, pairs] of rounds.entries()) for (const [w, b] of pairs) await insertActiveGame(e, w, b, r + 1);
      for (const p of ps)
        if (p.player_id !== me.id)
          context.waitUntil(
            notify(p.player_id, { title: `Turnaj ${e.name} začal`, body: `Hraješ ${ps.length - 1} partií, všechny najednou. Hodně štěstí!`, gameId: '', url: `/#/online/z/${e.id}` }).catch(
              () => {},
            ),
          );
      break;
    }
    case 'cancel': {
      if ((e.creator_id !== me.id && e.invited_id !== me.id) || e.status !== 'open') throw new HttpError(409, 'Už nelze zrušit.');
      await db.sql`DELETE FROM events WHERE id = ${e.id} AND status = 'open'`;
      return Response.json({ deleted: true });
    }
    case 'leave': {
      if (!joined || e.status !== 'open' || e.creator_id === me.id) throw new HttpError(409, 'Odhlásit se nejde.');
      await db.sql`DELETE FROM event_players WHERE event_id = ${e.id} AND player_id = ${me.id}`;
      break;
    }
    default:
      throw new HttpError(404, 'Neznámá akce.');
  }
  return Response.json(await eventView(await loadEvent(e.id), me));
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
      // v partii na hodiny jsou oba hráči u aplikace – upozornění na každý tah by obtěžovalo
      if (g.clock_initial_ms != null && g.status !== 'finished') return;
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
    case 'takeback-ask':
      body = `${n} žádá o vrácení tahu.`;
      break;
    case 'takeback-accept':
      body = `${n} ti povolil(a) vrátit tah. Jsi na tahu.`;
      break;
    case 'takeback-decline':
      body = `${n} vrácení tahu nepovolil(a). Partie pokračuje.`;
      break;
    case 'draw-accept':
      title = 'Remíza';
      body = `${n} přijal(a) remízu.`;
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
- Odpovídáš jen na otázky o šachu a o tréninku šachu. Na jiná témata vlídně odmítni jednou větou.
- Když dostaneš profil hráče, používej ho jako paměť trenéra: odkaž na opakující se chybu nebo zápis z deníku („stejně jako minulý týden…“), jen když se to k otázce opravdu hodí. Profil nevypisuj a nic si k němu nedomýšlej.`;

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

/** Vrátí započítaný dotaz (když se spojení s AI nepovedlo). */
async function refundAiUse(playerId: string) {
  try {
    await db.sql`UPDATE ai_usage SET count = GREATEST(count - 1, 0) WHERE player_id = ${playerId} AND day = CURRENT_DATE`;
  } catch (e) {
    console.error('coach refund', e);
  }
}

// ---------- AI trenér jen pro pozvané ----------
// Aplikace je veřejná, ale AI trenér stojí peníze. Proto funguje jen s přístupovým kódem, který majitel
// nastaví v proměnné prostředí AI_ACCESS_CODES (víc kódů oddělených čárkou nebo novým řádkem; před kód
// lze dát popisek „jmeno:kod“, aby bylo jasné, čí je – odebráním řádku se přístup zruší).
// Bez nastavené proměnné je AI trenér vypnutý pro všechny.

const AI_CODE_MIN = 8;
const AI_CODE_TRIES = 10;

function aiCodes(): string[] {
  return (Netlify.env.get('AI_ACCESS_CODES') ?? '')
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .map((x) => (x.includes(':') ? x.slice(x.indexOf(':') + 1).trim() : x))
    .filter((x) => x.length >= AI_CODE_MIN);
}

/** Ověří přístupový kód k AI trenérovi; chybné pokusy jednoho hráče jsou omezené (hádání kódu). */
async function checkAiAccess(raw: unknown, playerId: string) {
  const codes = aiCodes();
  if (!codes.length) throw new HttpError(403, 'AI trenér je vypnutý.');
  const code = typeof raw === 'string' ? raw.trim() : '';
  if (!code) throw new HttpError(403, 'AI trenér je jen pro pozvané. Přístupový kód zadej v Nastavení.');
  // Počítadlo pokusů patří hráči, ne adrese: někdo jiný na stejné síti majiteli přístup nezamkne
  // a střídání adres limit neobejde. (Zakládání nových hráčů omezuje limit na adresu výš.)
  // Pokus se započítá předem jedním příkazem (souběžné hádání limit neobejde) a po úspěchu se vrátí.
  const who = await sha256(`aicode:${playerId}`);
  let counted = false;
  let tries = 0;
  try {
    await ensureSignupTable();
    const [row] = await db.sql<{ count: number }>`
      INSERT INTO signup_usage (ip_hash, day, count) VALUES (${who}, CURRENT_DATE, 1)
      ON CONFLICT (ip_hash, day) DO UPDATE SET count = signup_usage.count + 1
      RETURNING count`;
    tries = row?.count ?? 0;
    counted = true;
  } catch (e) {
    console.error('ai code tries', e);
  }
  if (tries > AI_CODE_TRIES) throw new HttpError(429, 'Příliš mnoho chybných pokusů o kód. Zkus to zítra.');
  // porovnávají se otisky stejné délky, ne samotné kódy
  const given = await sha256(`ai:${code}`);
  let ok = false;
  for (const c of codes) if ((await sha256(`ai:${c}`)) === given) ok = true;
  if (!ok) throw new HttpError(403, 'Přístupový kód k AI trenérovi neplatí.');
  if (counted) {
    try {
      await db.sql`UPDATE signup_usage SET count = GREATEST(count - 1, 0) WHERE ip_hash = ${who} AND day = CURRENT_DATE`;
    } catch (e) {
      console.error('ai code tries', e);
    }
  }
}

async function coach(body: Record<string, unknown>, me: Player): Promise<Response> {
  await checkAiAccess(body.code, me.id);
  if (!Netlify.env.get('ANTHROPIC_API_KEY'))
    throw new HttpError(503, 'AI trenér zatím není na serveru zapnutý.');
  const context = clip(body.context, 6000);
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
  const question = clip(body.question, 600).trim();
  const profile = clip(body.profile, 1500).trim();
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
    content: `${profile ? `Profil hráče (dlouhodobá data z aplikace):\n${profile}\n\n` : ''}Kontext z aplikace (pozice a analýza enginu Stockfish):\n${context}\n\nOtázka hráče (${me.name}): ${question}`,
  });

  anthropicClient ??= new Anthropic();
  const stream = anthropicClient.messages.stream({
    model: COACH_MODEL,
    max_tokens: 4000,
    system: [{ type: 'text', text: COACH_SYSTEM, cache_control: { type: 'ephemeral' } }],
    // rozbor celé partie a týdenní zpráva si zaslouží víc přemýšlení, rychlé otázky stačí s nízkým úsilím
    output_config: { effort: body.kind === 'game' || body.kind === 'week' ? 'medium' : 'low' },
    messages,
  });

  const encoder = new TextEncoder();
  let cancelled = false;
  let sent = 0;
  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            sent += event.delta.text.length;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === 'refusal')
          controller.enqueue(encoder.encode('\n\nNa tohle ti bohužel neodpovím. Zeptej se mě na něco jiného ze šachu.'));
        else if (final.stop_reason === 'max_tokens') controller.enqueue(encoder.encode(' …'));
      } catch (e) {
        // čtenář odešel (zavřel stránku, zrušil dotaz) – není co hlásit ani vracet
        if (cancelled) return;
        console.error('coach', e);
        // dotaz, na který AI vůbec neodpověděla, se do denního limitu nepočítá
        if (!sent) await refundAiUse(me.id);
        controller.enqueue(
          encoder.encode(
            `\n\n[Trenér se teď nemůže spojit s AI. Zkus to za chvíli.${sent ? '' : ' Tento dotaz se ti do limitu nepočítá.'}]`,
          ),
        );
      }
      controller.close();
    },
    cancel() {
      cancelled = true;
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

// ---------- Synchronizace mezi zařízeními ----------

const SYNC_KEY = /^sachmat\.[A-Za-z]{1,30}$/;
const SYNC_EXCLUDED = new Set(['sachmat.online', 'sachmat.sync', 'sachmat.build', 'sachmat.pushOff', 'sachmat.installHint', 'sachmat.onlineCache']);
const SYNC_MAX_VALUE = 1_500_000;
/** nejvíc klíčů v jednom požadavku a nejvíc různých klíčů jednoho hráče celkem */
// Aplikace má kolem 75 synchronizovaných klíčů; strop 80 by další funkce tiše rozbily (druhá kontrola, S12).
// Test tests/syncKeys.test.ts hlídá, že počet klíčů v aplikaci má k těmto stropům rezervu.
const SYNC_MAX_KEYS = 150;
const SYNC_MAX_TOTAL = 200;

async function syncPull(me: Player, since: string | null) {
  const sinceDate = since && !Number.isNaN(Date.parse(since)) ? new Date(since) : new Date(0);
  // Jeden dotaz vrátí čas serveru i změněné klíče. NOW() je začátek dotazu, takže co se zapíše až během něj,
  // má pozdější čas a příště se stáhne znovu (dvojí doručení nevadí, vynechání ano).
  const rows = await db.sql<{ now: Date; key: string | null; value: string | null; updated_at: Date | null }>`
    SELECT NOW() AS now, pd.key, pd.value, pd.updated_at
    FROM (SELECT 1) AS one
    LEFT JOIN player_data pd ON pd.player_id = ${me.id} AND pd.updated_at > ${sinceDate}`;
  return {
    serverTime: new Date(rows[0].now).toISOString(),
    items: rows
      .filter((r) => r.key !== null)
      .map((r) => ({ key: r.key!, value: r.value!, updatedAt: new Date(r.updated_at!).toISOString() })),
  };
}

/**
 * Uloží změněné klíče. Klíč, který mezitím změnilo jiné zařízení, se nepřepíše – vrátí se jako konflikt
 * a zařízení ho nejdřív sloučí. „Mezitím“ = po verzi, kterou zařízení zná: `base` u položky (čas zápisu,
 * který zařízení dostalo při stažení nebo při svém posledním zápisu), u starších klientů společný `base`
 * (čas posledního stažení). Časy se porovnávají na milisekundy – přesněji je klient nezná.
 * Příliš velká položka se přeskočí (vrátí se v `rejected`) a ostatní se uloží.
 */
/**
 * Stažení i odeslání jedním požadavkem (novější klient): polovina cest na server.
 * Nejdřív se přečte, co se změnilo jinde od `since`, teprve pak se zapíšou změny tohoto zařízení –
 * vlastní zápisy se tak nevracejí zpět a u konfliktu klient dostane hodnotu, se kterou má slučovat.
 */
async function syncBoth(me: Player, items: unknown, since: unknown) {
  const pulled = await syncPull(me, typeof since === 'string' ? since : null);
  const pushed = Array.isArray(items) && items.length ? await syncPush(me, items, null) : { saved: [], conflicts: [], times: {}, rejected: [] };
  return { ...pushed, serverTime: pulled.serverTime, pulled: pulled.items };
}

async function syncPush(me: Player, items: unknown, base: unknown) {
  if (!Array.isArray(items) || items.length > SYNC_MAX_KEYS) throw new HttpError(400, 'Neplatná data.');
  const parseDate = (v: unknown): Date | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v) : null);
  const list: { key: string; value: string; base: Date | null }[] = [];
  const rejected: string[] = [];
  for (const it of items as { key?: unknown; value?: unknown; base?: unknown }[]) {
    const key = String(it?.key ?? '');
    const value = it?.value;
    if (!SYNC_KEY.test(key) || SYNC_EXCLUDED.has(key)) throw new HttpError(400, `Klíč ${key} nelze synchronizovat.`);
    if (typeof value !== 'string') throw new HttpError(400, 'Neplatná data.');
    if (value.length > SYNC_MAX_VALUE) rejected.push(key);
    else list.push({ key, value, base: parseDate(it.base) });
  }
  // dřív jedna velká položka odmítla celou dávku; když nezbývá nic jiného, chyba zůstává
  if (rejected.length && !list.length) throw new HttpError(413, 'Data jsou příliš velká.');
  const existing = await db.sql<{ key: string }>`SELECT key FROM player_data WHERE player_id = ${me.id}`;
  const known = new Set(existing.map((r) => r.key));
  if (known.size + list.filter((it) => !known.has(it.key)).length > SYNC_MAX_TOTAL) throw new HttpError(400, 'Příliš mnoho dat.');
  const baseDate = parseDate(base) ?? new Date(0);
  const saved: string[] = [];
  const conflicts: string[] = [];
  const times: Record<string, string> = {};
  // každý klíč je samostatný zápis (různé řádky) → mohou běžet souběžně, ne jeden po druhém
  const results = await Promise.all(
    list.map(
      (it) => db.sql<{ key: string; updated_at: Date }>`
      INSERT INTO player_data (player_id, key, value, updated_at)
      VALUES (${me.id}, ${it.key}, ${it.value}, clock_timestamp())
      ON CONFLICT (player_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = clock_timestamp()
      WHERE date_trunc('milliseconds', player_data.updated_at) <= ${it.base ?? baseDate}
      RETURNING key, updated_at`,
    ),
  );
  list.forEach((it, i) => {
    const rows = results[i];
    if (rows.length) {
      saved.push(it.key);
      times[it.key] = new Date(rows[0].updated_at).toISOString();
    } else conflicts.push(it.key);
  });
  return { saved, conflicts, times, rejected };
}

/**
 * Kód pro propojení dalšího zařízení (platí 10 minut, jednorázový). Hráč s účtem musí zadat heslo –
 * jinak by kdokoli s tokenem jednoho zařízení (třeba zapomenuté přihlášení na cizím počítači) mohl
 * vyrábět další přihlášená zařízení a hádat heslo z každého zvlášť.
 */
async function createLinkCode(me: Player, body: Record<string, unknown>, tokenHash: string) {
  const row = await accountById(me.id);
  if (row.login && row.pw_hash) await confirmPassword({ id: row.id, pw_hash: row.pw_hash }, body.password, tokenHash);
  await db.sql`DELETE FROM link_codes WHERE player_id = ${me.id} OR expires_at < NOW()`;
  for (let i = 0; i < 5; i++) {
    const code = randomCode(6);
    const rows = await db.sql<{ expires_at: Date }>`
      INSERT INTO link_codes (code, player_id, expires_at) VALUES (${code}, ${me.id}, NOW() + INTERVAL '10 minutes')
      ON CONFLICT (code) DO NOTHING RETURNING expires_at`;
    if (rows.length) return { code, expiresAt: new Date(rows[0].expires_at).toISOString() };
  }
  throw new HttpError(500, 'Kód se nepodařilo vytvořit.');
}

async function claimLinkCode(raw: unknown, ua: string | null) {
  const code = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) throw new HttpError(400, 'Kód má 6 znaků.');
  const rows = await db.sql<{ player_id: string }>`
    DELETE FROM link_codes l USING players p
    WHERE l.code = ${code} AND l.expires_at > NOW() AND p.id = l.player_id AND p.deleted_at IS NULL
    RETURNING l.player_id`;
  if (!rows.length) throw new HttpError(404, 'Kód neplatí. Vytvoř na druhém zařízení nový.');
  const token = await deviceToken(rows[0].player_id, ua);
  const [p] = await db.sql<Player>`SELECT id, name FROM players WHERE id = ${rows[0].player_id}`;
  return { id: p.id, name: p.name, token };
}

// ---------- Účet: přihlášení jménem a heslem ----------
// Účet je nepovinný. Jméno a heslo patří k existujícímu hráči (zakládá se na zařízení, které hráč už používá),
// přihlášení na dalším zařízení mu přidá vlastní token v player_tokens – stejně jako propojení kódem.
// Hesla ani kódy se nikam nezapisují (ani do logu); v databázi jsou jen otisky.

/** scrypt podle doporučení OWASP: N = 2^17, r = 8, p = 1 (128 MiB paměti; jeden otisk ~0,3 s na běžném 4jádrovém stroji). */
const SCRYPT_N = 2 ** 17;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;
/**
 * Okno a limity pokusů. Limity jsou schválně rozdělené tak, aby útočník, který zná jen jméno, nemohl
 * pokusy zablokovat přihlášení majiteli účtu:
 * - přihlášení: 10 chyb na dvojici (jméno, adresa), 30 z jedné adresy na jakákoli jména a 100 na jedno jméno
 *   ze všech adres dohromady (pojistka proti hádání z mnoha adres – z jedné adresy se k ní útočník nedostane),
 * - obnova kódem: jen limit na adresu (záchranný kód má 100 bitů, hádat se nedá),
 * - ověření hesla u změn účtu: na hráče a token zařízení (kdo token nemá, ho nevyčerpá).
 * Adresa IPv6 se počítá po sítích /64 (jedna domácnost jich má jinak k dispozici biliony).
 */
const AUTH_WINDOW = '15 minutes';
const LOGIN_FAILS_PER_LOGIN_IP = 10;
const LOGIN_FAILS_PER_IP = 30;
const LOGIN_FAILS_PER_LOGIN = 100;
const RECOVER_PER_IP = 20;
const CONFIRM_FAILS_PER_DEVICE = 10;
/** zakládání účtů z jedné adresy (každý pokus, i s obsazeným jménem – proti zjišťování jmen) */
const REGISTER_PER_IP = 20;
const BAD_LOGIN = 'Špatné jméno nebo heslo.';
const BAD_RECOVERY = 'Špatné jméno nebo záchranný kód.';
const TOO_MANY = 'Příliš mnoho pokusů, zkus to za chvíli.';
/** Jak dlouho platí dočasné heslo od správce (a jen na jedno přihlášení). */
const TEMP_PASSWORD_VALID = '72 hours';
const TEMP_EXPIRED = 'Dočasné heslo od správce už neplatí (platí 72 hodin). Požádej o nové, nebo použij záchranný kód.';

function scryptAsync(password: string, salt: Buffer, n: number, r: number, p: number, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, keylen, { N: n, r, p, maxmem: 256 * n * r }, (e, key) => (e ? reject(e) : resolve(key))),
  );
}

/** Otisk hesla ve tvaru `scrypt$N$r$p$sůl$otisk` (sůl a otisk v base64). */
async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, SCRYPT_KEYLEN);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** Ověří heslo proti uloženému otisku (parametry bere z otisku, porovnává v konstantním čase). */
async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  // rozumné meze, ať poškozený záznam nezahltí funkci
  if (!(n >= 2 ** 10 && n <= 2 ** 20 && (n & (n - 1)) === 0 && r >= 1 && r <= 32 && p >= 1 && p <= 16)) return false;
  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (!salt.length || expected.length < 16) return false;
  const got = await scryptAsync(password, salt, n, r, p, expected.length);
  return timingSafeEqual(got, expected);
}

/**
 * Otisk, se kterým se porovnává heslo neexistujícího účtu (odpověď trvá stejně dlouho jako u existujícího,
 * i hned po startu funkce). Spočítaný jednou předem z náhodného hesla, které nikdo nezná.
 */
const DUMMY_HASH = 'scrypt$131072$8$1$zfZdu+kO7bXzTHo2ykvAlg==$XHrr6qdFBUm8hzakvQbIVfHDywjdqkvhT2TWVfQryTk=';

const recoveryHash = (code: string) => sha256(`recovery:${code}`);

/** Porovnání dvou otisků (hex) v konstantním čase. */
function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Klíč adresy pro limity: IPv4 celá, IPv6 jen síť /64 (prvních 64 bitů). Adresa IPv4 zapsaná jako IPv6
 * (::ffff:1.2.3.4) se bere jako IPv4. Vrací null, když adresa chybí.
 */
export function ipKey(ip: string | undefined | null): string | null {
  let s = String(ip ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith('[')) s = s.slice(1, s.indexOf(']') > 0 ? s.indexOf(']') : undefined);
  s = s.replace(/%.*$/, '');
  if (!s.includes(':')) return s;
  const mapped = s.match(/^::(?:ffff:(?:0:)?)?(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  // IPv4 na konci IPv6 adresy → dvě skupiny hex
  s = s.replace(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/, (_, a, b, c, d) =>
    `${((+a << 8) | +b).toString(16)}:${((+c << 8) | +d).toString(16)}`,
  );
  const halves = s.split('::');
  if (halves.length > 2) return s;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const groups = halves.length === 2 ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return `${groups
    .slice(0, 4)
    .map((g) => (parseInt(g, 16) || 0).toString(16))
    .join(':')}::/64`;
}

interface Bucket {
  kind: string;
  key: string;
  limit: number;
}

async function bucket(kind: string, id: string, limit: number): Promise<Bucket> {
  return { kind, key: await sha256(`auth:${kind}:${id}`), limit };
}

/**
 * Smí hráč poslat dalšímu hráči upozornění s pozvánkou? Nabídka → zrušení → nabídka jinak posílá upozornění bez
 * omezení (druhá kontrola, S8). Akce sama proběhne vždy; nad stropem jen neodejde upozornění.
 */
async function invitePushAllowed(from: string, to: string): Promise<boolean> {
  try {
    const key = `${from}:${to}`;
    await db.sql`INSERT INTO auth_attempts (kind, key) VALUES ('invite', ${key})`;
    const [{ n }] = await db.sql<{ n: number }>`
      SELECT COUNT(*)::int AS n FROM auth_attempts WHERE kind = 'invite' AND key = ${key} AND at > NOW() - ${AUTH_WINDOW}::interval`;
    return n <= INVITE_PUSHES;
  } catch (e) {
    console.error('invitePushAllowed', e);
    return true;
  }
}

/**
 * Započítá pokus do všech košů (předem, aby souběžné hádání limit neobešlo) a vyhodí 429, když je některý
 * nad limitem. Vrací `clear(kind)` (vynuluje koš) a `refund(kind)` (vrátí tento jeden pokus) pro úspěch.
 */
async function takeAttempts(buckets: Bucket[]) {
  // nejdřív zápis, pak (samostatným dotazem) počet: souběžné pokusy se tak navzájem vidí
  const counts = await Promise.all(
    buckets.map(async (b) => {
      await db.sql`INSERT INTO auth_attempts (kind, key) VALUES (${b.kind}, ${b.key})`;
      const [{ n }] = await db.sql<{ n: number }>`
        SELECT COUNT(*)::int AS n FROM auth_attempts
        WHERE kind = ${b.kind} AND key = ${b.key} AND at > NOW() - ${AUTH_WINDOW}::interval`;
      return n;
    }),
  );
  // úklid starých pokusů (občas)
  if (Math.random() < 0.05) await db.sql`DELETE FROM auth_attempts WHERE at < NOW() - INTERVAL '1 day'`;
  if (buckets.some((b, i) => counts[i] > b.limit)) throw new HttpError(429, TOO_MANY);
  const find = (kind: string) => buckets.find((b) => b.kind === kind);
  return {
    async clear(kind: string) {
      const b = find(kind);
      if (b) await db.sql`DELETE FROM auth_attempts WHERE kind = ${b.kind} AND key = ${b.key}`;
    },
    async refund(kind: string) {
      const b = find(kind);
      if (b)
        await db.sql`
          DELETE FROM auth_attempts WHERE ctid IN (
            SELECT ctid FROM auth_attempts WHERE kind = ${b.kind} AND key = ${b.key} ORDER BY at DESC LIMIT 1)`;
    },
  };
}

/**
 * Odhlásí všechna ostatní zařízení hráče: zruší jejich tokeny (i původní token u hráče, když to není
 * `keepHash`), nepoužité kódy pro propojení a odběry upozornění kromě `keepEndpoint`.
 */
async function revokeOtherSessions(playerId: string, keepHash: string | null, keepEndpoint = '') {
  // ještě nepřestěhovaný původní token (aktuální zařízení ho mít nemůže – auth ho přestěhuje); nejdřív on,
  // aby ho souběžný požadavek nestihl přestěhovat do player_tokens až po jejich smazání
  await db.sql`UPDATE players SET token_hash = NULL WHERE id = ${playerId} AND token_hash IS NOT NULL`;
  await db.sql`DELETE FROM player_tokens WHERE player_id = ${playerId} AND token_hash <> ${keepHash ?? ''}`;
  await db.sql`DELETE FROM link_codes WHERE player_id = ${playerId}`;
  await db.sql`DELETE FROM push_subscriptions WHERE player_id = ${playerId} AND endpoint <> ${keepEndpoint}`;
}

/**
 * Kolik dalších zařízení (tokenů) má hráč kromě tohoto. Nepřestěhovaný původní token hráče s účtem se nepočítá –
 * po odhlášení tam zůstával náhodný otisk, který nikdo nepoužívá (a počet je potřeba jen při zakládání účtu).
 */
async function otherDevices(playerId: string, tokenHash: string): Promise<number> {
  const [{ n }] = await db.sql<{ n: number }>`
    SELECT COUNT(*)::int AS n FROM player_tokens WHERE player_id = ${playerId} AND token_hash <> ${tokenHash}`;
  return n;
}

interface AccountRow {
  id: string;
  name: string;
  login: string | null;
  pw_hash: string | null;
  recovery_hash: string | null;
  /** dočasné heslo od správce: 'new' / 'used' (podruhé se jím přihlásit nejde), jinak null */
  pw_temp: string | null;
}

async function accountById(id: string): Promise<AccountRow> {
  const [row] = await db.sql<AccountRow>`SELECT id, name, login, pw_hash, recovery_hash, pw_temp FROM players WHERE id = ${id}`;
  if (!row) throw new HttpError(401, 'Neznámý hráč.');
  return row;
}

/** Účet podle jména (jméno je už normalizované); příliš dlouhé jméno se ani nehledá. */
async function accountByLogin(login: string): Promise<AccountRow | undefined> {
  const n = [...login].length;
  if (!n || n > LOGIN_MAX) return undefined;
  const [row] = await db.sql<AccountRow>`SELECT id, name, login, pw_hash, recovery_hash, pw_temp FROM players WHERE login = ${login}`;
  return row;
}

/** Hráč s účtem (pro akce, které bez účtu nedávají smysl). */
async function requireAccount(me: Player): Promise<AccountRow & { login: string; pw_hash: string }> {
  const row = await accountById(me.id);
  if (!row.login || !row.pw_hash) throw new HttpError(400, 'Toto zařízení není přihlášené k účtu.');
  return row as AccountRow & { login: string; pw_hash: string };
}

/**
 * Ověří heslo přihlášeného hráče (změna hesla, nový kód, odhlášení ostatních, kód pro propojení).
 * Limit pokusů je na hráče a token tohoto zařízení – kdo zná jen jméno účtu, ho vyčerpat nemůže.
 */
async function confirmPassword(row: { id: string; pw_hash: string }, raw: unknown, tokenHash: string) {
  const password = normalizePassword(raw);
  if (!password) throw new HttpError(400, 'Zadej heslo.');
  const attempt = await takeAttempts([await bucket('confirm', `${row.id}|${tokenHash}`, CONFIRM_FAILS_PER_DEVICE)]);
  if ([...password].length > PASSWORD_MAX || !(await verifyPassword(password, row.pw_hash)))
    throw new HttpError(403, 'Heslo nesouhlasí.');
  await attempt.clear('confirm');
}

function newPasswordOrThrow(raw: unknown, login: string): string {
  const password = normalizePassword(raw);
  const problem = passwordProblem(password, login);
  if (problem) throw new HttpError(400, problem);
  return password;
}

/** Token pro další zařízení hráče (přihlášení, propojení kódem, nový hráč); popisek z User-Agent. */
async function deviceToken(playerId: string, ua: string | null): Promise<string> {
  const token = randomToken();
  await db.sql`
    INSERT INTO player_tokens (token_hash, player_id, label, last_seen_at)
    VALUES (${await sha256(token)}, ${playerId}, ${deviceLabel(ua)}, NOW())`;
  return token;
}

const isUniqueViolation = (e: unknown) =>
  (e as { code?: string })?.code === '23505' || /duplicate key|unique/i.test(String((e as Error)?.message ?? ''));

/** POST /api/account/register – připojí jméno a heslo k hráči tohoto zařízení (data zůstávají). */
async function accountRegister(body: Record<string, unknown>, me: Player, ip: string | undefined, tokenHash: string) {
  const login = normalizeLogin(body.login);
  const loginErr = loginProblem(login);
  if (loginErr) throw new HttpError(400, loginErr);
  const password = newPasswordOrThrow(body.password, login);
  const ik = ipKey(ip);
  if (ik) await takeAttempts([await bucket('reg', ik, REGISTER_PER_IP)]);
  const current = await accountById(me.id);
  if (current.login) throw new HttpError(409, `Toto zařízení už je přihlášené k účtu „${current.login}“.`);
  const [taken] = await db.sql`SELECT 1 FROM players WHERE login = ${login}`;
  if (taken) throw new HttpError(409, 'Toto jméno už někdo používá.');
  const code = newRecoveryCode();
  const pwHash = await hashPassword(password);
  let rows: unknown[];
  try {
    rows = await db.sql`
      UPDATE players SET login = ${login}, pw_hash = ${pwHash}, recovery_hash = ${await recoveryHash(code)}, pw_changed_at = NOW()
      WHERE id = ${me.id} AND login IS NULL RETURNING id`;
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, 'Toto jméno už někdo používá.');
    throw e;
  }
  if (!rows.length) throw new HttpError(409, 'Toto zařízení už je přihlášené k účtu.');
  // K hráči můžou být připojená další zařízení (propojená kódem). Účet patří i jim – a kdo ho zakládá
  // na propojeném zařízení, může pak ostatní odhlásit. Aplikace na ně proto upozorní.
  return { login, recoveryCode: formatRecoveryCode(code), otherDevices: await otherDevices(me.id, tokenHash) };
}

/** POST /api/account/login – bez přihlášení; nové zařízení dostane vlastní token. */
async function accountLogin(body: Record<string, unknown>, ip: string | undefined, ua: string | null) {
  const login = normalizeLogin(body.login);
  const password = normalizePassword(body.password);
  if (!login || !password) throw new HttpError(400, 'Zadej jméno i heslo.');
  const ik = ipKey(ip);
  const attempt = await takeAttempts([
    await bucket('login-ip', `${login}|${ik ?? ''}`, LOGIN_FAILS_PER_LOGIN_IP),
    await bucket('login', login, LOGIN_FAILS_PER_LOGIN),
    ...(ik ? [await bucket('ip', ik, LOGIN_FAILS_PER_IP)] : []),
  ]);
  const row = await accountByLogin(login);
  // neznámé jméno: stejně dlouhé ověření proti vymyšlenému otisku, ať odpověď neprozradí, že účet neexistuje
  const tooLong = [...password].length > PASSWORD_MAX;
  const ok = await verifyPassword(tooLong ? '' : password, row?.pw_hash ?? DUMMY_HASH);
  // dočasné heslo od správce platí jen na jedno přihlášení (pak si hráč volí vlastní) a jen 72 hodin od obnovy
  // (pw_changed_at se zapisuje při obnově správcem)
  if (!row?.pw_hash || tooLong || !ok || row.pw_temp === 'used') throw new HttpError(401, BAD_LOGIN);
  if (row.pw_temp === 'new') {
    const used = await db.sql<{ fresh: boolean }>`
      UPDATE players SET pw_temp = 'used' WHERE id = ${row.id} AND pw_temp = 'new'
      RETURNING pw_changed_at > NOW() - ${TEMP_PASSWORD_VALID}::interval AS fresh`;
    if (!used.length) throw new HttpError(401, BAD_LOGIN);
    if (!used[0].fresh) throw new HttpError(401, TEMP_EXPIRED);
  }
  await attempt.clear('login-ip');
  await attempt.refund('login');
  await attempt.refund('ip');
  return {
    id: row.id,
    name: row.name,
    login: row.login,
    token: await deviceToken(row.id, ua),
    ...(row.pw_temp ? { mustChangePassword: true } : {}),
  };
}

/** POST /api/account/recover – nové heslo pomocí záchranného kódu; kód se tím vymění za nový. */
async function accountRecover(body: Record<string, unknown>, ip: string | undefined, ua: string | null) {
  const login = normalizeLogin(body.login);
  if (!login) throw new HttpError(400, 'Zadej jméno účtu.');
  const password = newPasswordOrThrow(body.newPassword, login);
  // jen limit na adresu: kód má 100 bitů náhody a limit na jméno by útočníkovi dovolil obnovu zablokovat
  const ik = ipKey(ip);
  const attempt = await takeAttempts(ik ? [await bucket('recover-ip', ik, RECOVER_PER_IP)] : []);
  const code = normalizeRecoveryCode(body.recoveryCode);
  const row = await accountByLogin(login);
  const given = await recoveryHash(code ?? randomToken());
  const ok = sameHash(given, row?.recovery_hash ?? (await sha256('neexistuje')));
  if (!row?.recovery_hash || !code || !ok) throw new HttpError(401, BAD_RECOVERY);
  await attempt.refund('recover-ip');
  const next = newRecoveryCode();
  const pwHash = await hashPassword(password);
  // jen když kód mezitím nikdo jiný nepoužil
  const updated = await db.sql`
    UPDATE players SET pw_hash = ${pwHash}, recovery_hash = ${await recoveryHash(next)}, pw_changed_at = NOW(), pw_temp = NULL
    WHERE id = ${row.id} AND recovery_hash = ${row.recovery_hash} RETURNING id`;
  if (!updated.length) throw new HttpError(401, BAD_RECOVERY);
  // Kdo obnovuje heslo, často ho ztratil nebo prozradil: všechna dosavadní zařízení se odhlásí
  // (stejně jako „Odhlásit všechna ostatní zařízení“); přihlášené zůstane jen toto.
  await revokeOtherSessions(row.id, null);
  return {
    id: row.id,
    name: row.name,
    login: row.login,
    token: await deviceToken(row.id, ua),
    recoveryCode: formatRecoveryCode(next),
  };
}

function bearer(req: Request): string {
  const h = req.headers.get('authorization') ?? '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

/** Přihlášená zařízení hráče (jen jeho vlastní; ven jde náhodné id zařízení, nikdy token ani jeho otisk). */
async function listDevices(playerId: string, tokenHash: string): Promise<DeviceInfo[]> {
  const rows = await db.sql<{ device_id: string; label: string; created_at: Date; last_seen_at: Date | null; current: boolean }>`
    SELECT device_id, label, created_at, last_seen_at, token_hash = ${tokenHash} AS current
    FROM player_tokens WHERE player_id = ${playerId}
    ORDER BY (token_hash = ${tokenHash}) DESC, COALESCE(last_seen_at, created_at) DESC
    LIMIT 100`;
  return rows.map((r) => ({
    id: String(r.device_id),
    label: r.label || UNKNOWN_DEVICE,
    createdAt: new Date(r.created_at).toISOString(),
    lastSeenAt: r.last_seen_at ? new Date(r.last_seen_at).toISOString() : null,
    current: !!r.current,
  }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Odhlásí jedno jiné zařízení hráče (zruší jeho token a odběr upozornění, který si to zařízení přihlásilo). */
async function logoutDevice(playerId: string, deviceId: string, tokenHash: string) {
  if (!UUID.test(deviceId)) throw new HttpError(404, 'Zařízení nenalezeno.');
  const [dev] = await db.sql<{ token_hash: string }>`
    SELECT token_hash FROM player_tokens WHERE device_id = ${deviceId} AND player_id = ${playerId}`;
  if (!dev) throw new HttpError(404, 'Zařízení nenalezeno.');
  if (dev.token_hash === tokenHash) throw new HttpError(400, 'Toto zařízení se odhlašuje tlačítkem „Odhlásit se z tohoto zařízení“.');
  await db.sql`DELETE FROM player_tokens WHERE device_id = ${deviceId} AND player_id = ${playerId}`;
  await dropDeviceSubscriptions(playerId, dev.token_hash);
}

/**
 * Zruší odběry upozornění jednoho zařízení. Odběry z doby před 0.19 nemají token_hash (nedá se poznat, čí jsou) –
 * zruší se taky; aplikace odběr při každém spuštění znovu ohlásí, takže se ostatním zařízením hned obnoví.
 */
async function dropDeviceSubscriptions(playerId: string, tokenHash: string) {
  await db.sql`
    DELETE FROM push_subscriptions WHERE player_id = ${playerId} AND (token_hash = ${tokenHash} OR token_hash IS NULL)`;
}

/** Akce přihlášeného hráče: /api/account… */
async function accountAction(
  req: Request,
  parts: string[],
  body: Record<string, unknown>,
  me: Player,
  ip: string | undefined,
  context: Context,
) {
  const method = req.method;
  const tokenHash = await sha256(bearer(req));
  const endpoint = typeof body.endpoint === 'string' ? body.endpoint : '';
  if (!parts[1] && method === 'GET') {
    const row = await accountById(me.id);
    // otherDevices: kolik dalších zařízení je připojeno ke stejným datům (aplikace na ně upozorní při zakládání účtu)
    // mustChangePassword: hráč se přihlásil dočasným heslem od správce a má si zvolit vlastní
    return { login: row.login, otherDevices: await otherDevices(me.id, tokenHash), ...(row.pw_temp ? { mustChangePassword: true } : {}) };
  }
  // GET /api/account/devices – přihlášená zařízení účtu
  if (parts[1] === 'devices' && !parts[2] && method === 'GET') {
    await requireAccount(me);
    // legacy: u účtu je ještě původní token z doby před seznamem zařízení (nedá se poznat, jestli ho nějaké zařízení
    // má – po odhlášení tam zůstával nepoužívaný otisk). Aplikace pod seznamem napíše, jak ho zrušit.
    const [{ legacy }] = await db.sql<{ legacy: boolean }>`
      SELECT token_hash IS NOT NULL AS legacy FROM players WHERE id = ${me.id}`;
    return { devices: await listDevices(me.id, tokenHash), ...(legacy ? { legacy: true } : {}) };
  }
  if (method !== 'POST') throw new HttpError(404, 'Nenalezeno.');
  // POST /api/account/devices/:id/logout {password} – odhlásit jedno jiné zařízení (s heslem jako „odhlásit ostatní“)
  if (parts[1] === 'devices' && parts[2] && parts[3] === 'logout' && !parts[4]) {
    const row = await requireAccount(me);
    await confirmPassword(row, body.password, tokenHash);
    await logoutDevice(me.id, parts[2], tokenHash);
    return { ok: true };
  }
  switch (parts[1]) {
    case 'register':
      return accountRegister(body, me, ip, tokenHash);
    case 'password': {
      const row = await requireAccount(me);
      const password = newPasswordOrThrow(body.newPassword, row.login);
      await confirmPassword(row, body.currentPassword, tokenHash);
      // Po dočasném hesle od správce se vymění i záchranný kód – ten z obnovy viděl správce (a kdokoli, komu ho
      // předal). Nový kód se ukáže jen teď, stejně jako při založení účtu.
      const code = row.pw_temp ? newRecoveryCode() : null;
      const pwHash = await hashPassword(password);
      if (code)
        await db.sql`
          UPDATE players SET pw_hash = ${pwHash}, recovery_hash = ${await recoveryHash(code)}, pw_changed_at = NOW(), pw_temp = NULL
          WHERE id = ${me.id}`;
      else await db.sql`UPDATE players SET pw_hash = ${pwHash}, pw_changed_at = NOW(), pw_temp = NULL WHERE id = ${me.id}`;
      // ostatní zařízení se odhlásí, pokud to hráč výslovně nevypne (aplikace má volbu zaškrtnutou)
      const loggedOut = body.logoutOthers !== false;
      if (loggedOut) await revokeOtherSessions(me.id, tokenHash, endpoint);
      return { ok: true, loggedOut, ...(code ? { recoveryCode: formatRecoveryCode(code) } : {}) };
    }
    case 'recovery-code': {
      const row = await requireAccount(me);
      await confirmPassword(row, body.password, tokenHash);
      const code = newRecoveryCode();
      await db.sql`UPDATE players SET recovery_hash = ${await recoveryHash(code)} WHERE id = ${me.id}`;
      return { recoveryCode: formatRecoveryCode(code) };
    }
    case 'logout': {
      await requireAccount(me);
      await forgetDevice(me.id, tokenHash);
      return { ok: true };
    }
    case 'delete': {
      // smazání účtu: jméno účtu jako potvrzení (proti omylu) a heslo (token zařízení nestačí)
      const row = await requireAccount(me);
      if (normalizeLogin(body.login) !== row.login) throw new HttpError(400, 'Pro potvrzení napiš jméno svého účtu.');
      await confirmPassword(row, body.password, tokenHash);
      return { ok: true, deleted: await deletePlayer(me.id, context) };
    }
    case 'logout-others': {
      const row = await requireAccount(me);
      await confirmPassword(row, body.password, tokenHash);
      // upozornění pošle jen tomuto zařízení (když ho poslalo), ostatní odběry hráče zmizí
      await revokeOtherSessions(me.id, tokenHash, endpoint);
      return { ok: true };
    }
    default:
      throw new HttpError(404, 'Neznámá akce.');
  }
}

// ---------- Smazání hráče (účet, „Smazat všechna data“, správce) ----------

/** Odhlásí toto jedno zařízení: zruší jeho token a odběr upozornění, který si přihlásilo. */
async function forgetDevice(playerId: string, tokenHash: string) {
  await db.sql`UPDATE players SET token_hash = NULL WHERE id = ${playerId} AND token_hash = ${tokenHash}`;
  await db.sql`DELETE FROM player_tokens WHERE token_hash = ${tokenHash} AND player_id = ${playerId}`;
  await dropDeviceSubscriptions(playerId, tokenHash);
}

/** Vzdá za hráče rozehranou partii (soupeř vyhrává, rating i zápas/turnaj se počítají jako u vzdání). */
async function resignFor(gameId: string, player: Player, context: Context) {
  for (let i = 0; i < 3; i++) {
    const g = await loadGame(gameId);
    if (g.status !== 'active') return;
    const color = g.white_id === player.id ? 'w' : g.black_id === player.id ? 'b' : null;
    if (!color) return;
    try {
      await saveIfVersion(g, { status: 'finished', result: color === 'w' ? '0-1' : '1-0', reason: 'resign', draw_offer: null, ...frozenClock(g) });
      notifyOpponent(context, g, player, 'resign');
      return;
    } catch (e) {
      // partie se mezitím změnila (tah soupeře) → načíst znovu a zkusit to ještě jednou
      if (!(e instanceof HttpError && e.status === 409)) throw e;
    }
  }
}

/**
 * Smaže hráče a všechno, co na serveru patří jen jemu. Co sdílí se soupeři, jim zůstane:
 * - nerozběhnuté pozvánky do partií, zápasů a turnajů (jeho i pro něj) a nedohrané souboje zmizí,
 * - rozehrané partie vzdá (soupeř vyhraje), rozehraný zápas skončí; turnaj běží dál bez něj,
 * - dohrané partie, zápasy, turnaje a souboje zůstanou soupeřům v historii – hráč v nich bude jako
 *   „Smazaný hráč“ (řádek hráče zůstane bez jména, účtu, tokenů a dat). Bez takové historie se smaže celý,
 * - data synchronizace, tokeny zařízení, kódy pro propojení, odběry upozornění, počítadlo AI a otisky pokusů
 *   o heslo (podle tokenů a jména účtu) se smažou vždy. Otisky pokusů podle adresy vyprší samy do dne.
 * Pořadí: nejdřív jedním dotazem (najednou, nebo vůbec) všechno soukromé – jméno, účet, heslo, tokeny, kódy pro
 * propojení, odběry upozornění a data – a příznak deleted_at. Od té chvíle žádné zařízení hráče neprojde
 * přihlášením (souběžný požadavek už nic nového nezaloží) a teprve pak se uklízí to, co sdílí se soupeři.
 */
async function deletePlayer(id: string, context: Context): Promise<'deleted' | 'anonymized'> {
  const [row] = await db.sql<{ id: string; name: string; login: string | null; tokens: string[] }>`
    WITH old AS (SELECT id, name, login FROM players WHERE id = ${id} AND deleted_at IS NULL FOR UPDATE),
    p AS (
      UPDATE players SET name = ${DELETED_NAME}, token_hash = NULL, login = NULL, pw_hash = NULL, recovery_hash = NULL,
        pw_changed_at = NULL, pw_temp = NULL, remind_hour = NULL, remind_tz = NULL, remind_sent = NULL, avatar = NULL, deleted_at = NOW()
      FROM old WHERE players.id = old.id
      RETURNING old.id, old.name, old.login
    ),
    t AS (DELETE FROM player_tokens WHERE player_id IN (SELECT id FROM p) RETURNING token_hash),
    l AS (DELETE FROM link_codes WHERE player_id IN (SELECT id FROM p) RETURNING 1),
    s AS (DELETE FROM push_subscriptions WHERE player_id IN (SELECT id FROM p) RETURNING 1),
    d AS (DELETE FROM player_data WHERE player_id IN (SELECT id FROM p) RETURNING 1),
    a AS (DELETE FROM ai_usage WHERE player_id IN (SELECT id FROM p) RETURNING 1)
    SELECT p.id, p.name, p.login, ARRAY(SELECT token_hash FROM t) AS tokens FROM p`;
  if (!row) throw new HttpError(404, 'Hráč neexistuje.');
  // pozvánky a nerozběhnuté věci
  await db.sql`
    DELETE FROM games WHERE status = 'waiting'
      AND (creator_id = ${id} OR invited_id = ${id} OR white_id = ${id} OR black_id = ${id})`;
  await db.sql`DELETE FROM events WHERE status = 'open' AND (creator_id = ${id} OR invited_id = ${id})`;
  await db.sql`
    DELETE FROM event_players ep USING events e
    WHERE ep.event_id = e.id AND e.status = 'open' AND ep.player_id = ${id}`;
  // zápas dvou hráčů končí (další partie se už nezaloží); turnaj ostatním běží dál
  await db.sql`
    UPDATE events e SET status = 'finished', updated_at = NOW()
    WHERE e.kind = 'match' AND e.status = 'active'
      AND EXISTS (SELECT 1 FROM event_players ep WHERE ep.event_id = e.id AND ep.player_id = ${id})`;
  const active = await db.sql<{ id: string }>`SELECT id FROM games WHERE status = 'active' AND (white_id = ${id} OR black_id = ${id})`;
  for (const g of active) await resignFor(g.id, { id, name: row.name }, context);
  // nedohrané souboje (druhý hráč by čekal na výsledek, který už nepřijde)
  await db.sql`DELETE FROM duels WHERE finished_at IS NULL AND (creator_id = ${id} OR opponent_id = ${id} OR invited_id = ${id})`;
  // otisky pokusů o heslo, které se dají spočítat (ověření hesla na zařízeních a přihlášení podle jména)
  const buckets = await Promise.all([
    ...(row.tokens ?? []).map((t) => bucket('confirm', `${id}|${t}`, 0)),
    ...(row.login ? [bucket('login', row.login, 0)] : []),
  ]);
  for (const b of buckets) await db.sql`DELETE FROM auth_attempts WHERE kind = ${b.kind} AND key = ${b.key}`;
  // záznam správce: jméno smazaného účtu se zapomene
  await db.sql`UPDATE admin_log SET target_login = NULL WHERE target_id = ${id}`;

  const [{ shared }] = await db.sql<{ shared: boolean }>`
    SELECT EXISTS (SELECT 1 FROM games WHERE creator_id = ${id} OR white_id = ${id} OR black_id = ${id} OR invited_id = ${id})
      OR EXISTS (SELECT 1 FROM events WHERE creator_id = ${id} OR invited_id = ${id})
      OR EXISTS (SELECT 1 FROM event_players WHERE player_id = ${id})
      OR EXISTS (SELECT 1 FROM duels WHERE creator_id = ${id} OR opponent_id = ${id} OR invited_id = ${id}) AS shared`;
  if (shared) return 'anonymized';
  // nic sdíleného: smaže se celý řádek (zbytek se smaže s ním – ON DELETE CASCADE)
  await db.sql`DELETE FROM players WHERE id = ${id}`;
  return 'deleted';
}

const DELETED_NAME = 'Smazaný hráč';

/**
 * POST /api/player/forget – „Smazat všechna data“ v Nastavení (před smazáním dat v zařízení):
 * - zařízení přihlášené k účtu se jen odhlásí (účet a jeho data zůstávají; smazat účet jde jen s heslem),
 * - hráč bez účtu, který má další propojená zařízení: odhlásí se jen toto (data patří i těm ostatním),
 * - hráč bez účtu jen na tomto zařízení: smaže se celý (stejně jako smazání účtu).
 */
async function forgetPlayer(me: Player, tokenHash: string, context: Context) {
  const row = await accountById(me.id);
  if (row.login || (await otherDevices(me.id, tokenHash)) > 0) {
    await forgetDevice(me.id, tokenHash);
    return { deleted: 'device' as const };
  }
  return { deleted: await deletePlayer(me.id, context) };
}

// ---------- Správa hráčů (jen pro správce aplikace) ----------
// Klíč správce je v proměnné prostředí ADMIN_KEY (aspoň 16 znaků); bez ní žádná adresa /api/admin/* neexistuje (404).
// Klíč se posílá v hlavičce x-admin-key, porovnává se v konstantním čase a špatné pokusy mají limit na adresu.

const ADMIN_FAILS_PER_IP = 10;
const ADMIN_PAGE = 20;
const TEMP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Ověří klíč správce. Vrací „kdo“ pro záznam akcí: krátký otisk adresy (ne adresu). */
async function adminGate(req: Request, ip: string | undefined): Promise<string> {
  const key = Netlify.env.get('ADMIN_KEY') ?? '';
  if (key.length < 16) throw new HttpError(404, 'Nenalezeno.');
  const ik = ipKey(ip) ?? 'bez-adresy';
  // pokus se započítá předem (souběžné hádání limit neobejde); se správným klíčem se vrátí
  const attempt = await takeAttempts([await bucket('admin-ip', ik, ADMIN_FAILS_PER_IP)]);
  const given = req.headers.get('x-admin-key') ?? '';
  if (!sameHash(await sha256(`admin:${given}`), await sha256(`admin:${key}`))) throw new HttpError(401, 'Špatný klíč správce.');
  await attempt.refund('admin-ip');
  return (await sha256(`admin-who:${ik}`)).slice(0, 12);
}

/** Dočasné heslo ve tvaru „abcd-efgh-jkmn“ (bez snadno zaměnitelných znaků, ~59 bitů). */
function tempPassword(login: string): string {
  for (;;) {
    const pw = [0, 1, 2].map(() => Array.from({ length: 4 }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join('')).join('-');
    if (!passwordProblem(pw, login)) return pw;
  }
}

async function adminLog(who: string, action: string, target: { id: string; login: string | null } | null) {
  await db.sql`INSERT INTO admin_log (who, action, target_id, target_login) VALUES (${who}, ${action}, ${target?.id ?? null}, ${target?.login ?? null})`;
  // záznam se drží rok
  if (Math.random() < 0.05) await db.sql`DELETE FROM admin_log WHERE at < NOW() - INTERVAL '365 days'`;
}

/** Účet pro akci správce (jen existující účty, ne hráči bez účtu ani smazaní). */
async function adminTarget(id: string | undefined): Promise<{ id: string; login: string }> {
  if (!id || !UUID.test(id)) throw new HttpError(404, 'Účet nenalezen.');
  const [row] = await db.sql<{ id: string; login: string }>`
    SELECT id, login FROM players WHERE id = ${id} AND login IS NOT NULL AND deleted_at IS NULL`;
  if (!row) throw new HttpError(404, 'Účet nenalezen.');
  return row;
}

async function adminRoutes(req: Request, parts: string[], body: Record<string, unknown>, context: Context): Promise<Response> {
  const who = await adminGate(req, context.ip);
  const method = req.method;
  const url = new URL(req.url);
  const noStore = { headers: { 'cache-control': 'no-store' } };
  // GET /api/admin/stats – počty hráčů, účtů, aktivních a zařízení
  if (parts[1] === 'stats' && method === 'GET') {
    const [r] = await db.sql<{ players: number; accounts: number; active7: number; active30: number; devices: number; deleted: number }>`
      SELECT
        COUNT(*) FILTER (WHERE deleted_at IS NULL)::int AS players,
        COUNT(*) FILTER (WHERE login IS NOT NULL AND deleted_at IS NULL)::int AS accounts,
        COUNT(*) FILTER (WHERE deleted_at IS NULL AND last_seen > NOW() - INTERVAL '7 days')::int AS active7,
        COUNT(*) FILTER (WHERE deleted_at IS NULL AND last_seen > NOW() - INTERVAL '30 days')::int AS active30,
        COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS deleted,
        (SELECT COUNT(*) FROM player_tokens)::int AS devices
      FROM players`;
    return Response.json(r, noStore);
  }
  // GET /api/admin/accounts?q=…&page=0 – účty (bez hesel a otisků), nejdřív naposledy aktivní
  if (parts[1] === 'accounts' && !parts[2] && method === 'GET') {
    const q = String(url.searchParams.get('q') ?? '').trim().slice(0, 40);
    const page = Math.max(0, Math.min(10_000, Math.floor(Number(url.searchParams.get('page') ?? 0) || 0)));
    const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const rows = await db.sql<{
      id: string;
      login: string;
      name: string;
      created_at: Date;
      last_seen: Date;
      pw_temp: string | null;
      devices: number;
      total: number;
    }>`
      SELECT p.id, p.login, p.name, p.created_at, p.last_seen, p.pw_temp,
        (SELECT COUNT(*) FROM player_tokens t WHERE t.player_id = p.id)::int AS devices,
        COUNT(*) OVER ()::int AS total
      FROM players p
      WHERE p.login IS NOT NULL AND p.deleted_at IS NULL
        AND (${q} = '' OR p.login ILIKE ${like} OR p.name ILIKE ${like})
      ORDER BY p.last_seen DESC, p.login
      LIMIT ${ADMIN_PAGE} OFFSET ${page * ADMIN_PAGE}`;
    return Response.json(
      {
        page,
        pageSize: ADMIN_PAGE,
        total: rows[0]?.total ?? (page > 0 ? -1 : 0),
        accounts: rows.map((r) => ({
          id: r.id,
          login: r.login,
          name: r.name,
          createdAt: new Date(r.created_at).toISOString(),
          lastSeen: new Date(r.last_seen).toISOString(),
          devices: r.devices,
          mustChangePassword: !!r.pw_temp,
        })),
      },
      noStore,
    );
  }
  // GET /api/admin/log – posledních 50 akcí správce
  if (parts[1] === 'log' && method === 'GET') {
    const rows = await db.sql<{ at: Date; who: string; action: string; target_login: string | null }>`
      SELECT at, who, action, target_login FROM admin_log ORDER BY at DESC, id DESC LIMIT 50`;
    return Response.json(
      { log: rows.map((r) => ({ at: new Date(r.at).toISOString(), who: r.who, action: r.action, login: r.target_login })) },
      noStore,
    );
  }
  if (parts[1] === 'accounts' && parts[2] && method === 'POST' && !parts[4]) {
    const target = await adminTarget(parts[2]);
    switch (parts[3]) {
      // POST /api/admin/accounts/:id/reset-password – dočasné heslo a nový záchranný kód (ukážou se jen teď),
      // všechna zařízení se odhlásí; po přihlášení dočasným heslem si hráč musí zvolit vlastní
      case 'reset-password': {
        const temp = tempPassword(target.login);
        const code = newRecoveryCode();
        await db.sql`
          UPDATE players SET pw_hash = ${await hashPassword(temp)}, recovery_hash = ${await recoveryHash(code)},
            pw_changed_at = NOW(), pw_temp = 'new'
          WHERE id = ${target.id}`;
        await revokeOtherSessions(target.id, null);
        // zapomenuté heslo často znamená i vyčerpané pokusy – ať se hráč hned přihlásí
        const lb = await bucket('login', target.login, 0);
        await db.sql`DELETE FROM auth_attempts WHERE kind = ${lb.kind} AND key = ${lb.key}`;
        await adminLog(who, 'reset-password', target);
        return Response.json({ login: target.login, tempPassword: temp, recoveryCode: formatRecoveryCode(code) }, noStore);
      }
      // POST /api/admin/accounts/:id/logout-all – odhlásí všechna zařízení účtu
      case 'logout-all': {
        await revokeOtherSessions(target.id, null);
        await adminLog(who, 'logout-all', target);
        return Response.json({ ok: true });
      }
      // POST /api/admin/accounts/:id/delete {login} – smaže účet (jméno účtu jako potvrzení)
      case 'delete': {
        if (normalizeLogin(body.login) !== target.login) throw new HttpError(400, 'Pro potvrzení napiš jméno účtu.');
        await adminLog(who, 'delete', target);
        return Response.json({ ok: true, deleted: await deletePlayer(target.id, context) });
      }
    }
  }
  throw new HttpError(404, 'Neznámá akce.');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Zakládání hráčů: limit na adresu a den ----------
// Hráč vzniká bez přihlášení a každý nový má vlastní denní limit AI trenéra. Bez omezení by šlo
// zakládáním hráčů vyčerpat společný denní limit AI všem. Ukládá se jen otisk adresy, ne adresa sama.

const SIGNUP_LIMIT = Number(Netlify.env.get('SIGNUP_DAILY_LIMIT') ?? 20);
let signupTable: Promise<unknown> | null = null;

/** Tabulka se založí sama při prvním použití (nic existujícího nemění). */
function ensureSignupTable() {
  signupTable ??= (async () => {
    await db.sql`
      CREATE TABLE IF NOT EXISTS signup_usage (
        ip_hash TEXT NOT NULL,
        day DATE NOT NULL DEFAULT CURRENT_DATE,
        count INT NOT NULL DEFAULT 0,
        PRIMARY KEY (ip_hash, day)
      )`;
  })().catch((e: unknown) => {
    signupTable = null;
    throw e;
  });
  return signupTable;
}

/** Započítá založení hráče z dané adresy; nad limit vyhodí chybu 429. Když počítadlo nejde použít, nebrání. */
async function countSignup(ip: string | undefined) {
  if (!ip) return;
  let count = 0;
  try {
    await ensureSignupTable();
    const ipHash = await sha256(`signup:${ipKey(ip)}`);
    const [row] = await db.sql<{ count: number }>`
      INSERT INTO signup_usage (ip_hash, day, count) VALUES (${ipHash}, CURRENT_DATE, 1)
      ON CONFLICT (ip_hash, day) DO UPDATE SET count = signup_usage.count + 1
      RETURNING count`;
    count = row?.count ?? 0;
    // úklid starých dní (občas)
    if (count === 1) await db.sql`DELETE FROM signup_usage WHERE day < CURRENT_DATE - 7`;
  } catch (e) {
    console.error('signup limit', e);
    return;
  }
  if (count > SIGNUP_LIMIT) throw new HttpError(429, 'Z této sítě dnes vzniklo příliš mnoho hráčů. Zkus to zítra.');
}

// ---------- souboj v úlohách ----------

interface DuelRow {
  id: string;
  creator_id: string;
  opponent_id: string | null;
  invited_id: string | null;
  puzzles: string;
  rating: number;
  creator_result: string | null;
  opponent_result: string | null;
  created_at: Date;
  finished_at: Date | null;
}
interface DuelResult {
  solved: number;
  ms: number;
  answers: boolean[];
}
const DUEL_SIZE = 10;
const DUEL_OPEN_LIMIT = 10;

function parseDuelResult(v: string | null): DuelResult | null {
  if (!v) return null;
  try {
    return JSON.parse(v) as DuelResult;
  } catch {
    return null;
  }
}

/** Kdo vyhrál: víc vyřešených; při shodě kratší čas. 0 = nerozhodně. */
export function duelWinner(a: DuelResult, b: DuelResult): 1 | 0 | -1 {
  if (a.solved !== b.solved) return a.solved > b.solved ? 1 : -1;
  if (a.ms !== b.ms) return a.ms < b.ms ? 1 : -1;
  return 0;
}

async function duelView(d: DuelRow, me: Player) {
  const iAmCreator = d.creator_id === me.id;
  const otherId = iAmCreator ? d.opponent_id : d.creator_id;
  const [other] = otherId ? await db.sql<Player>`SELECT id, name FROM players WHERE id = ${otherId}` : [];
  const mine = parseDuelResult(iAmCreator ? d.creator_result : d.opponent_result);
  const theirs = parseDuelResult(iAmCreator ? d.opponent_result : d.creator_result);
  return {
    id: d.id,
    puzzles: JSON.parse(d.puzzles) as string[],
    rating: d.rating,
    createdAt: new Date(d.created_at).toISOString(),
    role: iAmCreator ? 'creator' : d.opponent_id === me.id ? 'opponent' : 'guest',
    opponent: other ? { id: other.id, name: other.name } : null,
    invited: !!d.invited_id,
    mine,
    // soupeřův výsledek uvidím až po odevzdání svého – ať je to souboj, ne opisování
    theirs: mine ? theirs : null,
    theirsDone: !!theirs,
    finished: !!d.finished_at,
    winner: mine && theirs ? duelWinner(mine, theirs) : null,
  };
}

async function loadDuel(id: string): Promise<DuelRow> {
  const [d] = await db.sql<DuelRow>`SELECT * FROM duels WHERE id = ${id}`;
  if (!d) throw new HttpError(404, 'Souboj nenalezen.');
  return d;
}

async function duelRoutes(req: Request, parts: string[], body: Record<string, unknown>, me: Player, context: Context): Promise<Response> {
  const method = req.method;
  // GET /api/duels – moje souboje (posledních 20)
  if (parts.length === 1 && method === 'GET') {
    const rows = await db.sql<DuelRow>`
      SELECT * FROM duels WHERE creator_id = ${me.id} OR opponent_id = ${me.id} OR (invited_id = ${me.id} AND opponent_id IS NULL)
      ORDER BY created_at DESC LIMIT 20`;
    return Response.json({ duels: await Promise.all(rows.map((d) => duelView(d, me))) });
  }
  // POST /api/duels {puzzles, rating, opponent?} – nový souboj
  if (parts.length === 1 && method === 'POST') {
    const ids = Array.isArray(body.puzzles) ? body.puzzles.map(String) : [];
    if (ids.length !== DUEL_SIZE || new Set(ids).size !== DUEL_SIZE || !ids.every((x) => /^[A-Za-z0-9_-]{3,24}$/.test(x)))
      throw new HttpError(400, 'Neplatný výběr úloh.');
    const [{ n }] = await db.sql<{ n: number }>`
      SELECT COUNT(*)::int AS n FROM duels WHERE creator_id = ${me.id} AND finished_at IS NULL AND created_at > NOW() - INTERVAL '7 days'`;
    if (n >= DUEL_OPEN_LIMIT) throw new HttpError(429, 'Máš hodně rozehraných soubojů. Nejdřív některý dohraj.');
    let invited: string | null = null;
    if (typeof body.opponent === 'string' && body.opponent) {
      const [p] = await db.sql<Player>`SELECT id, name FROM players WHERE id = ${body.opponent} AND deleted_at IS NULL`.catch(() => []);
      if (!p || p.id === me.id) throw new HttpError(400, 'Tohoto hráče vyzvat nejde.');
      await assertCanInvite(me, p.id);
      invited = p.id;
    }
    let id = '';
    for (let i = 0; i < 5 && !id; i++) {
      const c = randomCode(6);
      const rows = await db.sql`SELECT 1 FROM duels WHERE id = ${c}`;
      if (!rows.length) id = c;
    }
    if (!id) throw new HttpError(500, 'Nepodařilo se vytvořit kód souboje.');
    const rating = Math.max(0, Math.min(3500, Math.round(Number(body.rating) || 0)));
    const [d] = await db.sql<DuelRow>`
      INSERT INTO duels (id, creator_id, invited_id, puzzles, rating) VALUES (${id}, ${me.id}, ${invited}, ${JSON.stringify(ids)}, ${rating}) RETURNING *`;
    if (invited)
      context.waitUntil(
        notify(invited, { title: 'Výzva na souboj v úlohách', body: `${me.name} tě vyzývá: stejných ${DUEL_SIZE} úloh, kdo jich vyřeší víc?`, gameId: '', url: `/#/online/s/${id}` }).catch(() => {}),
      );
    return Response.json(await duelView(d, me), { status: 201 });
  }
  const id = String(parts[1] ?? '').toUpperCase();
  let d = await loadDuel(id);
  // GET /api/duels/:id
  if (parts.length === 2 && method === 'GET') return Response.json(await duelView(d, me));
  // POST /api/duels/:id/join – druhý hráč se přidá (jen jeden; u výzvy jen vyzvaný)
  if (parts[2] === 'join' && method === 'POST') {
    if (d.creator_id === me.id || d.opponent_id === me.id) return Response.json(await duelView(d, me));
    if (d.invited_id && d.invited_id !== me.id) throw new HttpError(403, 'Tento souboj je výzva pro jiného hráče.');
    const rows = await db.sql<DuelRow>`UPDATE duels SET opponent_id = ${me.id} WHERE id = ${id} AND opponent_id IS NULL RETURNING *`;
    if (!rows.length) throw new HttpError(409, 'Souboj už má druhého hráče.');
    return Response.json(await duelView(rows[0], me));
  }
  // POST /api/duels/:id/result {solved, ms, answers} – odevzdání výsledku (jednou)
  if (parts[2] === 'result' && method === 'POST') {
    const creator = d.creator_id === me.id;
    if (!creator && d.opponent_id !== me.id) throw new HttpError(403, 'V tomto souboji nehraješ.');
    const answers = Array.isArray(body.answers) ? body.answers.slice(0, DUEL_SIZE).map((x) => x === true) : [];
    if (answers.length !== DUEL_SIZE) throw new HttpError(400, 'Neúplný výsledek.');
    const result: DuelResult = {
      solved: answers.filter(Boolean).length,
      ms: Math.max(0, Math.min(3 * 3600_000, Math.round(Number(body.ms) || 0))),
      answers,
    };
    const value = JSON.stringify(result);
    const rows = creator
      ? await db.sql<DuelRow>`UPDATE duels SET creator_result = ${value} WHERE id = ${id} AND creator_result IS NULL RETURNING *`
      : await db.sql<DuelRow>`UPDATE duels SET opponent_result = ${value} WHERE id = ${id} AND opponent_result IS NULL RETURNING *`;
    if (!rows.length) throw new HttpError(409, 'Výsledek už jsi odevzdal.');
    d = rows[0];
    const other = creator ? d.opponent_id : d.creator_id;
    if (d.creator_result && d.opponent_result) {
      const [f] = await db.sql<DuelRow>`UPDATE duels SET finished_at = NOW() WHERE id = ${id} AND finished_at IS NULL RETURNING *`;
      if (f) d = f;
      const theirs = parseDuelResult(creator ? d.opponent_result : d.creator_result)!;
      const w = duelWinner(theirs, result);
      if (other)
        context.waitUntil(
          notify(other, {
            title: 'Souboj v úlohách dohrán',
            body: `${me.name} má ${result.solved} z ${DUEL_SIZE}, ty ${theirs.solved}. ${w === 1 ? 'Vyhrál(a) jsi!' : w === -1 ? 'Tentokrát prohra.' : 'Nerozhodně.'}`,
            gameId: '',
            url: `/#/online/s/${id}`,
          }).catch(() => {}),
        );
    } else if (other) {
      context.waitUntil(
        notify(other, { title: 'Souboj v úlohách', body: `${me.name} už má hotovo. Jsi na řadě!`, gameId: '', url: `/#/online/s/${id}` }).catch(() => {}),
      );
    }
    return Response.json(await duelView(d, me));
  }
  throw new HttpError(404, 'Neznámá akce.');
}

// ---------- hlášení problémů ----------

const REPORT_DAILY_LIMIT = 8;
const REPORT_MAX_TEXT = 2000;
const REPORT_MAX_DETAIL = 30_000;

/** Uloží hlášení od hráče. Bez přihlášení; limit na adresu a den, ať tabulku nejde zaplavit. */
async function saveReport(body: Record<string, unknown>, ip: string | undefined) {
  const message = String(body.message ?? '').trim().slice(0, REPORT_MAX_TEXT);
  if (message.length < 3) throw new HttpError(400, 'Napiš prosím, co se stalo.');
  let detail = '{}';
  try {
    detail = JSON.stringify(body.detail ?? {});
  } catch {
    detail = '{}';
  }
  if (detail.length > REPORT_MAX_DETAIL) detail = JSON.stringify({ zkraceno: true, text: detail.slice(0, REPORT_MAX_DETAIL - 100) });
  const ipHash = await sha256(`report:${ip ? ipKey(ip) : 'neznama'}`);
  const [{ n }] = await db.sql<{ n: number }>`
    SELECT COUNT(*)::int AS n FROM reports WHERE ip_hash = ${ipHash} AND created_at > NOW() - INTERVAL '1 day'`;
  if (n >= REPORT_DAILY_LIMIT) throw new HttpError(429, 'Dnes už přišlo hodně hlášení. Zkus to prosím zítra.');
  const [row] = await db.sql<{ id: string }>`
    INSERT INTO reports (ip_hash, version, route, message, detail)
    VALUES (${ipHash}, ${String(body.version ?? '').slice(0, 40)}, ${String(body.route ?? '').slice(0, 200)}, ${message}, ${detail})
    RETURNING id`;
  return { ok: true, id: String(row.id) };
}

/**
 * Výpis hlášení pro správce aplikace. Klíč je v proměnné prostředí ADMIN_KEY; bez ní výpis neexistuje.
 * Ověření stejné jako u /api/admin/* (konstantní čas, limit špatných pokusů na adresu).
 */
async function listReports(req: Request, ip: string | undefined) {
  await adminGate(req, ip);
  const limit = Math.min(200, Math.max(1, Number(new URL(req.url).searchParams.get('limit') ?? 50) || 50));
  const rows = await db.sql<{ id: string; created_at: Date; version: string; route: string; message: string; detail: string }>`
    SELECT id, created_at, version, route, message, detail FROM reports ORDER BY created_at DESC LIMIT ${limit}`;
  return {
    reports: rows.map((r) => {
      let detail: unknown = r.detail;
      try {
        detail = JSON.parse(r.detail);
      } catch {
        /* necháme text */
      }
      return { id: String(r.id), at: new Date(r.created_at).toISOString(), version: r.version, route: r.route, message: r.message, detail };
    }),
  };
}

async function handle(req: Request, parts: string[], context: Context): Promise<Response> {
  const method = req.method;
  // tělo musí být objekt: `null`, řetězec nebo pole by dál způsobily chybu 500 místo srozumitelné 400
  const parsed: unknown = method === 'POST' ? await req.json().catch(() => ({})) : {};
  const body = (parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}) as Record<string, any>;

  // GET /api/ping – probudí databázi (po delší pauze trvá první dotaz i desítky vteřin). Aplikace ho volá
  // na pozadí hned při startu, aby Online a synchronizace nečekaly, až je hráč otevře.
  if (parts[0] === 'ping' && method === 'GET') {
    await db.sql`SELECT 1`;
    return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
  }

  // POST /api/report – hlášení problému z aplikace (bez přihlášení)
  if (parts[0] === 'report' && method === 'POST') return Response.json(await saveReport(body, context.ip), { status: 201 });
  // GET /api/reports – výpis hlášení pro správce (hlavička x-admin-key)
  if (parts[0] === 'reports' && method === 'GET') return Response.json(await listReports(req, context.ip));
  // /api/admin/* – správa hráčů (hlavička x-admin-key; bez ADMIN_KEY neexistuje)
  if (parts[0] === 'admin') return adminRoutes(req, parts, body, context);

  // POST /api/player/avatar – výběr avataru (klíč z pevného seznamu v aplikaci; prázdný = bez avataru)
  if (parts[0] === 'player' && parts[1] === 'avatar' && method === 'POST') {
    const me = await auth(req);
    const raw = typeof body.avatar === 'string' ? body.avatar : '';
    if (raw && !/^[a-z]{2,20}$/.test(raw)) throw new HttpError(400, 'Neznámý avatar.');
    await db.sql`UPDATE players SET avatar = ${raw || null} WHERE id = ${me.id}`;
    return Response.json({ avatar: raw || null });
  }

  // GET /api/invite/:id – kdo mě zve (veřejné: jen přezdívka a avatar toho, kdo svůj odkaz sám poslal)
  if (parts[0] === 'invite' && parts[1] && !parts[2] && method === 'GET') {
    if (!/^[0-9a-f-]{36}$/i.test(parts[1])) throw new HttpError(404, 'Pozvánka neplatí.');
    const [p] = await db.sql<{ name: string; avatar: string | null }>`SELECT name, avatar FROM players WHERE id = ${parts[1]} AND deleted_at IS NULL`;
    if (!p) throw new HttpError(404, 'Pozvánka neplatí.');
    return Response.json({ id: parts[1], name: p.name, avatar: p.avatar });
  }
  // POST /api/invite/:id/accept – přijmout pozvánku: oba se uvidí v seznamu hráčů a mohou se vyzvat
  if (parts[0] === 'invite' && parts[1] && parts[2] === 'accept' && method === 'POST') {
    const me = await auth(req);
    const inviter = parts[1];
    if (!/^[0-9a-f-]{36}$/i.test(inviter)) throw new HttpError(404, 'Pozvánka neplatí.');
    if (inviter === me.id) throw new HttpError(400, 'To je tvoje vlastní pozvánka – pošli ji kamarádovi.');
    const [p] = await db.sql<{ name: string }>`SELECT name FROM players WHERE id = ${inviter} AND deleted_at IS NULL`;
    if (!p) throw new HttpError(404, 'Pozvánka neplatí.');
    await assertCanInvite(me, inviter);
    // strop: jeden hráč nepřijme stovky pozvánek (seznam hráčů by tím šel zaplavit)
    const [{ n }] = await db.sql<{ n: number }>`SELECT COUNT(*)::int AS n FROM invites WHERE guest_id = ${me.id}`;
    if (n >= INVITES_PER_GUEST) throw new HttpError(429, 'Přijal(a) jsi už hodně pozvánek.');
    const fresh = await db.sql`INSERT INTO invites (inviter_id, guest_id) VALUES (${inviter}, ${me.id}) ON CONFLICT DO NOTHING RETURNING inviter_id`;
    if (fresh.length && (await invitePushAllowed(me.id, inviter)))
      context.waitUntil(notify(inviter, { title: 'Šachmat – pozvánka přijata', body: `${me.name} přijal(a) tvou pozvánku. Vyzvi ho na partii!`, gameId: '', url: '/#/online' }).catch((e) => console.error(e)));
    return Response.json({ id: inviter, name: p.name });
  }

  // POST /api/away – zařízení opouští aplikaci (skrytá karta, zamčený telefon): od teď zase posílat upozornění.
  // Další požadavek z aplikace hráče sám vrátí mezi přítomné (auth zapisuje last_seen).
  if (parts[0] === 'away' && method === 'POST') {
    const me = await auth(req);
    await db.sql`UPDATE players SET away_at = NOW() WHERE id = ${me.id}`;
    return Response.json({ ok: true });
  }

  // POST /api/player/listed {listed} – být vidět v seznamu „Všichni hráči“ (výchozí ano)
  if (parts[0] === 'player' && parts[1] === 'listed' && method === 'POST') {
    const me = await auth(req);
    const listed = body.listed !== false;
    await db.sql`UPDATE players SET listed = ${listed} WHERE id = ${me.id}`;
    return Response.json({ listed });
  }

  // POST /api/player – nový hráč (nebo změna jména)
  if (parts[0] === 'player' && !parts[1] && method === 'POST') {
    const name = cleanName(body.name);
    if (req.headers.get('authorization')) {
      const me = await auth(req);
      if (name !== me.name) {
        // přezdívka je nadpis upozornění u soupeře – nejvýš jedna změna za 24 hodin
        const [changed] = await db.sql<{ id: string }>`
          UPDATE players SET name = ${name}, renamed_at = NOW()
          WHERE id = ${me.id} AND (renamed_at IS NULL OR renamed_at < NOW() - INTERVAL '24 hours') RETURNING id`;
        if (!changed) throw new HttpError(429, 'Přezdívku jde změnit jednou za den. Zkus to zítra.');
      }
      return Response.json({ id: me.id, name });
    }
    await countSignup(context.ip);
    // token zařízení je v player_tokens (players.token_hash zůstává jen u starších hráčů)
    // výchozí rating podle odhadu síly z aplikace (když ho klient pošle): omezený rozsah, zaokrouhlený na 50,
    // a pořád provizorní – prvních 10 partií se počítá s velkým K. Bez odhadu 1200 jako dřív.
    const est = Number(body.strength);
    const seed = Number.isFinite(est) && est > 0 ? Math.round(Math.max(SEED_MIN, Math.min(SEED_MAX, est)) / 50) * 50 : 1200;
    const [p] = await db.sql<Player>`INSERT INTO players (name, rating, rating_clock) VALUES (${name}, ${seed}, ${seed}) RETURNING id, name`;
    const token = await deviceToken(p.id, userAgent(req));
    return Response.json({ id: p.id, name: p.name, token }, { status: 201 });
  }

  // POST /api/link/claim – nové zařízení se připojí kódem k existujícímu hráči
  if (parts[0] === 'link' && parts[1] === 'claim' && method === 'POST') {
    // šestimístný kód dává plný přístup k účtu → počítadlo pokusů na adresu jako u přihlášení (druhá kontrola)
    const ik = ipKey(context.ip);
    const attempt = ik ? await takeAttempts([await bucket('link', ik, LINK_CLAIMS_PER_IP)]) : null;
    const claimed = await claimLinkCode(body.code, userAgent(req));
    await attempt?.clear('link');
    return Response.json(claimed, { status: 201 });
  }

  // POST /api/account/login | recover – přihlášení na novém zařízení (bez tokenu)
  if (parts[0] === 'account' && parts[1] === 'login' && method === 'POST')
    return Response.json(await accountLogin(body, context.ip, userAgent(req)));
  if (parts[0] === 'account' && parts[1] === 'recover' && method === 'POST')
    return Response.json(await accountRecover(body, context.ip, userAgent(req)));

  // GET /api/push/key – veřejný klíč VAPID pro odběr upozornění
  if (parts[0] === 'push' && parts[1] === 'key' && method === 'GET') {
    return Response.json({ publicKey: (await vapid()).publicKey });
  }

  const me = await auth(req);

  // GET /api/account | devices; POST /api/account/register | password | recovery-code | logout | logout-others | delete
  // | devices/:id/logout
  if (parts[0] === 'account') {
    const res = await accountAction(req, parts, body, me, context.ip, context);
    return Response.json(res, { status: parts[1] === 'register' ? 201 : 200 });
  }

  // POST /api/player/forget – „Smazat všechna data“ (viz forgetPlayer)
  if (parts[0] === 'player' && parts[1] === 'forget' && method === 'POST')
    return Response.json(await forgetPlayer(me, await sha256(bearer(req)), context));

  // POST /api/link – kód pro propojení dalšího zařízení
  if (parts[0] === 'link' && !parts[1] && method === 'POST') return Response.json(await createLinkCode(me, body, await sha256(bearer(req))));

  // GET /api/sync?since=… | POST /api/sync {items}
  if (parts[0] === 'sync') {
    if (method === 'GET') return Response.json(await syncPull(me, new URL(req.url).searchParams.get('since')));
    // novější klient posílá `since` → dostane i změny z ostatních zařízení (jeden požadavek místo dvou)
    if (method === 'POST' && 'since' in body) return Response.json(await syncBoth(me, body.items, body.since));
    if (method === 'POST') return Response.json(await syncPush(me, body.items, body.base));
  }

  // POST /api/remind {hour, tz} – denní připomínka tréninku (hour null = vypnuto)
  if (parts[0] === 'remind' && method === 'POST') {
    const hour = body.hour === null || body.hour === undefined ? null : Number(body.hour);
    if (hour !== null && !(Number.isInteger(hour) && hour >= 0 && hour <= 23)) throw new HttpError(400, 'Neplatná hodina.');
    let tz = String(body.tz ?? 'Europe/Prague').slice(0, 64);
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
    } catch {
      tz = 'Europe/Prague';
    }
    await db.sql`UPDATE players SET remind_hour = ${hour}, remind_tz = ${tz} WHERE id = ${me.id}`;
    return Response.json({ hour, tz });
  }
  if (parts[0] === 'remind' && method === 'GET') {
    const [r] = await db.sql<{ remind_hour: number | null; remind_tz: string | null }>`
      SELECT remind_hour, remind_tz FROM players WHERE id = ${me.id}`;
    return Response.json({ hour: r?.remind_hour ?? null, tz: r?.remind_tz ?? null });
  }

  // POST /api/coach – otázka pro AI trenéra (odpověď se streamuje jako text)
  // POST /api/coach/check – jen ověří přístupový kód (Nastavení)
  if (parts[0] === 'coach' && parts[1] === 'check' && method === 'POST') {
    await checkAiAccess(body.code, me.id);
    return Response.json({ ok: true });
  }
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
      // token_hash: odběr patří tomuto zařízení (zruší se s jeho odhlášením)
      const tokenHash = await sha256(bearer(req));
      await db.sql`
        INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth, token_hash)
        VALUES (${endpoint}, ${me.id}, ${p256dh}, ${authKey}, ${tokenHash})
        ON CONFLICT (endpoint) DO UPDATE SET player_id = ${me.id}, p256dh = ${p256dh}, auth = ${authKey}, token_hash = ${tokenHash}`;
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
      await notify(me.id, { title: 'Šachmat', body: 'Upozornění fungují! ♞', gameId: '' }, { force: true });
      return Response.json({ ok: true });
    }
    throw new HttpError(404, 'Neznámá akce.');
  }

  // zápasy a turnaje
  if (parts[0] === 'events') return eventRoutes(req, parts, body, me, context);
  if (parts[0] === 'duels') return duelRoutes(req, parts, body, me, context);

  // GET /api/friends – přátelé, jejich rating, vzájemné skóre a živé partie
  // POST /api/plan-result {id, ok, strength} – první pokus u strategické úlohy; jde do součtů pro měření obtížnosti
  if (parts[0] === 'plan-result' && method === 'POST') {
    const pid = String(body.id ?? '');
    const strength = Number(body.strength);
    if (!/^[a-z0-9-]{3,60}$/.test(pid) || !Number.isFinite(strength)) throw new HttpError(400, 'Neplatný výsledek.');
    // pásma po 200 bodech, 600–2400
    const band = Math.max(600, Math.min(2400, Math.round(strength / 200) * 200));
    // Stropy se hlídají dřív, než se cokoli zapíše (druhá kontrola, S11): úloh je v aplikaci pár desítek, takže
    // jeden hráč nemá důvod poslat víc než PLAN_SEEN_PER_PLAYER různých – a novou úlohu smí do společné statistiky
    // přidat jen, dokud je v ní místo.
    const [{ mine }] = await db.sql<{ mine: number }>`SELECT COUNT(*)::int AS mine FROM plan_seen WHERE player_id = ${me.id}`;
    const [{ n }] = await db.sql<{ n: number }>`SELECT COUNT(DISTINCT puzzle_id)::int AS n FROM plan_stats`;
    const [known] = await db.sql`SELECT 1 FROM plan_stats WHERE puzzle_id = ${pid} LIMIT 1`;
    if (mine >= PLAN_SEEN_PER_PLAYER || (!known && n >= PLAN_STATS_IDS)) return Response.json({ ok: true, counted: false });
    const first = await db.sql`INSERT INTO plan_seen (player_id, puzzle_id) VALUES (${me.id}, ${pid}) ON CONFLICT DO NOTHING RETURNING puzzle_id`;
    if (first.length) {
      {
        await db.sql`
          INSERT INTO plan_stats (puzzle_id, band, ok, total) VALUES (${pid}, ${band}, ${body.ok === true ? 1 : 0}, 1)
          ON CONFLICT (puzzle_id, band) DO UPDATE SET ok = plan_stats.ok + EXCLUDED.ok, total = plan_stats.total + 1`;
      }
    }
    return Response.json({ ok: true, counted: first.length > 0 });
  }

  // GET /api/plan-stats – součty prvních pokusů po úlohách a pásmech síly
  if (parts[0] === 'plan-stats' && method === 'GET') {
    const rows = await db.sql<{ puzzle_id: string; band: number; ok: number; total: number }>`SELECT puzzle_id, band, ok, total FROM plan_stats`;
    return Response.json({ stats: rows.map((r) => ({ id: r.puzzle_id, band: r.band, ok: r.ok, total: r.total })) });
  }

  if (parts[0] === 'friends' && method === 'GET') return Response.json(await friends(me));

  // POST /api/friends/:id/block {blocked: boolean} – zablokovaný hráč mě nemůže vyzvat (partie, zápas, souboj, odveta)
  if (parts[0] === 'friends' && parts[2] === 'block' && method === 'POST') {
    const opp = String(parts[1]);
    if (!/^[0-9a-f-]{36}$/i.test(opp) || opp === me.id) throw new HttpError(400, 'Neplatný hráč.');
    if (body.blocked === false) await db.sql`DELETE FROM blocks WHERE player_id = ${me.id} AND blocked_id = ${opp}`;
    else {
      const [exists] = await db.sql`SELECT 1 FROM players WHERE id = ${opp}`;
      if (!exists) throw new HttpError(404, 'Hráč nenalezen.');
      await db.sql`INSERT INTO blocks (player_id, blocked_id) VALUES (${me.id}, ${opp}) ON CONFLICT DO NOTHING`;
      // jeho nevyřízené výzvy ke mně zmizí
      await db.sql`DELETE FROM games WHERE status = 'waiting' AND event_id IS NULL AND creator_id = ${opp} AND invited_id = ${me.id}`;
    }
    return Response.json(await friends(me));
  }

  // GET /api/games – moje partie (i výzvy, které mi někdo poslal).
  // Podle autora jen pozvánky, které ještě čekají: pořadatel turnaje je „autorem“ všech jeho partií, ale do
  // „Moje partie“ patří jen ty, ve kterých hraje. Partie zrušená před začátkem zmizí ze seznamu po dvou dnech.
  if (parts[0] === 'games' && parts.length === 1 && method === 'GET') {
    const rows = await db.sql<GameRow>`
      SELECT g.*, w.name AS white_name, b.name AS black_name, w.avatar AS white_avatar, b.avatar AS black_avatar,
      CASE WHEN g.clock_initial_ms IS NULL THEN w.rating ELSE w.rating_clock END AS white_rating,
      CASE WHEN g.clock_initial_ms IS NULL THEN b.rating ELSE b.rating_clock END AS black_rating,
        i.name AS invited_name, r.status AS rematch_status, r.creator_id AS rematch_creator
      FROM games g
      LEFT JOIN players w ON w.id = g.white_id
      LEFT JOIN players b ON b.id = g.black_id
      LEFT JOIN players i ON i.id = g.invited_id
      LEFT JOIN games r ON r.id = g.rematch_id
      WHERE (g.white_id = ${me.id} OR g.black_id = ${me.id} OR g.invited_id = ${me.id}
          OR (g.creator_id = ${me.id} AND g.status = 'waiting'))
        AND (g.status <> 'finished' OR g.updated_at > NOW() - INTERVAL '14 days')
        AND NOT (g.status = 'finished' AND g.result IS NULL AND g.updated_at < NOW() - INTERVAL '2 days')
      -- rozehrané a čekající napřed: pomalá partie by jinak u aktivního hráče vypadla za padesát novějších dohraných
      ORDER BY (g.status = 'finished'), g.updated_at DESC
      LIMIT 50`;
    return Response.json({ games: rows.map((g) => view(g, me)) });
  }

  // POST /api/games – založit partii {color: 'w'|'b'|'random', startFen?}
  if (parts[0] === 'games' && parts.length === 1 && method === 'POST') {
    const color = body.color === 'b' ? 'b' : body.color === 'w' ? 'w' : Math.random() < 0.5 ? 'w' : 'b';
    const tc = typeof body.clock === 'string' ? TIME_CONTROLS[body.clock] : undefined;
    const clockMs = tc ? tc[0] * 60_000 : null;
    const incMs = tc ? tc[1] * 1000 : null;
    // hodiny a limit na tah se vylučují
    const limit = !tc && MOVE_LIMITS.includes(Number(body.moveLimitHours)) ? Number(body.moveLimitHours) : null;
    // výzva konkrétnímu hráči: příteli, nebo komukoli ze seznamu „Všichni hráči“
    let invited: string | null = null;
    if (body.opponent) {
      const opp = String(body.opponent);
      if (!/^[0-9a-f-]{36}$/i.test(opp) || opp === me.id) throw new HttpError(400, 'Neplatný hráč.');
      await assertChallengeable(me, opp);
      await assertCanInvite(me, opp);
      invited = opp;
    }
    // omezení počtu čekajících partií a výzev: jinak jde přítele zahltit desítkami výzev a upozornění
    const [open] = await db.sql<{ waiting: number; same: number }>`
      SELECT COUNT(*)::int AS waiting, COUNT(*) FILTER (WHERE invited_id::text = ${invited}::text)::int AS same
      FROM games WHERE creator_id = ${me.id} AND status = 'waiting' AND event_id IS NULL`;
    if ((open?.waiting ?? 0) >= OPEN_WAITING_GAMES) throw new HttpError(429, `Máš už ${OPEN_WAITING_GAMES} čekajících partií. Nejdřív některou zruš.`);
    if (invited && (open?.same ?? 0) >= OPEN_CHALLENGES_PER_TARGET)
      throw new HttpError(429, `Tomuto hráči už jsi poslal(a) ${OPEN_CHALLENGES_PER_TARGET} výzvy, na které neodpověděl.`);
    const friendly = body.friendly === true;
    // tematická partie: začíná z dané pozice (zahájení nebo koncovka, kterou chtějí hráči procvičit)
    let start = START;
    if (body.startFen != null) {
      const raw = String(body.startFen);
      if (raw.length > 100) throw new HttpError(400, 'Neplatná výchozí pozice.');
      try {
        const c = new Chess(raw);
        if (c.isGameOver()) throw new Error('konec');
        start = c.fen();
      } catch {
        throw new HttpError(400, 'Neplatná výchozí pozice.');
      }
    }
    const id = await newGameId();
    await db.sql`
      INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen, move_limit_hours,
        clock_initial_ms, clock_increment_ms, clock_w_ms, clock_b_ms, invited_id, first_move_ms, friendly)
      VALUES (${id}, ${me.id}, ${color === 'w' ? me.id : null}, ${color === 'b' ? me.id : null}, ${start}, ${start}, ${limit},
        ${clockMs}, ${incMs}, ${clockMs}, ${clockMs}, ${invited}, ${clockMs != null ? FIRST_MOVE_MS : null}, ${friendly})`;
    if (invited && (await invitePushAllowed(me.id, invited))) {
      const tcLabel = tc ? ` na hodiny ${tc[0]} + ${tc[1]}` : '';
      context.waitUntil(
        notify(invited, { title: 'Výzva k partii', body: `${me.name} tě vyzývá na partii${tcLabel}. Klepni a přijmi.`, gameId: id }).catch(
          (e) => console.error(e),
        ),
      );
    }
    return gameResponse(id, me, 201);
  }

  if (parts[0] !== 'games' || !parts[1]) throw new HttpError(404, 'Neznámá adresa.');
  const id = parts[1].toUpperCase();
  const action = parts[2];

  // GET /api/games/:id?since=N – stav partie (long-poll: čeká na změnu až 20 s)
  if (!action && method === 'GET') {
    const since = Number(new URL(req.url).searchParams.get('since') ?? '-1');
    const deadline = Date.now() + LONG_POLL_MS;
    let g = await loadGame(id);
    if ((await expireIfDue(g, context)) || (await replayIfMissing(g))) g = await loadGame(id);
    // u partie na hodiny kontrolujeme častěji, aby tah soupeře přišel rychle
    // u partie bez hodin (tahy po hodinách až dnech) stačí dotaz do databáze jednou za 2,5 s – méně než polovina dotazů
    const step = g.clock_initial_ms != null && g.status === 'active' ? 450 : 2500;
    while (g.version <= since && Date.now() < deadline && !req.signal.aborted) {
      await sleep(step);
      const rows = await db.sql<{ version: number }>`SELECT version FROM games WHERE id = ${id}`;
      if (rows.length && rows[0].version > since) g = await loadGame(id);
      else if ((clockRunning(g) && clockLeft(g)[clockRunning(g)!] <= 0) || firstMoveOverdue(g)) {
        await expireIfDue(await loadGame(id), context);
        g = await loadGame(id);
      }
    }
    return Response.json({ ...view(g, me), ...(await extras(g, me)) });
  }

  if (method !== 'POST') throw new HttpError(405, 'Nepovolená metoda.');
  const g = await loadGame(id);
  const myColor = g.white_id === me.id ? 'w' : g.black_id === me.id ? 'b' : null;

  switch (action) {
    case 'join': {
      if (myColor) return gameResponse(id, me);
      if (g.status !== 'waiting') throw new HttpError(409, 'Partie už má oba hráče.');
      if (g.invited_id && g.invited_id !== me.id) throw new HttpError(403, 'Tahle výzva je pro jiného hráče.');
      // autor pozvánky mě zablokoval → ani kódem se k němu nepřipojím
      if (g.creator_id && !g.event_id) await assertCanInvite(me, g.creator_id);
      await saveIfVersion(g, {
        white_id: g.white_id ?? me.id,
        black_id: g.black_id ?? me.id,
        status: 'active',
      }, { resetClock: true });
      // přijatá odveta: hráč, který ji nabídl, to uvidí u dohrané partie hned (změna verze ho probudí)
      await db.sql`UPDATE games SET version = version + 1 WHERE rematch_id = ${id}`;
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
      const now = Date.now();
      // první tah přišel až po limitu (a nikdo se mezitím nedíval) → volná partie se ruší stejně jako u diváka
      if (firstMoveOverdue(g, now, LAG_GRACE_MS)) {
        await noStart(g, context);
        break;
      }
      const clockPatch: Partial<GameRow> = {};
      if (g.clock_initial_ms != null && clockRunning(g)) {
        // tah soupeře se k hráči dostane se zpožděním (síť, dotazování) – to mu do času nepočítáme
        const elapsed = now - new Date(g.turn_started_at!).getTime();
        const left = clockLeft(g, now)[myColor] + Math.min(LAG_GRACE_MS, Math.max(0, elapsed));
        if (left <= 0) {
          // tah přišel pozdě – čas už vypršel
          await flagIfExpired(g, context);
          break;
        }
        const val = Math.round(left + (g.clock_increment_ms ?? 0));
        if (myColor === 'w') clockPatch.clock_w_ms = val;
        else clockPatch.clock_b_ms = val;
      }
      const end = endState(c);
      await saveIfVersion(g, {
        moves: g.moves ? `${g.moves} ${uci}` : uci,
        fen: c.fen(),
        ...end,
        ...clockPatch,
        // tahem se nabídka remízy soupeře ruší
        draw_offer: null,
      }, { resetClock: true, now });
      // čas na tah: od začátku tahu po přijetí na serveru (první tahy bez začátku tahu a starší partie = -1)
      const spent = g.turn_started_at ? Math.max(0, Math.round(now - new Date(g.turn_started_at).getTime())) : -1;
      const before = g.move_ms ? g.move_ms.split(' ') : [];
      while (before.length < plies) before.push('-1');
      await db.sql`UPDATE games SET move_ms = ${[...before.slice(0, plies), String(spent)].join(' ')} WHERE id = ${g.id}`;
      notifyOpponent(context, await loadGame(id), me, 'move');
      break;
    }
    case 'resign': {
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Nelze se vzdát.');
      await saveIfVersion(g, { status: 'finished', result: myColor === 'w' ? '0-1' : '1-0', reason: 'resign', ...frozenClock(g) });
      notifyOpponent(context, g, me, 'resign');
      break;
    }
    case 'draw': {
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      const what = body.action;
      if (what === 'offer') {
        // nabídka už visí → nic se nemění a soupeř nedostane další upozornění
        if (g.draw_offer === myColor) break;
        // remízu už nabízí soupeř: moje nabídka je souhlas (dřív jeho nabídku přepsala a remíza nevznikla)
        if (g.draw_offer) {
          await saveIfVersion(g, { status: 'finished', result: '1/2-1/2', reason: 'agreement', draw_offer: null, ...frozenClock(g) });
          notifyOpponent(context, g, me, 'draw-accept');
          break;
        }
        // další nabídka až po DRAW_OFFER_GAP půltazích – jinak jde soupeře zahltit upozorněními
        const plies = pliesOf(g);
        const last = myColor === 'w' ? g.draw_ply_w : g.draw_ply_b;
        if (last != null && plies - last < DRAW_OFFER_GAP) {
          const wait = Math.ceil((DRAW_OFFER_GAP - (plies - last)) / 2);
          throw new HttpError(429, `Remízu můžeš nabídnout znovu za ${wait} ${wait === 1 ? 'tah' : wait < 5 ? 'tahy' : 'tahů'}.`);
        }
        await saveIfVersion(g, { draw_offer: myColor });
        if (myColor === 'w') await db.sql`UPDATE games SET draw_ply_w = ${plies} WHERE id = ${g.id}`;
        else await db.sql`UPDATE games SET draw_ply_b = ${plies} WHERE id = ${g.id}`;
        notifyOpponent(context, g, me, 'draw-offer');
      } else if (what === 'accept') {
        if (!g.draw_offer || g.draw_offer === myColor) throw new HttpError(409, 'Žádná nabídka remízy.');
        await saveIfVersion(g, { status: 'finished', result: '1/2-1/2', reason: 'agreement', draw_offer: null, ...frozenClock(g) });
        notifyOpponent(context, g, me, 'draw-accept');
      } else if (what === 'decline') await saveIfVersion(g, { draw_offer: null });
      else throw new HttpError(400, 'Neznámá akce.');
      break;
    }
    case 'cancel': {
      // zrušit může autor, výzvu (i nabídku odvety) může odmítnout i vyzvaný
      if ((g.creator_id !== me.id && g.invited_id !== me.id) || g.status !== 'waiting')
        throw new HttpError(409, 'Partii už nelze zrušit.');
      const gone = await db.sql`DELETE FROM games WHERE id = ${g.id} AND status = 'waiting' RETURNING id`;
      // soupeř ji ve stejné chvíli přijal → partie běží a zrušit už nejde
      if (!gone.length) throw new HttpError(409, 'Partii už nelze zrušit.');
      // byla to nabídka odvety → dohraná partie na ni přestane odkazovat (a druhý hráč to hned uvidí)
      await db.sql`UPDATE games SET rematch_id = NULL, version = version + 1 WHERE rematch_id = ${g.id}`;
      return Response.json({ deleted: true });
    }
    case 'abort': {
      // Zrušení partie, která ještě nezačala (oba hráči nemají odehraný první tah): bez výsledku, nepočítá se
      // do ratingu ani do vzájemného skóre. Smí kterýkoli z obou hráčů – jinak by šlo partii zablokovat tím,
      // že hráč nezačne hrát (hodiny se spouštějí až po prvním tahu obou).
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Partii už nelze zrušit.');
      if (!notStarted(g)) throw new HttpError(409, 'Partie už začala – teď ji můžeš jen vzdát.');
      // V zápase a turnaji se zrušená partie hraje znovu se stejnými barvami; každý hráč ji smí zrušit jen
      // jednou, jinak by se dala donekonečna odkládat. Podruhé zbývá hrát, nebo se vzdát (bod pro soupeře).
      if (await abortedBefore(g, myColor)) throw new HttpError(409, 'Tuhle partii už jsi jednou zrušil(a). Teď ji můžeš jen vzdát.');
      await abortGame(g, myColor, 'aborted');
      // (novou partii mohl mezitím založit i souběžný dotaz na stav – proto se kód čte z partie)
      await replayEventGame(g);
      const replayId = g.event_id ? (await loadGame(id)).rematch_id : null;
      context.waitUntil(
        notify(myColor === 'w' ? g.black_id : g.white_id, {
          title: 'Partie zrušena',
          body: replayId
            ? `${me.name} zrušil(a) partii před začátkem. Hraje se znovu.`
            : `${me.name} zrušil(a) partii před začátkem. Nic se nepočítá.`,
          gameId: replayId ?? g.id,
        }).catch((e) => console.error(e)),
      );
      break;
    }
    case 'rematch': {
      // Odveta je nabídka: založí se partie, která čeká na soupeře (stejně jako výzva příteli). Dokud ji soupeř
      // nepřijme, nic neběží – žádný limit na tah, žádné hodiny. Odmítnutím (cancel) nabídka zmizí.
      // Dřív odveta rovnou spustila partii se soupeřovým časem; tuhle adresu volají i starší verze aplikace,
      // proto i jim vrací jen nabídku.
      if (!myColor || g.status !== 'finished') throw new HttpError(409, 'Odvetu lze nabídnout až po partii.');
      // partie zápasu a turnaje mají pokračování daná rozpisem (aplikace tu odvetu nenabízí; starší klient by mohl)
      if (g.event_id) throw new HttpError(409, 'V zápase a turnaji odveta není – další partii určuje rozpis.');
      // nabídka už existuje (třeba ji mezitím poslal soupeř) → vrátí se ta
      if (g.rematch_id && g.rematch_status) return gameResponse(g.rematch_id, me);
      const opp = myColor === 'w' ? g.black_id : g.white_id;
      const [alive] = await db.sql`SELECT 1 FROM players WHERE id = ${opp} AND deleted_at IS NULL`;
      if (!alive) throw new HttpError(400, 'Tento hráč už aplikaci nepoužívá.');
      await assertCanInvite(me, opp!);
      const newId = await newGameId();
      // barvy se prohodí (po partii zrušené před začátkem zůstávají – nic se neodehrálo); tematická partie
      // se hraje znovu ze stejné pozice, takže si oba vyzkouší obě strany
      const mine = g.result ? (myColor === 'w' ? 'b' : 'w') : myColor;
      await db.sql`
        INSERT INTO games (id, creator_id, white_id, black_id, start_fen, fen, move_limit_hours,
          clock_initial_ms, clock_increment_ms, clock_w_ms, clock_b_ms, invited_id, first_move_ms, friendly)
        VALUES (${newId}, ${me.id}, ${mine === 'w' ? me.id : null}, ${mine === 'b' ? me.id : null}, ${g.start_fen}, ${g.start_fen}, ${g.move_limit_hours},
          ${g.clock_initial_ms}, ${g.clock_increment_ms}, ${g.clock_initial_ms}, ${g.clock_initial_ms}, ${opp},
          ${g.clock_initial_ms != null ? FIRST_MOVE_MS : null}, ${!!g.friendly})`;
      try {
        await saveIfVersion(g, { rematch_id: newId });
      } catch (e) {
        await db.sql`DELETE FROM games WHERE id = ${newId}`;
        throw e;
      }
      if (await invitePushAllowed(me.id, opp!))
        context.waitUntil(
          notify(opp, {
            title: `Šachmat – ${me.name}`,
            body: `${me.name} nabízí ${g.result ? 'odvetu' : 'novou partii'}. Klepni a přijmi, nebo odmítni.`,
            gameId: newId,
          }).catch((e) => console.error(e)),
        );
      return gameResponse(newId, me, 201);
    }
    case 'claim': {
      // výhra, když soupeři vypršel čas na tah
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      if (turnOf(g) === myColor) throw new HttpError(409, 'Na tahu jsi ty.');
      // Partie, která ještě nezačala (soupeř nezahrál první tah včas): volná partie se jen zruší (bez výsledku),
      // v zápase a turnaji ji soupeř prohrává – jinak by nepřítomný hráč zablokoval celý zápas.
      const early = notStarted(g);
      if (g.clock_initial_ms != null) {
        if (early) {
          const first = firstMoveDeadline(g);
          if (!first || Date.now() <= first.getTime()) throw new HttpError(409, 'Soupeři ještě čas nedošel.');
          if (!g.event_id) {
            await noStart(g, context);
            break;
          }
          await saveIfVersion(g, { status: 'finished', result: myColor === 'w' ? '1-0' : '0-1', reason: 'timeout', draw_offer: null });
          notifyOpponent(context, await loadGame(id), me, 'timeout');
          break;
        }
        if (!(await flagIfExpired(g, context))) throw new HttpError(409, 'Soupeři ještě čas nedošel.');
        break;
      }
      const dl = deadline(g);
      if (!dl) throw new HttpError(409, 'Tato partie nemá limit na tah.');
      if (Date.now() < dl.getTime()) throw new HttpError(409, 'Soupeři ještě čas nevypršel.');
      if (early && !g.event_id) {
        await noStart(g, context);
        break;
      }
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
    case 'review': {
      // shrnutí vlastního rozboru (přesnost, počty chyb, klíčové momenty) – soupeř ho uvidí vedle svého
      if (!myColor) throw new HttpError(403, 'V této partii nehraješ.');
      if (g.status !== 'finished' || !g.result) throw new HttpError(409, 'Shrnutí jde poslat až po dohrané partii.');
      const value = cleanShared(body, g, myColor);
      if (myColor === 'w') await db.sql`UPDATE games SET review_w = ${value}, version = version + 1 WHERE id = ${g.id}`;
      else await db.sql`UPDATE games SET review_b = ${value}, version = version + 1 WHERE id = ${g.id}`;
      break;
    }
    case 'analysis': {
      // společný rozbor po partii: pozice a šipky, které vidí oba hráči (a diváci)
      if (!myColor) throw new HttpError(403, 'V této partii nehraješ.');
      if (g.status !== 'finished') throw new HttpError(409, 'Rozbor je možný až po partii.');
      const plies = g.moves ? g.moves.split(' ').length : 0;
      const ply = Math.max(0, Math.min(plies, Math.floor(Number(body.ply) || 0)));
      const SQ = /^[a-h][1-8]$/;
      const shapes = (Array.isArray(body.shapes) ? body.shapes : [])
        .slice(0, 12)
        .filter((x: unknown): x is { orig: string; dest?: string; brush?: string } => !!x && SQ.test(String((x as { orig: string }).orig)))
        .map((x) => ({
          orig: x.orig,
          ...(x.dest && SQ.test(String(x.dest)) ? { dest: String(x.dest) } : {}),
          brush: ['green', 'red', 'blue', 'yellow'].includes(String(x.brush)) ? String(x.brush) : 'green',
        }));
      const value = JSON.stringify({ ply, shapes, by: me.id, at: Date.now() });
      await db.sql`UPDATE games SET analysis = ${value}, version = version + 1 WHERE id = ${g.id}`;
      break;
    }
    case 'takeback': {
      // Vrácení tahu se souhlasem soupeře: 'ask' požádá, 'accept' povolí (tah se vrátí), 'decline' odmítne nebo stáhne.
      if (!myColor || g.status !== 'active') throw new HttpError(409, 'Partie neběží.');
      const opp = myColor === 'w' ? 'b' : 'w';
      const plies = pliesOf(g);
      const pending = g.takeback_by && g.takeback_ply === plies ? g.takeback_by : null;
      const what = body.action;
      if (what === 'ask') {
        if (g.event_id) throw new HttpError(409, 'V zápase a turnaji se tahy nevracejí.');
        if (pending === myColor) break;
        if (pending) throw new HttpError(409, 'O vrácení tahu už žádá soupeř – nejdřív mu odpověz.');
        // na tahu je soupeř → vrací se jen můj poslední tah; jsem na tahu já → můj tah i soupeřova odpověď
        const back = replay(g).turn() === myColor ? 2 : 1;
        if (plies < back) throw new HttpError(409, 'Ještě jsi netáhl(a) – není co vracet.');
        const used = (myColor === 'w' ? g.takeback_n_w : g.takeback_n_b) ?? 0;
        if (used >= TAKEBACKS_PER_GAME) throw new HttpError(429, `O vrácení tahu jde v jedné partii požádat nejvýš ${TAKEBACKS_PER_GAME}×.`);
        const set = await db.sql`
          UPDATE games SET takeback_by = ${myColor}, takeback_plies = ${back}, takeback_ply = ${plies},
            takeback_n_w = takeback_n_w + ${myColor === 'w' ? 1 : 0}, takeback_n_b = takeback_n_b + ${myColor === 'b' ? 1 : 0},
            version = version + 1
          WHERE id = ${g.id} AND moves = ${g.moves} AND status = 'active' RETURNING id`;
        if (!set.length) throw new HttpError(409, 'Partie se mezitím změnila, načítám znovu.');
        notifyOpponent(context, g, me, 'takeback-ask');
      } else if (what === 'accept') {
        if (pending !== opp) throw new HttpError(409, 'Žádná žádost o vrácení tahu.');
        const back = Math.min(plies, g.takeback_plies ?? 1);
        const kept = g.moves.split(' ').slice(0, plies - back);
        const c = new Chess(g.start_fen);
        for (const u of kept) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
        // hodiny zůstávají, jak jsou (spotřebovaný čas se nevrací); hráči na tahu začíná běžet nový tah
        await saveIfVersion(g, { moves: kept.join(' '), fen: c.fen(), draw_offer: null }, { resetClock: true });
        await db.sql`
          UPDATE games SET takeback_by = NULL, takeback_plies = NULL, takeback_ply = NULL,
            move_ms = ${(g.move_ms ? g.move_ms.split(' ') : []).slice(0, kept.length).join(' ') || null}
          WHERE id = ${g.id}`;
        notifyOpponent(context, g, me, 'takeback-accept');
      } else if (what === 'decline') {
        if (!pending) break;
        await db.sql`UPDATE games SET takeback_by = NULL, takeback_plies = NULL, takeback_ply = NULL, version = version + 1 WHERE id = ${g.id}`;
        // odmítnutí se soupeři oznámí; stažení vlastní žádosti ne
        if (pending === opp) notifyOpponent(context, g, me, 'takeback-decline');
      } else throw new HttpError(400, 'Neznámá akce.');
      break;
    }
    case 'chat': {
      // Zpráva soupeři. Jen hráči partie; zablokovaný hráč psát nemůže. Text se ukládá tak, jak přišel (bez řídicích
      // znaků) – aplikace ho vypisuje jako prostý text.
      if (!myColor) throw new HttpError(403, 'V této partii nehraješ.');
      if (g.status === 'waiting') throw new HttpError(409, 'Soupeř se ještě nepřipojil.');
      const oppId = myColor === 'w' ? g.black_id : g.white_id;
      if (oppId) {
        const blocked = await db.sql`
          SELECT 1 FROM blocks WHERE (player_id = ${oppId} AND blocked_id = ${me.id}) OR (player_id = ${me.id} AND blocked_id = ${oppId}) LIMIT 1`;
        if (blocked.length) throw new HttpError(403, 'Tomuto hráči teď psát nejde.');
      }
      const text = String(body.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX_CHARS);
      if (!text) throw new HttpError(400, 'Prázdná zpráva.');
      const [mine] = await db.sql<{ n: number; last: Date | null }>`
        SELECT COUNT(*)::int AS n, MAX(created_at) AS last FROM game_chat WHERE game_id = ${g.id} AND color = ${myColor}`;
      if (mine.n >= CHAT_PER_PLAYER) throw new HttpError(429, 'V téhle partii už jsi napsal(a) hodně zpráv.');
      if (mine.last && Date.now() - new Date(mine.last).getTime() < 1000) throw new HttpError(429, 'Pomaleji se zprávami 🙂');
      await db.sql`INSERT INTO game_chat (game_id, color, body) VALUES (${g.id}, ${myColor}, ${text})`;
      // zpráva partii nemění, jen zvýší verzi, aby se soupeři hned ukázala
      await db.sql`UPDATE games SET version = version + 1 WHERE id = ${g.id}`;
      // upozornění nejvýš jednou za dvě minuty (soupeři u partie se neposílá vůbec – lib/push isPresent)
      if (oppId && (!mine.last || Date.now() - new Date(mine.last).getTime() > 120_000))
        context.waitUntil(notify(oppId, { title: `Šachmat – ${me.name}`, body: text.length > 80 ? `${text.slice(0, 79)}…` : text, gameId: g.id }).catch((e) => console.error(e)));
      break;
    }
    case 'react': {
      if (!myColor) throw new HttpError(403, 'V této partii nehraješ.');
      const emoji = String(body.emoji ?? '');
      if (!REACTIONS.includes(emoji) && !QUICK_MESSAGES.includes(emoji)) throw new HttpError(400, 'Neznámá reakce.');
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
  return gameResponse(id, me);
}

// ---------- hodinová kontrola partií (volá plánovaná funkce remind.mts) ----------
// Dřív server vypršený čas řešil, jen když se na partii někdo podíval; opuštěná partie tak visela jako
// rozehraná a jeden nepřítomný hráč zablokoval tabulku turnaje (docs/audit-2026-12/online.md A2, B2).

/** jak dlouho po vypršení limitu na tah čeká partie zápasu / turnaje na ruční „vzít si výhru“, než ji server uzavře */
export const EVENT_GRACE_MS = 12 * 3600_000;
/** od jakého podílu limitu na tah dostane hráč na tahu připomínku */
export const NUDGE_SHARE = 0.8;

/** Je v časovém pásmu hráče den (8–22 h)? V noci upozornění neposíláme, počkají na další hodinový běh. */
function daytime(tz: string | null | undefined, now: number): boolean {
  let hour = new Date(now).getUTCHours();
  try {
    hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Europe/Prague', hour: '2-digit', hourCycle: 'h23' }).format(new Date(now)));
  } catch {
    /* neznámé pásmo – bereme UTC */
  }
  return hour >= 8 && hour < 22;
}

export interface SweepResult {
  /** partie na hodiny ukončené na čas nebo zrušené, protože nezačaly */
  clocks: number;
  /** partie zápasů a turnajů uzavřené po vypršení limitu na tah */
  events: number;
  /** odeslané připomínky „limit se blíží“ a „soupeři vypršel limit“ */
  nudges: number;
}

/**
 * Projde běžící partie a vyřídí, co se má stát samo:
 *  1. partie na hodiny: spadlý praporek, volná partie, která nezačala včas;
 *  2. partie zápasu / turnaje, kde limit na tah (nebo na první tah) vypršel před víc než EVENT_GRACE_MS: výhra soupeře;
 *  3. upozornění: hráči na tahu, když mu zbývá méně než pětina limitu; čekajícímu hráči, když soupeři limit vypršel.
 * Chyba u jedné partie nezastaví ostatní. V jednom běhu nejvýš 100 + 100 partií od nejstarších (plánovaná funkce
 * má 30 vteřin), zbytek přijde na řadu za hodinu.
 */
export async function sweepGames(now = Date.now()): Promise<SweepResult> {
  const out: SweepResult = { clocks: 0, events: 0, nudges: 0 };
  const pending: Promise<unknown>[] = [];
  const context = { waitUntil: (p: Promise<unknown>) => void pending.push(p) } as unknown as Context;
  const safe = async (id: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 409)) console.error('kontrola partie', id, e);
    }
  };
  const nowIso = new Date(now).toISOString();

  // 1. partie na hodiny
  const clocked = await db.sql<{ id: string }>`
    SELECT id FROM games WHERE status = 'active' AND clock_initial_ms IS NOT NULL AND turn_started_at IS NOT NULL
      AND turn_started_at < ${nowIso}::timestamptz - INTERVAL '5 seconds'
    ORDER BY turn_started_at LIMIT 100`;
  for (const { id } of clocked)
    await safe(id, async () => {
      const g = await loadGame(id);
      if (g.status !== 'active') return;
      if (await expireIfDue(g, context)) {
        out.clocks++;
        return;
      }
      // partie zápasu, která nezačala: po lhůtě výhra čekajícího hráče (volnou partii už zrušil expireIfDue)
      const first = firstMoveDeadline(g);
      if (g.event_id && first && now > first.getTime() + EVENT_GRACE_MS) {
        const idle = turnOf(g);
        await saveIfVersion(g, { status: 'finished', result: idle === 'w' ? '0-1' : '1-0', reason: 'timeout', draw_offer: null });
        out.events++;
        await timeoutNotice(g, idle, pending);
      }
    });

  // 2. a 3. partie s limitem na tah
  const limited = await db.sql<{ id: string }>`
    SELECT id FROM games WHERE status = 'active' AND clock_initial_ms IS NULL AND move_limit_hours IS NOT NULL
      AND turn_started_at IS NOT NULL
      AND turn_started_at < ${nowIso}::timestamptz - (move_limit_hours * ${NUDGE_SHARE}::float8) * INTERVAL '1 hour'
      -- Volnou partii server sám neukončí; po druhém upozornění (nudge = 2) u ní už není co dělat. Bez téhle podmínky
      -- by sto opuštěných volných partií navždy zabralo celou dávku a na partie zápasů by nedošlo (druhá kontrola, V5).
      AND (event_id IS NOT NULL OR COALESCE(nudge, 0) < 2)
    ORDER BY turn_started_at LIMIT 100`;
  for (const { id } of limited)
    await safe(id, async () => {
      const g = await loadGame(id);
      const dl = deadline(g);
      if (!dl || g.status !== 'active' || !g.white_id || !g.black_id) return;
      const idle = turnOf(g);
      const idleId = idle === 'w' ? g.white_id : g.black_id;
      const waitingId = idle === 'w' ? g.black_id : g.white_id;
      const name = (c: 'w' | 'b') => (c === 'w' ? g.white_name : g.black_name) ?? 'Soupeř';
      const late = now - dl.getTime();
      if (late > EVENT_GRACE_MS && g.event_id) {
        const winner = idle === 'w' ? 'b' : 'w';
        const draw = !notStarted(g) && !canMate(replay(g), winner);
        await saveIfVersion(g, { status: 'finished', result: draw ? '1/2-1/2' : winner === 'w' ? '1-0' : '0-1', reason: 'timeout', draw_offer: null });
        out.events++;
        await timeoutNotice(g, idle, pending, draw);
        return;
      }
      const [zones] = await db.sql<{ idle_tz: string | null; waiting_tz: string | null }>`
        SELECT (SELECT remind_tz FROM players WHERE id = ${idleId}) AS idle_tz, (SELECT remind_tz FROM players WHERE id = ${waitingId}) AS waiting_tz`;
      const nudge = g.nudge ?? 0;
      if (late > 0 && nudge < 2) {
        if (!daytime(zones?.waiting_tz, now)) return;
        const [took] = await db.sql<{ id: string }>`UPDATE games SET nudge = 2 WHERE id = ${g.id} AND nudge < 2 AND moves = ${g.moves} AND status = 'active' RETURNING id`;
        if (!took) return;
        out.nudges++;
        pending.push(
          notify(waitingId, {
            title: 'Soupeři vypršel čas na tah',
            body: g.event_id ? `${name(idle)} nestihl(a) táhnout. Můžeš si vzít výhru; jinak partie skončí sama do 12 hodin.` : `${name(idle)} nestihl(a) táhnout – můžeš si vzít výhru.`,
            gameId: g.id,
          }).catch((e) => console.error(e)),
        );
      } else if (late <= 0 && nudge < 1) {
        if (!daytime(zones?.idle_tz, now)) return;
        const [took] = await db.sql<{ id: string }>`UPDATE games SET nudge = 1 WHERE id = ${g.id} AND nudge < 1 AND moves = ${g.moves} AND status = 'active' RETURNING id`;
        if (!took) return;
        out.nudges++;
        const hours = Math.max(1, Math.round(-late / 3600_000));
        pending.push(
          notify(idleId, {
            title: 'Jsi na tahu',
            body: `Na tah proti hráči ${name(idle === 'w' ? 'b' : 'w')} ti ${hours === 1 ? 'zbývá asi hodina' : hours < 5 ? `zbývají asi ${hours} hodiny` : `zbývá asi ${hours} hodin`}.`,
            gameId: g.id,
          }).catch((e) => console.error(e)),
        );
      }
    });
  // 4. zápasy a turnaje, které po dohrané partii nepokročily (pád funkce mezi uložením partie a založením další):
  //    mají odehranou aspoň jednu partii, žádná neběží a chvíli se nic nedělo → zkusit pokročit znovu
  const stuck = await db.sql<{ id: string }>`
    SELECT e.id FROM events e WHERE e.status = 'active' AND e.updated_at < ${nowIso}::timestamptz - INTERVAL '5 minutes'
      AND EXISTS (SELECT 1 FROM games g WHERE g.event_id = e.id AND g.status = 'finished' AND g.result IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM games g WHERE g.event_id = e.id AND g.status <> 'finished')
      AND NOT EXISTS (SELECT 1 FROM games g WHERE g.event_id = e.id AND g.updated_at > ${nowIso}::timestamptz - INTERVAL '5 minutes')
    LIMIT 20`;
  for (const { id } of stuck) await safe(id, () => advanceEvent(id));
  await Promise.all(pending);
  return out;
}

/** Oznámení oběma hráčům, že partii zápasu / turnaje uzavřel server po vypršení limitu. */
async function timeoutNotice(g: GameRow, idle: 'w' | 'b', pending: Promise<unknown>[], draw = false) {
  const idleId = idle === 'w' ? g.white_id : g.black_id;
  const waitingId = idle === 'w' ? g.black_id : g.white_id;
  const idleName = (idle === 'w' ? g.white_name : g.black_name) ?? 'Soupeř';
  pending.push(
    notify(idleId, { title: 'Konec partie', body: draw ? 'Vypršel ti čas na tah. Soupeř nemá materiál na mat – remíza.' : 'Vypršel ti čas na tah, partie skončila prohrou.', gameId: g.id }).catch((e) => console.error(e)),
    notify(waitingId, { title: 'Konec partie', body: draw ? `${idleName} nestihl(a) táhnout, ale nemáš materiál na mat – remíza.` : `${idleName} nestihl(a) táhnout – vyhráváš na čas.`, gameId: g.id }).catch((e) => console.error(e)),
  );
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
