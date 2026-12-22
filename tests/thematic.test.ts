import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { THEMATIC, thematicFen, thematicOf, isThematic, START_FEN } from '../src/content/thematic';

describe('tematické partie', () => {
  it('každé téma dá platnou rozehranou pozici a pozná se zpětně', () => {
    expect(new Set(THEMATIC.map((t) => t.id)).size).toBe(THEMATIC.length);
    for (const t of THEMATIC) {
      const fen = thematicFen(t);
      const c = new Chess(fen);
      expect(c.isGameOver(), t.id).toBe(false);
      expect(c.inCheck(), t.id).toBe(false);
      expect(c.moves().length, t.id).toBeGreaterThan(3);
      expect(isThematic(fen), t.id).toBe(true);
      expect(thematicOf(fen)?.id, t.id).toBe(t.id);
      // koncovky: materiál odpovídá popisu aspoň v tom, že obě strany mají krále a nikdo nemá dámu navíc zadarmo
      if (t.group === 'Koncovky') expect(fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length, t.id).toBeLessThanOrEqual(16);
    }
    expect(isThematic(START_FEN)).toBe(false);
    expect(thematicOf(START_FEN)).toBeUndefined();
  });
});
