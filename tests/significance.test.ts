import { describe, expect, it } from 'vitest';
import { clearlyWorse, meanChange, rateChange, ratingChange, sd, skillChange, testImproved } from '../src/lib/significance';

describe('je ta změna skutečná?', () => {
  it('četnost chyb: jen s dost partiemi a rozdílem nad dvojnásobek kolísání', () => {
    // 24 chyb v 8 partiích → 8 v 8: jasný pokles; 10 → 8: kolísání
    expect(rateChange({ events: 24, n: 8 }, { events: 8, n: 8 })).toBe(-1);
    expect(rateChange({ events: 8, n: 8 }, { events: 24, n: 8 })).toBe(1);
    expect(rateChange({ events: 10, n: 8 }, { events: 8, n: 8 })).toBe(0);
    // stejné poměry ze tří partií nestačí
    expect(rateChange({ events: 9, n: 3 }, { events: 3, n: 3 })).toBe(0);
    expect(rateChange({ events: 0, n: 8 }, { events: 0, n: 8 })).toBe(0);
  });

  it('hráč, který se nemění: šipka u hrubých chyb vyskočí jen výjimečně', () => {
    // stálá četnost 2 hrubé chyby na partii, 10 partií proti 10, 2000 pokusů s pevným zdrojem náhody
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const poisson = (lambda: number) => {
      let k = 0;
      for (let p = rnd(), l = Math.exp(-lambda); p > l; p *= rnd()) k++;
      return k;
    };
    const window = () => ({ events: Array.from({ length: 10 }, () => poisson(2)).reduce((a, b) => a + b, 0), n: 10 });
    let arrows = 0;
    for (let i = 0; i < 2000; i++) if (rateChange(window(), window()) !== 0) arrows++;
    // dřívější pravidlo (rozdíl 0,5 na partii) dávalo šipku v 76 % případů; teď kolem 5 %
    expect(arrows / 2000).toBeLessThan(0.08);
  });

  it('průměr (přesnost): aspoň 8 partií na každé straně, 4 body a dvojnásobek kolísání', () => {
    const around = (m: number, n = 8) => Array.from({ length: n }, (_, i) => m + (i % 3) - 1);
    expect(meanChange(around(70), around(80))).toBe(1);
    expect(meanChange(around(80), around(70))).toBe(-1);
    expect(meanChange(around(70), around(72))).toBe(0);
    expect(meanChange(around(70, 4), around(90, 4))).toBe(0);
    // velký rozptyl mezi partiemi: rozdíl 6 bodů se v něm ztratí
    expect(meanChange([40, 95, 50, 90, 45, 99, 60, 81], [50, 99, 60, 95, 45, 99, 70, 90])).toBe(0);
    expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
  });

  it('rating, dovednost, test', () => {
    expect(ratingChange(90, 25, 20)).toBe(1);
    expect(ratingChange(-90, 25, 20)).toBe(-1);
    expect(ratingChange(90, 10, 20)).toBe(0);
    expect(ratingChange(40, 200, 20)).toBe(0);
    // s vlastním kolísáním ratingu (45 bodů) je hranice 2 · √2 · 45 ≈ 127
    expect(ratingChange(90, 25, 20, 45)).toBe(0);
    expect(ratingChange(130, 25, 20, 45)).toBe(1);
    expect(skillChange(5)).toBe(0);
    expect(skillChange(-9)).toBe(-1);
    expect(testImproved({ rating: 1150 }, { rating: 1180 })).toBe(false);
    expect(testImproved({ rating: 1150 }, { rating: 1250 })).toBe(true);
    // přizpůsobivé testy: dolní mez nového rozsahu musí být nad minulým odhadem
    // dva přizpůsobivé testy: počítá se nejistota obou (1,64 · √(90² + 90²) ≈ 209 bodů)
    expect(testImproved({ rating: 1150, se: 90 }, { rating: 1370, se: 90, lo: 1220 })).toBe(true);
    expect(testImproved({ rating: 1150, se: 90 }, { rating: 1320, se: 90, lo: 1170 })).toBe(false);
    expect(testImproved({ rating: 1150, se: 90 }, { rating: 1250, se: 90, lo: 1100 })).toBe(false);
    // starší test (hrubé skóre) se s přizpůsobivým nesrovnává
    expect(testImproved({ rating: 1000 }, { rating: 1500, se: 90, lo: 1350 })).toBe(false);
  });

  it('slabé téma: úspěšnost prokazatelně nižší než ve zbytku', () => {
    expect(clearlyWorse({ ok: 4, n: 20 }, { ok: 40, n: 60 })).toBe(true);
    expect(clearlyWorse({ ok: 11, n: 20 }, { ok: 40, n: 60 })).toBe(false);
    expect(clearlyWorse({ ok: 1, n: 6 }, { ok: 40, n: 60 })).toBe(false);
  });
});
