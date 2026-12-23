import { describe, expect, it } from 'vitest';
import { opponentRating, recomputeGameRating, rebaseSnapshots, type ArchiveLike, type OldSnapshot } from '../src/lib/gameRating';
import { START, ratingDelta } from '../src/lib/game';

const moves = Array.from({ length: 20 }, () => 'e2e4');
const g = (at: number, over: Partial<ArchiveLike> = {}): ArchiveLike => ({
  at,
  source: 'hra',
  mode: 'real',
  startFen: START,
  moves,
  outcome: 'win',
  opponent: 'Počítač · Úroveň 3',
  ...over,
});

describe('rating z partií jen z partií naostro', () => {
  it('pozná sílu soupeře z popisku v archivu', () => {
    expect(opponentRating('Počítač · Úroveň 3')).toBe(1100);
    expect(opponentRating('Lidský soupeř · Úroveň 8')).toBe(2500);
    expect(opponentRating('Maia · Úroveň 1')).toBe(600);
    expect(opponentRating('Jan Novák')).toBeNull();
  });

  it('partie s trenérem, krátké, z pozice a cizí se nepočítají', () => {
    const r = recomputeGameRating(
      [
        g(1, { mode: 'coach' }),
        g(2, { mode: undefined }),
        g(3, { moves: moves.slice(0, 19) }),
        g(4, { startFen: '8/8/8/8/8/8/8/K6k w - - 0 1' }),
        g(5, { source: 'import' }),
        g(6, { opponent: 'neznámý' }),
      ],
      1200,
    );
    expect(r).toEqual({ rating: 1200, rated: 0 });
  });

  it('partie naostro projde po sobě podle času, prvních 10 rychleji', () => {
    const r = recomputeGameRating([g(20, { outcome: 'loss' }), g(10)], 1000);
    const d1 = ratingDelta(1000, 1100, 'win', 1);
    const d2 = ratingDelta(1000 + d1, 1100, 'loss', 2);
    expect(r).toEqual({ rating: 1000 + d1 + d2, rated: 2 });
    expect(d1).toBe(38);
  });

  it('rating neklesne pod 400', () => {
    const many = Array.from({ length: 40 }, (_, i) => g(i, { outcome: 'loss', opponent: 'Počítač · Úroveň 1' }));
    expect(recomputeGameRating(many, 450).rating).toBeGreaterThanOrEqual(400);
  });
});

describe('synchronizace ratingu z partií', async () => {
  const { mergeValue } = await import('../src/lib/sync');
  const merge = (a: object, b: object, base?: object) =>
    JSON.parse(mergeValue('sachmat.stats', JSON.stringify(a), JSON.stringify(b), base ? JSON.stringify(base) : undefined));

  it('přepočtený rating (jen naostro) má přednost před starým z jiného zařízení', () => {
    const fixed = { games: 30, ratedGames: 4, gameRating: 1050, gameRatingBasis: 'naostro' };
    const old = { games: 30, ratedGames: 30, gameRating: 1400 };
    const base = { games: 30, ratedGames: 30, gameRating: 1400 };
    for (const m of [merge(fixed, old, base), merge(old, fixed, base), merge(fixed, old)])
      expect(m).toMatchObject({ gameRating: 1050, ratedGames: 4, gameRatingBasis: 'naostro' });
  });

  it('obě přepočtená: platí zařízení s víc započítanými partiemi', () => {
    const a = { games: 40, ratedGames: 5, gameRating: 1100, gameRatingBasis: 'naostro' };
    const b = { games: 10, ratedGames: 7, gameRating: 1180, gameRatingBasis: 'naostro' };
    expect(merge(a, b).gameRating).toBe(1180);
  });
});

describe('týdenní záznamy profilu po přepočtu', () => {
  it('starý záznam se přepočte na odhad bez partií, novější na dnešní stupnici i s partiemi', () => {
    const log: Record<string, OldSnapshot> = {
      '2026-11-30': { r: 1400, pr: 1320, gr: 1600, pn: 80, gn: 25 },
      '2026-12-21': { r: 1250, pr: 1330, gr: 1100, pn: 90, gn: 3, b: 1 },
    };
    expect(rebaseSnapshots(log, undefined)).toBe(true);
    // jen úlohy: 1320 − 199 (změřený rozdíl pro tento rating úloh)
    expect(log['2026-11-30']).toEqual({ r: 1120, pr: 1320, pn: 80, gn: 0, b: 2 });
    // úlohy (1131) a tři partie (1100, velká nejistota) vážené podle přesnosti
    expect(log['2026-12-21']).toEqual({ r: 1120, pr: 1330, gr: 1100, pn: 90, gn: 3, b: 2 });
    expect(rebaseSnapshots(log, undefined)).toBe(false);
  });
});
