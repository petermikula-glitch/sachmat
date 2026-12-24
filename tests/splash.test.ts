import { describe, expect, it } from 'vitest';
import { SPLASH_MIN_MS, splashWait } from '../src/lib/splash';

const normal = { first: true, reducedMotion: false, automated: false };

describe('spouštěcí obrazovka: jak dlouho zůstane', () => {
  it('při prvním otevření doběhne do nejkratší doby od otevření stránky', () => {
    expect(splashWait(0, normal)).toBe(SPLASH_MIN_MS);
    expect(splashWait(400, normal)).toBe(SPLASH_MIN_MS - 400);
  });
  it('když načtení trvalo déle, nečeká se navíc', () => {
    expect(splashWait(SPLASH_MIN_MS, normal)).toBe(0);
    expect(splashWait(4000, normal)).toBe(0);
  });
  it('obnovení stránky za běhu, omezený pohyb a automatické testy nečekají', () => {
    expect(splashWait(100, { ...normal, first: false })).toBe(0);
    expect(splashWait(100, { ...normal, reducedMotion: true })).toBe(0);
    expect(splashWait(100, { ...normal, automated: true })).toBe(0);
  });
  it('test si čekání umí vynutit', () => {
    expect(splashWait(100, { ...normal, automated: true, forced: true })).toBe(SPLASH_MIN_MS - 100);
  });
  it('nejkratší doba je rozumná: je co vidět, ale start nezdržuje o vteřiny', () => {
    expect(SPLASH_MIN_MS).toBeGreaterThanOrEqual(1000);
    expect(SPLASH_MIN_MS).toBeLessThanOrEqual(2500);
  });
});
