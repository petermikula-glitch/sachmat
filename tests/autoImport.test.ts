import { describe, expect, it } from 'vitest';
import { autoLeft, pickAuto, AUTO_MAX_PER_DAY, AUTO_MIN_PLIES } from '../src/lib/autoImport';

const g = (key: string, ts: number, plies = 40, speed = 'rapid') => ({ key, ts, moves: Array.from({ length: plies }, () => 'e2e4'), speed });

describe('automatický rozbor nových partií', () => {
  it('bere jen nové, dost dlouhé a ne bullet; nejnovější napřed a nejvýš tolik, kolik dnes zbývá', () => {
    const games = [g('stara', 50), g('a', 200), g('b', 300), g('c', 400), g('hotova', 500), g('kratka', 600, AUTO_MIN_PLIES - 1), g('bullet', 700, 60, 'bullet')];
    expect(pickAuto(games, new Set(['hotova']), 100, 2).map((x) => x.key)).toEqual(['c', 'b']);
    expect(pickAuto(games, new Set(['hotova']), 100, 5).map((x) => x.key)).toEqual(['c', 'b', 'a']);
    expect(pickAuto(games, new Set(), 100, 0)).toEqual([]);
  });
  it('denní limit se počítá po dnech', () => {
    expect(autoLeft(undefined, '2026-12-23')).toBe(AUTO_MAX_PER_DAY);
    expect(autoLeft({ day: '2026-12-23', count: 1 }, '2026-12-23')).toBe(AUTO_MAX_PER_DAY - 1);
    expect(autoLeft({ day: '2026-12-23', count: 2 }, '2026-12-23')).toBe(0);
    expect(autoLeft({ day: '2026-12-22', count: 2 }, '2026-12-23')).toBe(AUTO_MAX_PER_DAY);
  });
});
