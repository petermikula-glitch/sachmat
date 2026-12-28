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

describe('krok říká, čím se splní, a jde vyměnit (verze 1.5)', () => {
  const plan = dailyPlan(base);
  it('každý krok plánu má větu, čím se splní', async () => {
    const { stepHint } = await import('../src/lib/plan');
    for (const b of [20, 40, 60])
      for (const strength of [null, 900, 1500, 2000])
        for (const s of dailyPlan({ ...base, budget: b, strength }).steps) expect(stepHint(s), s.id + ' ' + s.label).toMatch(/^Splní se /);
    const review = plan.steps.find((s) => s.track?.by === 'review');
    if (review) expect(stepHint(review)).toContain('Procvičování ani test lekce se nepočítají');
  });
  it('stepLeft: kolik je hotovo a kolik zbývá', async () => {
    const { stepLeft } = await import('../src/lib/plan');
    const s = plan.steps.find((x) => x.goal > 1)!;
    expect(stepLeft({ ...s, done: 3, goal: 12 })).toBe('3/12 · zbývá 9');
    expect(stepLeft({ ...s, done: 12, goal: 12 })).toBe('12/12');
    expect(stepLeft({ ...s, done: 0, goal: 1 })).toBe('');
  });
  it('výměna: cvičení se vymění za jiné ze stejné oblasti, které v plánu není; další výměna nabídne další', async () => {
    const { swapStep } = await import('../src/lib/plan');
    let swapped = 0;
    for (const b of [20, 40, 60])
      for (const strength of [900, 1500, 2000]) {
        const p = dailyPlan({ ...base, budget: b, strength });
        for (const s of p.steps) {
          const n = swapStep(p, s.id, strength, 0);
          if (!n) continue;
          swapped++;
          expect(n.id).toBe(s.id);
          expect(n.href).not.toBe(s.href);
          expect(n.pillar).toBe(s.pillar);
          expect(n.done).toBe(0);
          // náhrada v plánu ještě není
          expect(p.steps.some((x) => x.href.split('?')[0] === n.href.split('?')[0] && x.id !== s.id)).toBe(false);
          expect(stepProgress(n, none)).toBe(0);
        }
        // chyby, úlohy, lekce a čtení vyměnit nejdou
        for (const s of p.steps) if (['chyby', 'ulohy', 'lekce', 'opakovani', 'cteni'].includes(s.id)) expect(swapStep(p, s.id, strength, 0)).toBeNull();
      }
    expect(swapped).toBeGreaterThan(5);
  });
  it('rozdělaný krok vyměnit nejde', async () => {
    const { swapStep } = await import('../src/lib/plan');
    const s = plan.steps.find((x) => swapStep(plan, x.id, 1300, 0));
    if (!s) return;
    const started = { ...plan, steps: plan.steps.map((x) => (x.id === s.id ? { ...x, done: 1, goal: 2 } : x)) };
    expect(swapStep(started, s.id, 1300, 0)).toBeNull();
  });
  it('upravený plán má při sloučení dvou zařízení přednost a úprava přežije uložení', () => {
    const a = { ...emptyPlanDay(DAY), length: 'auto', at: 100, plan };
    const b = { ...a, at: 200, rev: 1, swaps: { rozcvicka: 1 }, plan: { ...plan, summary: 'upravený' } };
    expect(mergePlanDay(a, b)!.plan!.summary).toBe('upravený');
    expect(mergePlanDay(b, a)!.plan!.summary).toBe('upravený');
    expect(mergePlanDay(b, a)!.rev).toBe(1);
    expect(parsePlanDay(JSON.parse(JSON.stringify(b)), DAY).swaps).toEqual({ rozcvicka: 1 });
  });
  it('čas na úlohu podle hráče: pomalý řešitel dostane méně úloh a poctivý odhad minut', async () => {
    const { puzzleMinutes } = await import('../src/lib/plan');
    const at = (gapMin: number, n: number) => Array.from({ length: n }, (_, i) => 1_000_000 + i * gapMin * 60_000);
    expect(puzzleMinutes(at(2, 30))).toBe(2);
    expect(puzzleMinutes(at(2, 10))).toBeUndefined();
    // přestávky delší než pět minut se nepočítají
    expect(puzzleMinutes(at(30, 40))).toBeUndefined();
    const fast = dailyPlan({ ...base, budget: 60 }).steps.find((s) => s.id === 'ulohy');
    const slow = dailyPlan({ ...base, budget: 60, puzzleMin: 2 }).steps.find((s) => s.id === 'ulohy');
    if (fast && slow) {
      expect(slow.goal).toBeLessThanOrEqual(fast.goal);
      expect(slow.minutes / slow.goal).toBeGreaterThan(fast.minutes / fast.goal);
    }
  });
});
