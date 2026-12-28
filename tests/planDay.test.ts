// Plán dne se přes den nemění a kroky se plní jen tím, co do nich patří (kontrola z 25. 12. 2026).
import { describe, expect, it } from 'vitest';
import { dailyPlan, stepProgress, type DayCounters, type PlanInput, type PlanStep } from '../src/lib/plan';
import { addCount, emptyPlanDay, mergePlanDay, parsePlanDay, planValid } from '../src/lib/planDay';

const DAY = '2026-12-25';
const base: PlanInput = {
  dueMistakes: 8,
  themeStats: {},
  kinds: [
    { kind: 'visici', n: 20 },
    { kind: 'vidlicka', n: 4 },
  ],
  today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
  nextChapter: { id: 'italska', title: 'Italská hra bílými', minutes: 9 },
  puzzleRating: 1600,
  lesson: { id: 'vazba', title: 'Vazba', doneToday: false },
  lessonReview: { id: 'rentgen', title: 'Obrácená vazba a rentgen', done: false },
  budget: 40,
  gameMin: 9,
  used: {},
  recent: {},
  date: DAY,
  strength: 1300,
  ratedPuzzles: { daysSince: 3 },
  rated: { daysSince: 1, games: 30 },
};
const none: DayCounters = { counts: {}, used: {}, guard: 0, mistakes: 0, games: 0, ratedGames: 0, diagToday: false, reviewed: [], confirmed: [], chaptersRead: [], firstSteps: {} };
const byId = (steps: PlanStep[]) => Object.fromEntries(steps.map((s) => [s.id, s]));
const progress = (steps: PlanStep[], c: Partial<DayCounters>) => Object.fromEntries(steps.map((s) => [s.id, stepProgress(s, { ...none, ...c })]));

describe('čím se kroky plánu plní', () => {
  const steps = dailyPlan(base).steps;
  const s = byId(steps);

  it('každý krok ví, čím se plní', () => {
    expect(steps.length).toBeGreaterThanOrEqual(5);
    for (const x of steps) expect(x.track, x.id).toBeTruthy();
    expect(s.ulohy.label).toBe('12 hodnocených úloh: mix');
    expect(s.ulohy.track).toEqual({ by: 'count', key: 'ulohy:vse' });
    expect(s.chyby.track).toEqual({ by: 'mistakes' });
    expect(s.opakovani.track).toEqual({ by: 'review', id: 'rentgen' });
    expect(s.lekce.track).toEqual({ by: 'count', key: 'lekce:vazba' });
    expect(s.partie.track).toEqual({ by: 'game' });
  });

  it('ráno není hotovo nic', () => {
    expect(Object.values(progress(steps, {})).every((n) => n === 0)).toBe(true);
  });

  it('krok s úlohami se plní jen úlohami ze svého výběru – ne Bouřkou, Woodpeckerem ani jiným tématem', () => {
    // dřív: Bouřka s 15 vyřešenými úlohami vyplnila „12 hodnocených úloh“ celé
    expect(progress(steps, { used: { bourka: 1, datel: 9 }, counts: { 'ulohy:vidlicka': 7 } }).ulohy).toBe(0);
    expect(progress(steps, { counts: { 'ulohy:vse': 5 } }).ulohy).toBe(5);
    expect(progress(steps, { counts: { 'ulohy:vse': 40 } }).ulohy).toBe(12);
  });

  it('opakování jedné lekce nesplní krok „Lekce“ jiné lekce a úlohy z něj se nepočítají do kroku s úlohami', () => {
    // dřív: tři úlohy opakování lekce přidaly 3/12 ke kroku s úlohami a odškrtly i „Lekce: Vazba“
    const p = progress(steps, { reviewed: ['rentgen'], used: { kurz: 4 } });
    expect(p.opakovani).toBe(1);
    expect(p.lekce).toBe(0);
    expect(p.ulohy).toBe(0);
    expect(progress(steps, { counts: { 'lekce:vazba': 1 } }).lekce).toBe(1);
    expect(progress(steps, { counts: { 'lekce:jina': 1 } }).lekce).toBe(0);
  });

  it('vlastní chyby, Strážce a partie', () => {
    expect(progress(steps, { mistakes: 3 }).chyby).toBe(3);
    expect(progress(steps, { mistakes: 30 }).chyby).toBe(8);
    expect(progress(steps, { guard: 4 }).strazce).toBe(4);
    expect(progress(steps, { games: 2 }).partie).toBe(1);
  });

  it('měřenou partii nesplní partie s trenérem', () => {
    const measured = byId(dailyPlan({ ...base, rated: { daysSince: 5, games: 30 } }).steps).partie;
    expect(measured.label).toBe('Měřená partie naostro');
    expect(stepProgress(measured, { ...none, games: 1 })).toBe(0);
    expect(stepProgress(measured, { ...none, games: 1, ratedGames: 1 })).toBe(1);
  });

  it('čtení: jen ta kapitola, která je v plánu', () => {
    const read = byId(dailyPlan({ ...base, lesson: undefined, lessonReview: undefined }).steps).cteni;
    expect(read.track).toEqual({ by: 'chapter', id: 'italska' });
    expect(stepProgress(read, { ...none, chaptersRead: ['jina'] })).toBe(0);
    expect(stepProgress(read, { ...none, chaptersRead: ['jina', 'italska'] })).toBe(1);
  });

  it('cvičení propočtu se plní jen svým typem', () => {
    const calc = dailyPlan({ ...base, kinds: [{ kind: 'sach', n: 9 }] }).steps.find((x) => x.label === 'Šachy a braní')!;
    expect(calc.track).toEqual({ by: 'count', key: 'propocet:sachy' });
    // jiné cvičení propočtu (stejný záznam použití „propocet“) krok nesplní
    expect(stepProgress(calc, { ...none, used: { propocet: 2 }, counts: { 'propocet:bilance': 2 } })).toBe(0);
    expect(stepProgress(calc, { ...none, counts: { 'propocet:sachy': 1 } })).toBe(1);
  });

  it('krok bez údaje (starší uložený plán) si nechá, co měl', () => {
    expect(stepProgress({ id: 'x', label: 'x', why: '', minutes: 1, href: '#/', done: 2, goal: 5 }, none)).toBe(2);
  });
});

describe('plán se přes den nemění', () => {
  it('po první hodnocené úloze by se nově sestavený plán změnil – proto se nesestavuje znovu', () => {
    const morning = byId(dailyPlan(base).steps).ulohy;
    // totéž odpoledne: jedna hodnocená úloha je hotová, „dní od poslední hodnocené úlohy“ je 0
    const again = byId(dailyPlan({ ...base, ratedPuzzles: { daysSince: 0 } }).steps).ulohy;
    expect(morning.href).toBe('#/ulohy?filtr=vse');
    expect(again.href).not.toBe(morning.href);
    // uložený plán platí celý den pro stejnou délku
    const pd = { ...emptyPlanDay(DAY), length: 'auto', at: 1, plan: dailyPlan(base) };
    expect(planValid(pd, DAY, 'auto')).toBe(true);
    expect(pd.plan.steps.find((x) => x.id === 'ulohy')!.label).toBe('12 hodnocených úloh: mix');
  });
  it('nový den, jiná délka plánu nebo prázdný plán = sestavit znovu', () => {
    const pd = { ...emptyPlanDay(DAY), length: 'auto', at: 1, plan: dailyPlan(base) };
    expect(planValid(pd, '2026-12-26', 'auto')).toBe(false);
    expect(planValid(pd, DAY, '20')).toBe(false);
    expect(planValid(emptyPlanDay(DAY), DAY, 'auto')).toBe(false);
    expect(planValid({ ...pd, plan: { ...pd.plan, steps: [] } }, DAY, 'auto')).toBe(false);
  });
  it('uložený záznam z jiného dne nebo poškozený se nepoužije', () => {
    const stored = JSON.parse(JSON.stringify({ ...emptyPlanDay(DAY), length: 'auto', at: 5, plan: dailyPlan(base), counts: { 'ulohy:vse': 3, spatne: -1 } }));
    expect(parsePlanDay(stored, DAY).counts).toEqual({ 'ulohy:vse': 3 });
    expect(parsePlanDay(stored, DAY).plan!.steps.length).toBeGreaterThan(0);
    expect(parsePlanDay(stored, '2026-12-26')).toEqual(emptyPlanDay('2026-12-26'));
    expect(parsePlanDay('nesmysl', DAY)).toEqual(emptyPlanDay(DAY));
    expect(parsePlanDay({ day: DAY, plan: { steps: 'x' } }, DAY).plan).toBeNull();
  });
  it('jmenovité počty se přičítají', () => {
    const pd = emptyPlanDay(DAY);
    addCount(pd, 'ulohy:vse');
    addCount(pd, 'ulohy:vse', 2);
    addCount(pd, '', 5);
    expect(pd.counts).toEqual({ 'ulohy:vse': 3 });
  });
});

describe('plán dne na dvou zařízeních', () => {
  const plan = dailyPlan(base);
  const a = { day: DAY, length: 'auto', at: 100, plan, counts: { 'ulohy:vse': 5, 'lekce:vazba': 1 } };
  const b = { day: DAY, length: 'auto', at: 200, plan: { ...plan, summary: 'jiný' }, counts: { 'ulohy:vse': 8 } };
  it('ve stejný den platí plán sestavený dřív a vyšší počty', () => {
    const m = mergePlanDay(a, b)!;
    expect(m.at).toBe(100);
    expect(m.plan!.summary).toBe(plan.summary);
    expect(m.counts).toEqual({ 'ulohy:vse': 8, 'lekce:vazba': 1 });
    expect(mergePlanDay(b, a)).toEqual(m);
  });
  it('pozdější den vyhrává celý', () => {
    const old = { ...a, day: '2026-12-24' };
    expect(mergePlanDay(old, b)!.day).toBe(DAY);
    expect(mergePlanDay(b, old)!.counts).toEqual({ 'ulohy:vse': 8 });
  });
  it('zařízení, které plán ještě nesestavilo, převezme plán druhého a počty si nechá', () => {
    const m = mergePlanDay({ day: DAY, length: '', at: 0, plan: null, counts: { 'ulohy:vse': 2 } }, b)!;
    expect(m.plan!.summary).toBe('jiný');
    expect(m.counts['ulohy:vse']).toBe(8);
  });
  it('nesmyslná data nic nepřepíšou', () => {
    expect(mergePlanDay(null, 'x')).toBeUndefined();
  });
});

describe('kroky, které by jinak nešly dokončit, se vyřeší samy', () => {
  const steps = dailyPlan({ ...base, lessonConfirm: { id: 'vidlicka', title: 'Vidlička', done: false } }).steps;
  const s = byId(steps);
  it('opakování chyb: když už žádná nečeká (zopakované jinde, smazané), krok je hotový', () => {
    expect(stepProgress(s.chyby, { ...none, mistakes: 3, mistakesLeft: 5 })).toBe(3);
    expect(stepProgress(s.chyby, { ...none, mistakes: 3, mistakesLeft: 0 })).toBe(s.chyby.goal);
    // starší volání bez údaje se chová jako dřív
    expect(stepProgress(s.chyby, { ...none, mistakes: 3 })).toBe(3);
  });
  it('potvrzení lekce: splněná lekce krok splní, ať ji potvrdilo kterékoli zařízení', () => {
    const confirm = steps.find((x) => x.track?.by === 'confirm');
    if (!confirm) return;
    expect(stepProgress(confirm, { ...none, confirmed: [] })).toBe(0);
    expect(stepProgress(confirm, { ...none, confirmed: ['vidlicka'] })).toBe(1);
  });
});
