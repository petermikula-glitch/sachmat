import { describe, expect, it } from 'vitest';
import { diagnoseAdaptive, estimate, finished, nextArea, nextTarget, pickPuzzle, testResult, TEST_MAX_ITEMS, TEST_MIN_ITEMS, type TestAnswer } from '../src/lib/adaptiveTest';
import { AREAS } from '../src/lib/courseutil';
import type { Puzzle } from '../src/content/puzzles';

/** banka úloh: v každé oblasti úlohy od 500 do 2400 po 25 bodech */
const BANK: Puzzle[] = AREAS.flatMap((a, ai) =>
  Array.from({ length: 77 }, (_, i) => ({ id: `${a.id}-${i}`, fen: '', moves: [], rating: 500 + i * 25, tags: [a.themes[i % a.themes.length]], source: 'lichess' }) as unknown as Puzzle).map((p) => ({ ...p, ai })),
);

/** hráč dané síly řeší úlohy podle Elo modelu; `rnd` je pevný zdroj náhody */
function simulate(truth: number, start: number, seed: number) {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const answers: TestAnswer[] = [];
  const used = new Set<string>();
  while (!finished(answers, start)) {
    const pick = pickPuzzle(BANK, answers, start, used, seed)!;
    used.add(pick.puzzle.id);
    answers.push({ area: pick.area, rating: pick.puzzle.rating, ok: rnd() < 1 / (1 + 10 ** ((pick.puzzle.rating - truth) / 400)) });
  }
  return { answers, result: testResult(answers, start) };
}

describe('přizpůsobivý test', () => {
  it('první úlohy jdou po schodech, pak podle odhadu', () => {
    const a = (rating: number, ok: boolean): TestAnswer => ({ area: 'mat', rating, ok });
    expect(nextTarget([], 1200)).toBe(1200);
    expect(nextTarget([a(1200, true)], 1200)).toBe(1450);
    expect(nextTarget([a(1200, true), a(1450, false)], 1200)).toBe(1250);
    expect(nextTarget([a(1200, false), a(950, false), a(800, false)], 1200)).toBeLessThan(900);
    // mimo rozsah se nejde
    expect(nextTarget([a(500, false)], 500)).toBe(400);
    expect(nextTarget([a(2400, true)], 2400)).toBe(2400);
  });

  it('odhad: samé úspěchy táhnou nahoru, samé chyby dolů, s každou odpovědí je přesnější', () => {
    const a = (rating: number, ok: boolean): TestAnswer => ({ area: 'mat', rating, ok });
    const up = estimate([a(1200, true), a(1400, true), a(1600, true)], 1200);
    const down = estimate([a(1200, false), a(1000, false), a(800, false)], 1200);
    expect(up.theta).toBeGreaterThan(1500);
    expect(down.theta).toBeLessThan(900);
    expect(estimate([a(1200, true), a(1200, false)], 1200).theta).toBeCloseTo(1200, 0);
    expect(estimate([a(1200, true), a(1250, false), a(1200, true), a(1250, false)], 1200).se).toBeLessThan(estimate([a(1200, true), a(1250, false)], 1200).se);
  });

  it('test má 12–18 úloh, střídá oblasti a žádnou úlohu neopakuje', () => {
    const { answers } = simulate(1300, 1200, 3);
    expect(answers.length).toBeGreaterThanOrEqual(TEST_MIN_ITEMS);
    expect(answers.length).toBeLessThanOrEqual(TEST_MAX_ITEMS);
    const per = AREAS.map((x) => answers.filter((r) => r.area === x.id).length);
    expect(Math.max(...per) - Math.min(...per)).toBeLessThanOrEqual(1);
    expect(nextArea([], 0)).toBe(AREAS[0].id);
    expect(nextArea([], 2)).toBe(AREAS[2].id);
    // stejný stav = stejná úloha (pokračování po přerušení)
    expect(pickPuzzle(BANK, answers.slice(0, 5), 1200, new Set(), 3)).toEqual(pickPuzzle(BANK, answers.slice(0, 5), 1200, new Set(), 3));
  });

  it('rozliší nováčka, průměrného i silného hráče – i když začne jinde, než kde hráč je', () => {
    // dřívější test vracel jen 850–1750: hráč 400 dostal 915, hráč 2400 dostal 1695
    for (const truth of [500, 900, 1300, 1700, 2100]) {
      const results = Array.from({ length: 200 }, (_, i) => simulate(truth, 1200, i + 1).result);
      const mean = results.reduce((a, r) => a + r.rating, 0) / results.length;
      expect(Math.abs(mean - truth), `průměrný odhad pro hráče ${truth}`).toBeLessThan(90);
      // rozsah, který test hlásí, skutečnou sílu většinou obsahuje
      const covered = results.filter((r) => r.lo <= truth && truth <= r.hi).length / results.length;
      expect(covered, `pokrytí rozsahu pro hráče ${truth}`).toBeGreaterThan(0.8);
      const width = results.reduce((a, r) => a + (r.hi - r.lo), 0) / results.length;
      expect(width, `šířka rozsahu pro hráče ${truth}`).toBeLessThan(420);
    }
  });

  it('nejslabší hráč dostává úlohy na pozornost', () => {
    const fails: TestAnswer[] = [600, 450, 400, 400].map((rating) => ({ area: 'pozornost', rating, ok: false }));
    expect(pickPuzzle(BANK, fails, 600, new Set(), 1)!.area).toBe('pozornost');
  });

  it('výsledek pro kurz: rozsah, úroveň, oblasti; hodnocení pozic se do odhadu nepočítá', () => {
    const { answers } = simulate(1700, 1200, 5);
    const d = diagnoseAdaptive(answers, 1200, 0, 6, '2026-12-22');
    const d2 = diagnoseAdaptive(answers, 1200, 6, 6, '2026-12-22');
    expect(d.rating).toBe(d2.rating);
    expect(d.lo!).toBeLessThan(d.rating);
    expect(d.hi!).toBeGreaterThan(d.rating);
    expect(d.se!).toBeGreaterThan(40);
    expect(d.level).toBe(3);
    expect(Object.values(d.areas).reduce((a, x) => a + x!.n, 0)).toBe(answers.length);
    expect(d2.eval).toEqual({ ok: 6, n: 6 });
  });
});
