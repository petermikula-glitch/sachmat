// Měření startu na zařízení: shrnutí uložených časů pro Zkoušku zařízení.
import { describe, expect, it } from 'vitest';
import { startSummary, startText, type StartTime } from '../src/lib/startTimes';

const row = (app: number, kv = 100, sync = 400): StartTime => ({ at: 1, kv, sync, app });

describe('časy startu', () => {
  it('bez měření není co ukázat', () => {
    expect(startSummary([])).toBeNull();
  });
  it('poslední start po krocích, obvyklý je medián, nejpomalejší maximum', () => {
    const s = startSummary([row(900), row(3000), row(800), row(1300, 200, 700)])!;
    expect(s.n).toBe(4);
    expect(s.last).toEqual({ total: 1300, data: 200, account: 500, render: 600 });
    expect(s.usual).toBe(1100);
    expect(s.slowest).toBe(3000);
    expect(startText(s)).toBe('Poslední start trval 1,3 s: načtení dat 0,2 s, účet 0,5 s, vykreslení 0,6 s. Obvykle 1,1 s, nejpomaleji 3,0 s (z 4 startů).');
  });
  it('jeden start: bez věty o obvyklém čase; kroky nikdy záporné', () => {
    const s = startSummary([{ at: 1, kv: 300, sync: 200, app: 300 }])!;
    expect(s.last).toEqual({ total: 300, data: 300, account: 0, render: 100 });
    expect(startText(s)).toBe('Poslední start trval 0,3 s: načtení dat 0,3 s, účet 0,0 s, vykreslení 0,1 s.');
  });
});
