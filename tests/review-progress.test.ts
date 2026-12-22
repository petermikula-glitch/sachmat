import { describe, it, expect } from 'vitest';
import { ownMovesReviewed } from '../src/lib/review';

describe('průběh rozboru partie', () => {
  it('počítá vlastní tahy, ne rozebrané pozice', () => {
    // bílý: vlastní tahy mají index 0, 2, 4 (pozice před nimi 0, 2, 4; po nich 1, 3, 5)
    const own = [0, 2, 4];
    expect(ownMovesReviewed(own, 0)).toBe(0);
    expect(ownMovesReviewed(own, 1)).toBe(1);
    expect(ownMovesReviewed(own, 2)).toBe(1);
    expect(ownMovesReviewed(own, 3)).toBe(2);
    expect(ownMovesReviewed(own, 5)).toBe(3);
    // černý: vlastní tahy 1, 3 → hotové po pozicích 2 a 4
    expect(ownMovesReviewed([1, 3], 1)).toBe(0);
    expect(ownMovesReviewed([1, 3], 4)).toBe(2);
  });
});
