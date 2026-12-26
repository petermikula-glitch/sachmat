import { describe, expect, it } from 'vitest';
import { clampLevel, measuredClock, measuredRange, playerBotRating, proposeLevel, weakerStyle, MEASURED_CLOCKS } from '../src/lib/measured';
import { dailyPlan, measuredDue, needsProfile, planTemplate, ratedMixDue, TEMPLATE_SKIP, type PlanInput } from '../src/lib/plan';
import { LEVELS } from '../src/lib/engine';

describe('měřená partie', () => {
  it('síla hráče: rating z partií od tří partií, jinak odhad, jinak naposledy zvolená úroveň', () => {
    expect(playerBotRating({ gameRating: 1320, ratedGames: 3, estimate: 1100, level: 0 })).toBe(1320);
    // nový hráč: opatrně – o 150 níž než odhad, a po první partii nejvýš rating z partií (prohra se projeví hned)
    expect(playerBotRating({ gameRating: 1320, ratedGames: 2, estimate: 1100, level: 0 })).toBe(950);
    expect(playerBotRating({ gameRating: 760, ratedGames: 1, estimate: 1100, level: 0 })).toBe(760);
    expect(playerBotRating({ gameRating: 1000, ratedGames: 0, estimate: null, level: 4 })).toBe(LEVELS[4].rating - 150);
  });

  it('navržený soupeř je úroveň nejblíž síle hráče; hráč smí o úroveň vedle', () => {
    expect(proposeLevel(1320, 'engine')).toBe(3);
    expect(proposeLevel(300, 'engine')).toBe(0);
    // stejný hráč, jiný styl: proti Maie vychází vyrovnaný soupeř až na nejvyšší úrovni
    expect(proposeLevel(1340, 'human')).toBe(3);
    expect(proposeLevel(1320, 'maia')).toBe(7);
    expect(proposeLevel(3000, 'human')).toBe(LEVELS.length - 1);
    expect(measuredRange(3)).toEqual([2, 4]);
    expect(measuredRange(0)).toEqual([0, 1]);
    expect(measuredRange(7)).toEqual([6, 8]);
    expect(measuredRange(9)).toEqual([8, 9]);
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

describe('šablony plánu podle síly hráče', () => {
  const base: PlanInput = {
    dueMistakes: 0,
    themeStats: {},
    kinds: [],
    today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
    puzzleRating: 1200,
    budget: 45,
  };
  it('tři pásma; bez známé síly střední šablona (dosavadní chování)', () => {
    expect(planTemplate(700)).toBe('zaklad');
    expect(planTemplate(999)).toBe('zaklad');
    expect(planTemplate(1000)).toBe('stred');
    expect(planTemplate(1499)).toBe('stred');
    expect(planTemplate(1500)).toBe('pokrocily');
    expect(planTemplate(null)).toBe('stred');
    expect(planTemplate(undefined)).toBe('stred');
    expect(needsProfile({ kinds: [] }).weights).toEqual(needsProfile({ kinds: [], template: 'stred' }).weights);
  });
  it('začátečník má víc pozornosti, pokročilý víc propočtu a strategie', () => {
    const w = (t: 'zaklad' | 'stred' | 'pokrocily') => needsProfile({ kinds: [], template: t }).weights;
    expect(w('zaklad').pozornost).toBeGreaterThan(w('stred').pozornost);
    expect(w('zaklad').strategie).toBeLessThan(w('stred').strategie);
    expect(w('pokrocily').propocet).toBeGreaterThan(w('stred').propocet);
    expect(w('pokrocily').strategie).toBeGreaterThan(w('stred').strategie);
    for (const t of ['zaklad', 'stred', 'pokrocily'] as const) expect(Object.values(w(t)).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
  });
  it('začátečníkovi plán nedává cvičení na dlouhý propočet a strategii, v žádný den', () => {
    const hrefs = new Set<string>();
    for (let day = 0; day < 40; day++) for (const s of dailyPlan({ ...base, strength: 800, dayIndex: day }).steps) hrefs.add(s.href.split('?')[0]);
    for (const banned of ['#/trenink/propocet/varianta', '#/trenink/propocet/konec', '#/trenink/najdi-plan', '#/trenink/hodnoceni', '#/trenink/obrana'])
      expect(hrefs.has(banned), banned).toBe(false);
    expect(TEMPLATE_SKIP.zaklad).toContain('varianta');
    // středně silný hráč je během 40 dní dostane
    const mid = new Set<string>();
    for (let day = 0; day < 40; day++) for (const s of dailyPlan({ ...base, strength: 1300, dayIndex: day }).steps) mid.add(s.href.split('?')[0]);
    expect([...mid].some((h) => h === '#/trenink/propocet/varianta' || h === '#/trenink/propocet/konec')).toBe(true);
  });
});

describe('potvrzení lekce v denním plánu', () => {
  const base: PlanInput = {
    dueMistakes: 0,
    themeStats: {},
    kinds: [],
    today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
    puzzleRating: 1200,
    budget: 30,
  };
  it('lekce čekající na druhý úspěšný test dostane krok; opakování jiné lekce má přednost', () => {
    const confirm = { id: 'visici-figury', title: 'Visící figury', done: false };
    const step = dailyPlan({ ...base, lessonConfirm: confirm }).steps.find((s) => s.id === 'potvrzeni');
    expect(step).toMatchObject({ label: 'Potvrď lekci: Visící figury', href: '#/kurz/visici-figury', done: 0, goal: 1 });
    expect(dailyPlan({ ...base, lessonConfirm: { ...confirm, done: true } }).steps.find((s) => s.id === 'potvrzeni')?.done).toBe(1);
    const both = dailyPlan({ ...base, lessonConfirm: confirm, lessonReview: { id: 'x', title: 'X', done: false } }).steps;
    expect(both.some((s) => s.id === 'opakovani')).toBe(true);
    expect(both.some((s) => s.id === 'potvrzeni')).toBe(false);
    expect(dailyPlan(base).steps.some((s) => s.id === 'potvrzeni')).toBe(false);
  });
});


describe('začátečník a příliš silný soupeř', () => {
  it('kdo si zvolil „Hraju občas“, nedostane hned soupeře své úrovně, ale o stupeň slabšího', () => {
    const r = playerBotRating({ gameRating: 1100, ratedGames: 0, estimate: null, level: 2 });
    expect(proposeLevel(r, 'human')).toBe(0);
    expect(proposeLevel(r, 'engine')).toBe(1);
  });
  it('když je i nejslabší soupeř stylu nad síly hráče, nabídne se styl, který začíná níž', () => {
    expect(weakerStyle(600, 'human')).toBe('maia');
    expect(weakerStyle(600, 'engine')).toBe('maia');
    expect(weakerStyle(600, 'maia')).toBeNull();
    expect(weakerStyle(900, 'human')).toBeNull();
  });
});
