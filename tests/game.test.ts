// Čisté výpočty kolem partie s počítačem (lib/game.ts): zápis, vracení tahu, výsledek, rating, graf, texty.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import {
  START,
  CLOCKS,
  clockFor,
  fmtClock,
  putMoveTime,
  buildPositions,
  movePairs,
  moveLabel,
  undoTarget,
  gameOverResult,
  isRated,
  ratingDelta,
  accuracy,
  seedEvals,
  finalEval,
  cpFromWin,
  archiveOpponent,
  pgnOpponent,
  introMessage,
} from '../src/lib/game';
import type { MoveReview } from '../src/lib/coach';

const BLACK_START = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 7';
const R = (accuracy: number, scoreAfter?: { cp?: number; mate?: number }) => ({ accuracy, scoreAfter }) as MoveReview;

describe('hodiny', () => {
  it('čas se ukazuje po celých započatých vteřinách', () => {
    expect(fmtClock(600_000)).toBe('10:00');
    expect(fmtClock(599_750)).toBe('10:00');
    expect(fmtClock(59_001)).toBe('1:00');
    expect(fmtClock(9_000)).toBe('0:09');
    expect(fmtClock(1)).toBe('0:01');
    expect(fmtClock(0)).toBe('0:00');
    expect(fmtClock(-500)).toBe('0:00');
  });
  it('volba v okně nové partie dá hodiny v milisekundách; „Bez hodin“ a neznámá volba žádné', () => {
    expect(clockFor('5+3')).toEqual({ me: 300_000, opp: 300_000, inc: 3000, label: '5 + 3' });
    expect(clockFor('30+0')).toEqual({ me: 1_800_000, opp: 1_800_000, inc: 0, label: '30 min' });
    expect(clockFor('none')).toBeUndefined();
    expect(clockFor('1+0')).toBeUndefined();
    expect(CLOCKS.map((c) => c.id)).toEqual(['none', '5+3', '10+5', '15+10', '30+0']);
  });
});

describe('čas nad tahem', () => {
  it('zapíše čas na místo půltahu a tahy soupeře vyplní null', () => {
    const t: (number | null)[] = [];
    putMoveTime(t, 0, 1200);
    expect(t).toEqual([1200]);
    putMoveTime(t, 2, 800);
    expect(t).toEqual([1200, null, 800]);
    putMoveTime(t, 4, null);
    expect(t).toEqual([1200, null, 800, null, null]);
  });
  it('po vrácení tahu zahodí časy tahů, které už v partii nejsou', () => {
    const t: (number | null)[] = [1200, null, 800, null, 950];
    putMoveTime(t, 2, 300);
    expect(t).toEqual([1200, null, 300]);
    // černý: první vlastní tah je půltah 1
    const b: (number | null)[] = [];
    putMoveTime(b, 1, 500);
    expect(b).toEqual([null, 500]);
  });
});

describe('pozice a zápis', () => {
  it('pozice, české tahy a poslední tah ke každé pozici', () => {
    const p = buildPositions(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5']);
    expect(p.fens).toHaveLength(6);
    expect(p.fens[0]).toBe(START);
    expect(p.sans).toEqual(['e4', 'e5', 'Jf3', 'Jc6', 'Sb5']);
    expect(p.lasts).toEqual([null, ['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'b5']]);
    expect(p.over).toBe(false);
    expect(p.chess.fen()).toBe(p.fens[5]);
    expect(buildPositions(START, [])).toMatchObject({ fens: [START], sans: [], lasts: [null], over: false });
  });
  it('proměna pěšce a konec partie', () => {
    const p = buildPositions('7k/P7/8/8/8/8/8/K7 w - - 0 1', ['a7a8q']);
    expect(p.sans).toEqual(['a8=D+']);
    const mate = buildPositions(START, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(mate.over).toBe(true);
    expect(mate.sans[3]).toBe('Dh4#');
  });
  it('zápis po dvojicích, i když partii začíná černý nebo jiné číslo tahu', () => {
    expect(movePairs(START, 0)).toEqual([]);
    expect(movePairs(START, 3)).toEqual([{ no: 1, w: 0, b: 1 }, { no: 2, w: 2 }]);
    expect(movePairs(BLACK_START, 3)).toEqual([{ no: 7, b: 0 }, { no: 8, w: 1, b: 2 }]);
    expect(movePairs('8/8/8/8/8/8/8/K6k w - - 0 31', 2)).toEqual([{ no: 31, w: 0, b: 1 }]);
  });
  it('tah s číslem pro nabídku v sebereflexi', () => {
    expect(moveLabel(START, 0, 'e4')).toBe('1. e4');
    expect(moveLabel(START, 5, 'Sc5')).toBe('3... Sc5');
    expect(moveLabel(BLACK_START, 0, 'Jc6')).toBe('1... Jc6');
    expect(moveLabel(BLACK_START, 1, 'Jf3')).toBe('2. Jf3');
    expect(moveLabel(START, 2, undefined)).toBe('2. ');
  });
  it('vrácení tahu jde až po poslední vlastní tah', () => {
    // bílý, na tahu já (sudý počet) → můj poslední tah a odpověď; na tahu soupeř (lichý) → jen můj tah
    expect(undoTarget(START, 4, 'w')).toBe(2);
    expect(undoTarget(START, 3, 'w')).toBe(2);
    expect(undoTarget(START, 1, 'w')).toBe(0);
    expect(undoTarget(START, 0, 'w')).toBeNull();
    // černý: první tah partie zahrál soupeř a zůstává
    expect(undoTarget(START, 3, 'b')).toBe(1);
    expect(undoTarget(START, 2, 'b')).toBe(1);
    expect(undoTarget(START, 1, 'b')).toBeNull();
    // partie z pozice, kde začíná černý
    expect(undoTarget(BLACK_START, 2, 'b')).toBe(0);
    expect(undoTarget(BLACK_START, 2, 'w')).toBe(1);
  });
});

describe('konec partie', () => {
  const played = (moves: string[], fen = START) => buildPositions(fen, moves).chess;
  it('rozehraná partie nemá výsledek', () => {
    expect(gameOverResult(played(['e2e4']), 'w')).toBeNull();
  });
  it('mat: výhra nebo prohra podle barvy hráče', () => {
    const c = played(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(gameOverResult(c, 'w')).toEqual({ result: 'Prohrál jsi – mat.', outcome: 'loss' });
    expect(gameOverResult(c, 'b')).toEqual({ result: 'Vyhrál jsi matem!', outcome: 'win' });
  });
  it('remízy: pat, trojí opakování, nedostatek materiálu', () => {
    expect(gameOverResult(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'w')).toEqual({ result: 'Remíza – pat.', outcome: 'draw' });
    const rep = played(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
    expect(gameOverResult(rep, 'b')).toEqual({ result: 'Remíza – trojí opakování pozice.', outcome: 'draw' });
    expect(gameOverResult(new Chess('7k/8/6K1/8/8/8/8/8 w - - 0 1'), 'w')?.result).toBe('Remíza – nedostatek materiálu.');
    expect(gameOverResult(new Chess('7k/8/6K1/8/8/8/8/R7 w - - 100 80'), 'w')?.result).toBe('Remíza – 50 tahů bez braní a tahu pěšcem.');
  });
  it('do ratingu se počítá jen měřená partie naostro od výchozí pozice, od druhého tahu hráče', () => {
    const moves = (n: number) => Array.from({ length: n }, () => 'e2e4');
    const real = { startFen: START, myColor: 'w' as const, mode: 'real' as const };
    // od druhého tahu hráče (bílý po 3 půltazích, černý po 4)
    expect(isRated({ ...real, moves: moves(3) })).toBe(true);
    expect(isRated({ ...real, moves: moves(2) })).toBe(false);
    expect(isRated({ ...real, myColor: 'b', moves: moves(3) })).toBe(false);
    expect(isRated({ ...real, myColor: 'b', moves: moves(4) })).toBe(true);
    // jen měřená partie naostro od výchozí pozice
    expect(isRated({ ...real, measured: true, moves: moves(40) })).toBe(true);
    expect(isRated({ ...real, measured: false, moves: moves(40) })).toBe(false);
    expect(isRated({ ...real, mode: 'coach', moves: moves(40) })).toBe(false);
    expect(isRated({ ...real, startFen: BLACK_START, moves: moves(40) })).toBe(false);
  });
  it('změna odhadu ratingu: prvních deset partií rychleji, pak pomaleji', () => {
    expect(ratingDelta(1000, 1100, 'loss', 1)).toBe(-22);
    expect(ratingDelta(1000, 1100, 'win', 1)).toBe(38);
    expect(ratingDelta(1000, 1100, 'draw', 10)).toBe(8);
    expect(ratingDelta(1000, 1100, 'loss', 11)).toBe(-11);
    expect(ratingDelta(1200, 1200, 'draw', 50)).toBe(0);
    expect(ratingDelta(1200, 1200, 'win', 50)).toBe(15);
  });
  it('průměrná přesnost', () => {
    expect(accuracy([])).toBe(0);
    expect(accuracy([R(90), R(71)])).toBe(81);
  });
});

describe('graf partie', () => {
  it('převezme hotové hodnoty a hodnocení z rozboru, zbytek nechá enginu', () => {
    expect(seedEvals(4, undefined, [])).toEqual([50, null, null, null]);
    expect(seedEvals(4, [50, 60], [])).toEqual([50, null, null, null]);
    expect(seedEvals(3, [40, 60, null], [null, R(90, { cp: 0 })])).toEqual([40, 60, 50]);
    // hotovou hodnotu rozbor nepřepíše
    expect(seedEvals(2, [50, 70], [R(90, { cp: 0 })])).toEqual([50, 70]);
    expect(seedEvals(2, undefined, [R(90, { mate: 2 })])[1]).toBeGreaterThan(95);
  });
  it('původní pole nemění', () => {
    const old = [null, 60];
    expect(seedEvals(2, old, [])).toEqual([50, 60]);
    expect(old).toEqual([null, 60]);
  });
  it('konečná pozice má hodnotu bez enginu', () => {
    expect(finalEval(START)).toBeNull();
    expect(finalEval(buildPositions(START, ['f2f3', 'e7e5', 'g2g4', 'd8h4']).fens[4])).toBe(0);
    expect(finalEval('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBe(50);
    expect(finalEval('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')).toBe(100);
  });
  it('šance → centipěšci pro ukazatel hodnocení', () => {
    expect(cpFromWin(50)).toBeCloseTo(0);
    expect(cpFromWin(75)).toBeGreaterThan(250);
    expect(cpFromWin(75)).toBe(-cpFromWin(25));
    expect(Number.isFinite(cpFromWin(100))).toBe(true);
    expect(Number.isFinite(cpFromWin(0))).toBe(true);
  });
});

describe('texty', () => {
  it('soupeř v archivu a v PGN', () => {
    expect(archiveOpponent({ style: 'engine', level: 2 })).toBe('Počítač · Úroveň 3');
    expect(archiveOpponent({ style: 'maia', level: 0 })).toBe('Maia · Úroveň 1');
    expect(archiveOpponent({ style: undefined, level: 99 })).toBe('Lidský soupeř · ');
    expect(pgnOpponent({ style: 'human', level: 2 })).toBe('Lidský soupeř (Úroveň 3)');
    expect(pgnOpponent({ style: 'maia', level: 2 })).toBe('Maia (Úroveň 3)');
    expect(pgnOpponent({ style: undefined, level: 2 })).toBe('Stockfish (Úroveň 3)');
  });
  it('úvodní slovo trenéra podle režimu, barvy, stylu a Strážce', () => {
    const coach = introMessage({ myColor: 'w', level: 2, style: 'human' }, 'coach', true);
    expect(coach.title).toBe('Partie s trenérem');
    expect(coach.lines).toHaveLength(3);
    expect(coach.lines[0]).toBe('Hraješ bílými proti soupeři: Úroveň 3, hraje jako člověk.');
    expect(coach.lines[1]).toContain('Strážce pozornosti je zapnutý');
    expect(introMessage({ myColor: 'b', level: 0, style: 'engine' }, 'coach', false).lines.slice(0, 2)).toEqual([
      'Hraješ černými proti soupeři: Úroveň 1.',
      'Strážce pozornosti je vypnutý – chyby rozebereme po tahu.',
    ]);
    const real = introMessage({ myColor: 'w', level: 2, style: 'maia' }, 'real', true);
    expect(real.title).toBe('Partie naostro');
    expect(real.lines[0]).toContain(', hraje Maia (zkušební).');
    expect(real.lines.join(' ')).not.toContain('Strážce');
  });
});
