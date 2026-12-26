// Sdílený stav aplikace uložený v zařízení (localStorage).
import { kv, reportStorageProblem } from './kv';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = kv.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function persist(key: string, value: unknown) {
  try {
    kv.setItem(key, JSON.stringify(value));
  } catch (e) {
    // plné úložiště: změna se neuložila – hráč to musí vědět, jinak o postup přijde potichu
    console.error('Uložení se nepovedlo', key, e);
    reportStorageProblem('full');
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
  /** číslo na ikoně aplikace: chyby čekající na zopakování */
  badgeDue: boolean;
  /** trenér v partii upozorní na slabší tah zahraný bez rozmyslu */
  slowNudge?: boolean;
  /** partie s trenérem: signál „Tady se rozhoduje“ v rozhodujících pozicích (dokud ho hráč potřebuje) */
  critSignal?: boolean;
  /** partie s trenérem: „Kontrola před tahem“ v rozhodujících chvílích (výchozí zapnuto; na nejvyšší míře pomoci se nespouští) */
  precheck?: boolean;
  /** po prohře (nebo partii s víc hrubými chybami) nejdřív dvě krátké pozice, pak další partie (výchozí zapnuto) */
  tiltGate?: boolean;
  /** barvy šachovnice */
  boardTheme: BoardTheme;
  /** sada figur */
  pieceSet: PieceSet;
  /** zápis tahů figurkami (♞f3) místo písmen (Jf3) */
  figurines?: boolean;
  /** vzhled aplikace: podle systému / světlý / tmavý */
  appTheme: 'auto' | 'light' | 'dark';
  /** trenér přizpůsobuje sílu podle výsledků */
  adaptive: boolean;
  /** předtahy v online partiích na hodiny */
  premove: boolean;
  /** chat se soupeřem v online partii (false = skrytý; výchozí zapnuto) */
  onlineChat?: boolean;
  /** úvodní průvodce už proběhl */
  onboarded: boolean;
  /** styl soupeře v partii s trenérem ('maia' = zkušební neuronová síť, viz lib/maia.ts) */
  opponentStyle: 'engine' | 'human' | 'maia';
  /** nápověda otázkami (hráč odpovídá ťuknutím na pole) */
  socraticHints: boolean;
  /** v kritických chvílích se ptát „Co hrozí?“ a „Proč tento tah?“ */
  askWhy: boolean;
  /** po partii nejdřív vlastní rozbor, pak engine */
  reflect: boolean;
  /** AI trenér dostává krátký profil (slabiny, deník, kurz) */
  aiProfile: boolean;
  /** velikost písma v celé aplikaci (1 = normální) */
  fontScale: number;
  /** jak hrát partii: s trenérem (rady, varování) nebo naostro (rozbor až po partii) */
  gameMode: 'coach' | 'real';
  /** hodiny pro partii naostro: 'none' | '5+3' | '10+5' | '15+10' | '30+0' */
  realClock?: string;
  /** jméno v profilu hráče */
  playerName?: string;
  /** přístupový kód k AI trenérovi (bez něj se AI trenér v aplikaci vůbec neukazuje) */
  aiCode?: string;
  /** AI trenér píše týdenní zprávu sám (jednou za týden) */
  weekReportAuto?: boolean;
  /** úlohy: před řešením zapsat celou variantu (režim „Zapiš celou variantu“) */
  puzzleLine?: boolean;
  /** úlohy: procvičování bez hodnocení (rating se nemění, nápověda a přeskočení nic nestojí) */
  puzzlePractice?: boolean;
  /** nové partie ze zapamatovaného účtu Lichess / Chess.com rozebírat automaticky (výchozí ano; false = vypnuto) */
  autoImport?: boolean;
  /** Trénink: ukazovat všechna cvičení (jinak se nepoužívaná, která nemíří na slabiny, schovají pod „Další“) */
  showAllDrills?: boolean;
  /** délka denního plánu v minutách; 'auto' (výchozí) = podle toho, kolik hráč opravdu trénuje */
  planMinutes?: 'auto' | 10 | 20 | 30 | 45;
}

export type BoardTheme = 'brown' | 'wood' | 'blue' | 'green' | 'gray' | 'purple';
export type PieceSet = 'cburnett' | 'merida' | 'chessnut' | 'fantasy' | 'mpchess' | 'ilustrovane';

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
  days: Record<string, DayStats>;
  /** odhad ratingu z partií s trenérem */
  gameRating: number;
  /** rekord v bouřce úloh (3 minuty) */
  stormBest: number;
  /** vyřešené taktiky dne (YYYY-MM-DD) */
  dailyDone: string[];
  /** rekordy ve cvičeních propočtu */
  drillBest: Record<string, number>;
  /** přečtené / splněné kvízy kapitol */
  quizzesDone: string[];
  /** přehrané slavné partie */
  gamesStudied: string[];
  /** nejlepší výsledek kvízu kapitoly (počet správných napoprvé) */
  quizBest?: Record<string, number>;
  /** počet partií započítaných do odhadu ratingu z partií */
  ratedGames?: number;
  /** 'naostro' = rating z partií je přepočtený jen z partií naostro (0.21.1, lib/gameRatingFix) */
  gameRatingBasis?: 'naostro';
}

export interface DayStats {
  puzzles: number;
  games: number;
  drills?: number;
  reading?: number;
  /** zopakované chyby */
  mistakes?: number;
}
/** denní plán: kolik „bodů“ je potřeba pro splnění dne */
export const DAILY_GOAL = { puzzles: 10, games: 1, drills: 1 };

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
    badgeDue: true,
    boardTheme: 'brown',
    pieceSet: 'cburnett',
    appTheme: 'auto',
    adaptive: false,
    premove: true,
    onboarded: false,
    opponentStyle: 'human',
    socraticHints: false,
    askWhy: true,
    reflect: true,
    aiProfile: true,
    fontScale: 1,
    gameMode: 'coach',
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
    gameRating: 1000,
    // kolik partií se do ratingu započítalo; bez výchozí nuly by se za ně braly všechny partie (i s trenérem)
    ratedGames: 0,
    // nová data už počítají rating z partií jen naostro (starší přepočte lib/gameRatingFix)
    gameRatingBasis: 'naostro',
    stormBest: 0,
    dailyDone: [],
    drillBest: {},
    quizzesDone: [],
    gamesStudied: [],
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

export function bumpDay(kind: 'puzzles' | 'games' | 'drills' | 'reading' | 'mistakes', n = 1) {
  const t = today();
  stats.days[t] ??= { puzzles: 0, games: 0 };
  stats.days[t][kind] = (stats.days[t][kind] ?? 0) + n;
  saveStats();
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Byl den „aktivní“ (aspoň jedna úloha, partie nebo cvičení)? */
export function activeDay(d?: DayStats) {
  return !!d && (d.puzzles > 0 || d.games > 0 || (d.drills ?? 0) > 0 || (d.reading ?? 0) > 0 || (d.mistakes ?? 0) > 0);
}

/** Série dní po sobě s tréninkem (dnešek se počítá, i když ještě neproběhl). */
export function streak(): number {
  const d = new Date();
  let n = 0;
  if (!activeDay(stats.days[dayKey(d)])) d.setDate(d.getDate() - 1);
  while (activeDay(stats.days[dayKey(d)])) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Splnění dnešního plánu 0–1 (třetina za úlohy, partii a cvičení/čtení). */
export function dailyProgress(): { value: number; parts: { label: string; done: number; goal: number }[] } {
  const d = stats.days[today()] ?? { puzzles: 0, games: 0 };
  const parts = [
    { label: 'Úlohy', done: d.puzzles, goal: DAILY_GOAL.puzzles },
    { label: 'Partie', done: d.games, goal: DAILY_GOAL.games },
    { label: 'Cvičení nebo čtení', done: (d.drills ?? 0) + (d.reading ?? 0), goal: DAILY_GOAL.drills },
  ];
  const value = parts.reduce((a, p) => a + Math.min(1, p.done / p.goal), 0) / parts.length;
  return { value, parts };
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
export const pending = $state<{ fen: string | null; title?: string; lines?: string[] }>({ fen: null });
