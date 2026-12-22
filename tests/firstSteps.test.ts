import { describe, expect, it } from 'vitest';
import { bestMoves, nextStep, startState, stepDone, stepFen, stepMove, stepMoves, stepRating, unitDone, STEP_TASKS, STEP_UNITS } from '../src/lib/firstSteps';

describe('první kroky: tahy figur', () => {
  it('věž, střelec, dáma kloužou a zastaví se o soupeřovu figuru (kterou můžou sebrat)', () => {
    expect(stepMoves('r', 'a1').sort()).toHaveLength(14);
    expect(stepMoves('b', 'c1').sort()).toEqual(['a3', 'b2', 'd2', 'e3', 'f4', 'g5', 'h6']);
    expect(stepMoves('q', 'd1')).toHaveLength(21);
    const r = stepMoves('r', 'd4', new Set(['d6']));
    expect(r).toContain('d6');
    expect(r).not.toContain('d7');
  });
  it('jezdec skáče do L, král o jedno pole', () => {
    expect(stepMoves('n', 'b1').sort()).toEqual(['a3', 'c3', 'd2']);
    expect(stepMoves('n', 'e4')).toHaveLength(8);
    expect(stepMoves('k', 'e1').sort()).toEqual(['d1', 'd2', 'e2', 'f1', 'f2']);
  });
  it('pěšec: dopředu, z druhé řady o dvě, bere šikmo, přes figuru nejde', () => {
    expect(stepMoves('p', 'e2').sort()).toEqual(['e3', 'e4']);
    expect(stepMoves('p', 'e4')).toEqual(['e5']);
    expect(stepMoves('p', 'e4', new Set(['d5', 'e5'])).sort()).toEqual(['d5']);
    expect(stepMoves('p', 'e2', new Set(['e4']))).toEqual(['e3']);
    expect(stepMoves('p', 'a8')).toEqual([]);
  });
});

describe('první kroky: úlohy', () => {
  it('každá úloha jde splnit a uvedený nejmenší počet tahů sedí', () => {
    expect(STEP_TASKS.length).toBeGreaterThanOrEqual(15);
    for (const t of STEP_TASKS) expect(bestMoves(t), t.id).toBe(t.best);
    expect(new Set(STEP_TASKS.map((t) => t.id)).size).toBe(STEP_TASKS.length);
    expect(STEP_UNITS.map((u) => u.piece)).toEqual(['r', 'b', 'q', 'n', 'k', 'p']);
  });
  it('průběh úlohy: nepovolený tah neprojde, sebrání figury a hvězdy, konec', () => {
    const t = STEP_TASKS.find((x) => x.id === 'r3')!;
    let s = startState(t);
    expect(stepMove(t, s, 'e5')).toBeNull();
    s = stepMove(t, s, 'd7')!;
    expect(s.enemies).toEqual({ g7: 'p' });
    expect(stepDone(s)).toBe(false);
    s = stepMove(t, s, 'g7')!;
    expect(stepDone(s)).toBe(true);
    expect(s.moves).toBe(2);
    expect(stepRating(t, 2)).toBe(3);
    expect(stepRating(t, 3)).toBe(2);
    expect(stepRating(t, 6)).toBe(1);
  });
  it('pěšec se na poslední řadě promění v dámu a pokračuje jako dáma', () => {
    const t = STEP_TASKS.find((x) => x.id === 'p3')!;
    let s = stepMove(t, startState(t), 'a8')!;
    expect(s.promoted).toBe(true);
    expect(stepFen(t, s).startsWith('Q7/')).toBe(true);
    s = stepMove(t, s, 'h8')!;
    expect(stepDone(s)).toBe(true);
  });
  it('rozestavení pro šachovnici a postup po jednotkách', () => {
    const t = STEP_TASKS.find((x) => x.id === 'r3')!;
    expect(stepFen(t, startState(t))).toBe('8/3p2p1/8/8/3R4/8/8/8 w - - 0 1');
    expect(nextStep({})!.id).toBe('r1');
    expect(nextStep({ r1: 3, r2: 1 })!.id).toBe('r3');
    expect(unitDone(STEP_UNITS[0], { r1: 3, r2: 1, r3: 2 })).toBe(true);
    expect(unitDone(STEP_UNITS[0], { r1: 3 })).toBe(false);
    expect(nextStep(Object.fromEntries(STEP_TASKS.map((x) => [x.id, 1])))).toBeNull();
  });
});
