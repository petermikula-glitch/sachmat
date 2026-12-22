import { describe, expect, it } from 'vitest';
import { themePerformance, themePerfText, weakestProven, THEME_MIN } from '../src/lib/themePerf';
import type { RatedPuzzle } from '../src/lib/ratedLog';

/** hráč síly `theta` řeší úlohy kolem svého ratingu; v tématech z `weak` je o `gap` bodů slabší */
function play(n: number, theta: number, weak: string[], gap: number, seed: number): RatedPuzzle[] {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const tags = ['fork', 'pin', 'mateIn2', 'hangingPiece', 'endgame', 'sacrifice'];
  return Array.from({ length: n }, (_, i) => {
    const t = tags[i % tags.length];
    const r = Math.round(theta - 150 + rnd() * 300);
    const eff = theta - (weak.includes(t) ? gap : 0);
    return { at: i + 1, id: `p${i}`, r, w: rnd() < 1 / (1 + 10 ** ((r - eff) / 400)) ? 1 : 0, t: [t] } as RatedPuzzle;
  });
}

describe('témata úloh proti průměru hráče', () => {
  it('najde téma, ve kterém je hráč o 300 bodů slabší, a řekne o kolik', () => {
    const perfs = themePerformance(play(400, 1500, ['fork'], 300, 7), 1500);
    const w = weakestProven(perfs)!;
    expect(w.id).toBe('vidlicka');
    expect(w.diff).toBeLessThan(-150);
    expect(w.n).toBeGreaterThan(60);
    expect(themePerfText(w)).toMatch(/^o \d+ ± \d+ bodů pod tvým průměrem$/);
  });

  it('hráč stejně silný ve všech tématech: falešná slabina vyskočí jen výjimečně', () => {
    let flagged = 0;
    let rows = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const perfs = themePerformance(play(300, 1400, [], 0, seed), 1400);
      rows += perfs.length;
      flagged += perfs.filter((p) => p.verdict !== 0).length;
    }
    // 2 směrodatné chyby → kolem 5 % řádků; nejnižší úspěšnost z pár pokusů (dřívější pravidlo) označila téma vždy
    expect(flagged / rows).toBeLessThan(0.08);
  });

  it('nadsazený rating neudělá slabinu ze všech témat – srovnává se s ostatními úlohami', () => {
    const perfs = themePerformance(play(300, 1300, [], 0, 3), 1500);
    expect(perfs.filter((p) => p.verdict === -1).length).toBeLessThanOrEqual(1);
  });

  it('bere jen úlohy se zapsanými tématy a dost úloh na téma', () => {
    const old = play(200, 1500, [], 0, 1).map(({ t: _t, ...p }) => p as RatedPuzzle);
    expect(themePerformance(old, 1500)).toEqual([]);
    const few = play((THEME_MIN - 1) * 6, 1500, [], 0, 1);
    expect(themePerformance(few, 1500)).toEqual([]);
  });
});
