// Sdílený stav aplikace uložený v zařízení (localStorage).

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function persist(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* plné úložiště – ignorujeme */
  }
}

export type GuardMode = 'off' | 'blunder' | 'mistake';

export interface Settings {
  level: number; // index do LEVELS
  color: 'w' | 'b' | 'random';
  guard: GuardMode;
  threatPrompt: boolean;
  evalBar: boolean;
  sound: boolean;
  /** haptická odezva (vibrace) */
  haptics: boolean;
  /** nezhasínat displej během hry a tréninku */
  keepAwake: boolean;
  /** připomínka tréninku – hodina (null = vypnuto) */
  remindHour: number | null;
  /** názvy polí (a1…h8) na každém poli šachovnice */
  squareNames: boolean;
  /** rady trenéra ve vyskakovacím okně na telefonu a iPadu na výšku */
  coachPopup: boolean;
}

export interface Stats {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  accuracySum: number;
  accuracyGames: number;
  blundersSaved: number;
  blundersPlayed: number;
  puzzleRating: number;
  puzzlesSolved: number;
  puzzlesFailed: number;
  puzzleStreak: number;
  chaptersRead: string[];
  /** den (YYYY-MM-DD) → počet úloh / partií */
  days: Record<string, { puzzles: number; games: number }>;
}

export const settings = $state<Settings>(
  load('sachmat.settings', {
    level: 2,
    color: 'w',
    guard: 'blunder',
    threatPrompt: true,
    evalBar: false,
    sound: true,
    haptics: true,
    keepAwake: true,
    remindHour: null,
    squareNames: false,
    coachPopup: true,
  }),
);

export const stats = $state<Stats>(
  load('sachmat.stats', {
    games: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    accuracySum: 0,
    accuracyGames: 0,
    blundersSaved: 0,
    blundersPlayed: 0,
    puzzleRating: 1200,
    puzzlesSolved: 0,
    puzzlesFailed: 0,
    puzzleStreak: 0,
    chaptersRead: [],
    days: {},
  }),
);

export function saveSettings() {
  persist('sachmat.settings', settings);
}
export function saveStats() {
  persist('sachmat.stats', stats);
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function bumpDay(kind: 'puzzles' | 'games') {
  const t = today();
  stats.days[t] ??= { puzzles: 0, games: 0 };
  stats.days[t][kind]++;
  saveStats();
}

/** Jednoduchá navigace přes #hash. */
export const route = $state({ path: location.hash.slice(1) || '/' });
window.addEventListener('hashchange', () => {
  route.path = location.hash.slice(1) || '/';
  window.scrollTo(0, 0);
});
export function go(path: string) {
  location.hash = path;
}

/** Pozice, kterou má otevřít obrazovka Hra (např. z knížky „Zahraj si to“). */
export const pending = $state<{ fen: string | null }>({ fen: null });
