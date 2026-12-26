// Klient pro online partie (volá Netlify Function /api/*).
import type { SharedReview } from './sharedReview';
import { isThematic, thematicOf } from '../content/thematic';
import { setBadgePart } from './badge';
import { noteResponse } from './signedOut';

export interface OnlinePlayer {
  id: string;
  name: string;
  rating?: number | null;
  /** klíč avataru (lib/faces AVATARS), null = bez avataru; starší server ho neposílá */
  avatar?: string | null;
}

/** souboj v úlohách: stejných deset úloh pro dva hráče */
export interface Duel {
  id: string;
  puzzles: string[];
  rating: number;
  createdAt: string;
  role: 'creator' | 'opponent' | 'guest';
  opponent: { id: string; name: string } | null;
  invited: boolean;
  mine: { solved: number; ms: number; answers: boolean[] } | null;
  /** soupeřův výsledek – server ho pošle až po odevzdání vlastního */
  theirs: { solved: number; ms: number; answers: boolean[] } | null;
  theirsDone: boolean;
  finished: boolean;
  winner: 1 | 0 | -1 | null;
}

/** zpráva v chatu partie: kdo ji napsal (barva), text a čas */
export interface ChatMessage {
  id: number;
  c: 'w' | 'b';
  t: string;
  at: string;
}

export interface Friend {
  id: string;
  name: string;
  avatar?: string | null;
  rating: number;
  ratedGames: number;
  /** rating a počet hodnocených partií na hodiny (od 0.62; starší server je neposílá) */
  ratingClock?: number;
  ratedClockGames?: number;
  online: boolean;
  games: number;
  myScore: number;
  oppScore: number;
  /** probíhající partie přítele (dá se sledovat) */
  liveGame: string | null;
  /** zablokoval jsem ho: nemůže mě vyzvat */
  blocked?: boolean;
}

/** Hráč ze seznamu „Všichni hráči“ (zatím jsme spolu nehráli). */
export type OtherPlayer = Pick<Friend, 'id' | 'name' | 'avatar' | 'rating' | 'ratedGames' | 'ratingClock' | 'ratedClockGames' | 'online' | 'blocked'>;

/** Rychlé zprávy v online partii (stejný seznam je na serveru). */
export const QUICK_MESSAGES = [
  'Dobrou hru!',
  'Pěkný tah!',
  'Dobrá partie!',
  'Ještě jednu?',
  'Díky!',
  'Přemýšlím…',
  'Musím na chvíli odejít',
  'Ups 😅',
];

export interface OnlineGame {
  id: string;
  startFen: string;
  moves: string[];
  fen: string;
  status: 'waiting' | 'active' | 'finished';
  result: string | null;
  reason: string | null;
  drawOffer: 'w' | 'b' | null;
  rematchId: string | null;
  version: number;
  white: OnlinePlayer | null;
  black: OnlinePlayer | null;
  myColor: 'w' | 'b' | null;
  isCreator: boolean;
  updatedAt: string;
  /** limit na jeden tah v hodinách (null = bez limitu) */
  moveLimitHours?: number | null;
  /** do kdy musí táhnout hráč na tahu */
  deadline?: string | null;
  serverTime?: string;
  /** poslední reakce každé strany ve tvaru „emoji|čas“ */
  reactions?: { w: string | null; b: string | null };
  /** žádost o vrácení tahu, která čeká na odpověď (kdo žádá a kolik půltahů se vrátí) */
  takeback?: { by: 'w' | 'b'; plies: number } | null;
  /** kolikrát ještě smím v této partii o vrácení požádat */
  takebacksLeft?: number;
  /** zprávy mezi hráči (jen hráčům partie), od nejstarší */
  chat?: ChatMessage[];
  /** hodiny u partie na čas (null = bez hodin) */
  clock?: GameClock | null;
  /** vzájemné skóre z dokončených partií proti tomuto soupeři */
  h2h?: { me: number; opp: number; games: number } | null;
  /** výzva konkrétnímu hráči */
  invited?: { id: string; name: string; me: boolean } | null;
  /** partie patří do zápasu nebo turnaje */
  event?: { id: string; round: number | null } | null;
  /** společný rozbor po partii */
  analysis?: SharedAnalysis | null;
  /**
   * Nabídka odvety u dohrané partie: čeká na přijetí (`waiting`), nebo se už hraje. `mine` = nabídl jsem ji já.
   * U partie zápasu zrušené před začátkem ukazuje na partii, která se hraje místo ní.
   */
  rematch?: { id: string; status: 'waiting' | 'active' | 'finished'; mine: boolean } | null;
  /** partie na hodiny před prvním tahem obou hráčů: do kdy musí hráč na tahu začít */
  firstMoveDeadline?: string | null;
  /** partie ještě nezačala a smím ji zrušit (bez výsledku) */
  canAbort?: boolean;
  /** kdo partii zrušil před začátkem (zrušená partie je dohraná bez výsledku) */
  abortedBy?: 'w' | 'b' | null;
  /** dohraná partie: počítá se do vzájemného skóre / do ratingu? (null = starší partie, server to neuvádí) */
  counted?: boolean | null;
  /** přátelská partie: do vzájemného skóre ano, rating nemění */
  friendly?: boolean;
  /** čas na každý půltah v ms (-1 = neznámý); starší server neposílá */
  moveTimes?: number[];
  /** shrnutí rozboru obou hráčů (každý posílá své); null u nedohrané partie */
  shared?: { w: unknown; b: unknown } | null;
  rated?: boolean | null;
  /** kolik hodnocených partií už dnes tahle dvojice dohrála, a denní limit */
  ratedToday?: number | null;
  ratedCap?: number;
  /** od kolika půltahů se partie počítá bez ohledu na způsob konce */
  countPlies?: number;
}

export interface SharedAnalysis {
  ply: number;
  shapes: { orig: string; dest?: string; brush: string }[];
  by: string;
  at: number;
}

export interface Standing {
  id: string;
  name: string;
  rating: number;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  sb: number;
  /** pořadí; hráči shodní ve všech kritériích mají stejné (dělené místo). Starší server ho neposílá. */
  rank?: number;
}

/** Pořadí v tabulce jako text: „2.“, při děleném místě „1.–3.“. */
export function rankLabel(table: Standing[], i: number): string {
  const rank = table[i]?.rank ?? i + 1;
  const shared = table.filter((r, k) => (r.rank ?? k + 1) === rank).length;
  return shared > 1 ? `${rank}.–${rank + shared - 1}.` : `${rank}.`;
}

export interface OnlineEvent {
  id: string;
  kind: 'match' | 'tournament';
  name: string;
  status: 'open' | 'active' | 'finished';
  gamesCount: number;
  clock: string | null;
  moveLimitHours: number | null;
  isCreator: boolean;
  joined: boolean;
  invited: { id: string; name: string; me: boolean } | null;
  players: { id: string; name: string; rating: number }[];
  games: {
    id: string;
    round: number;
    white: { id: string; name: string };
    black: { id: string; name: string };
    status: string;
    result: string | null;
    plies: number;
    mine: boolean;
  }[];
  standings: Standing[];
  createdAt: string;
}

/** ½ místo ,5 */
export function points(n: number): string {
  return Number.isInteger(n) ? String(n) : `${Math.floor(n) || ''}½`;
}

export function eventUrl(id: string): string {
  return `${location.origin}/#/online/z/${id}`;
}

export interface GameClock {
  initialMs: number;
  incrementMs: number;
  /** zbývající čas v okamžiku turnStartedAt */
  w: number;
  b: number;
  /** čí hodiny běží (null = stojí: před prvním tahem obou hráčů nebo po konci) */
  running: 'w' | 'b' | null;
  turnStartedAt: string | null;
}

/** Tempa partie na hodiny: minuty na partii + sekundy za tah. */
export const TIME_CONTROLS: { id: string; label: string; kind: string }[] = [
  { id: '3+2', label: '3 + 2', kind: 'bleskovka' },
  { id: '5+0', label: '5 + 0', kind: 'bleskovka' },
  { id: '5+3', label: '5 + 3', kind: 'bleskovka' },
  { id: '10+0', label: '10 + 0', kind: 'rapid' },
  { id: '10+5', label: '10 + 5', kind: 'rapid' },
  { id: '15+10', label: '15 + 10', kind: 'rapid' },
  { id: '30+0', label: '30 + 0', kind: 'klasika' },
];

export function clockLabel(c: GameClock): string {
  return `${Math.round(c.initialMs / 60_000)} + ${Math.round(c.incrementMs / 1000)}`;
}

/** Zbývající čas na hodinách v daném okamžiku (čas serveru). */
export function clockLeft(c: GameClock, color: 'w' | 'b', serverNow: number): number {
  const base = c[color];
  if (c.running !== color || !c.turnStartedAt) return base;
  return base - (serverNow - new Date(c.turnStartedAt).getTime());
}

/** Formát hodin: „4:05“, pod 10 s „7.3“. */
export function formatClock(ms: number): string {
  if (ms <= 0) return '0:00';
  if (ms < 10_000) return (Math.floor(ms / 100) / 10).toFixed(1);
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  if (m >= 60) return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** výchozí čas na tah u nové partie „bez spěchu“ (dřív „Bez limitu“ – opuštěná partie pak nikdy neskončila) */
export const DEFAULT_MOVE_LIMIT = 72;

/**
 * Čas na tah pro novou partii: naposledy zvolený (uložený v zařízení), jinak 3 dny.
 * „Bez limitu“ se pamatuje jako 'none'. Prázdná hodnota je ze starší verze, kde byl „Bez limitu“ výchozí
 * a ukládal se při každé nové partii – nebere se proto jako hráčova volba.
 */
export function savedMoveLimit(raw: string | null): number | null {
  if (raw === 'none') return null;
  const n = Number(raw);
  return raw && MOVE_LIMITS.some((l) => l.hours === n) ? n : DEFAULT_MOVE_LIMIT;
}

export const MOVE_LIMITS: { hours: number | null; label: string }[] = [
  { hours: null, label: 'Bez limitu' },
  { hours: 24, label: '1 den' },
  { hours: 72, label: '3 dny' },
  { hours: 168, label: '7 dní' },
];
export const REACTIONS = ['👍', '👏', '😮', '😅', '🤔', '🔥', '😂', '🤝'];

/** Zbývající čas jako text: „2 d 5 h“, „3 h 12 min“, „8 min“. */
export function formatLeft(ms: number): string {
  if (ms <= 0) return 'vypršel';
  const min = Math.floor(ms / 60_000);
  const h = Math.floor(min / 60);
  const d = Math.floor(h / 24);
  if (d) return `${d} d ${h % 24} h`;
  if (h) return `${h} h ${min % 60} min`;
  return `${Math.max(1, min)} min`;
}

export interface Identity {
  id: string;
  name: string;
  token: string;
  /** jméno účtu, když je zařízení přihlášené k účtu (jinak chybí) */
  login?: string;
  /** přihlášeno dočasným heslem od správce – hráč si má zvolit vlastní */
  mustChangePassword?: boolean;
}

const KEY = 'sachmat.online';

export function identity(): Identity | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** kdy naposledy odešel požadavek jménem hráče (server podle něj pozná, že je hráč v aplikaci) */
let lastCallAt = 0;
/** stejné okno jako na serveru (netlify/lib/push.mts PRESENT_SECONDS) + rezerva na čekání na tah */
const PRESENCE_MS = 60_000;

/**
 * Aplikace mizí z očí (skrytá karta, zamčený telefon): řekneme serveru, ať zase posílá upozornění. Jen když se
 * s ním aplikace v poslední minutě bavila – jinak hráče za přítomného nepovažuje a není co hlásit. Požadavek je
 * `keepalive`, aby doběhl, i když prohlížeč stránku hned uspí.
 */
export function sayAway(now = Date.now()): boolean {
  const me = identity();
  if (!me || !lastCallAt || now - lastCallAt > PRESENCE_MS) return false;
  lastCallAt = 0;
  try {
    void fetch('/api/away', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: `Bearer ${me.token}` }, body: '{}' }).catch(() => {});
  } catch {
    /* starší prohlížeč bez keepalive – upozornění přijde nejpozději s dalším tahem */
  }
  return true;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const me = identity();
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (me) headers.authorization = `Bearer ${me.token}`;
  let res: Response;
  // hráč má aplikaci na očích: server mu po tuto chvíli neposílá upozornění (viz sayAway)
  if (me && typeof document !== 'undefined' && document.visibilityState === 'visible') {
    headers['x-present'] = '1';
    lastCallAt = Date.now();
  }
  try {
    res = await fetch(`/api/${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  // 401 na zařízení přihlášeném k účtu = odhlášeno odjinud (upozornění na úvodu, viz signedOut.ts)
  noteResponse(res.status, me?.token, identity());
  const data = await res.json().catch((e) => {
    // Požadavek zrušený až při čtení odpovědi (hlavičky už dorazily) je pořád zrušený požadavek –
    // ne prázdná odpověď. Čekání na tah soupeře se ruší po každém vlastním tahu.
    if ((e as Error).name === 'AbortError') throw e;
    return {};
  });
  // Přezdívka bez účtu, kterou server už nezná (prázdné nepoužívané přezdívky po měsíci maže): zařízení ji zapomene,
  // ať si hráč v Online může založit novou – jinak by tu zůstala chyba „Neznámý hráč“ natrvalo.
  if (forgetsIdentity(res.status, me, identity())) localStorage.removeItem(KEY);
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  return data as T;
}

/** Má zařízení po této odpovědi zapomenout svou identitu? Jen 401, jen přezdívka bez účtu a jen pro token, který pořád používá. */
export function forgetsIdentity(status: number, sent: Identity | null, now: Identity | null): boolean {
  return status === 401 && !!sent && !sent.login && !!now && now.token === sent.token;
}

/** `strength` = odhad síly z aplikace; nový hráč podle něj dostane výchozí online rating (jinak 1200). */
export async function register(name: string, strength?: number): Promise<Identity> {
  const me = identity();
  if (me) {
    const p = await call<OnlinePlayer>('player', { method: 'POST', body: JSON.stringify({ name }) });
    const updated = { ...me, name: p.name };
    localStorage.setItem(KEY, JSON.stringify(updated));
    return updated;
  }
  const p = await call<Identity>('player', { method: 'POST', body: JSON.stringify({ name, strength }) });
  localStorage.setItem(KEY, JSON.stringify(p));
  return p;
}

export const api = {
  myGames: () => call<{ games: OnlineGame[] }>('games').then((r) => r.games),
  create: (color: 'w' | 'b' | 'random', moveLimitHours: number | null = null, clock: string | null = null, opponent?: string, startFen?: string, friendly = false) =>
    call<OnlineGame>('games', { method: 'POST', body: JSON.stringify({ color, moveLimitHours, clock, opponent, startFen, friendly }) }),
  /** kdo mě zve (veřejné – jde zavolat i bez přezdívky) */
  inviteInfo: (id: string) => call<{ id: string; name: string; avatar: string | null }>(`invite/${encodeURIComponent(id)}`),
  /** přijmout pozvánku: oba se uvidí v seznamu hráčů a mohou se vyzvat */
  acceptInvite: (id: string) => call<{ id: string; name: string }>(`invite/${encodeURIComponent(id)}/accept`, { method: 'POST' }),
  /** být vidět v seznamu „Všichni hráči“ */
  setListed: (listed: boolean) => call<{ listed: boolean }>('player/listed', { method: 'POST', body: JSON.stringify({ listed }) }),
  setAvatar: (avatar: string | null) => call<{ avatar: string | null }>('player/avatar', { method: 'POST', body: JSON.stringify({ avatar: avatar ?? '' }) }),
  friends: () => call<{ me: { id: string; name: string; rating: number; ratedGames: number; ratingClock?: number; ratedClockGames?: number; avatar?: string | null; listed?: boolean }; friends: Friend[]; others?: OtherPlayer[] }>('friends'),
  planResult: (id: string, ok: boolean, strength: number) => call<{ ok: boolean }>('plan-result', { method: 'POST', body: JSON.stringify({ id, ok, strength }) }),
  planStats: () => call<{ stats: { id: string; band: number; ok: number; total: number }[] }>('plan-stats'),
  block: (id: string, blocked: boolean) =>
    call<{ friends: Friend[]; others?: OtherPlayer[] }>(`friends/${encodeURIComponent(id)}/block`, { method: 'POST', body: JSON.stringify({ blocked }) }),
  get: (id: string, since = -1, signal?: AbortSignal) =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}?since=${since}`, { signal }),
  join: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/join`, { method: 'POST' }),
  /** `timeoutMs`: po této době se čekání vzdá (chyba „nejsi připojený“) – volající se pak zeptá na skutečný stav */
  move: (id: string, uci: string, version: number, ply: number, timeoutMs?: number) => {
    const init: RequestInit = { method: 'POST', body: JSON.stringify({ uci, version, ply }) };
    if (!timeoutMs) return call<OnlineGame>(`games/${encodeURIComponent(id)}/move`, init);
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), timeoutMs);
    return call<OnlineGame>(`games/${encodeURIComponent(id)}/move`, { ...init, signal: c.signal })
      .catch((e) => {
        if ((e as Error).name === 'AbortError') throw new ApiError(0, 'Server neodpověděl včas.');
        throw e;
      })
      .finally(() => clearTimeout(t));
  },
  claim: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/claim`, { method: 'POST' }),
  react: (id: string, emoji: string) =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}/react`, { method: 'POST', body: JSON.stringify({ emoji }) }),
  resign: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/resign`, { method: 'POST' }),
  /** vrácení tahu se souhlasem soupeře: požádat, povolit, odmítnout (nebo stáhnout vlastní žádost) */
  takeback: (id: string, action: 'ask' | 'accept' | 'decline') =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}/takeback`, { method: 'POST', body: JSON.stringify({ action }) }),
  /** zpráva soupeři v partii */
  chat: (id: string, text: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/chat`, { method: 'POST', body: JSON.stringify({ text }) }),
  draw: (id: string, action: 'offer' | 'accept' | 'decline') =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}/draw`, { method: 'POST', body: JSON.stringify({ action }) }),
  cancel: (id: string) => call<{ deleted: boolean }>(`games/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  /** zruší partii, která ještě nezačala (oba hráči nemají odehraný první tah) – bez výsledku */
  abort: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/abort`, { method: 'POST' }),
  /** nabídne odvetu: vrátí partii, která čeká, až ji soupeř přijme (join) nebo odmítne (cancel) */
  shareReview: (id: string, review: SharedReview) => call<OnlineGame>(`games/${encodeURIComponent(id)}/review`, { method: 'POST', body: JSON.stringify(review) }),
  rematch: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/rematch`, { method: 'POST' }),
  analysis: (id: string, ply: number, shapes: SharedAnalysis['shapes']) =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}/analysis`, { method: 'POST', body: JSON.stringify({ ply, shapes }) }),
  duels: () => call<{ duels: Duel[] }>('duels').then((r) => r.duels),
  duel: (id: string) => call<Duel>(`duels/${encodeURIComponent(id)}`),
  createDuel: (puzzles: string[], rating: number, opponent?: string) =>
    call<Duel>('duels', { method: 'POST', body: JSON.stringify({ puzzles, rating, opponent }) }),
  joinDuel: (id: string) => call<Duel>(`duels/${encodeURIComponent(id)}/join`, { method: 'POST', body: '{}' }),
  duelResult: (id: string, answers: boolean[], ms: number) =>
    call<Duel>(`duels/${encodeURIComponent(id)}/result`, { method: 'POST', body: JSON.stringify({ answers, ms }) }),
  events: () => call<{ events: OnlineEvent[] }>('events').then((r) => r.events),
  event: (id: string) => call<OnlineEvent>(`events/${encodeURIComponent(id)}`),
  createEvent: (opts: {
    kind: 'match' | 'tournament';
    name?: string;
    gamesCount?: number;
    clock?: string | null;
    moveLimitHours?: number | null;
    opponent?: string;
  }) => call<OnlineEvent>('events', { method: 'POST', body: JSON.stringify(opts) }),
  eventAction: (id: string, action: 'join' | 'start' | 'leave') =>
    call<OnlineEvent>(`events/${encodeURIComponent(id)}/${action}`, { method: 'POST' }),
  cancelEvent: (id: string) => call<{ deleted: boolean }>(`events/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
};

export function myTurn(g: OnlineGame): boolean {
  if (g.status !== 'active' || !g.myColor) return false;
  const turn = (g.moves.length % 2 === 0) === (g.startFen.split(' ')[1] === 'w') ? 'w' : 'b';
  return turn === g.myColor;
}

export const REASON: Record<string, string> = {
  mate: 'mat',
  resign: 'vzdání',
  stalemate: 'pat',
  insufficient: 'nedostatek materiálu',
  repetition: 'trojí opakování',
  fifty: 'pravidlo 50 tahů',
  agreement: 'dohoda',
  timeout: 'vypršel čas na tah',
  flag: 'došel čas',
};

/** Partie zrušená před začátkem: dohraná, ale bez výsledku – nepočítá se nikam. */
export function isAborted(g: OnlineGame): boolean {
  return g.status === 'finished' && !g.result;
}

export function resultText(g: OnlineGame): string {
  if (g.status !== 'finished') return '';
  if (!g.result) {
    const byMe = !!g.myColor && g.abortedBy === g.myColor;
    if (g.reason === 'nostart') return `Partie zrušena – ${!g.myColor || byMe ? 'první tah nepřišel včas' : 'soupeř nezačal hrát'}`;
    return g.myColor && g.abortedBy && !byMe ? 'Partie zrušena – soupeř ji zrušil před začátkem' : 'Partie zrušena před začátkem';
  }
  const why = g.reason ? ` (${REASON[g.reason] ?? g.reason})` : '';
  if (g.result === '1/2-1/2') return `Remíza${why}`;
  const winner = g.result === '1-0' ? 'w' : 'b';
  if (g.myColor) return (winner === g.myColor ? 'Vyhrál jsi' : 'Prohrál jsi') + why;
  return (winner === 'w' ? 'Vyhrál bílý' : 'Vyhrál černý') + why;
}

/**
 * Krátká věta, jestli se partie počítá do ratingu a vzájemného skóre – a když ne, proč.
 * Pravidlo určuje server (`gameCounts` v api.mts): aspoň 20 půltahů, nebo mat / pat / prohra na čas poté,
 * co oba táhli; nejvýš `ratedCap` hodnocených partií stejné dvojice za den. null = není co říct
 * (divák, pozvánka, starší partie bez údaje).
 */
export function ratedNote(g: OnlineGame): string | null {
  if (!g.myColor || g.status === 'waiting') return null;
  const cap = g.ratedCap ?? 5;
  const moves = Math.ceil((g.countPlies ?? 20) / 2);
  // tematická partie (z dohodnuté pozice) je cvičení – nepočítá se nikdy
  if (isThematic(g.startFen)) {
    const t = thematicOf(g.startFen);
    return `Tematická partie${t ? `: ${t.name}` : ' z vybrané pozice'} – cvičení, do ratingu ani vzájemného skóre se nepočítá.`;
  }
  if (g.friendly) return g.status === 'finished' && !g.result ? 'Zrušená partie se nikam nepočítá.' : 'Přátelská partie – rating nemění, do vzájemného skóre se počítá jako každá jiná.';
  if (g.status === 'active') {
    if (g.ratedToday == null) return null;
    if (g.ratedToday >= cap) return `Nehodnocená partie – dnes už spolu máte ${cap} hodnocených. Rating se nezmění.`;
    if (g.moves.length >= moves * 2) return 'Hodnocená partie – počítá se do ratingu i vzájemného skóre.';
    return `Do ratingu a skóre se počítá po ${moves} tazích, nebo když skončí matem, patem či na čas.`;
  }
  if (!g.result) return 'Zrušená partie se nikam nepočítá.';
  if (g.counted == null) return null;
  const table = g.event ? ' Do tabulky ano.' : '';
  if (!g.counted) return `Krátká partie (méně než ${moves} tahů) – do ratingu ani vzájemného skóre se nepočítá.${table}`;
  if (g.rated === false) return `Do ratingu se nepočítá – dnes už spolu máte ${cap} hodnocených partií. Do vzájemného skóre ano.`;
  return 'Započítáno do ratingu i vzájemného skóre.';
}

/** Odkaz pro pozvání kamaráda. */
export function inviteUrl(id: string): string {
  return `${location.origin}/#/online/${id}`;
}

/** Ikona aplikace ukáže počet partií, kde jsem na tahu (kde to systém umí). */
export function updateBadge(games: OnlineGame[]) {
  setBadgePart('online', games.filter(myTurn).length);
}

/**
 * Probudí server a databázi na pozadí (bez čekání). Po delší pauze trvá první dotaz i desítky vteřin –
 * když se pošle hned při startu aplikace, Online a synchronizace už pak odpovídají rychle.
 */
export function warmUp() {
  if (!identity() || typeof navigator === 'undefined' || navigator.onLine === false) return;
  fetch('/api/ping', { cache: 'no-store' }).catch(() => {});
}

// ---------- mezipaměť přehledu Online (poslední známý stav, než server odpoví) ----------

const CACHE = 'sachmat.onlineCache';
export interface OnlineCache {
  games: OnlineGame[];
  friends: Friend[];
  /** seznam „Všichni hráči“ (od 0.96; starší mezipaměť ho nemá) */
  others?: OtherPlayer[];
  events: OnlineEvent[];
  me: { rating: number; ratedGames: number; ratingClock?: number; ratedClockGames?: number; avatar?: string | null } | null;
  at: number;
}
export function readOnlineCache(): OnlineCache | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as OnlineCache | null;
    // jen pro hráče, kterému patří (po propojení s jiným zařízením se identita může změnit)
    if (!c || (c as OnlineCache & { pid?: string }).pid !== identity()?.id) return null;
    return Array.isArray(c.games) && Array.isArray(c.friends) && Array.isArray(c.events) && c.me !== undefined ? c : null;
  } catch {
    return null;
  }
}
export function writeOnlineCache(c: Omit<OnlineCache, 'at'>) {
  try {
    localStorage.setItem(CACHE, JSON.stringify({ ...c, pid: identity()?.id, at: Date.now() }));
  } catch {
    /* mezipaměť není nutná */
  }
}

// ---------- Push notifikace ----------

export type PushState =
  | 'unsupported' // prohlížeč push neumí
  | 'needs-install' // iPhone/iPad: funguje jen z aplikace přidané na plochu
  | 'denied' // uživatel upozornění zakázal v nastavení
  | 'off'
  | 'on';

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function pushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return isIos() && !isStandalone() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Hráč upozornění na tomto zařízení sám vypnul – po spuštění se nesmí zapnout zpět. (Nesynchronizuje se.) */
const PUSH_OFF = 'sachmat.pushOff';
function pushTurnedOff(): boolean {
  try {
    return localStorage.getItem(PUSH_OFF) === '1';
  } catch {
    return false;
  }
}
function setPushTurnedOff(off: boolean) {
  try {
    if (off) localStorage.setItem(PUSH_OFF, '1');
    else localStorage.removeItem(PUSH_OFF);
  } catch {
    /* plné úložiště */
  }
}

async function sendSubscription(sub: PushSubscription) {
  await call('push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
}

/** Zapne upozornění: požádá o povolení, přihlásí odběr a pošle ho na server. Musí se volat z kliknutí. */
export async function enablePush(): Promise<PushState> {
  if (!identity()) throw new ApiError(0, 'Nejdřív si nastav přezdívku.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const reg = (await registration()) ?? (await navigator.serviceWorker.ready);
  const { publicKey } = await call<{ publicKey: string }>('push/key');
  const key = base64UrlToBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  // starý odběr s jiným klíčem nejde použít
  if (sub) {
    const old = sub.options.applicationServerKey;
    const same = old && new Uint8Array(old).every((b, i) => b === key[i]);
    if (!same) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  try {
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  } catch {
    throw new ApiError(0, 'Prohlížeč odběr upozornění odmítl. V anonymním okně upozornění nefungují.');
  }
  try {
    await sendSubscription(sub);
  } catch (e) {
    // server odběr nepřijal – nenechávej v prohlížeči odběr, o kterém server neví
    await sub.unsubscribe().catch(() => {});
    throw e;
  }
  setPushTurnedOff(false);
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  // zapamatovat hned – i kdyby odhlášení odběru selhalo, po spuštění se upozornění sama nezapnou
  setPushTurnedOff(true);
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub) {
    await call('push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
  }
  return 'off';
}

export const testPush = () => call('push/test', { method: 'POST' });

/**
 * Po spuštění aplikace: existující odběr znovu ohlásí serveru (mohl se změnit nebo patřit jiné přezdívce)
 * a poslouchá zprávy ze service workeru (obnovený odběr, otevření partie z upozornění).
 */
export function initPush() {
  if (!('serviceWorker' in navigator)) return;
  const refresh = async () => {
    if (!identity() || !('Notification' in window) || Notification.permission !== 'granted') return;
    const sub = await (await registration())?.pushManager.getSubscription();
    if (pushTurnedOff()) {
      // hráč upozornění vypnul: nic neobnovovat; zbylý odběr (nepovedené odhlášení) dorušit
      if (sub) await disablePush().catch(() => {});
      return;
    }
    if (sub) await sendSubscription(sub).catch(() => {});
    else await enablePush().catch(() => {});
  };
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'push-resubscribe') refresh();
    if (e.data?.type === 'navigate' && typeof e.data.url === 'string') {
      const i = e.data.url.indexOf('#');
      if (i >= 0) location.hash = e.data.url.slice(i + 1);
    }
  });
  refresh();
}

/** Denní připomínka tréninku (hodina v místním čase, null = vypnuto). */
export async function setReminder(hour: number | null): Promise<void> {
  if (!identity()) throw new ApiError(401, 'Nejdřív zapni upozornění.');
  await call('remind', {
    method: 'POST',
    body: JSON.stringify({ hour, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Prague' }),
  });
}
