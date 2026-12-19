import { describe, it, expect } from 'vitest';
import { snapshotsToDrop, snapshotDue, BIG_KEYS, kv } from '../src/lib/kv';

describe('úložiště', () => {
  it('automatických záloh zůstávají tři nejnovější', () => {
    expect(snapshotsToDrop(['2026-12-01', '2026-12-08'])).toEqual([]);
    expect(snapshotsToDrop(['2026-12-15', '2026-12-01', '2026-12-08', '2026-11-24'])).toEqual(['2026-11-24']);
    expect(snapshotsToDrop(['a', 'b', 'c', 'd', 'e'], 2)).toEqual(['a', 'b', 'c']);
  });
  it('další záloha je na řadě po týdnu', () => {
    const day = (d: number) => new Date(2026, 11, d, 12).getTime();
    expect(snapshotDue([], day(19))).toBe(true);
    expect(snapshotDue(['2026-12-15'], day(19))).toBe(false);
    expect(snapshotDue(['2026-12-01', '2026-12-12'], day(19))).toBe(true);
  });
  it('velké seznamy jsou mezi klíči pro IndexedDB', () => {
    for (const k of ['sachmat.archive', 'sachmat.history', 'sachmat.mistakes', 'sachmat.openingLog']) expect(BIG_KEYS.has(k)).toBe(true);
    expect(BIG_KEYS.has('sachmat.settings')).toBe(false);
  });
  it('bez IndexedDB i bez localStorage nespadne (testy, soukromé okno)', () => {
    expect(kv.getItem('sachmat.neco')).toBeNull();
    expect(Array.isArray(kv.keys())).toBe(true);
  });
});
