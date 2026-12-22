// Jednorázový přepočet ratingu z partií po změně pravidel (0.21.1): počítají se jen partie naostro.
// Značka `gameRatingBasis: 'naostro'` je ve statistikách – synchronizace podle ní pozná přepočtená data
// (sync.ts) a starý odhad z jiného zařízení je nepřepíše.
import { stats, saveStats } from './store.svelte';
import { kv } from './kv';
import { archive } from './archive.svelte';
import { course } from './course.svelte';
import { estimateRating } from './level';
import { recomputeGameRating } from './gameRating';

/** Uložené statistiky ještě počítají rating z partií postaru? (Nové zařízení bez dat nic přepočítávat nemusí.) */
function needsFix(): boolean {
  try {
    const raw = kv.getItem('sachmat.stats');
    return !!raw && JSON.parse(raw)?.gameRatingBasis !== 'naostro';
  } catch {
    return false;
  }
}

export function migrateGameRating(): void {
  // výchozí statistiky už značku mají – rozhoduje, co je opravdu uložené
  if (!needsFix()) return;
  // výchozí bod: odhad z úloh a vstupního testu (bez partií); bez dat zůstane dosavadní hodnota
  const est = estimateRating({
    puzzleRating: stats.puzzleRating,
    puzzlesDone: stats.puzzlesSolved + stats.puzzlesFailed,
    gameRating: stats.gameRating,
    ratedGames: 0,
    diagnosisRating: course.diagnosis?.rating,
  });
  const start = est.confidence > 0 ? est.rating : stats.gameRating;
  const r = recomputeGameRating(archive, start);
  stats.gameRating = r.rating;
  stats.ratedGames = r.rated;
  stats.gameRatingBasis = 'naostro';
  saveStats();
}
