// Cvičení „Celá varianta zpaměti“ – výběr úloh, zadávání varianty, porovnání s řešením a součty.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  EMPTY_FULLLINE,
  FULLLINE_MAX_INPUT,
  FULLLINE_MAX_PLIES,
  FULLLINE_ROUNDS,
  addFullLineRound,
  checkLine,
  fullLineAdvice,
  lineFens,
  lineTask,
  ownMoves,
  pickLineTasks,
  pushMove,
  summarizeLines,
  type LineCheck,
  type LineSource,
} from '../src/lib/fullline';
import { seeded } from '../src/lib/drillutil';
import { mergeValue } from '../src/lib/sync';

type Raw = [string, string, string, number, string];
const RAW: Raw[] = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8'));
const PUZZLES: LineSource[] = RAW.map(([id, fen, moves, rating, themes]) => {
  const m = moves.split(' ');
  return { id, fen, pre: m[0], moves: m.slice(1), rating, tags: themes.split(' ') };
});
const byId = (id: string) => PUZZLES.find((p) => p.id === id)!;

// Pozice po tahu soupeře a řešení (z databáze Lichess).
// vidlička s dvojšachem: 1… Jc2+ 2. Kf1 Jxd4
const FORK = { fen: 'r5k1/pp3pb1/5Pp1/q7/1n1Q4/BP2P3/P4P2/R3K2R b KQ - 0 27', moves: ['b4c2', 'e1f1', 'c2d4'] };
// mat 3. tahem na základní řadě: 1… Dxf2+ 2. Kh1 Df1+ 3. Vxf1 Vxf1#
const MATE3 = { fen: '5rk1/1p3qp1/1p5B/8/1P1p2Q1/P7/5PPP/R5K1 b - - 0 31', moves: ['f7f2', 'g1h1', 'f2f1', 'a1f1', 'f8f1'] };
// mat 2. tahem, poslední tah má tři možnosti: 1. Vxe8+ Jf8 2. Vxf8# / exf8D# / exf8V#
const MATE2 = { fen: '3Rr2k/p1p1P1pp/2B3nb/8/2P5/1P5K/PB5P/6q1 w - - 0 31', moves: ['d8e8', 'g6f8', 'e8f8'] };

describe('varianta naráz: zadání z úlohy', () => {
  it('pozice je po tahu soupeře, varianta končí mým tahem', () => {
    const t = lineTask(byId('0aCQH'))!;
    expect(t.fen).toBe(FORK.fen);
    expect(t.moves).toEqual(FORK.moves);
    expect(t.pre).toBe(byId('0aCQH').pre);
    expect(t.origin).toBe(byId('0aCQH').fen);
    expect(t.endsInMate).toBe(false);
    expect(lineTask(byId('32IPi'))!.endsInMate).toBe(true);
  });

  it('krátké, sudé, moc dlouhé a nelegální varianty se nepoužijí', () => {
    expect(lineTask({ id: 'x', ...FORK, moves: ['b4c2'], rating: 1000 })).toBeNull();
    expect(lineTask({ id: 'x', ...FORK, moves: ['b4c2', 'e1f1'], rating: 1000 })).toBeNull();
    expect(lineTask({ id: 'x', ...FORK, moves: ['b4c2', 'e1f1', 'a1a8'], rating: 1000 })).toBeNull();
    expect(lineTask({ id: 'x', ...FORK, pre: 'a1a8', rating: 1000 })).toBeNull();
    expect(lineTask({ id: 'x', fen: 'nesmysl', moves: FORK.moves, rating: 1000 })).toBeNull();
    const long = Array.from({ length: FULLLINE_MAX_PLIES + 2 }, () => 'e2e4');
    expect(lineTask({ id: 'x', ...FORK, moves: long, rating: 1000 })).toBeNull();
    // úloha bez úvodního tahu soupeře (vlastní úlohy aplikace) se použít dá
    const own = lineTask({ id: 'x', ...FORK, rating: 1000 })!;
    expect(own.fen).toBe(FORK.fen);
    expect(own.origin).toBeUndefined();
  });

  it('pozice po každém tahu', () => {
    const fens = lineFens(FORK.fen, FORK.moves)!;
    expect(fens).toHaveLength(4);
    expect(fens[0]).toBe(FORK.fen);
    expect(new Chess(fens[1]).inCheck()).toBe(true);
    expect(lineFens(FORK.fen, ['a1a8'])).toBeNull();
    expect(lineFens('nesmysl', [])).toBeNull();
  });

  it('každé zadání ze základního výběru projde vlastní kontrolou', () => {
    let n = 0;
    for (const p of PUZZLES) {
      const t = lineTask(p);
      if (!t) {
        expect(p.moves.length).toBeLessThan(3);
        continue;
      }
      n++;
      const c = checkLine(t.fen, t.moves, t.moves);
      if (!c.ok || c.matched !== t.moves.length) throw new Error(`úloha ${p.id} neprošla vlastním řešením`);
    }
    expect(n).toBeGreaterThan(4000);
  });
});

describe('varianta naráz: výběr kola', () => {
  it('šest úloh kolem ratingu, od kratších k delším, každá aspoň na dva moje tahy', () => {
    for (const rating of [600, 1200, 1700, 2300]) {
      for (let seed = 1; seed <= 12; seed++) {
        const tasks = pickLineTasks(PUZZLES, rating, FULLLINE_ROUNDS, seeded(seed * 17 + rating));
        expect(tasks).toHaveLength(FULLLINE_ROUNDS);
        expect(new Set(tasks.map((t) => t.id)).size).toBe(FULLLINE_ROUNDS);
        for (const t of tasks) {
          expect(t.moves.length).toBeGreaterThanOrEqual(3);
          expect(t.moves.length % 2).toBe(1);
          expect(t.rating).toBeGreaterThanOrEqual(rating - 550);
          expect(t.rating).toBeLessThanOrEqual(rating + 250);
        }
        const lens = tasks.map((t) => t.moves.length);
        expect(lens).toEqual([...lens].sort((a, b) => a - b));
      }
    }
  });

  it('stejné semínko = stejné kolo; nedávno řešené úlohy až nakonec', () => {
    const a = pickLineTasks(PUZZLES, 1300, 6, seeded(4));
    const b = pickLineTasks(PUZZLES, 1300, 6, seeded(4));
    expect(a.map((t) => t.id)).toEqual(b.map((t) => t.id));
    const c = pickLineTasks(PUZZLES, 1300, 6, seeded(4), new Set(a.map((t) => t.id)));
    expect(c).toHaveLength(6);
    expect(c.some((t) => a.some((x) => x.id === t.id))).toBe(false);
  });

  it('malá sada: vezme, co je, i když to hráč už viděl', () => {
    const few = PUZZLES.filter((p) => p.moves.length >= 3).slice(0, 4);
    expect(pickLineTasks(few, 1200, 6, seeded(1), new Set(few.map((p) => p.id)))).toHaveLength(4);
    expect(pickLineTasks(PUZZLES.filter((p) => p.moves.length < 3), 1200, 6)).toEqual([]);
    expect(pickLineTasks(PUZZLES, 1200, 0)).toEqual([]);
  });
});

describe('varianta naráz: zadávání', () => {
  it('přidá jen legální tah – i za soupeře', () => {
    let line = pushMove(FORK.fen, [], 'b4c2')!;
    expect(line).toEqual(['b4c2']);
    // král je v dvojšachu: braní jezdce není legální, ústup ano
    expect(pushMove(FORK.fen, line, 'd4a4')).toBeNull();
    line = pushMove(FORK.fen, line, 'e1f1')!;
    expect(line).toEqual(['b4c2', 'e1f1']);
    // dvakrát po sobě stejná strana táhnout nemůže
    expect(pushMove(FORK.fen, line, 'f1g1')).toBeNull();
    expect(pushMove(FORK.fen, [], 'a1a8')).toBeNull();
  });

  it('varianta má strop, aby se nedala zadávat donekonečna', () => {
    const full = Array.from({ length: FULLLINE_MAX_INPUT }, () => 'x');
    expect(pushMove(FORK.fen, full, 'b4c2')).toBeNull();
    expect(pushMove(FORK.fen, [], 'b4c2', 0)).toBeNull();
  });
});

describe('varianta naráz: kontrola', () => {
  it('celá varianta správně', () => {
    expect(checkLine(FORK.fen, FORK.moves, FORK.moves)).toEqual({ status: 'ok', ok: true, matched: 3, total: 3 });
    expect(checkLine(MATE3.fen, MATE3.moves, MATE3.moves)).toMatchObject({ status: 'ok', ok: true, matched: 5, total: 5 });
  });

  it('tahy zadané navíc nevadí', () => {
    expect(checkLine(FORK.fen, FORK.moves, [...FORK.moves, 'a3b2'])).toMatchObject({ status: 'ok', ok: true, matched: 3 });
  });

  it('kratší varianta není dopočítaná do konce', () => {
    expect(checkLine(FORK.fen, FORK.moves, [])).toEqual({ status: 'short', ok: false, matched: 0, total: 3 });
    expect(checkLine(FORK.fen, FORK.moves, ['b4c2'])).toEqual({ status: 'short', ok: false, matched: 1, total: 3 });
    expect(checkLine(MATE3.fen, MATE3.moves, MATE3.moves.slice(0, 3))).toEqual({ status: 'short', ok: false, matched: 3, total: 5 });
    expect(checkLine(MATE3.fen, MATE3.moves, MATE3.moves.slice(0, 4))).toMatchObject({ status: 'short', matched: 4 });
  });

  it('špatný hned první tah', () => {
    expect(checkLine(FORK.fen, FORK.moves, ['b4d3', 'e1f1', 'd3f2'])).toEqual({
      status: 'diverged',
      ok: false,
      matched: 0,
      total: 3,
      at: 0,
      side: 'me',
      played: 'b4d3',
      expected: 'b4c2',
    });
  });

  it('jiná odpověď soupeře, než se kterou počítá řešení', () => {
    const c = checkLine(FORK.fen, FORK.moves, ['b4c2', 'e1e2', 'c2d4']);
    expect(c).toMatchObject({ status: 'diverged', ok: false, matched: 1, at: 1, side: 'opponent', played: 'e1e2', expected: 'e1f1' });
  });

  it('chyba až v mém druhém nebo třetím tahu', () => {
    expect(checkLine(FORK.fen, FORK.moves, ['b4c2', 'e1f1', 'c2a1'])).toMatchObject({
      status: 'diverged',
      matched: 2,
      at: 2,
      side: 'me',
      played: 'c2a1',
      expected: 'c2d4',
    });
    expect(checkLine(MATE3.fen, MATE3.moves, [...MATE3.moves.slice(0, 4), 'f8f7'])).toMatchObject({ status: 'diverged', matched: 4, at: 4, side: 'me' });
  });

  it('jiný mat na konci platí jako správně', () => {
    for (const last of ['e7f8q', 'e7f8r']) {
      const c = checkLine(MATE2.fen, MATE2.moves, ['d8e8', 'g6f8', last]);
      expect(c).toEqual({ status: 'ok', ok: true, matched: 3, total: 3, otherMate: true });
    }
    // jiný tah, který mat nedává, neplatí
    expect(checkLine(MATE2.fen, MATE2.moves, ['d8e8', 'g6f8', 'c6e4'])).toMatchObject({ status: 'diverged', at: 2, side: 'me' });
    // „mat“ za soupeře výjimku nedostane
    expect(checkLine(FORK.fen, FORK.moves, ['b4c2', 'e1d1'])).toMatchObject({ status: 'diverged', at: 1, side: 'opponent' });
  });

  it('nelegální nebo nesmyslný tah je prostě rozdíl, ne pád', () => {
    expect(checkLine(FORK.fen, FORK.moves, ['zzzz'])).toMatchObject({ status: 'diverged', at: 0, played: 'zzzz' });
    expect(checkLine('nesmysl', FORK.moves, FORK.moves)).toMatchObject({ status: 'diverged', ok: false, matched: 0 });
  });
});

describe('varianta naráz: součty', () => {
  const res = (check: Partial<LineCheck> & { matched: number; total: number }, ms = 30_000) => ({
    check: { status: 'diverged', ok: false, ...check } as LineCheck,
    ms,
  });
  const ok = (total: number) => res({ status: 'ok', ok: true, matched: total, total });

  it('počet mých tahů mezi půltahy', () => {
    expect([0, 1, 2, 3, 4, 5].map(ownMoves)).toEqual([0, 1, 1, 2, 2, 3]);
    expect(ownMoves(-1)).toBe(0);
  });

  it('souhrn kola: celé varianty a průměrná hloubka v mých tazích', () => {
    const s = summarizeLines([ok(3), ok(5), res({ matched: 0, total: 3 }), res({ matched: 2, total: 5 }), res({ status: 'short', matched: 3, total: 5 }), res({ matched: 1, total: 3 })]);
    expect(s.total).toBe(6);
    expect(s.perfect).toBe(2);
    expect(s.short).toBe(1);
    // moje tahy správně v řadě: 2 + 3 + 0 + 1 + 2 + 1 = 9; v řešeních: 2 + 3 + 2 + 3 + 3 + 2 = 15
    expect(s.depth).toBe(9);
    expect(s.length).toBe(15);
    expect(s.avgDepth).toBeCloseTo(1.5);
    expect(s.avgLength).toBeCloseTo(2.5);
    expect(s.avgMs).toBe(30_000);
    expect(summarizeLines([])).toMatchObject({ total: 0, perfect: 0, avgDepth: 0, avgMs: 0 });
  });

  it('rada podle výsledku', () => {
    expect(fullLineAdvice(summarizeLines([ok(3), ok(5)]))).toContain('až do konce');
    expect(fullLineAdvice(summarizeLines([ok(3), res({ status: 'short', matched: 1, total: 3 }), res({ status: 'short', matched: 3, total: 5 })]))).toContain('končíš dřív');
    expect(fullLineAdvice(summarizeLines([res({ matched: 0, total: 3 }), res({ matched: 0, total: 5 }), res({ matched: 1, total: 5 })]))).toContain('na začátku');
    expect(fullLineAdvice(summarizeLines([ok(3), ok(3), res({ matched: 4, total: 5 }), res({ matched: 2, total: 5 })]))).toContain('hlouběji');
    expect(fullLineAdvice(summarizeLines([]))).toBe('');
  });

  it('statistika: součty se přičítají, rekord jen z úplného kola', () => {
    const round = summarizeLines([ok(3), ok(3), ok(5), res({ matched: 0, total: 3 }), res({ matched: 2, total: 5 }), res({ matched: 1, total: 5 })]);
    const r1 = addFullLineRound(EMPTY_FULLLINE, round);
    expect(r1.newBest).toBe(true);
    expect(r1.stats).toMatchObject({ best: 3, sessions: 1, perfect: 3, total: 6, depth: 9, length: 15 });
    const r2 = addFullLineRound(r1.stats, summarizeLines([ok(3), res({ matched: 0, total: 3 }), res({ matched: 0, total: 3 }), res({ matched: 0, total: 3 }), res({ matched: 0, total: 3 }), res({ matched: 0, total: 3 })]));
    expect(r2.newBest).toBe(false);
    expect(r2.stats).toMatchObject({ best: 3, sessions: 2, perfect: 4, total: 12 });
    const partial = addFullLineRound(EMPTY_FULLLINE, summarizeLines([ok(3), ok(3)]));
    expect(partial.newBest).toBe(false);
    expect(partial.stats.best).toBe(0);
    expect(EMPTY_FULLLINE.sessions).toBe(0);
  });

  it('synchronizace: z obou zařízení zůstane lepší rekord a vyšší součty', () => {
    const a = { ...EMPTY_FULLLINE, best: 2, sessions: 4, total: 24, seen: ['a', 'b'] };
    const b = { ...EMPTY_FULLLINE, best: 5, sessions: 1, total: 6, seen: ['b', 'c'] };
    const m = JSON.parse(mergeValue('sachmat.fullline', JSON.stringify(a), JSON.stringify(b)));
    expect(m).toMatchObject({ best: 5, sessions: 4, total: 24 });
    expect([...m.seen].sort()).toEqual(['a', 'b', 'c']);
  });
});
