// Klient pro online partie (volá Netlify Function /api/*).

export interface OnlinePlayer {
  id: string;
  name: string;
}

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
}

interface Identity {
  id: string;
  name: string;
  token: string;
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

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const me = identity();
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (me) headers.authorization = `Bearer ${me.token}`;
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  return data as T;
}

export async function register(name: string): Promise<Identity> {
  const me = identity();
  if (me) {
    const p = await call<OnlinePlayer>('player', { method: 'POST', body: JSON.stringify({ name }) });
    const updated = { ...me, name: p.name };
    localStorage.setItem(KEY, JSON.stringify(updated));
    return updated;
  }
  const p = await call<Identity>('player', { method: 'POST', body: JSON.stringify({ name }) });
  localStorage.setItem(KEY, JSON.stringify(p));
  return p;
}

export const api = {
  myGames: () => call<{ games: OnlineGame[] }>('games').then((r) => r.games),
  create: (color: 'w' | 'b' | 'random') => call<OnlineGame>('games', { method: 'POST', body: JSON.stringify({ color }) }),
  get: (id: string, since = -1, signal?: AbortSignal) =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}?since=${since}`, { signal }),
  join: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/join`, { method: 'POST' }),
  move: (id: string, uci: string, version: number) =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}/move`, { method: 'POST', body: JSON.stringify({ uci, version }) }),
  resign: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/resign`, { method: 'POST' }),
  draw: (id: string, action: 'offer' | 'accept' | 'decline') =>
    call<OnlineGame>(`games/${encodeURIComponent(id)}/draw`, { method: 'POST', body: JSON.stringify({ action }) }),
  cancel: (id: string) => call<{ deleted: boolean }>(`games/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  rematch: (id: string) => call<OnlineGame>(`games/${encodeURIComponent(id)}/rematch`, { method: 'POST' }),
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
};

export function resultText(g: OnlineGame): string {
  if (g.status !== 'finished' || !g.result) return '';
  const why = g.reason ? ` (${REASON[g.reason] ?? g.reason})` : '';
  if (g.result === '1/2-1/2') return `Remíza${why}`;
  const winner = g.result === '1-0' ? 'w' : 'b';
  if (g.myColor) return (winner === g.myColor ? 'Vyhrál jsi' : 'Prohrál jsi') + why;
  return (winner === 'w' ? 'Vyhrál bílý' : 'Vyhrál černý') + why;
}

/** Odkaz pro pozvání kamaráda. */
export function inviteUrl(id: string): string {
  return `${location.origin}/#/online/${id}`;
}

/** Ikona aplikace ukáže počet partií, kde jsem na tahu (kde to systém umí). */
export function updateBadge(games: OnlineGame[]) {
  const n = games.filter(myTurn).length;
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (n && nav.setAppBadge) nav.setAppBadge(n).catch(() => {});
    else if (nav.clearAppBadge) nav.clearAppBadge().catch(() => {});
  } catch {
    /* nepodporováno */
  }
}
