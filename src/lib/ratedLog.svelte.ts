// Uložený záznam měřených výkonů (`sachmat.ratedLog`) a jeho promítnutí do statistik.
// Čísla `stats.gameRating`, `stats.ratedGames` a `stats.puzzleRating` zůstávají kvůli starším částem
// aplikace a starším verzím na jiných zařízeních; pravdu má záznam a čísla se z něj přepisují.
import { kv } from './kv';
import { stats, saveStats, persist } from './store.svelte';
import { addGame, addPuzzle, emptyLog, gameRatingOf, parseLog, puzzleRatingOf, setRating, type RatedGame, type RatedLog, type RatedPuzzle } from './ratedLog';

const KEY = 'sachmat.ratedLog';

function read(): RatedLog | null {
  try {
    const raw = kv.getItem(KEY);
    return raw ? parseLog(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Zařízení bez záznamu (starší data, nová instalace): výchozí bod = dosavadní čísla ve statistikách. */
function fromStats(): RatedLog {
  return emptyLog({ r: stats.gameRating, n: stats.ratedGames ?? 0 }, { r: stats.puzzleRating, n: stats.puzzlesSolved + stats.puzzlesFailed });
}

let log = $state.raw<RatedLog>(read() ?? fromStats());

/** aktuální záznam (jen ke čtení) */
export const rated = {
  get log() {
    return log;
  },
};

function store(next: RatedLog) {
  log = next;
  persist(KEY, next);
}

/** Přepíše čísla ve statistikách podle záznamu. Vrací, jestli se něco změnilo (neukládá). */
function toStats(): boolean {
  const g = gameRatingOf(log);
  const p = puzzleRatingOf(log);
  const changed = stats.gameRating !== g.rating || (stats.ratedGames ?? 0) !== g.rated || stats.puzzleRating !== p.rating;
  stats.gameRating = g.rating;
  stats.ratedGames = g.rated;
  stats.puzzleRating = p.rating;
  return changed;
}

/**
 * Při startu (po stažení dat z účtu): založí záznam ze starších dat, nebo podle záznamu srovná statistiky –
 * synchronizace mohla sloučit řádky z jiného zařízení.
 */
export function initRatedLog(): void {
  if (kv.getItem(KEY) === null) persist(KEY, log);
  if (toStats()) saveStats();
}

/** Započte partii naostro; vrací nový rating a změnu. Statistiky uloží volající (ukládá je stejně). */
export function recordRatedGame(g: Omit<RatedGame, 'at'>, at = Date.now()): { rating: number; delta: number } {
  const r = addGame(log, { ...g, at });
  store(r.log);
  toStats();
  return { rating: r.rating, delta: r.delta };
}

/** Započte úlohu řešenou napoprvé; vrací změnu ratingu úloh. */
export function recordRatedPuzzle(p: Omit<RatedPuzzle, 'at'>, at = Date.now()): number {
  const r = addPuzzle(log, { ...p, at });
  store(r.log);
  toStats();
  return r.delta;
}

/** Nastaví rating natvrdo (první spuštění, vstupní test nováčka) a uloží statistiky. */
export function setRatedStart(kind: 'game' | 'puzzle', rating: number, initial = false): void {
  store(setRating(log, kind, rating, Date.now(), initial));
  toStats();
  saveStats();
}

/**
 * Kolik hodnocených úloh stojí za ratingem úloh. Ne `stats.puzzlesSolved + puzzlesFailed`: to počítá i tematické,
 * opakované a procvičovací úlohy, které ratingem nehýbou – nejistota odhadu by pak vyšla menší, než je
 * (druhá hloubková kontrola, V1).
 */
export function ratedPuzzleCount(): number {
  return puzzleRatingOf(log).rated;
}

