// Rozhodující chvíle: pravidlo kritické pozice, čas a chyby v nich, souhrn v profilu a ubývající signál v partii.
import { describe, it, expect } from 'vitest';
import type { Analysis } from '../src/lib/engine';
import { reviewMove } from '../src/lib/coach';
import {
  isCritical,
  materialBalance,
  critStats,
  critSentence,
  critRecord,
  critSummary,
  critSummaryText,
  critSignalNeeded,
  zOf,
} from '../src/lib/critical';

const A = (fen: string, lines: [number | { mate: number }, string[]][]): Analysis => ({
  fen,
  bestmove: lines[0]?.[1][0] ?? null,
  lines: lines.map(([s, pv]) => ({ score: typeof s === 'number' ? { cp: s } : s, pv, depth: 14 })),
});

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** 1. f3 e5 2. g4 – černý dává mat Dh4 */
const FOOL = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
/** černý jezdec skočil d5–c3 pod věž c1 a nikdo ho nekryje */
const HUNG_PREV = { fen: '4k3/8/8/3n4/8/8/8/2R1K3 b - - 0 1', uci: 'd5c3' };
const HUNG = '4k3/8/8/8/8/2n5/8/2R1K3 w - - 1 2';
/** černý střelec vzal jezdce na d4, bílá dáma dobírá */
const TRADE_PREV = { fen: '4k3/8/1b6/8/3N4/8/8/3QK3 b - - 0 1', uci: 'b6d4' };
const TRADE = '4k3/8/8/8/3b4/8/8/3QK3 w - - 0 2';

describe('rozhodující pozice', () => {
  it('materiál se počítá z pohledu hráče', () => {
    expect(materialBalance(START, 'w')).toBe(0);
    expect(materialBalance(HUNG, 'w')).toBe(2);
    expect(materialBalance(HUNG, 'b')).toBe(-2);
  });

  it('vlastní mat na dosah je rozhodující chvíle', () => {
    expect(isCritical(FOOL, A(FOOL, [[{ mate: -1 }, ['d8h4']], [-30, ['b8c6']]]))).toBe(true);
    // vzdálený mat ve vyhrané pozici ne (druhý tah vyhrává taky)
    expect(isCritical(FOOL, A(FOOL, [[{ mate: -9 }, ['b8c6']], [-2000, ['g8f6']]]))).toBe(false);
  });

  it('nejlepší varianta vyhrává materiál – i když jsou oba nejlepší tahy podobně dobré', () => {
    const a = A(HUNG, [
      [900, ['c1c3', 'e8d7']],
      [850, ['e1d2', 'c3b5']],
    ]);
    expect(isCritical(HUNG, a, HUNG_PREV)).toBe(true);
  });

  it('prosté dobrání po výměně rozhodující není, ani při velké propasti mezi tahy', () => {
    const a = A(TRADE, [
      [200, ['d1d4', 'e8e7']],
      [-100, ['e1e2', 'd4b2']],
    ]);
    expect(isCritical(TRADE, a, TRADE_PREV)).toBe(false);
    // bez znalosti soupeřova tahu to vypadá jako zisk materiálu
    expect(isCritical(TRADE, a)).toBe(true);
  });

  it('propast mezi nejlepším a druhým tahem (aspoň 15 %) je rozhodující chvíle', () => {
    expect(isCritical(START, A(START, [[30, ['e2e4']], [20, ['d2d4']]]))).toBe(false);
    expect(isCritical(START, A(START, [[150, ['e2e4']], [-250, ['d2d4']]]))).toBe(true);
    // bez druhé varianty se propast posoudit nedá
    expect(isCritical(START, A(START, [[150, ['e2e4']]]))).toBe(false);
  });

  it('jediný legální tah není rozhodování', () => {
    const fen = '7k/8/8/8/8/8/6q1/7K w - - 0 1';
    expect(isCritical(fen, A(fen, [[-2000, ['h1g2']], [-3000, ['h1g2']]]))).toBe(false);
  });

  it('reviewMove ukládá příznak jen u rozhodujících tahů', () => {
    const mate = reviewMove(4, FOOL, 'd8h4', A(FOOL, [[{ mate: -1 }, ['d8h4']], [-30, ['b8c6']]]), { fen: '', bestmove: null, lines: [] });
    expect(mate.crit).toBe(true);
    const quiet = reviewMove(1, START, 'e2e4', A(START, [[30, ['e2e4']], [20, ['d2d4']]]), A(START, [[30, ['e7e5']]]));
    expect('crit' in quiet).toBe(false);
  });
});

const R = (cls: string, crit = false) => ({ cls, ...(crit ? { crit: true as const } : {}) });

describe('čas v rozhodujících chvílích', () => {
  it('porovná čas nad rozhodujícími a klidnými tahy a spočítá chyby', () => {
    const reviews = [R('best'), null, R('blunder', true), null, R('good'), null, R('mistake', true), null, R('ok', true), null, R('mistake')];
    const times = [3000, null, 4000, null, 5000, null, 4400, null, 4200, null, 3000];
    const s = critStats(reviews, times);
    expect(s).toMatchObject({ crit: 3, critErr: 2, errors: 3, critTimed: 3, quietTimed: 3 });
    expect(s.critMs).toBe(4200);
    expect(s.quietMs).toBe(3667);
    expect(critSentence(s)).toBe(
      'V rozhodujících chvílích (3) jsi přemýšlel průměrně 4,2 s – stejně krátce jako v klidných (3,7 s). Právě tam vznikly 2 ze 3 chyb.',
    );
  });

  it('pochválí víc času a řekne, když chyby přišly jinde', () => {
    const reviews = [R('best', true), R('ok'), R('ok'), R('mistake'), R('good', true)];
    const s = critStats(reviews, [20000, 3000, 3000, 3000, 18000]);
    expect(critSentence(s)).toBe(
      'V rozhodujících chvílích (2) jsi přemýšlel průměrně 19 s – víc než v klidných (3,0 s) – přesně tak. V žádné z nich jsi nechyboval – chyby přišly jinde.',
    );
  });

  it('jediná chvíle a jediná chyba', () => {
    const s = critStats([R('blunder', true), R('ok'), R('ok'), R('ok')], [1500, 2500, 2500, 2500]);
    expect(critSentence(s)).toBe('V jediné rozhodující chvíli jsi přemýšlel 1,5 s – dokonce kratší dobu než v klidných (2,5 s). Právě tam vznikla tvoje jediná chyba.');
  });

  it('bez časů, bez rozhodujících chvil nebo se starými rozbory nic netvrdí', () => {
    expect(critSentence(critStats([R('blunder', true), R('ok'), R('ok'), R('ok')]))).toBeNull();
    expect(critSentence(critStats([R('blunder'), R('ok'), R('ok'), R('ok')], [1, 1, 1, 1]))).toBeNull();
    expect(critSentence(null)).toBeNull();
  });

  it('z / ze před číslovkou', () => {
    expect([1, 2, 3, 5, 7, 8, 12, 15].map(zOf)).toEqual(['z', 'ze', 'ze', 'z', 'ze', 'z', 'ze', 'z']);
  });
});

describe('souhrn v profilu a ubývající signál', () => {
  const rec = (critN: number, critErr: number, critMs?: number, quietMs?: number) =>
    critRecord({ crit: critN, critErr, errors: critErr, critTimed: critMs ? critN : 0, quietTimed: quietMs ? 10 : 0, critMs: critMs ?? null, quietMs: quietMs ?? null });

  it('záznam historie nese počty vždy a časy jen změřené', () => {
    expect(rec(2, 1)).toEqual({ critN: 2, critErr: 1 });
    expect(rec(2, 1, 4000, 3000)).toEqual({ critN: 2, critErr: 1, critT: 2, critMs: 4000, quietT: 10, quietMs: 3000 });
  });

  it('souhrn až při dost datech; časy vážené počtem tahů', () => {
    expect(critSummary([rec(3, 1), rec(3, 1)])).toBeNull();
    expect(critSummary([{}, {}, rec(2, 1), rec(2, 1)])).toBeNull(); // staré záznamy se nepočítají
    const s = critSummary([rec(2, 1, 6000, 3000), rec(2, 0, 3000, 3000), rec(2, 1, 3000, 3000)])!;
    expect(s).toMatchObject({ games: 3, crit: 6, critErr: 2, errPct: 33, critMs: 4000, quietMs: 3000 });
    expect(critSummaryText(s)).toContain('Chyboval jsi ve 2 ze 6 rozhodujících chvil (33 %) v posledních 3 partiích. Přemýšlíš v nich průměrně 4,0 s');
    expect(critSummaryText(s)).toContain('zpomal');
  });

  it('signál svítí, dokud hráč v rozhodujících chvílích chybuje (aspoň 30 % v posledních 5 partiích)', () => {
    // málo dat → pomoc zůstává
    expect(critSignalNeeded([])).toBe(true);
    expect(critSignalNeeded([rec(2, 0), rec(2, 0)])).toBe(true);
    // chybuje ve 3 z 8 (38 %) → svítí
    expect(critSignalNeeded([rec(3, 1), rec(3, 1), rec(2, 1)])).toBe(true);
    // zvládá je (1 z 8) → trenér pomoc stáhne
    expect(critSignalNeeded([rec(3, 0), rec(3, 1), rec(2, 0)])).toBe(false);
    // počítá se jen posledních 5 partií: dřívější chyby už nevadí
    const old = [rec(3, 3), rec(3, 3), rec(3, 3)];
    expect(critSignalNeeded([...old, rec(2, 0), rec(2, 0), rec(2, 0), rec(2, 0), rec(2, 0)])).toBe(false);
    expect(critSignalNeeded([...old, rec(1, 0), rec(1, 0), rec(1, 0), rec(1, 0)])).toBe(true);
  });
});
