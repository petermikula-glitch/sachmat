// Šachové pomocné funkce a odkazy do slovníčku.
import { describe, it, expect } from 'vitest';
import { cz, parseUci, tryMove, sanOf, pvToSan, winPct, hangingPieces, nullMoveFen } from '../src/lib/chessutil';
import { linkTerms } from '../src/lib/glossaryLinks';
import { Chess } from 'chess.js';

describe('chessutil', () => {
  it('převádí notaci do češtiny', () => {
    expect(cz('Nf3')).toBe('Jf3');
    expect(cz('Qxd8#')).toBe('Dxd8#');
    expect(cz('exd8=Q+')).toBe('exd8=D+');
  });
  it('parsuje UCI tahy včetně proměny', () => {
    expect(parseUci('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(parseUci('a7a8q')).toEqual({ from: 'a7', to: 'a8', promotion: 'q' });
  });
  it('tryMove vrací null u nelegálního tahu', () => {
    const start = new Chess().fen();
    expect(tryMove(start, 'e2e5')).toBeNull();
    expect(tryMove(start, 'e2e4')?.move.san).toBe('e4');
    expect(sanOf(start, 'g1f3')).toBe('Jf3');
    expect(pvToSan(start, ['e2e4', 'e7e5', 'g1f3'])).toEqual(['e4', 'e5', 'Jf3']);
  });
  it('winPct je symetrické', () => {
    expect(winPct({ cp: 0 }, 'w')).toBeCloseTo(50, 0);
    expect(winPct({ cp: 300 }, 'w') + winPct({ cp: 300 }, 'b')).toBeCloseTo(100, 5);
    expect(winPct({ mate: 2 }, 'w')).toBeGreaterThan(95);
  });
  it('najde visící figuru', () => {
    // černá dáma na d5 napadená jezdcem c3 a nekrytá
    const c = new Chess('4k3/8/8/3q4/8/2N5/8/4K3 b - - 0 1');
    expect(hangingPieces(c, 'b').map((h) => h.sq)).toContain('d5');
  });
  it('null move nejde v šachu', () => {
    expect(nullMoveFen('4k3/8/8/8/8/8/8/4K2R w - - 0 1')).toMatch(/ b /);
    expect(nullMoveFen('4k2R/8/8/8/8/8/8/4K3 b - - 0 1')).toBeNull();
  });
});

describe('odkazy do slovníčku', () => {
  it('odkáže jen první výskyt pojmu a nesahá do HTML značek', () => {
    const seen = new Set<string>();
    const html = linkTerms('<p>Vidlička je útok. Další vidlička.</p>', seen);
    expect(html.match(/<a /g)?.length ?? 0).toBeLessThanOrEqual(1);
    expect(html).toContain('<p>');
  });
});
