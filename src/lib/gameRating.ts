// Rating z partií počítá jen partie naostro (od 0.21.1). Dřív se do něj počítaly i partie s trenérem
// (nápověda, braní tahů zpět, Strážce), takže odhad vycházel vyšší, než odpovídá síle v partii.
// Jednorázový přepočet: z archivu se vezmou jen partie naostro od výchozí pozice s aspoň 10 tahy
// a projdou se po sobě stejným Elo výpočtem jako po partii.
import { LEVELS } from './engine';
import { ratingDelta, START } from './game';
import { estimateRating } from './level';

export interface ArchiveLike {
  at: number;
  source: string;
  mode?: 'coach' | 'real';
  startFen: string;
  moves: string[];
  outcome: 'win' | 'loss' | 'draw';
  opponent: string;
}

/** Síla soupeře z popisku v archivu („Počítač · Úroveň 3“); null = nepoznaný soupeř. */
export function opponentRating(opponent: string): number | null {
  const m = /Úroveň (\d+)/.exec(opponent);
  return m ? (LEVELS[Number(m[1]) - 1]?.rating ?? null) : null;
}

/** Rating z partií naostro: od `start` (odhad bez partií) přes všechny započitatelné partie naostro v archivu. */
export function recomputeGameRating(games: ArchiveLike[], start: number): { rating: number; rated: number } {
  const list = games
    .filter((g) => g.source === 'hra' && g.mode === 'real' && g.startFen === START && g.moves.length >= 20)
    .map((g) => ({ g, opp: opponentRating(g.opponent) }))
    .filter((x): x is { g: ArchiveLike; opp: number } => x.opp !== null)
    .sort((a, b) => a.g.at - b.g.at);
  let rating = start;
  let rated = 0;
  for (const { g, opp } of list) {
    rated++;
    rating = Math.max(400, rating + ratingDelta(rating, opp, g.outcome, rated));
  }
  return { rating, rated };
}

export interface OldSnapshot {
  r: number;
  pr: number;
  gr?: number;
  pn?: number;
  gn?: number;
  b?: 1 | 2;
}

/**
 * Starší týdenní záznamy přepočte na dnešní odhad síly (stupnice Lichess rapid, 0.26), aby graf vývoje neukázal
 * schod v týdnu, kdy se změnil výpočet. Záznamy bez značky `b` (z doby, kdy se do ratingu z partií počítaly
 * i partie s trenérem) se počítají bez partií a rating z partií se z nich vypustí. Vrací, jestli se něco
 * změnilo. Mění předaný objekt.
 */
export function rebaseSnapshots(log: Record<string, OldSnapshot>, diagnosisRating: number | undefined): boolean {
  let changed = false;
  for (const snap of Object.values(log)) {
    if (!snap || typeof snap !== 'object' || snap.b === 2) continue;
    const old = snap.b !== 1;
    const est = estimateRating({
      puzzleRating: snap.pr,
      puzzlesDone: snap.pn ?? 0,
      gameRating: old ? snap.pr : (snap.gr ?? snap.pr),
      ratedGames: old ? 0 : (snap.gn ?? 0),
      diagnosisRating,
    });
    if (est.confidence > 0) snap.r = est.rating;
    if (old) {
      delete snap.gr;
      snap.gn = 0;
    }
    snap.b = 2;
    changed = true;
  }
  return changed;
}
