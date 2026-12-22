// v0.10 „Šachový učitel“: sokratovská nápověda, Co hrozí? / Proč tento tah?, sebereflexe,
// hodnocení pozice, logika kurzu a Woodpecker, profil pro AI trenéra.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { socraticSteps, checkAnswer, mateThreats } from '../src/lib/socratic';
import { threatQuiz, threatAnswerOk, moveFacts, turningPoint, compareReflection } from '../src/lib/why';
import { analyseFactors, verdictOf, scoreEval, keyFactors } from '../src/lib/evaluate';
import { guessPoints, seeded, pickWoodpeckerSet, nextTarget, formatMs } from '../src/lib/drillutil';
import { isUnlocked, isSkipped, currentLesson, selectPuzzles, diagnose, weakestAreas, startIndex, type CourseState } from '../src/lib/courseutil';
import { buildProfile } from '../src/lib/profile';
import { pickFresh } from '../src/content/positions';
import type { MoveReview } from '../src/lib/coach';
import type { Puzzle } from '../src/content/puzzles';

describe('sokratovská nápověda', () => {
  it('visící dáma: nejdřív nekryté figury, pak figura a pole', () => {
    // bílý jezdec může vzít nekrytou dámu na d5
    const fen = '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1';
    const steps = socraticSteps(fen, 'c3d5');
    expect(steps[0].kind).toBe('loose');
    expect(steps[0].answer).toContain('d5');
    expect(steps.at(-2)!.answer).toEqual(['c3']);
    expect(steps.at(-1)!.answer).toEqual(['d5']);
    expect(checkAnswer(fen, steps[0], ['d5']).ok).toBe(true);
    expect(checkAnswer(fen, steps[0], ['e8']).ok).toBe(false);
  });
  it('šach jako nejlepší tah: otázka na šachy', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
    const steps = socraticSteps(fen, 'a1a8');
    expect(steps[0].kind).toBe('checks');
    expect(steps[0].answer).toContain('a1');
  });
  it('mateThreats najde mat soupeře na základní řadě', () => {
    // bílý na tahu, černý by dal mat Ve1
    const fen = '4r1k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1';
    expect(mateThreats(fen)).toContain('e1');
  });
});

describe('Co hrozí? a Proč tento tah?', () => {
  it('hrozba matu označí pole i krále', () => {
    const fen = '4r1k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1';
    const q = threatQuiz(fen, 'e8e1')!;
    expect(q.answer).toContain('e1');
    expect(q.answer).toContain('g1');
    expect(q.text).toMatch(/mat/);
    expect(threatAnswerOk(q, ['g1'])).toBe(true);
    expect(threatAnswerOk(q, ['a2'])).toBe(false);
  });
  it('moveFacts pozná braní a záchranu figury', () => {
    const cap = moveFacts('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1', 'c3d5')!;
    expect(cap.reasons.has('capture')).toBe(true);
    // bílý jezdec na d4 je napadený pěšcem e5 a uhýbá
    const save = moveFacts('4k3/8/8/4p3/3N4/8/8/4K3 w - - 0 1', 'd4f3')!;
    expect(save.reasons.has('defend')).toBe(true);
  });
  it('sebereflexe: trefa zlomu, blízko a vedle', () => {
    const r = (drop: number): MoveReview => ({ drop, cls: drop >= 20 ? 'blunder' : 'good', lines: ['vysvětlení'] }) as MoveReview;
    const reviews = [r(0), null, r(2), null, r(30), null, r(1), null, r(0), null];
    const sans = ['e4', 'e5', 'Jf3', 'Jc6', 'Sc4', 'Jd4', 'O-O', 'Jf5', 'd3', 'd6'];
    expect(turningPoint(reviews)!.index).toBe(4);
    expect(compareReflection(reviews, sans, 4, null).verdict).toBe('exact');
    expect(compareReflection(reviews, sans, 6, null).verdict).toBe('near');
    expect(compareReflection(reviews, sans, 0, null).verdict).toBe('near');
    expect(compareReflection(reviews.map((x) => (x ? { ...x, drop: 0 } : x)), sans, null, null).verdict).toBe('none');
  });
});

describe('hodnocení pozice', () => {
  it('materiál a verdikt', () => {
    const f = analyseFactors('4k3/pppp4/8/8/8/8/PPPP4/3QK3 w - - 0 1');
    expect(f.find((x) => x.id === 'material')!.diff).toBeGreaterThan(5);
    expect(verdictOf(900)).toBe(2);
    expect(verdictOf(120)).toBe(1);
    expect(verdictOf(0)).toBe(0);
    expect(verdictOf(-300)).toBe(-2);
  });
  it('volný pěšec a klíčové faktory', () => {
    const fen = '4k3/8/8/8/8/8/P7/4K3 w - - 0 1';
    const f = analyseFactors(fen);
    expect(f.find((x) => x.id === 'passed')!.diff).toBeGreaterThan(0);
    expect(keyFactors(f, 300).length).toBeGreaterThan(0);
  });
  it('bodování odhadu', () => {
    const fen = '4k3/pppp4/8/8/8/8/PPPP4/3QK3 w - - 0 1';
    const good = scoreEval(fen, 900, 2, ['material']);
    expect(good.verdictPoints).toBe(2);
    expect(good.factorHit).toBe(true);
    expect(good.ok).toBe(true);
    const bad = scoreEval(fen, 900, -1, ['king']);
    expect(bad.verdictPoints).toBe(0);
    expect(bad.ok).toBe(false);
  });
});

describe('Hádej tah a Woodpecker', () => {
  it('body za odhad', () => {
    expect(guessPoints(true, null)).toBe(3);
    expect(guessPoints(false, 1)).toBe(2);
    expect(guessPoints(false, 8)).toBe(1);
    expect(guessPoints(false, 30)).toBe(0);
    expect(guessPoints(false, null)).toBe(0);
  });
  it('deterministická sada v okně ratingu', () => {
    const all = Array.from({ length: 500 }, (_, i) => ({ id: `p${i}`, rating: 600 + i * 4 }));
    const a = pickWoodpeckerSet(all, 1200, 50, 42);
    const b = pickWoodpeckerSet(all, 1200, 50, 42);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(50);
    for (const id of a) {
      const r = all.find((p) => p.id === id)!.rating;
      expect(r).toBeGreaterThanOrEqual(950);
      expect(r).toBeLessThanOrEqual(1300);
    }
    expect(pickWoodpeckerSet(all, 1200, 50, 43)).not.toEqual(a);
  });
  it('cíl dalšího cyklu je polovina času', () => {
    expect(nextTarget([])).toBeNull();
    expect(nextTarget([{ ms: 3_600_000, finished: '2026-12-01' }])).toBe(1_800_000);
    expect(nextTarget([{ ms: 90_000, finished: '2026-12-01' }])).toBe(60_000);
    expect(formatMs(3_725_000)).toBe('1 h 2 min');
    expect(formatMs(65_000)).toBe('1 min 05 s');
  });
  it('seeded je opakovatelný', () => {
    const r1 = seeded(5);
    const r2 = seeded(5);
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });
  it('pickFresh dává přednost neviděným pozicím', () => {
    const list = ['a', 'b', 'c', 'd'];
    const out = pickFresh(list, new Set([0, 1]), 2, seeded(1));
    expect(out.map((x) => x.index).sort()).toEqual([2, 3]);
  });
});

describe('kurz', () => {
  const L = [
    { id: 'a', level: 1 as const },
    { id: 'b', level: 1 as const },
    { id: 'c', level: 2 as const },
    { id: 'd', level: 2 as const },
    { id: 'e', level: 3 as const },
  ];
  it('odemykání po splnění testu', () => {
    const s: CourseState = { lessons: {} };
    expect(isUnlocked(L, 'a', s)).toBe(true);
    expect(isUnlocked(L, 'b', s)).toBe(false);
    expect(currentLesson(L, s)!.id).toBe('a');
    s.lessons.a = { status: 'passed', practice: 3, tries: 1 };
    expect(isUnlocked(L, 'b', s)).toBe(true);
    expect(isUnlocked(L, 'c', s)).toBe(false);
    expect(currentLesson(L, s)!.id).toBe('b');
  });
  it('zařazení diagnostikou přeskočí nižší úroveň', () => {
    const s: CourseState = { lessons: {}, diagnosis: { date: '2026-12-18', rating: 1400, level: 2, areas: {}, eval: { ok: 0, n: 0 } } };
    expect(startIndex(L, s)).toBe(2);
    expect(isUnlocked(L, 'a', s)).toBe(true);
    expect(isSkipped(L, 'a', s)).toBe(true);
    expect(isUnlocked(L, 'c', s)).toBe(true);
    expect(isUnlocked(L, 'd', s)).toBe(false);
    expect(currentLesson(L, s)!.id).toBe('c');
  });
  it('diagnostika odhadne sílu a úroveň', () => {
    const res = (ok: boolean[]) =>
      ok.map((o, i) => ({ area: (['pozornost', 'mat', 'koncovka'] as const)[i % 3], rating: [900, 1300, 1700][Math.floor(i / 3) % 3], ok: o }));
    const weak = diagnose(res([true, true, false, false, false, false, false, false, false]), 1, 6, '2026-12-18');
    expect(weak.level).toBe(1);
    expect(weakestAreas(weak).length).toBeGreaterThan(0);
    const strong = diagnose(res(Array(9).fill(true)), 6, 6, '2026-12-18');
    expect(strong.level).toBe(3);
    expect(strong.rating).toBeGreaterThan(weak.rating);
    const mid = diagnose(res([true, true, true, true, true, false, false, false, false]), 3, 6, '2026-12-18');
    expect(mid.rating).toBeGreaterThan(weak.rating);
    expect(mid.rating).toBeLessThan(strong.rating);
  });
  it('výběr úloh podle témat je deterministický a rozšíří pásmo', () => {
    const mk = (i: number, tags: string[]): Puzzle => ({ id: `x${i}`, fen: '', moves: [], rating: 800 + i * 10, tags, source: 'lichess' }) as Puzzle;
    const all = Array.from({ length: 120 }, (_, i) => mk(i, i % 2 ? ['fork'] : ['pin']));
    const a = selectPuzzles(all, ['fork'], [1000, 1100], 6, 9);
    expect(a).toHaveLength(6);
    expect(a.every((p) => p.tags.includes('fork'))).toBe(true);
    expect(selectPuzzles(all, ['fork'], [1000, 1100], 6, 9).map((p) => p.id)).toEqual(a.map((p) => p.id));
    // úzké pásmo bez dost úloh se rozšíří
    expect(selectPuzzles(all, ['fork'], [1500, 1510], 5, 1)).toHaveLength(5);
  });
});

describe('profil pro AI trenéra', () => {
  it('shrne slabiny, deník a kurz', () => {
    const text = buildProfile({
      puzzleRating: 1320,
      history: [{ date: '2026-12-10', source: 'hra', accuracy: 71, blunders: 2, mistakes: 1, inaccuracies: 3, moves: 30 }],
      kinds: [{ kind: 'visici', n: 5 }],
      themeStats: { fork: { ok: 2, fail: 6 } },
      evalMissed: { king: 4, material: 1 },
      evalTotal: 10,
      thinking: { threatAsked: 5, threatOk: 2, whyAsked: 0, whyOk: 0, reflections: 0, reflectHit: 0, socratic: 0, socraticOk: 0 },
      journal: [{ id: '1', date: '2026-12-11', text: 'Kontroluju šachy soupeře.', source: 'den' }],
      openings: { 'Italská hra: Giuoco Piano': [{ date: '2026-12-09', kind: 'visici', san: 'Sxf7+', moveNo: 6 }] },
      course: { rating: 1250, lesson: 'Vidlička', passed: 3, total: 24 },
    });
    expect(text).toMatch(/1320/);
    expect(text).toMatch(/Vidlička/);
    expect(text).toMatch(/Italská hra – 6\. Sxf7\+/);
    expect(text).toMatch(/Kontroluju šachy soupeře/);
    expect(text).toMatch(/bezpečnost krále/);
    expect(text).toMatch(/hrozbu soupeře najde v 40 %/);
    expect(text.length).toBeLessThanOrEqual(1500);
  });
});

describe('data pozic (Lichess eval DB)', () => {
  const data = JSON.parse(readFileSync('public/data/positions.json', 'utf8'));
  it('má dost pozic všech druhů', () => {
    expect(data.eval.length).toBeGreaterThanOrEqual(300);
    expect(data.win.length).toBeGreaterThanOrEqual(80);
    expect(data.hold.length).toBeGreaterThanOrEqual(80);
  });
  it('všechny FEN jsou legální a nejlepší tah je platný', () => {
    for (const kind of ['eval', 'win', 'hold']) {
      for (const p of data[kind]) {
        const c = new Chess(p.fen);
        const mv = c.move({ from: p.best.slice(0, 2), to: p.best.slice(2, 4), promotion: p.best[4] });
        expect(mv, `${kind} ${p.fen} ${p.best}`).toBeTruthy();
      }
    }
  });
  it('win je výhra a hold horší pozice pro stranu na tahu', () => {
    expect(data.win.every((p: { cp: number }) => p.cp >= 250)).toBe(true);
    expect(data.hold.every((p: { cp: number }) => p.cp < 0 && p.cp > -250)).toBe(true);
  });
});

describe('v0.11: hodnocení tahů a názvy zahájení', () => {
  it('hranice nepřesnost / chyba / hrubá chyba jako Lichess (5 / 10 / 15 %)', async () => {
    const { classify } = await import('../src/lib/coach');
    expect(classify(0.5, false)).toBe('best');
    expect(classify(3, false)).toBe('ok');
    expect(classify(6, false)).toBe('inaccuracy');
    expect(classify(12, false)).toBe('mistake');
    expect(classify(17, false)).toBe('blunder');
  });
  it('varianty zahájení česky', async () => {
    const { czechOpeningName } = await import('../src/lib/openings');
    expect(czechOpeningName('Italská hra: Two Knights Defense')).toBe('Italská hra: obrana dvou jezdců');
    expect(czechOpeningName('Sicilská obrana: Najdorf Variation')).toBe('Sicilská obrana: varianta Najdorf');
    expect(czechOpeningName('Španělská hra: Closed, Classical Defense')).toBe('Španělská hra: zavřená varianta, klasická obrana');
    expect(czechOpeningName('Italská hra')).toBe('Italská hra');
  });
});

describe('v0.11: klíčové momenty a týdenní slepé místo', () => {
  const r = (ply: number, cls: MoveReview['cls'], drop: number) =>
    ({ ply, cls, drop, bestUci: 'e2e4', uci: 'd2d4' }) as unknown as MoveReview;
  it('vybere nejvýš 3 nejhorší chyby v pořadí partie', async () => {
    const { keyMoments } = await import('../src/lib/coach');
    const list = [r(1, 'best', 0), r(3, 'inaccuracy', 7), r(5, 'blunder', 40), null, r(9, 'mistake', 12), r(11, 'blunder', 30)];
    expect(keyMoments(list).map((x) => x.ply)).toEqual([5, 9, 11]);
    expect(keyMoments([r(1, 'good', 2)])).toEqual([]);
  });
  it('každý typ přehlédnutí má větu a téma úloh', async () => {
    const { KIND_WEEK, KIND_INFO } = await import('../src/lib/coach');
    const { FILTERS } = await import('../src/content/themes');
    for (const k of Object.keys(KIND_INFO) as (keyof typeof KIND_WEEK)[]) {
      expect(KIND_WEEK[k].phrase.length).toBeGreaterThan(3);
      const f = KIND_WEEK[k].filter;
      if (f) expect(FILTERS.some((x) => x.id === f)).toBe(true);
    }
  });
});

import { advancedDefault as advDef, ADVANCED_HELP as ADV } from '../src/lib/teacher';
describe('výchozí míra pomoci pro pokročilé', () => {
  it('od síly 1500 menší pomoc; slabšímu, neznámé síle a tomu, kdo už má pomoci míň, se nic nemění', () => {
    expect(advDef(1500, 1)).toBe(ADV);
    expect(advDef(1800, 0)).toBe(ADV);
    expect(advDef(1490, 1)).toBeNull();
    expect(advDef(null, 1)).toBeNull();
    expect(advDef(1800, 2)).toBeNull();
    expect(advDef(1800, 3)).toBeNull();
  });
});

import { applyTest, awaitingConfirm, currentLesson as curL, isUnlocked as unlocked, type LessonState } from '../src/lib/courseutil';
describe('lekce je splněná až druhým úspěšným testem v jiný den', () => {
  const L3 = [
    { id: 'a', level: 1 as const },
    { id: 'b', level: 1 as const },
    { id: 'c', level: 1 as const },
  ];
  const fresh = (): LessonState => ({ status: 'started', practice: 0, tries: 0 });
  it('první úspěch lekci nesplní, druhý ve stejný den taky ne, druhý jindy ano', () => {
    const st = fresh();
    expect(applyTest(st, 3, 5, '2026-12-01')).toBe('fail');
    expect(applyTest(st, 5, 5, '2026-12-01')).toBe('first');
    expect(st).toMatchObject({ status: 'started', firstOk: '2026-12-01', tries: 2, best: 5 });
    expect(applyTest(st, 6, 5, '2026-12-01')).toBe('first');
    // nepovedený pokus jindy první úspěch nemaže
    expect(applyTest(st, 2, 5, '2026-12-02')).toBe('fail');
    expect(st.firstOk).toBe('2026-12-01');
    expect(applyTest(st, 5, 5, '2026-12-03')).toBe('passed');
    expect(st).toMatchObject({ status: 'passed', passedAt: '2026-12-03', best: 6 });
    // už splněná lekce zůstává splněná (i z doby před tímto pravidlem)
    expect(applyTest({ status: 'passed', practice: 0, tries: 1, passedAt: '2026-11-01' }, 6, 5, '2026-12-03')).toBe('passed');
  });
  it('další lekce se otevře už po prvním úspěchu; na řadě je první lekce bez úspěšného testu', () => {
    const s = { lessons: { a: { ...fresh(), firstOk: '2026-12-01' } } } as unknown as CourseState;
    expect(unlocked(L3, 'b', s)).toBe(true);
    expect(unlocked(L3, 'c', s)).toBe(false);
    expect(curL(L3, s)?.id).toBe('b');
    // potvrdit jde až jiný den
    expect(awaitingConfirm(L3, s).map((l) => l.id)).toEqual(['a']);
    expect(awaitingConfirm(L3, s, '2026-12-01')).toEqual([]);
    expect(awaitingConfirm(L3, s, '2026-12-02').map((l) => l.id)).toEqual(['a']);
    // když už zbývají jen lekce čekající na potvrzení, je na řadě ta první z nich
    const all = { lessons: { a: { ...fresh(), firstOk: '2026-12-01' }, b: { ...fresh(), firstOk: '2026-12-01' }, c: { ...fresh(), firstOk: '2026-12-01' } } } as unknown as CourseState;
    expect(curL(L3, all)?.id).toBe('a');
  });
});

