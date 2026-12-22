// v0.16 „Učitel“: opakování lekcí, Moje zásady, ubírání pomoci, přenos tréninku do partií, měsíční plán.
import { describe, it, expect } from 'vitest';
import {
  reviewDueDate, dueReviews, applyReview, REVIEW_GAPS,
  suggestRules, brokenRules, ruleRecord, RULES,
  helpLevelOf, helpDecision, readyForReal, HELP_LEVELS,
  transferRows, stuckKind, transferReliable,
  cycleWeek, cycleDue, cycleVerdict, cycleWeekText, addDaysTo,
  type ReviewState, type CoachGame, type Cycle,
} from '../src/lib/teacher';

describe('opakování lekcí', () => {
  it('lekce se vrací za 3, 10 a 30 dní od splnění; pak už ne', () => {
    const s: ReviewState = { status: 'passed', passedAt: '2026-12-01' };
    expect(reviewDueDate(s)).toBe('2026-12-04');
    expect(applyReview(s, 3, '2026-12-04')).toBe(true);
    expect(reviewDueDate(s)).toBe('2026-12-11');
    applyReview(s, 2, '2026-12-11');
    expect(reviewDueDate(s)).toBe('2026-12-31');
    applyReview(s, 2, '2026-12-31');
    expect(reviewDueDate(s)).toBeNull();
    expect(REVIEW_GAPS.reduce((a, b) => a + b, 0)).toBe(30);
  });
  it('neúspěšné opakování ji vrátí za tři dny, bez posunu na další krok', () => {
    const s: ReviewState = { status: 'passed', passedAt: '2026-12-01', reviews: ['2026-12-04'] };
    expect(applyReview(s, 1, '2026-12-11')).toBe(false);
    expect(reviewDueDate(s)).toBe('2026-12-14');
    applyReview(s, 3, '2026-12-14');
    expect(reviewDueDate(s)).toBe('2027-01-03');
  });
  it('nesplněná lekce se neopakuje; seznam na dnešek od nejstarší', () => {
    expect(reviewDueDate({ status: 'started' })).toBeNull();
    const due = dueReviews(
      { a: { status: 'passed', passedAt: '2026-12-10' }, b: { status: 'passed', passedAt: '2026-12-01' }, c: { status: 'passed', passedAt: '2026-12-19' }, d: { status: 'started' } },
      '2026-12-15',
    );
    expect(due.map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('moje zásady', () => {
  it('návrh podle nejčastějších přehlédnutí, spěch má přednost, nejvýš tři', () => {
    expect(suggestRules([{ kind: 'vidlicka', n: 5 }, { kind: 'visici', n: 3 }, { kind: 'sach', n: 2 }], 70)).toEqual(['pet-vterin', 'vidlicky', 'krytí']);
    expect(suggestRules([], null)).toEqual(['zpet', 'sachy', 'krytí']);
    expect(suggestRules([{ kind: 'pozicni', n: 4 }], 10)).toEqual(['plan', 'zpet', 'sachy']);
  });
  it('porušená zásada: chyba typu, na který míří; spěch podle času', () => {
    const reviews = [{ cls: 'best' }, null, { cls: 'blunder', kind: 'vidlicka' }, null, { cls: 'mistake', kind: 'pozicni' }, null, { cls: 'inaccuracy', kind: 'sach' }];
    const times = [3000, null, 12000, null, 2000, null, 1000];
    expect(brokenRules(['vidlicky', 'sachy', 'pet-vterin'], reviews, times).sort()).toEqual(['pet-vterin', 'vidlicky']);
    expect(brokenRules(['sachy'], reviews, times)).toEqual([]);
    expect(brokenRules([], reviews, times)).toEqual([]);
  });
  it('záznam zásady z historie', () => {
    const h = [{ rules: ['zpet'] }, { rules: ['zpet'], rulesBroken: ['zpet'] }, {}, { rules: ['zpet', 'sachy'], rulesBroken: ['sachy'] }];
    expect(ruleRecord(h, 'zpet')).toEqual({ games: 3, broken: 1 });
    expect(ruleRecord(h, 'sachy')).toEqual({ games: 1, broken: 1 });
  });
  it('každá zásada má text a krátký název', () => {
    for (const r of RULES) {
      expect(r.text.length).toBeGreaterThan(15);
      expect(r.short.length).toBeGreaterThan(5);
    }
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });
});

describe('míra pomoci', () => {
  const g = (date: string, blunders: number, guarded = 0, mode = 'coach'): CoachGame => ({ date, blunders, guarded, mode, source: 'hra' });
  it('úroveň podle nastavení', () => {
    for (const l of HELP_LEVELS) expect(helpLevelOf(l.settings)).toBe(l.level);
    expect(helpLevelOf({ guard: 'blunder', evalBar: true, threatPrompt: true })).toBe(1);
  });
  it('po pěti partiích téměř bez hrubých chyb se pomoc ubere', () => {
    const games = ['01', '02', '03', '04', '05'].map((d) => g(`2026-12-${d}`, 0));
    expect(helpDecision(games, null, 1)).toBe('down');
    expect(helpDecision([...games.slice(0, 4), g('2026-12-06', 1, 1)], null, 1)).toBeNull();
    // počítají se jen partie od poslední změny a jen s trenérem
    expect(helpDecision(games, Date.parse('2026-12-03T23:59:59'), 1)).toBeNull();
    expect(helpDecision(games.map((x) => ({ ...x, mode: 'real' })), null, 1)).toBeNull();
  });
  it('stejné partie se po změně úrovně znovu nepočítají (ani tentýž den)', () => {
    const t0 = Date.parse('2026-12-20T10:00:00');
    const games = [1, 2, 3, 4, 5].map((n) => ({ ...g('2026-12-20', 0), at: t0 + n * 60_000 }));
    expect(helpDecision(games, t0, 1)).toBe('down');
    // úroveň se změnila po páté partii – stejný den, ale nic nového
    expect(helpDecision(games, t0 + 6 * 60_000, 2)).toBeNull();
  });
  it('při častých hrubých chybách na nové úrovni navrhne pomoc vrátit', () => {
    const games = ['01', '02', '03', '04', '05'].map((d) => g(`2026-12-${d}`, 1, 1));
    expect(helpDecision(games, null, 2)).toBe('up');
    expect(helpDecision(games, null, 0)).toBeNull();
  });
  it('na nejnižší pomoci s dobrou řadou → připravený na naostro', () => {
    const games = ['01', '02', '03', '04', '05'].map((d) => g(`2026-12-${d}`, 0));
    expect(readyForReal(games, null, 3)).toBe(true);
    expect(readyForReal(games, null, 2)).toBe(false);
  });
});

describe('projevuje se trénink v partiích?', () => {
  const today = '2026-12-20';
  const day = (n: number) => addDaysTo(today, -n);
  /** `n` partií rozložených v období, které končí `from` dní zpět */
  const spread = (from: number, n: number) => Array.from({ length: n }, (_, i) => day(from + i));
  it('srovná přehlédnutí na partii za posledních 30 dní s předchozími a připíše trénink', () => {
    const kindDays = { [day(40)]: { vidlicka: 8 }, [day(45)]: { vidlicka: 4, sach: 1 }, [day(5)]: { vidlicka: 2 }, [day(2)]: { sach: 2 } };
    const games = [...spread(32, 8), ...spread(1, 8)];
    const themeDays = { [day(8)]: { fork: 30 }, [day(3)]: { fork: 20, pin: 5 }, [day(40)]: { fork: 99 } };
    const rows = transferRows(kindDays, games, themeDays, today);
    const v = rows.find((r) => r.kind === 'vidlicka')!;
    // 12 vidliček v 8 partiích → 2 v 8: pokles větší než běžné kolísání
    expect(v).toMatchObject({ before: 1.5, now: 0.25, gamesBefore: 8, gamesNow: 8, trained: 50, trend: -1 });
    // 1 → 2 šachy v 8 partiích: z toho se nic poznat nedá
    expect(rows.find((r) => r.kind === 'sach')!.trend).toBe(0);
    expect(transferReliable(v)).toBe(true);
    expect(stuckKind(rows)).toBeNull();
    // se čtyřmi partiemi v období se nesrovnává vůbec
    const few = transferRows(kindDays, [day(50), day(44), day(40), day(35), day(10), day(5), day(3), day(1)], themeDays, today);
    expect(few.find((r) => r.kind === 'vidlicka')).toMatchObject({ gamesBefore: 4, gamesNow: 4, trend: 0 });
    expect(transferReliable(few[0])).toBe(false);
  });
  it('slabina, na kterou trénink nezabírá', () => {
    const kindDays = { [day(40)]: { vidlicka: 4 }, [day(5)]: { vidlicka: 4 } };
    const games = [...spread(32, 8), ...spread(1, 8)];
    const rows = transferRows(kindDays, games, { [day(3)]: { fork: 45 } }, today);
    expect(stuckKind(rows)?.kind).toBe('vidlicka');
    expect(stuckKind(transferRows(kindDays, games, { [day(3)]: { fork: 10 } }, today))).toBeNull();
  });
});

describe('měsíční cyklus', () => {
  const c: Cycle = { start: '2026-12-01', focus: 'vidlicka', label: 'Vidličky a dvojí údery', why: 'x', base: { testPct: 33, perGame: 1.2 } };
  it('týdny a konec', () => {
    expect(cycleWeek(c, '2026-12-01')).toBe(1);
    expect(cycleWeek(c, '2026-12-08')).toBe(2);
    expect(cycleWeek(c, '2026-12-28')).toBe(4);
    expect(cycleWeek(c, '2026-12-29')).toBe(5);
    expect(cycleDue(c, '2026-12-28')).toBe(false);
    expect(cycleDue(c, '2026-12-29')).toBe(true);
    expect(cycleDue({ ...c, closed: '2026-12-29' }, '2027-01-10')).toBe(false);
    for (const w of [1, 2, 3, 4, 5]) expect(cycleWeekText(c, w).length).toBeGreaterThan(20);
  });
  it('shrnutí po kontrolním testu', () => {
    expect(cycleVerdict({ ...c, result: { testPct: 67, perGame: 0.5 } })).toContain('33 % → 67 %');
    expect(cycleVerdict({ ...c, result: { testPct: 67, perGame: 0.5 } })).toContain('Zlepšení je vidět');
    expect(cycleVerdict({ ...c, result: { testPct: 33, perGame: 1.4 } })).toContain('Zatím bez zlepšení');
    expect(cycleVerdict({ ...c, base: undefined })).toContain('je za tebou');
  });
});

// ---------- napojení do plánu a synchronizace ----------
import { buildPlan, KIND_FILTER, type PlanInput } from '../src/lib/plan';
import { mergeValue } from '../src/lib/sync';
import { suggestCycle, areaPct, blundersPerGame } from '../src/lib/teacher';
import { FILTERS } from '../src/content/themes';

const planBase: PlanInput = {
  dueMistakes: 0,
  themeStats: {},
  kinds: [],
  today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
  puzzleRating: 1200,
};

describe('denní plán v0.16', () => {
  it('opakování lekce je krok před lekcí a vede rovnou do opakování', () => {
    const steps = buildPlan({ ...planBase, lessonReview: { id: 'L1', title: 'Visící figury', done: false }, lesson: { id: 'L2', title: 'Vidličky', doneToday: false } });
    const i = steps.findIndex((s) => s.id === 'opakovani');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(steps[i].href).toBe('#/kurz/L1/opakovani');
    expect(steps[i].done).toBe(0);
    expect(i).toBeLessThan(steps.findIndex((s) => s.id === 'lekce'));
    expect(buildPlan({ ...planBase, lessonReview: { id: 'L1', title: 'x', done: true } }).find((s) => s.id === 'opakovani')!.done).toBe(1);
  });
  it('měsíční plán určuje úlohy v týdnech 1–4, potom už ne', () => {
    const k = buildPlan({ ...planBase, kinds: [{ kind: 'vidlicka', n: 5 }], cycle: { focus: 'koncovka', label: 'Koncovky', week: 2 } });
    const u = k.find((s) => s.id === 'ulohy')!;
    expect(u.href).toBe('#/ulohy?filtr=koncovka');
    expect(u.why).toContain('týden 2 ze 4');
    const after = buildPlan({ ...planBase, kinds: [{ kind: 'vidlicka', n: 5 }], cycle: { focus: 'koncovka', label: 'Koncovky', week: 5 } });
    expect(after.find((s) => s.id === 'ulohy')!.href).toBe('#/ulohy?filtr=vidlicka');
  });
  it('když úlohy nezabírají, návyk se přesune do hry', () => {
    const steps = buildPlan({ ...planBase, stuck: { kind: 'vidlicka', trained: 60 }, dayIndex: 0 });
    const s = steps.find((x) => x.id === 'strazce')!;
    expect(s.href).toBe('#/trenink/jetu');
    expect(s.why).toContain('60');
    expect(s.why).toContain('vidličky');
  });
});

describe('návrh měsíčního plánu', () => {
  const diag = { areas: { pozornost: { ok: 3, n: 3 }, dvojity: { ok: 1, n: 3 }, koncovka: { ok: 0, n: 3 } } };
  it('nejslabší oblast testu → filtr úloh', () => {
    const p = suggestCycle(diag, ['koncovka', 'dvojity'], undefined, KIND_FILTER, FILTERS, (a) => a);
    expect(p?.focus).toBe('koncovka');
    expect(p?.area).toBe('koncovka');
    expect(p?.why).toContain('0 %');
    expect(areaPct(diag, 'dvojity')).toBe(33);
  });
  it('bez testu podle nejčastější chyby z partií', () => {
    const p = suggestCycle(undefined, [], { kind: 'vidlicka', n: 7 }, KIND_FILTER, FILTERS, (a) => a);
    expect(p?.focus).toBe('vidlicka');
    expect(p?.area).toBeUndefined();
    expect(suggestCycle(undefined, [], undefined, KIND_FILTER, FILTERS, (a) => a)).toBeNull();
  });
  it('hrubé chyby na partii až od tří partií', () => {
    expect(blundersPerGame([{ blunders: 1 }, { blunders: 2 }])).toBeNull();
    expect(blundersPerGame([{ blunders: 1 }, { blunders: 2 }, { blunders: 0 }])).toBe(1);
  });
});

describe('synchronizace v0.16', () => {
  const m = (key: string, a: unknown, b: unknown, base?: unknown) =>
    JSON.parse(mergeValue(key, JSON.stringify(a), JSON.stringify(b), base === undefined ? undefined : JSON.stringify(base)));
  it('zásady: platí později upravený výběr', () => {
    const a = { active: ['zpet'], custom: '', at: '2026-12-01T10:00:00Z' };
    const b = { active: ['sachy', 'krytí'], custom: 'x', at: '2026-12-02T10:00:00Z' };
    expect(m('sachmat.rules', a, b).active).toEqual(['sachy', 'krytí']);
    expect(m('sachmat.rules', b, a).active).toEqual(['sachy', 'krytí']);
  });
  it('míra pomoci: platí novější změna', () => {
    const a = { auto: true, since: '2026-12-01', notice: null, at: '2026-12-01T10:00:00Z' };
    const b = { auto: false, since: '2026-12-01', notice: null, at: '2026-12-03T10:00:00Z' };
    expect(m('sachmat.help', a, b).auto).toBe(false);
    expect(m('sachmat.help', b, a).auto).toBe(false);
  });
  it('měsíční plán: uzavřený cyklus na druhém zařízení dál neběží, zrušení se přenese', () => {
    const c = { start: '2026-11-01', focus: 'vidlicka', label: 'Vidličky', why: '' };
    const running = { current: c, past: [], at: '2026-11-01T10:00:00Z' };
    const closed = { current: null, past: [{ ...c, closed: '2026-11-30' }], at: '2026-11-30T10:00:00Z' };
    const out = m('sachmat.cycle', running, closed);
    expect(out.current).toBeNull();
    expect(out.past).toHaveLength(1);
    const cancelled = { current: null, past: [{ ...c, closed: '2026-11-05', cancelled: true }], at: '2026-11-05T10:00:00Z' };
    expect(m('sachmat.cycle', running, cancelled).current).toBeNull();
    expect(m('sachmat.cycle', cancelled, running).current).toBeNull();
    // zrušení starého plánu na jednom zařízení nezruší nový plán začatý na druhém
    const y = { start: '2026-12-01', focus: 'mat2', label: 'Mat', why: '' };
    const other = { current: y, past: [{ ...c, closed: '2026-11-30' }], at: '2026-12-01T10:00:00Z' };
    const lateCancel = { current: null, past: [{ ...c, closed: '2026-12-02', cancelled: true }], at: '2026-12-02T10:00:00Z' };
    expect(m('sachmat.cycle', other, lateCancel).current).toMatchObject({ start: '2026-12-01' });
    expect(m('sachmat.cycle', lateCancel, other).current).toMatchObject({ start: '2026-12-01' });
  });
  it('úspěšné i neúspěšné opakování v jeden den: platí úspěch', () => {
    const s: ReviewState = { status: 'passed', passedAt: '2026-11-01', reviews: ['2026-11-04'], reviewFail: '2026-11-04' };
    expect(reviewDueDate(s)).toBe(addDaysTo('2026-11-04', REVIEW_GAPS[1]));
  });
  it('opakování lekcí se sjednotí', () => {
    const a = { lessons: { L1: { status: 'passed', practice: 3, tries: 1, passedAt: '2026-11-01', reviews: ['2026-11-04'] } } };
    const b = { lessons: { L1: { status: 'passed', practice: 3, tries: 1, passedAt: '2026-11-01', reviews: ['2026-11-11'], reviewFail: '2026-11-10' } } };
    const out = m('sachmat.course', a, b);
    expect(out.lessons.L1.reviews.sort()).toEqual(['2026-11-04', '2026-11-11']);
    expect(out.lessons.L1.reviewFail).toBe('2026-11-10');
  });
  it('úlohy podle témat a dnů se sčítají', () => {
    const base = { '2026-12-01': { fork: 2 } };
    const out = m('sachmat.themeDays', { '2026-12-01': { fork: 5 } }, { '2026-12-01': { fork: 4, pin: 1 } }, base);
    expect(out['2026-12-01'].fork).toBe(7);
    expect(out['2026-12-01'].pin).toBe(1);
  });
});
