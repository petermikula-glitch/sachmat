// Jednorázový přepočet ratingu z partií po změně pravidel (0.21.1): počítají se jen partie naostro.
// Značka `gameRatingBasis: 'naostro'` je ve statistikách – synchronizace podle ní pozná přepočtená data
// (sync.ts) a starý odhad z jiného zařízení je nepřepíše.
import { stats, saveStats } from './store.svelte';
import { kv } from './kv';
import { archive } from './archive.svelte';
import { course } from './course.svelte';
import { estimateRating } from './level';
import { recomputeGameRating, rebaseSnapshots, type OldSnapshot } from './gameRating';

/** Uložené statistiky ještě počítají rating z partií postaru? (Nové zařízení bez dat nic přepočítávat nemusí.) */
function needsFix(): boolean {
  try {
    const raw = kv.getItem('sachmat.stats');
    return !!raw && JSON.parse(raw)?.gameRatingBasis !== 'naostro';
  } catch {
    return false;
  }
}

/**
 * Týdenní záznamy profilu z doby před přepočtem: celkový odhad v nich zvedal rating z partií s trenérem.
 * Aby graf vývoje a šipky neukázaly falešný propad, přepočtou se na odhad bez partií (úlohy + vstupní test)
 * a rating z partií se z nich vypustí. Nové záznamy mají značku `b: 1` (profileData.snapshotProfile).
 */
export function fixProfileLog(diagnosisRating: number | undefined): void {
  try {
    const raw = kv.getItem('sachmat.profileLog');
    if (!raw) return;
    const log = JSON.parse(raw) as Record<string, OldSnapshot>;
    if (rebaseSnapshots(log, diagnosisRating)) kv.setItem('sachmat.profileLog', JSON.stringify(log));
  } catch {
    /* poškozený záznam – necháme být */
  }
}

export function migrateGameRating(): void {
  // starší záznamy se přepočítávají jen se starším testem (hrubé skóre); přizpůsobivý test je na jiné stupnici
  fixProfileLog(course.diagnosis?.se === undefined ? course.diagnosis?.rating : undefined);
  // výchozí statistiky už značku mají – rozhoduje, co je opravdu uložené
  if (!needsFix()) return;
  // výchozí bod: odhad z úloh a vstupního testu (bez partií); bez dat zůstane dosavadní hodnota
  const est = estimateRating({
    puzzleRating: stats.puzzleRating,
    puzzlesDone: stats.puzzlesSolved + stats.puzzlesFailed,
    gameRating: stats.gameRating,
    ratedGames: 0,
    diagnosisRating: course.diagnosis?.rating,
    diagnosisSe: course.diagnosis?.se,
  });
  const start = est.confidence > 0 ? est.rating : stats.gameRating;
  const r = recomputeGameRating(archive, start);
  stats.gameRating = r.rating;
  stats.ratedGames = r.rated;
  stats.gameRatingBasis = 'naostro';
  saveStats();
}
