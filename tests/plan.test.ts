// Typy přehlédnutí (Proč jsem to přehlédl?) a osobní denní plán.
import { describe, it, expect } from 'vitest';
import { mistakeKind } from '../src/lib/coach';
import type { Analysis, Score } from '../src/lib/engine';
import { buildPlan, planProgress, weakestTheme, type PlanInput } from '../src/lib/plan';

function an(fen: string, pv: string[], score: Score): Analysis {
  return { fen, bestmove: pv[0] ?? null, lines: [{ score, pv, depth: 12 }] };
}

describe('mistakeKind', () => {
  it('vidlička jezdcem', () => {
    const fen = '4k3/8/8/8/3n4/8/7P/R3K3 w - - 0 1';
    expect(mistakeKind(fen, 'h2h3', 'a1a8', an('', ['d4c2'], { cp: -500 }), { cp: 0 }, { cp: -500 })).toBe('vidlicka');
  });
  it('mat na základní řadě', () => {
    const fen = '4r1k1/5ppp/8/8/8/8/P4PPP/6K1 w - - 0 1';
    expect(mistakeKind(fen, 'a2a3', 'h2h3', an('', ['e8e1'], { mate: -1 }), { cp: -50 }, { mate: -1 })).toBe('zakladni-rada');
  });
  it('dáma postavená pod pěšce', () => {
    const fen = '4k3/8/8/1p6/8/8/8/3QK3 w - - 0 1';
    expect(mistakeKind(fen, 'd1a4', 'd1d5', an('', ['b5a4'], { cp: -900 }), { cp: 900 }, { cp: -900 })).toBe('visici');
  });
  it('přehlédnutá vlastní taktika', () => {
    const fen = '4k3/8/8/3q4/8/2N5/7P/4K3 w - - 0 1';
    expect(mistakeKind(fen, 'h2h3', 'c3d5', an('', ['e8e7'], { cp: -800 }), { cp: 600 }, { cp: -800 })).toBe('prilezitost');
  });
  it('přehlédnutý vlastní mat', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
    expect(mistakeKind(fen, 'h2h3', 'a1a8', an('', ['g8f8'], { cp: 400 }), { mate: 1 }, { cp: 400 })).toBe('prehlednuty-mat');
  });
  it('jinak strategická chyba', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(mistakeKind(fen, 'g2g4', 'e2e4', an('', ['e7e5'], { cp: -60 }), { cp: 30 }, { cp: -60 })).toBe('pozicni');
  });
});

const base: PlanInput = {
  dueMistakes: 0,
  themeStats: {},
  kinds: [],
  today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
  nextChapter: { id: 'zaklady', title: 'Základy', minutes: 8 },
  puzzleRating: 1200,
};

describe('osobní plán', () => {
  it('bez dat: pozornost, Strážce, partie, čtení', () => {
    const steps = buildPlan(base);
    expect(steps.map((s) => s.id)).toEqual(['ulohy', 'strazce', 'partie', 'cteni']);
    expect(steps[0].href).toBe('#/ulohy?filtr=pozornost');
    expect(planProgress(steps)).toBe(0);
    expect(steps.reduce((a, s) => a + s.minutes, 0)).toBeLessThanOrEqual(25);
  });
  it('chyby na řadě jdou první', () => {
    const steps = buildPlan({ ...base, dueMistakes: 9 });
    expect(steps[0].id).toBe('chyby');
    expect(steps[0].goal).toBe(5);
  });
  it('nejčastější přehlédnutí určí téma úloh', () => {
    const steps = buildPlan({ ...base, kinds: [{ kind: 'vidlicka', n: 4 }] });
    expect(steps.find((s) => s.id === 'ulohy')!.href).toBe('#/ulohy?filtr=vidlicka');
  });
  it('přehlédnutá vlastní taktika → kandidátní tahy', () => {
    const steps = buildPlan({ ...base, kinds: [{ kind: 'prilezitost', n: 3 }] });
    expect(steps.some((s) => s.href === '#/trenink/propocet/kandidati')).toBe(true);
  });
  it('nejslabší téma úloh podle úspěšnosti', () => {
    const stats = { fork: { ok: 2, fail: 6 }, pin: { ok: 8, fail: 2 }, mateIn1: { ok: 1, fail: 1 } };
    expect(weakestTheme(stats)?.id).toBe('vidlicka');
    const steps = buildPlan({ ...base, themeStats: stats });
    expect(steps[0].href).toBe('#/ulohy?filtr=vidlicka');
  });
  it('splněný plán = 100 %', () => {
    const steps = buildPlan({
      ...base,
      nextChapter: undefined,
      today: { puzzles: 12, games: 1, drills: 1, reading: 1, guard: 10, mistakesDone: 0 },
    });
    expect(planProgress(steps)).toBe(1);
  });
});
