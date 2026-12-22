// Úvodní průvodce: zvolená úroveň nastaví i obtížnost úloh (dřív zůstávala na 1200 i pro začátečníka).
import { describe, it, expect } from 'vitest';
import { onboardRatings, ONBOARD_LEVELS, ONBOARD_ALL, ONBOARD_NOVICE } from '../src/lib/onboarding';

describe('úvodní průvodce: výchozí ratingy podle úrovně', () => {
  const fresh = { games: 0, puzzlesSolved: 0, puzzlesFailed: 0 };
  it('nový hráč: „Učím se“ sníží i obtížnost úloh', () => {
    expect(onboardRatings(ONBOARD_LEVELS[0], fresh)).toEqual({ gameRating: 800, puzzleRating: 700 });
    expect(onboardRatings(ONBOARD_LEVELS[1], fresh)).toEqual({ gameRating: 1100, puzzleRating: 1000 });
    expect(onboardRatings(ONBOARD_LEVELS[2], fresh)).toEqual({ gameRating: 1400, puzzleRating: 1400 });
    expect(onboardRatings(ONBOARD_LEVELS[3], fresh)).toEqual({ gameRating: 1700, puzzleRating: 1700 });
  });
  it('obtížnost úloh roste s úrovní a začátečník začíná pod výchozími 1200', () => {
    const p = ONBOARD_LEVELS.map((l) => l.puzzles);
    expect([...p].sort((a, b) => a - b)).toEqual(p);
    expect(p[0]).toBeLessThan(1200);
    expect(p[0]).toBeGreaterThanOrEqual(600);
  });
  it('kdo už úlohy řešil, tomu rating úloh zůstane; kdo už hrál, tomu rating z partií', () => {
    expect(onboardRatings(ONBOARD_LEVELS[0], { games: 0, puzzlesSolved: 3, puzzlesFailed: 1 })).toEqual({ gameRating: 800 });
    expect(onboardRatings(ONBOARD_LEVELS[0], { games: 2, puzzlesSolved: 0, puzzlesFailed: 0 })).toEqual({ puzzleRating: 700 });
    expect(onboardRatings(ONBOARD_LEVELS[3], { games: 2, puzzlesSolved: 5, puzzlesFailed: 0 })).toEqual({});
  });
  it('úplný začátečník je první volba: nejslabší soupeř a nejlehčí úlohy', () => {
    expect(ONBOARD_ALL[0]).toBe(ONBOARD_NOVICE);
    expect(ONBOARD_ALL).toHaveLength(ONBOARD_LEVELS.length + 1);
    expect(ONBOARD_NOVICE).toMatchObject({ level: 0, novice: true });
    expect(onboardRatings(ONBOARD_NOVICE, { games: 0, puzzlesSolved: 0, puzzlesFailed: 0 })).toEqual({ gameRating: 600, puzzleRating: 600 });
    expect(ONBOARD_NOVICE.puzzles).toBeLessThan(ONBOARD_LEVELS[0].puzzles);
  });
});
