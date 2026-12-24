import { describe, expect, it } from 'vitest';
import { mateInfo, oneMoveApart, squaresChanged, squareXY } from '../src/lib/mate';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// 1.e4 e5 2.Sc4 Jc6 3.Dh5 Jf6 – a mat 4.Dxf7#
const BEFORE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const MATE = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4';

describe('mat na šachovnici', () => {
  it('pozná mat, poraženou stranu a pole jejího krále', () => {
    expect(mateInfo(MATE)).toEqual({ loser: 'b', king: 'e8' });
    // „bláznivý mat“: mat dostal bílý
    expect(mateInfo('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toEqual({ loser: 'w', king: 'e1' });
  });
  it('šach, pat ani běžná pozice mat nejsou; neplatný zápis taky ne', () => {
    expect(mateInfo(START)).toBeNull();
    expect(mateInfo(BEFORE)).toBeNull();
    expect(mateInfo('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBeNull(); // pat
    expect(mateInfo('nesmysl')).toBeNull();
  });
  it('jeden tah změní dvě až čtyři pole', () => {
    expect(squaresChanged(BEFORE, MATE)).toBe(2);
    expect(oneMoveApart(BEFORE, MATE)).toBe(true);
    // rošáda: čtyři pole
    expect(squaresChanged('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1')).toBe(4);
  });
  it('načtení dohrané partie (z výchozí pozice rovnou do matu) není „jeden tah“', () => {
    expect(squaresChanged(START, MATE)).toBeGreaterThan(4);
    expect(oneMoveApart(START, MATE)).toBe(false);
    expect(oneMoveApart(MATE, MATE)).toBe(false);
    expect(oneMoveApart('nesmysl', MATE)).toBe(false);
  });
  it('pole na obrazovce podle natočení šachovnice', () => {
    expect(squareXY('a8', 'white')).toEqual({ x: 0, y: 0 });
    expect(squareXY('e8', 'white')).toEqual({ x: 4, y: 0 });
    expect(squareXY('h1', 'white')).toEqual({ x: 7, y: 7 });
    expect(squareXY('e8', 'black')).toEqual({ x: 3, y: 7 });
    expect(squareXY('a1', 'black')).toEqual({ x: 7, y: 0 });
  });
});
