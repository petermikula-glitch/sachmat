import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { escapeWay, isMatingMove, matingMoves, verdictOf, RULE_TASKS, RULE_UNITS } from '../src/lib/firstRules';
import { STEP_TASKS } from '../src/lib/firstSteps';

describe('první kroky: šach, mat a pat', () => {
  it('každá pozice je platná a odpověď sedí s pravidly', () => {
    for (const t of RULE_TASKS) {
      const c = new Chess(t.fen);
      if (t.kind === 'check') expect(c.inCheck(), t.id).toBe(t.answer);
      if (t.kind === 'verdict') expect(verdictOf(t.fen), t.id).toBe(t.answer);
      if (t.kind === 'mate1') expect(matingMoves(t.fen).length, t.id).toBeGreaterThanOrEqual(1);
      if (t.kind === 'escape') {
        expect(c.inCheck(), t.id).toBe(true);
        const ways = c.moves({ verbose: true }).map((m) => escapeWay(t.fen, m.from + m.to));
        // požadovaný způsob v pozici jde zahrát
        expect(ways, t.id).toContain(t.way);
      }
    }
    // id se nekryjí ani s úlohami na tahy figur (postup je v jednom záznamu)
    const ids = [...RULE_TASKS.map((t) => t.id), ...STEP_TASKS.map((t) => t.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(RULE_UNITS.map((u) => u.id)).toEqual(['sach', 'ze-sachu', 'mat-pat', 'mat-1']);
  });

  it('tři způsoby ze šachu se poznají podle tahu', () => {
    expect(escapeWay('4r2k/8/8/8/8/8/8/4K3 w - - 0 1', 'e1d2')).toBe('move');
    expect(escapeWay('4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'd2e3')).toBe('block');
    expect(escapeWay('4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'e1f1')).toBe('move');
    expect(escapeWay('4r2k/8/8/1B6/8/8/8/4K3 w - - 0 1', 'b5e8')).toBe('capture');
    // tah, který šach neruší, není povolený
    expect(escapeWay('4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'd2c3')).toBeNull();
    // král bere figuru, která šach dává
    expect(escapeWay('7k/8/8/8/8/8/4r3/4K3 w - - 0 1', 'e1e2')).toBe('capture');
    expect(escapeWay('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2')).toBeNull();
  });

  it('mat jedním tahem: správný tah ano, šach bez matu ne', () => {
    expect(isMatingMove('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toBe(true);
    expect(isMatingMove('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a7')).toBe(false);
    expect(matingMoves('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1')).toContain('f1f8');
    expect(matingMoves('6k1/R7/8/8/8/8/8/1R2K3 w - - 0 1')).toEqual(['b1b8']);
    expect(isMatingMove('6k1/R7/8/8/8/8/8/1R2K3 w - - 0 1', 'b1b9')).toBe(false);
  });
});
