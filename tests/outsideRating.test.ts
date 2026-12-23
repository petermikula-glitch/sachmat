import { describe, expect, it } from 'vitest';
import { fromChesscom, fromLichess, outsideEstimate, outsideLabel, outsideShift, OUTSIDE_CURVE, OUTSIDE_MAX_AGE_DAYS } from '../src/lib/outsideRating';
import { estimateRating } from '../src/lib/level';

const NOW = Date.UTC(2026, 11, 22);

describe('rating z Lichess / Chess.com', () => {
  it('z Lichess bere rapid, jinak klasické tempo, jinak blesk – a jen s dost partiemi', () => {
    const user = { perfs: { blitz: { games: 400, rating: 1510, rd: 50 }, rapid: { games: 120, rating: 1640, rd: 60 }, classical: { games: 30, rating: 1700, rd: 90 } } };
    expect(fromLichess(user, NOW)).toMatchObject({ platform: 'lichess', perf: 'rapid', rating: 1640, rd: 60, games: 120 });
    expect(fromLichess({ perfs: { rapid: { games: 4, rating: 1500 }, blitz: { games: 50, rating: 1400, rd: 70 } } }, NOW)).toMatchObject({ perf: 'blitz', rating: 1400 });
    expect(fromLichess({ perfs: { rapid: { games: 2, rating: 1500 } } }, NOW)).toBeNull();
    expect(fromLichess({}, NOW)).toBeNull();
    expect(fromLichess(null, NOW)).toBeNull();
  });
  it('z Chess.com bere rapid a počet partií ze záznamu', () => {
    const stats = { chess_rapid: { last: { rating: 1210, rd: 40 }, record: { win: 30, loss: 25, draw: 5 } }, chess_blitz: { last: { rating: 1100 }, record: { win: 300, loss: 300, draw: 20 } } };
    expect(fromChesscom(stats, NOW)).toMatchObject({ platform: 'chesscom', perf: 'rapid', rating: 1210, games: 60 });
    expect(fromChesscom({ chess_rapid: { last: { rating: 1210 }, record: { win: 2, loss: 1, draw: 0 } } }, NOW)).toBeNull();
  });
  it('Lichess rapid je přímo stupnice odhadu; ostatní se převádějí s širším rozsahem; starý údaj se nepoužije', () => {
    const li = outsideEstimate({ platform: 'lichess', perf: 'rapid', rating: 1640, rd: 60, games: 120, at: NOW }, NOW)!;
    expect(li).toEqual({ mid: 1640, sd: 60, sdStat: 60 });
    const cc = outsideEstimate({ platform: 'chesscom', perf: 'rapid', rating: 1210, rd: 40, games: 60, at: NOW }, NOW)!;
    // 1210 na Chess.com rapid odpovídá zhruba 1590 na Lichess rapid (naměřená křivka)
    expect(cc.mid).toBe(1591);
    expect(cc.sd).toBeGreaterThan(li.sd);
    expect(outsideEstimate({ platform: 'lichess', perf: 'rapid', rating: 1640, rd: 60, games: 120, at: NOW - (OUTSIDE_MAX_AGE_DAYS + 1) * 86_400_000 }, NOW)).toBeNull();
    expect(outsideEstimate(null, NOW)).toBeNull();
    expect(outsideLabel({ platform: 'chesscom', perf: 'blitz' })).toBe('Chess.com blesk');
  });
  it('v odhadu síly má skutečný rating největší váhu a zužuje rozsah', () => {
    const base = { puzzleRating: 1500, puzzlesDone: 100, gameRating: 1000, ratedGames: 12 };
    const without = estimateRating(base, NOW);
    const withLi = estimateRating({ ...base, outside: { platform: 'lichess', perf: 'rapid', rating: 1640, rd: 60, games: 120, at: NOW } }, NOW);
    expect(withLi.sources[0]).toMatchObject({ id: 'outside', label: 'Lichess rapid', n: 120 });
    expect(withLi.hi - withLi.lo).toBeLessThan(without.hi - without.lo);
    // úlohy a partie v aplikaci táhnou odhad dolů, ale jen málo – váží míň
    expect(Math.abs(withLi.rating - 1640)).toBeLessThan(120);
    expect(withLi.rating).toBeGreaterThan(without.rating);
    expect(withLi.confidence).toBe(2);
    // jen rating z Lichess stačí na odhad
    expect(estimateRating({ puzzleRating: 1200, puzzlesDone: 0, gameRating: 1000, ratedGames: 0, outside: { platform: 'lichess', perf: 'rapid', rating: 1300, rd: 80, games: 40, at: NOW } }, NOW)).toMatchObject({ rating: 1300, confidence: 2 });
  });
  it('převod podle naměřené křivky: blesk se zvedá, klasické tempo snižuje, a rozdíl s ratingem slábne', () => {
    expect(outsideShift('lichess', 'rapid', 1234)).toEqual({ add: 0, sd: 0 });
    const b = (r: number) => outsideShift('lichess', 'blitz', r)!.add;
    expect(b(600)).toBe(140);
    expect(b(1350)).toBe(145);
    expect(b(1500)).toBe(125); // mezi body lineárně
    expect(b(2600)).toBe(0);
    expect(b(1200)).toBeGreaterThan(b(1900));
    const c = (r: number) => outsideShift('lichess', 'classical', r)!.add;
    expect(c(1300)).toBeLessThan(-150);
    expect(c(2300)).toBe(-20);
    // křivky jsou seřazené podle ratingu
    for (const plat of Object.values(OUTSIDE_CURVE)) for (const k of Object.values(plat)) expect(k.points.map((q) => q[0])).toEqual([...k.points.map((q) => q[0])].sort((x, y) => x - y));
    // blesk 1500 z Lichess → odhad kolem 1625 s rozsahem širším než u rapidu
    const e = outsideEstimate({ platform: 'lichess', perf: 'blitz', rating: 1500, rd: 60, games: 200, at: NOW }, NOW)!;
    expect(e.mid).toBe(1625);
    expect(e.sd).toBeGreaterThan(170);
  });
});
