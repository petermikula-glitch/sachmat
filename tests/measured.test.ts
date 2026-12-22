import { describe, expect, it } from 'vitest';
import { clampLevel, measuredClock, measuredRange, playerBotRating, proposeLevel, MEASURED_CLOCKS } from '../src/lib/measured';
import { dailyPlan, measuredDue, ratedMixDue, type PlanInput } from '../src/lib/plan';
import { LEVELS } from '../src/lib/engine';

describe('měřená partie', () => {
  it('síla hráče: rating z partií od tří partií, jinak odhad, jinak naposledy zvolená úroveň', () => {
    expect(playerBotRating({ gameRating: 1320, ratedGames: 3, estimate: 1100, level: 0 })).toBe(1320);
    expect(playerBotRating({ gameRating: 1320, ratedGames: 2, estimate: 1100, level: 0 })).toBe(1100);
    expect(playerBotRating({ gameRating: 1000, ratedGames: 0, estimate: null, level: 4 })).toBe(LEVELS[4].rating);
  });

  it('navržený soupeř je úroveň nejblíž síle hráče; hráč smí o úroveň vedle', () => {
    expect(proposeLevel(1320, 'engine')).toBe(3);
    expect(proposeLevel(300, 'engine')).toBe(0);
    // stejný hráč, jiný styl: proti Maie vychází vyrovnaný soupeř až na nejvyšší úrovni
    expect(proposeLevel(1320, 'human')).toBe(3);
    expect(proposeLevel(1320, 'maia')).toBe(7);
    expect(proposeLevel(3000, 'human')).toBe(LEVELS.length - 1);
    expect(measuredRange(3)).toEqual([2, 4]);
    expect(measuredRange(0)).toEqual([0, 1]);
    expect(measuredRange(7)).toEqual([6, 7]);
    expect(clampLevel(7, 3)).toBe(4);
    expect(clampLevel(0, 3)).toBe(2);
    expect(clampLevel(3, 3)).toBe(3);
  });

  it('hraje se vždy na čas', () => {
    expect(MEASURED_CLOCKS.map((c) => c.id)).not.toContain('none');
    expect(measuredClock('none')).toBe('15+10');
    expect(measuredClock('5+3')).toBe('5+3');
  });
});

describe('měřená partie v denním plánu', () => {
  const base: PlanInput = {
    dueMistakes: 0,
    themeStats: {},
    kinds: [],
    today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
    puzzleRating: 1200,
    budget: 45,
  };
  const gameStep = (rated: PlanInput['rated']) => dailyPlan({ ...base, rated }).steps.find((s) => s.id === 'partie');

  it('po třech dnech bez měřené partie; nováček až po dvou partiích', () => {
    expect(measuredDue({ daysSince: 3, games: 30 })).toBe(true);
    expect(measuredDue({ daysSince: 2, games: 30 })).toBe(false);
    expect(measuredDue({ daysSince: null, games: 1 })).toBe(false);
    expect(measuredDue({ daysSince: null, games: 2 })).toBe(true);
    expect(measuredDue(undefined)).toBe(false);
  });

  it('krok partie vede na měřenou partii naostro, jinak na partii s trenérem', () => {
    const due = gameStep({ daysSince: 5, games: 30 });
    expect(due).toMatchObject({ label: 'Měřená partie naostro', href: '#/hra?rezim=naostro' });
    expect(gameStep({ daysSince: 1, games: 30 })?.label).not.toBe('Měřená partie naostro');
  });

  it('hodnocené úlohy (mix) jednou za pár dní, jinak úlohy na téma', () => {
    expect(ratedMixDue({ daysSince: null })).toBe(true);
    expect(ratedMixDue({ daysSince: 2 })).toBe(true);
    expect(ratedMixDue({ daysSince: 1 })).toBe(false);
    expect(ratedMixDue({ daysSince: 2 }, true)).toBe(false);
    expect(ratedMixDue({ daysSince: 3 }, true)).toBe(true);
    expect(ratedMixDue({ daysSince: null }, true)).toBe(false);
    expect(ratedMixDue(undefined)).toBe(false);
    const puzzles = (r: PlanInput['ratedPuzzles']) => dailyPlan({ ...base, ratedPuzzles: r }).steps.find((s) => s.href.startsWith('#/ulohy'))!;
    const mix = puzzles({ daysSince: 4 });
    expect(mix.href).toBe('#/ulohy?filtr=vse');
    expect(mix.label).toMatch(/^\d+ hodnocených úloh: mix$/);
    expect(mix.why).toContain('z nich se počítá tvoje úroveň');
    const themed = puzzles({ daysSince: 0 });
    expect(themed.href).not.toBe('#/ulohy?filtr=vse');
    expect(themed.label).not.toContain('hodnocených');
  });
});
