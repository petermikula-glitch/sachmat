// Úvodní průvodce: co plyne z odpovědi na „Jak silně hraješ?“ (čistá logika, testovatelná bez prohlížeče).

export interface OnboardLevel {
  label: string;
  sub: string;
  /** síla soupeře (úroveň enginu) */
  level: number;
  /** první odhad ratingu z partií */
  rating: number;
  /** výchozí obtížnost úloh. U prvních dvou voleb o něco níž: rating úloh z Lichess vychází výš než síla v partii
   * a začátečník má první úlohy vyřešit, ne na nich ztroskotat. */
  puzzles: number;
  /** úplný začátečník: místo prohlídky aplikace jde rovnou na První kroky (jak se pohybují figury) */
  novice?: boolean;
}

export const ONBOARD_LEVELS: OnboardLevel[] = [
  { label: 'Učím se', sub: 'Znám pravidla, hraju málo', level: 1, rating: 800, puzzles: 700 },
  { label: 'Hraju občas', sub: 'S kamarády, na internetu', level: 2, rating: 1100, puzzles: 1000 },
  { label: 'Hraju pravidelně', sub: 'Online rating kolem 1300–1500', level: 3, rating: 1400, puzzles: 1400 },
  { label: 'Jsem zkušený', sub: 'Turnaje, rating 1600+', level: 5, rating: 1700, puzzles: 1700 },
  // 0.98: pro pokročilé – začíná rovnou u silných soupeřů a těžkých úloh
  { label: 'Hraju závodně', sub: 'Klub a turnaje, rating 1900+', level: 6, rating: 2000, puzzles: 2000 },
];

/** Volba pro toho, kdo ještě neumí táhnout figurami. */
export const ONBOARD_NOVICE: OnboardLevel = { label: 'Šachy teprve poznávám', sub: 'Učím se, jak figury chodí', level: 0, rating: 600, puzzles: 600, novice: true };
/** všechny volby úvodního průvodce, od úplného začátečníka */
export const ONBOARD_ALL: OnboardLevel[] = [ONBOARD_NOVICE, ...ONBOARD_LEVELS];

/**
 * Výchozí ratingy podle zvolené úrovně. Mění jen to, za čím ještě nejsou data: rating z partií, dokud hráč
 * žádnou neodehrál, a rating úloh, dokud žádnou neřešil – pak platí i směrem dolů (začátečník nezačíná na 1200).
 */
export function onboardRatings(l: OnboardLevel, s: { games: number; puzzlesSolved: number; puzzlesFailed: number }): { gameRating?: number; puzzleRating?: number } {
  const out: { gameRating?: number; puzzleRating?: number } = {};
  if (s.games === 0) out.gameRating = l.rating;
  if (s.puzzlesSolved + s.puzzlesFailed === 0) out.puzzleRating = l.puzzles;
  return out;
}
