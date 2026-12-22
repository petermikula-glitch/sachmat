import { describe, expect, it } from 'vitest';
import { shareOf, parseShared, moveLabel, MAX_MOMENTS } from '../src/lib/sharedReview';
import type { MoveReview } from '../src/lib/coach';

const r = (ply: number, cls: string, drop: number, accuracy = 80): MoveReview => ({ ply, cls, drop, accuracy, san: `m${ply}`, bestSan: `b${ply}` }) as unknown as MoveReview;

describe('společné shrnutí partie', () => {
  it('přesnost, počty chyb a nejtěžší momenty v pořadí partie', () => {
    const s = shareOf([r(1, 'good', 0, 100), null, r(3, 'inaccuracy', 40, 70), null, r(5, 'blunder', 400, 10), null, r(7, 'mistake', 150, 40), null, r(9, 'best', 0, 100)])!;
    expect(s).toMatchObject({ acc: 64, blunders: 1, mistakes: 1, inaccuracies: 1 });
    expect(s.moments.map((m) => m.ply)).toEqual([3, 5, 7]);
    expect(s.moments[1]).toEqual({ ply: 5, cls: 'blunder', san: 'm5', best: 'b5' });
    expect(shareOf([null, null])).toBeNull();
  });
  it('momentů je nejvýš pět a nepřesnosti ustoupí těžším chybám', () => {
    const many = [...Array.from({ length: 6 }, (_, i) => r(1 + 2 * i, 'inaccuracy', 30 + i)), r(13, 'blunder', 300), r(15, 'mistake', 120)];
    const s = shareOf(many)!;
    expect(s.moments).toHaveLength(MAX_MOMENTS);
    expect(s.moments.map((m) => m.cls)).toEqual(expect.arrayContaining(['blunder', 'mistake']));
    expect(s.inaccuracies).toBe(6);
  });
  it('shrnutí ze serveru se čte opatrně', () => {
    expect(parseShared(null)).toBeNull();
    expect(parseShared({ foo: 1 })).toBeNull();
    const p = parseShared({ acc: 250.4, blunders: -3, moments: [{ ply: 4, cls: 'blunder', san: 'Dxf7+', best: 'Jf3' }, { ply: 0, cls: 'blunder' }, { ply: 6, cls: 'hack' }, 'x'] })!;
    expect(p).toEqual({ acc: 100, blunders: 0, mistakes: 0, inaccuracies: 0, moments: [{ ply: 4, cls: 'blunder', san: 'Dxf7+', best: 'Jf3' }] });
  });
  it('popisek tahu', () => {
    expect(moveLabel(1, 'e4')).toBe('1. e4');
    expect(moveLabel(2, 'e5')).toBe('1… e5');
    expect(moveLabel(23, 'Jf3')).toBe('12. Jf3');
    // partie z pozice, kde začíná černý
    expect(moveLabel(1, 'Kg8', false)).toBe('1… Kg8');
    expect(moveLabel(2, 'Va8', false)).toBe('2. Va8');
  });
  it('čas na tah: medián, nejdelší přemýšlení a rychlé tahy jen z hráčových známých časů', async () => {
    const { timeSummary, spanText } = await import('../src/lib/sharedReview');
    //            bílý   černý  bílý   černý  bílý    černý  bílý   černý
    const times = [2000, 9000, 40000, -1, 5000, 1000, 1000, 120000];
    expect(timeSummary(times, 'w')).toEqual({ n: 4, median: 5000, longest: { ply: 3, ms: 40000 }, fast: 2 });
    expect(timeSummary(times, 'b')).toEqual({ n: 3, median: 9000, longest: { ply: 8, ms: 120000 }, fast: 1 });
    // partie, kde začíná černý: liché půltahy patří bílému
    expect(timeSummary(times, 'b', false)!.n).toBe(4);
    expect(timeSummary([1000, -1, 2000], 'w')).toBeNull();
    expect([spanText(8000), spanText(125000), spanText(12000000), spanText(3 * 86400000)]).toEqual(['8 s', '2 min 5 s', '3 h 20 min', '3 dny']);
  });
});
