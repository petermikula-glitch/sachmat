import { describe, it, expect } from 'vitest';
import { sessionView } from '../src/lib/sessionView';
import type { PlanStep } from '../src/lib/plan';

const step = (id: string, href: string, done: number, goal: number): PlanStep => ({ id, label: id, why: '', minutes: 5, href, done, goal }) as PlanStep;

describe('řízený trénink: kde jsem a kam dál', () => {
  const steps = [step('test', '#/kurz/test', 0, 1), step('ulohy', '#/ulohy?filtr=visici', 8, 8), step('strazce', '#/trenink/strazce', 0, 10), step('partie', '#/hra?rezim=trener', 0, 1)];

  it('splněný krok nabídne nejbližší nesplněný za sebou', () => {
    const v = sessionView(steps, 'ulohy', '/ulohy?filtr=visici');
    expect(v).toMatchObject({ idx: 1, curDone: true, here: true, allDone: false });
    expect(v.next?.id).toBe('strazce');
  });

  it('na konci plánu se vrací k přeskočeným krokům', () => {
    const v = sessionView(steps.map((s) => (s.id === 'strazce' ? { ...s, done: 10 } : s)), 'partie', '/hra');
    expect(v.next?.id).toBe('test');
    // adresa se porovnává bez parametrů: #/hra je obrazovka kroku #/hra?rezim=trener
    expect(v.here).toBe(true);
    expect(v.curDone).toBe(false);
  });

  it('jinde než na obrazovce kroku „here“ neplatí; vše splněno = konec', () => {
    expect(sessionView(steps, 'ulohy', '/knizka').here).toBe(false);
    const all = sessionView(steps.map((s) => ({ ...s, done: s.goal })), 'partie', '/hra?rezim=trener');
    expect(all).toMatchObject({ allDone: true, curDone: true, here: true });
    expect(all.next).toBeUndefined();
  });

  it('bez kroků (trénink neběží) nic netvrdí', () => {
    expect(sessionView([], '', '/ulohy')).toMatchObject({ cur: undefined, curDone: false, allDone: false, here: false });
  });
});
