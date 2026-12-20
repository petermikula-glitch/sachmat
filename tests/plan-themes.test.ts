// Strategické úlohy: témata a výběr úloh (src/lib/planPick.ts, pole `theme` v src/content/plans.ts).
import { describe, it, expect } from 'vitest';
import { PLAN_PUZZLES, PLAN_THEMES } from '../src/content/plans';
import { parseChoice, pickPlan, planProgress, planQueue } from '../src/lib/planPick';

const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe('témata strategických úloh', () => {
  it('každá úloha má platné téma a žádné téma není prázdné', () => {
    const themes = new Set(PLAN_THEMES.map((t) => t.id));
    expect(themes.size).toBe(PLAN_THEMES.length);
    for (const p of PLAN_PUZZLES) expect(themes.has(p.theme!), `${p.id}: ${p.theme}`).toBe(true);
    for (const t of PLAN_THEMES) {
      expect(PLAN_PUZZLES.filter((p) => p.theme === t.id).length, t.id).toBeGreaterThanOrEqual(3);
      expect(t.label.length).toBeGreaterThan(3);
      expect(t.hint.length).toBeGreaterThan(3);
      expect(t.id).toMatch(/^[a-z]+$/);
    }
    expect(themes.has('mix' as never)).toBe(false);
  });

  it('volba z adresy: neznámé téma je Mix', () => {
    expect(parseChoice('pesci')).toBe('pesci');
    expect(parseChoice(undefined)).toBe('mix');
    expect(parseChoice('mix')).toBe('mix');
    expect(parseChoice('nesmysl')).toBe('mix');
  });
});

describe('pořadí úloh', () => {
  it('téma: jen jeho úlohy, od lehčích, jinak v pořadí ze seznamu', () => {
    for (const t of PLAN_THEMES) {
      const q = planQueue(PLAN_PUZZLES, t.id, '2026-12-20');
      const mine = PLAN_PUZZLES.filter((p) => p.theme === t.id);
      expect(q).toHaveLength(mine.length);
      expect(q.every((p) => p.theme === t.id)).toBe(true);
      for (let i = 1; i < q.length; i++) expect(q[i].level).toBeGreaterThanOrEqual(q[i - 1].level);
      for (const level of [1, 2, 3]) expect(ids(q.filter((p) => p.level === level))).toEqual(ids(mine.filter((p) => p.level === level)));
    }
  });

  it('Mix: všechny úlohy, od lehčích, promíchaná témata; stejný den = stejné pořadí', () => {
    const a = planQueue(PLAN_PUZZLES, 'mix', '2026-12-20');
    expect(a).toHaveLength(PLAN_PUZZLES.length);
    expect(new Set(ids(a)).size).toBe(PLAN_PUZZLES.length);
    for (let i = 1; i < a.length; i++) expect(a[i].level).toBeGreaterThanOrEqual(a[i - 1].level);
    expect(ids(planQueue(PLAN_PUZZLES, 'mix', '2026-12-20'))).toEqual(ids(a));
    // jiný den jiné pořadí; a není to původní pořadí seznamu
    expect(ids(planQueue(PLAN_PUZZLES, 'mix', '2026-12-21'))).not.toEqual(ids(a));
    const byLevel = [...PLAN_PUZZLES].sort((x, y) => x.level - y.level);
    expect(ids(a)).not.toEqual(ids(byLevel));
    // seznam úloh se nemění
    expect(PLAN_PUZZLES[0].id).toBe('francouzska-zakladna-retezce');
  });

  it('Mix nabídne nové úlohy dřív než po všech starých', () => {
    // posledních 20 úloh seznamu přibylo později – v Mixu se k nim hráč dostane hned mezi prvními
    const newer = new Set(ids(PLAN_PUZZLES.slice(28)));
    for (const day of ['2026-12-20', '2026-12-21', '2027-01-05', '2027-03-17']) {
      const q = planQueue(PLAN_PUZZLES, 'mix', day);
      const firstNew = q.findIndex((p) => newer.has(p.id));
      expect(firstNew, day).toBeLessThan(6);
    }
  });
});

describe('která úloha je na řadě', () => {
  const q = planQueue(PLAN_PUZZLES, 'pesci', '2026-12-20');

  it('nejdřív neřešené, potom chybně řešené, nakonec opakování dokola', () => {
    expect(q.length).toBe(5);
    expect(pickPlan(q, {})).toBe(0);
    expect(pickPlan(q, { [q[0].id]: true, [q[1].id]: false })).toBe(2);
    // po úloze 2 další neřešená; když žádná za ní není, začne se od začátku
    expect(pickPlan(q, { [q[0].id]: true, [q[1].id]: false }, 2)).toBe(3);
    expect(pickPlan(q, { [q[3].id]: true, [q[4].id]: true }, 2)).toBe(0);
    // všechno zkoušené: na řadě jsou chybně řešené
    const tried = Object.fromEntries(q.map((p, i) => [p.id, i !== 3]));
    expect(pickPlan(q, tried)).toBe(3);
    expect(pickPlan(q, tried, 3)).toBe(3);
    // všechno vyřešené: prostě další v pořadí
    const all = Object.fromEntries(q.map((p) => [p.id, true]));
    expect(pickPlan(q, all)).toBe(0);
    expect(pickPlan(q, all, 1)).toBe(2);
    expect(pickPlan(q, all, 4)).toBe(0);
    expect(pickPlan([], {})).toBe(-1);
  });

  it('výsledky uložené dřív (sachmat.plans: id → true/false) platí dál, cizí klíče nevadí', () => {
    const done = { 'francouzska-zakladna-retezce': true, 'kral-do-stredu': false, 'uloha-ktera-uz-neni': true };
    const pr = planProgress(PLAN_PUZZLES, done);
    expect(pr.mix).toEqual({ solved: 1, tried: 2, total: 48 });
    expect(pr.prulomy).toMatchObject({ solved: 1, tried: 1 });
    expect(pr.koncovka).toMatchObject({ solved: 0, tried: 1 });
    expect(PLAN_THEMES.reduce((n, t) => n + pr[t.id].total, 0)).toBe(48);
    // Mix přeskočí vyřešenou i zkoušenou úlohu
    const mix = planQueue(PLAN_PUZZLES, 'mix', '2026-12-20');
    const first = mix[pickPlan(mix, done)];
    expect(first.id in done).toBe(false);
  });
});
