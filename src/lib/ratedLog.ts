// Záznam měřených výkonů (0.24): každá partie naostro a každá úloha řešená napoprvé je jeden řádek seznamu.
// Rating se z něj vždy přepočítá od výchozího bodu – nezáleží tedy na tom, na kterém zařízení se co odehrálo:
// synchronizace seznamy sjednotí a obě zařízení dojdou ke stejnému číslu. (Dřív se bral celý rating
// z jednoho zařízení a výsledky z druhého se z něj ztrácely.)
// Čistá logika bez stavu; uložený stav je v ./ratedLog.svelte.
import { LEVELS } from './engine';
import { ratingDelta } from './game';

export type RatedStyle = 'engine' | 'human' | 'maia';

/** partie naostro započtená do ratingu */
export interface RatedGame {
  /** čas konce partie (ms) */
  at: number;
  /** úroveň soupeře (index do LEVELS) */
  lvl: number;
  /** styl soupeře */
  st: RatedStyle;
  /** výsledek z pohledu hráče: výhra / remíza / prohra */
  o: 'w' | 'd' | 'l';
  /** počet půltahů */
  n: number;
  /** hodiny („10+5“), pokud se hrálo na čas */
  ck?: string;
  /** opuštěná partie (počítá se jako prohra) */
  f?: 1;
}

/** úloha řešená napoprvé a bez nápovědy (nebo chybně) */
export interface RatedPuzzle {
  at: number;
  id: string;
  /** rating úlohy */
  r: number;
  /** vyřešena? */
  w: 0 | 1;
  /** témata úlohy (od 0.33) – pro výkon v tématech proti průměru (lib/themePerf) */
  t?: string[];
}

/**
 * Výchozí bod přepočtu: rating `r` po `n` výkonech, které už v seznamu nejsou (starší data před zavedením
 * záznamu, nebo nejstarší řádky „složené“ při zkrácení seznamu). `at` = do kdy je všechno započteno;
 * −1 = výchozí hodnota aplikace (zařízení bez dat), 0 = převod starších dat, 1 = volba při prvním spuštění.
 */
export interface RatedBase {
  r: number;
  n: number;
  at: number;
}

export interface RatedLog {
  v: 1;
  /** výchozí bod pro partie */
  gb: RatedBase;
  /** výchozí bod pro úlohy */
  pb: RatedBase;
  games: RatedGame[];
  puzzles: RatedPuzzle[];
}

/** kolik řádků seznam drží; při překročení se nejstarší složí do výchozího bodu */
export const GAMES_CAP = 500;
export const PUZZLES_CAP = 2000;
const FOLD_GAMES = 100;
const FOLD_PUZZLES = 400;
const FLOOR = 400;

/** výchozí hodnoty aplikace (store.svelte) – nenesou žádnou informaci o hráči */
export const DEFAULT_GAME_RATING = 1000;
export const DEFAULT_PUZZLE_RATING = 1200;

/**
 * Prázdný záznam s výchozím bodem z dosavadních čísel. Výchozí hodnota aplikace bez jediného výkonu dostane
 * `at: −1`, aby při sloučení nepřebila data z účtu (ani převedená, ani zvolená při prvním spuštění).
 */
export function emptyLog(game = { r: DEFAULT_GAME_RATING, n: 0 }, puzzle = { r: DEFAULT_PUZZLE_RATING, n: 0 }): RatedLog {
  const at = (b: { r: number; n: number }, def: number) => (b.n === 0 && b.r === def ? -1 : 0);
  return { v: 1, gb: { ...game, at: at(game, DEFAULT_GAME_RATING) }, pb: { ...puzzle, at: at(puzzle, DEFAULT_PUZZLE_RATING) }, games: [], puzzles: [] };
}

/**
 * Změřená síla soupeřů podle stylu a úrovně (0.28): 1134 partií každý s každým napříč styly,
 * `scripts/calibrate.mjs`, výsledky a meze měření v `docs/kalibrace/`. Jedna společná stupnice, ukotvená
 * průměrem soupeřů „Počítač“ na průměr jejich vnitřních čísel. Je to stupnice soupeřů mezi sebou, ne lidský
 * rating. Styly se stejným číslem úrovně nejsou stejně silné – nejvíc se liší Maia.
 */
export const OPPONENT_STRENGTH: Record<RatedStyle, number[]> = {
  // úrovně 9–10 (0.98) jsou změřené proti úrovním 7–8 a připojené k nezměněné stupnici rozdílem proti osmé: motory
  // plné síly spolu většinou remizují, proto jsou rozdíly malé, i když proti člověku je hlubší propočet znát víc
  // (64 partií: Počítač 9 = osmá + 43, Počítač 10 = osmá + 66, Jako člověk 9 = osmá + 89, Jako člověk 10 = osmá + 158;
  // nejistota kolem ± 100–140 bodů, docs/kalibrace/README.md)
  engine: [770, 890, 1100, 1330, 1550, 1890, 2030, 2240, 2280, 2310],
  human: [950, 1110, 1280, 1370, 1490, 1690, 1990, 2130, 2220, 2290],
  maia: [610, 830, 900, 1020, 1000, 1130, 1220, 1320],
};

/** Úroveň stylu „Počítač“, která je danému soupeři silou nejblíž (index do LEVELS) – pro poctivý popis v nabídce. */
export function comparableEngineLevel(lvl: number, st: RatedStyle): number {
  const s = opponentStrength(lvl, st);
  const e = OPPONENT_STRENGTH.engine;
  let best = 0;
  for (let i = 1; i < e.length; i++) if (Math.abs(e[i] - s) < Math.abs(e[best] - s)) best = i;
  return best;
}

/**
 * Nejvyšší úroveň, kterou styl nabízí (index do LEVELS). Maia končí osmou: síť nad vstupní rating 2600 nejde,
 * úrovně 9–10 by hrály stejně jako osmá.
 */
export function styleMaxLevel(st: RatedStyle | undefined): number {
  return Math.min(LEVELS.length, OPPONENT_STRENGTH[st ?? 'human']?.length ?? LEVELS.length) - 1;
}

/** Síla soupeře pro přepočet ratingu a pro návrh soupeře měřené partie. */
export function opponentStrength(lvl: number, st: RatedStyle): number {
  const table = OPPONENT_STRENGTH[st];
  // úroveň nad strop stylu (Maia 9–10 ze starší volby) hraje jako jeho nejvyšší
  return table?.[Math.min(lvl, table.length - 1)] ?? LEVELS[lvl]?.rating ?? 1200;
}

const OUTCOME = { w: 'win', d: 'draw', l: 'loss' } as const;

/**
 * O kolik se smí obtížnost úlohy lišit od ratingu hráče, aby se úloha do ratingu počítala. Dál už Elo nic neměří:
 * očekávaný výsledek je pod 9 % nebo nad 91 % a po zaokrouhlení stojí neúspěch 0–2 body, zatímco úspěch dá 18–30.
 * Na těžké sadě (2300+) tak šlo s ratingem kolem 1600 rating jen zvedat – prohra nestála nic.
 */
export const RATED_PUZZLE_SPAN = 400;
/** Počítá se úloha této obtížnosti hráči s tímto ratingem do ratingu úloh? */
export function puzzleInRatedSpan(rating: number, puzzleRating: number): boolean {
  return Math.abs(puzzleRating - rating) <= RATED_PUZZLE_SPAN;
}

/** Změna ratingu úloh. `n` = kolikátá hodnocená úloha to je (včetně této); prvních 29 se rating hýbe rychleji. */
export function puzzleDelta(rating: number, puzzleRating: number, win: boolean, n: number): number {
  const k = n < 30 ? 32 : 20;
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - rating) / 400));
  return Math.round(k * ((win ? 1 : 0) - expected));
}

function foldGames(base: RatedBase, list: RatedGame[]): RatedBase {
  let { r, n, at } = base;
  for (const g of list) {
    n++;
    r = Math.max(FLOOR, r + ratingDelta(r, opponentStrength(g.lvl, g.st), OUTCOME[g.o], n));
    at = Math.max(at, g.at);
  }
  return { r, n, at };
}

function foldPuzzles(base: RatedBase, list: RatedPuzzle[]): RatedBase {
  let { r, n, at } = base;
  for (const p of list) {
    n++;
    r = Math.max(FLOOR, r + puzzleDelta(r, p.r, p.w === 1, n));
    at = Math.max(at, p.at);
  }
  return { r, n, at };
}

/** Rating z partií naostro a počet započtených partií. */
export function gameRatingOf(log: RatedLog): { rating: number; rated: number } {
  const b = foldGames(log.gb, log.games);
  return { rating: b.r, rated: b.n };
}

/** Rating úloh a počet hodnocených úloh. */
export function puzzleRatingOf(log: RatedLog): { rating: number; rated: number } {
  const b = foldPuzzles(log.pb, log.puzzles);
  return { rating: b.r, rated: b.n };
}

const byTime = <T extends { at: number }>(key: (x: T) => string) => (a: T, b: T) => a.at - b.at || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
const gameKey = (g: RatedGame) => `${g.at}|${g.lvl}|${g.st}|${g.o}`;
const puzzleKey = (p: RatedPuzzle) => `${p.at}|${p.id}`;

function trim(log: RatedLog): RatedLog {
  let { gb, pb, games, puzzles } = log;
  if (games.length > GAMES_CAP) {
    const cut = games.length - GAMES_CAP + FOLD_GAMES;
    gb = foldGames(gb, games.slice(0, cut));
    games = games.slice(cut);
  }
  if (puzzles.length > PUZZLES_CAP) {
    const cut = puzzles.length - PUZZLES_CAP + FOLD_PUZZLES;
    pb = foldPuzzles(pb, puzzles.slice(0, cut));
    puzzles = puzzles.slice(cut);
  }
  return { v: 1, gb, pb, games, puzzles };
}

/** Přidá partii; vrací nový záznam a změnu ratingu. */
export function addGame(log: RatedLog, g: RatedGame): { log: RatedLog; rating: number; delta: number } {
  const before = gameRatingOf(log).rating;
  const next = trim({ ...log, games: [...log.games, g].sort(byTime(gameKey)) });
  const rating = gameRatingOf(next).rating;
  return { log: next, rating, delta: rating - before };
}

/** Přidá úlohu; vrací nový záznam a změnu ratingu. */
export function addPuzzle(log: RatedLog, p: RatedPuzzle): { log: RatedLog; rating: number; delta: number } {
  const before = puzzleRatingOf(log).rating;
  const next = trim({ ...log, puzzles: [...log.puzzles, p].sort(byTime(puzzleKey)) });
  const rating = puzzleRatingOf(next).rating;
  return { log: next, rating, delta: rating - before };
}

/**
 * Nastaví rating natvrdo (volba úrovně při prvním spuštění, vstupní test u nováčka): dosavadní řádky se
 * složí do výchozího bodu a ten dostane novou hodnotu. `initial` = volba při prvním spuštění (ještě bez dat).
 */
export function setRating(log: RatedLog, kind: 'game' | 'puzzle', rating: number, now: number, initial = false): RatedLog {
  if (kind === 'game') {
    const n = foldGames(log.gb, log.games).n;
    return { ...log, gb: { r: rating, n, at: initial && !n ? 1 : now }, games: [] };
  }
  const n = foldPuzzles(log.pb, log.puzzles).n;
  return { ...log, pb: { r: rating, n, at: initial && !n ? 1 : now }, puzzles: [] };
}

/**
 * Který výchozí bod platí, když se sejdou dva: ten, který pokrývá pozdější dobu. Mezi počátečními body
 * (at −1 / 0 / 1) ten, který shrnuje víc výkonů; při shodě volba hráče (1) před převedenými daty (0)
 * a ta před výchozí hodnotou aplikace (−1).
 */
function pickBase(a: RatedBase, b: RatedBase): RatedBase {
  const rank = (x: RatedBase) => [x.at > 1 ? x.at : 0, x.n, x.at, x.r];
  const ra = rank(a);
  const rb = rank(b);
  for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] > rb[i] ? a : b;
  return a;
}

function union<T extends { at: number }>(a: T[], b: T[], key: (x: T) => string, after: number): T[] {
  const map = new Map<string, T>();
  for (const x of [...a, ...b]) if (x.at > after) map.set(key(x), x);
  return [...map.values()].sort(byTime(key));
}

/** Sloučení záznamů ze dvou zařízení: sjednocení řádků; nezáleží na pořadí ani na tom, kolikrát se sloučí. */
export function mergeLogs(a: RatedLog, b: RatedLog): RatedLog {
  const gb = pickBase(a.gb, b.gb);
  const pb = pickBase(a.pb, b.pb);
  return trim({
    v: 1,
    gb,
    pb,
    games: union(a.games, b.games, gameKey, gb.at),
    puzzles: union(a.puzzles, b.puzzles, puzzleKey, pb.at),
  });
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBase = (b: unknown): b is RatedBase => !!b && typeof b === 'object' && fin((b as RatedBase).r) && fin((b as RatedBase).n) && fin((b as RatedBase).at);

/** Ověří tvar uložených dat; poškozené řádky vynechá. null = nejde o záznam. */
export function parseLog(v: unknown): RatedLog | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Partial<RatedLog>;
  if (!isBase(o.gb) || !isBase(o.pb)) return null;
  const games = (Array.isArray(o.games) ? o.games : []).filter(
    (g) => g && fin(g.at) && fin(g.lvl) && fin(g.n) && (g.st === 'engine' || g.st === 'human' || g.st === 'maia') && (g.o === 'w' || g.o === 'd' || g.o === 'l'),
  );
  const puzzles = (Array.isArray(o.puzzles) ? o.puzzles : []).filter((p) => p && fin(p.at) && typeof p.id === 'string' && fin(p.r) && (p.w === 0 || p.w === 1));
  return { v: 1, gb: o.gb, pb: o.pb, games: [...games].sort(byTime(gameKey)), puzzles: [...puzzles].sort(byTime(puzzleKey)) };
}

/** Bilance partií ze záznamu (výhry, remízy, prohry). */
export function gameTally(log: RatedLog): { w: number; d: number; l: number } {
  const t = { w: 0, d: 0, l: 0 };
  for (const g of log.games) t[g.o]++;
  return t;
}
