// Cvičení „Jak to skončí?“ – ručně ověřené varianty.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  EMPTY_LINEEND,
  LINEEND_ROUNDS,
  accList,
  addLineEndRound,
  endingOf,
  hangingOf,
  hangs,
  lineEndAdvice,
  lineEndTask,
  materialLabel,
  materialOptions,
  pickLineEndTasks,
  summarizeLineEnd,
} from '../src/lib/lineend';
import { mergeValue } from '../src/lib/sync';
import { seeded } from '../src/lib/drillutil';

// Mat na poslední řadě. Černý zahraje De7–e8, pak 1. Vxd8 Dxd8 2. Vxd8#.
// Na začátku: bílý 2 věže + 3 pěšci = 13, černý věž + dáma + 3 pěšci = 17 → černý o 4.
// Bílý sebere věž (5) a dámu (9), černý jednu věž (5): bílý věž + 3 pěšci = 8, černý 3 pěšci → bílý o 5.
// Jediná bílá figura na konci je věž d8; černý král g8 na ni nedosáhne → nic nevisí.
const BACK_RANK = { id: 'br', fen: '3r2k1/4qppp/8/8/8/8/3R1PPP/3R2K1 b - - 0 1', pre: 'e7e8', moves: ['d2d8', 'e8d8', 'd1d8'], rating: 1400 };

// Černý zahraje Kh8–g8, pak 1. Sxf7+ Kxf7 2. Dd5+ – šach, ne mat. Dámu d5 napadá věž d8 a nikdo ji nekryje.
// Materiál: na začátku bílý D + S + 2 pěšci = 14, černý V + pěšec = 6 → bílý o 8;
// na konci bílý D + 2 pěšci = 11, černý V = 5 → bílý o 6.
const LOOSE_QUEEN = { id: 'lq', fen: '3r3k/5p2/8/8/2B5/8/PP6/3Q2K1 b - - 0 1', pre: 'h8g8', moves: ['c4f7', 'g8f7', 'd1d5'], rating: 1500 };

describe('bilance materiálu', () => {
  it('popis bilance', () => {
    expect(materialLabel(0)).toBe('Vyrovnaný materiál');
    expect(materialLabel(5)).toBe('Bílý má o 5 bodů víc (≈ věž)');
    expect(materialLabel(-1)).toBe('Černý má o 1 bod víc');
    expect(materialLabel(4)).toBe('Bílý má o 4 body víc');
    expect(materialLabel(-3)).toBe('Černý má o 3 body víc (≈ lehká figura)');
    expect(materialLabel(-9)).toBe('Černý má o 9 bodů víc (≈ dáma)');
  });

  it('možnosti: správná, bilance v průběhu varianty, vyrovnaná – seřazené od nejlepší pro bílého', () => {
    expect(materialOptions(5, [-4, 1, -4])).toEqual([5, 1, 0, -4]);
    expect(materialOptions(0, [0, 0])).toEqual([3, 2, 0, -3]);
    const o = materialOptions(-2, [-2]);
    expect(o).toHaveLength(4);
    expect(new Set(o).size).toBe(4);
    expect(o).toContain(-2);
  });

  it('seznam sebraných figur', () => {
    expect(accList(['n', 'n', 'p', 'q', 'p', 'p'])).toBe('dámu, dva jezdce a 3 pěšce');
    expect(accList(['r'])).toBe('věž');
    expect(accList(['b', 'r'])).toBe('věž a střelce');
  });
});

describe('konec varianty', () => {
  it('mat, šach, bez šachu', () => {
    expect(endingOf('3R2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1')).toBe('mat');
    expect(endingOf('3r2k1/8/8/Q7/8/8/PP6/6K1 b - - 0 1')).toBe('nic');
    expect(endingOf('6k1/5Q2/8/8/8/8/8/6K1 b - - 0 1')).toBe('sach');
  });

  it('visící figury: napadené a nekryté, bez králů a pěšců', () => {
    // dáma d5 – napadá ji věž d8, nekryje ji nikdo; pěšec a2 se nepočítá
    expect(hangingOf('3r4/5k2/8/3Q4/8/8/PP6/6K1 b - - 0 1', 'w')).toEqual([{ sq: 'd5', type: 'q' }]);
    // stejná dáma krytá pěšcem e4 nevisí
    expect(hangingOf('3r4/5k2/8/3Q4/4P3/8/PP6/6K1 b - - 0 1', 'w')).toEqual([]);
  });
});

describe('zadání z úlohy', () => {
  it('proměna pěšce: „proměnil pěšce v dámu“', () => {
    const t = lineEndTask({ id: 'pr', fen: '7k/1P4p1/7p/8/8/8/5PPP/6K1 b - - 0 1', pre: 'g7g6', moves: ['b7b8q', 'h8h7', 'b8b7'], rating: 1400 }, seeded(1))!;
    expect(t.questions[0].explain).toBe('Bílý proměnil pěšce v dámu. Před variantou: bílý má o 2 body víc. Na konci: bílý má o 10 bodů víc.');
  });

  it('mat na poslední řadě: tahy, materiál, mat a nic nevisí', () => {
    const t = lineEndTask(BACK_RANK, seeded(1))!;
    expect(t).not.toBeNull();
    expect(t.fen).toBe('3rq1k1/5ppp/8/8/8/8/3R1PPP/3R2K1 w - - 1 2');
    expect(t.tokens.map((x) => (x.num ? `${x.num} ${x.san}` : x.san)).join(' ')).toBe('1. Vxd8 Dxd8 2. Vxd8#');
    expect(t.startDiff).toBe(-4);
    expect(t.endDiff).toBe(5);
    expect(t.ending).toBe('mat');
    expect(t.fens).toHaveLength(4);
    const [mat, end, hang] = t.questions;
    expect(mat.id).toBe('material');
    expect(mat.correct).toBe('5');
    expect(mat.options.map((o) => o.label)).toEqual(['Bílý má o 5 bodů víc (≈ věž)', 'Bílý má o 1 bod víc', 'Vyrovnaný materiál', 'Černý má o 4 body víc']);
    expect(mat.explain).toBe('Bílý sebral dámu a věž. Černý sebral věž. Před variantou: černý má o 4 body víc. Na konci: bílý má o 5 bodů víc (≈ věž).');
    expect(end).toMatchObject({ id: 'end', correct: 'mat' });
    expect(end.explain).toContain('Vxd8# je mat');
    // i po matu se ptáme, co visí – jinak by počet otázek prozradil mat
    expect(hang).toMatchObject({ id: 'hang', correct: 'nic', text: 'Visí na konci některá bílá figura (napadená a nekrytá)?' });
    expect(hang.options).toEqual([
      { id: 'd8', label: 'Věž d8' },
      { id: 'nic', label: 'Nic nevisí' },
    ]);
    expect(hang.explain).toBe('Nic nevisí – soupeř na žádnou bílou figuru neútočí.');
  });

  it('šach, který není mat, a visící dáma', () => {
    const t = lineEndTask(LOOSE_QUEEN, seeded(1))!;
    expect(t.tokens.map((x) => (x.num ? `${x.num} ${x.san}` : x.san)).join(' ')).toBe('1. Sxf7+ Kxf7 2. Dd5+');
    expect(t.startDiff).toBe(8);
    expect(t.endDiff).toBe(6);
    expect(t.ending).toBe('sach');
    const [mat, end, hang] = t.questions;
    expect(mat.options.map((o) => Number(o.id))).toEqual([9, 8, 6, 0]);
    expect(end.correct).toBe('sach');
    expect(end.explain).toMatch(/^Po Dd5\+ je černý král v šachu, ale mat to není – černý má odpověď \(např\. .+\)\.$/);
    expect(hang.correct).toBe('d5');
    expect(hang.options.map((o) => o.label)).toEqual(['Dáma d5', 'Nic nevisí']);
    expect(hang.explain).toBe('Dáma d5 visí: napadá ji věž d8 a nikdo ji nekryje.');
    expect(hangs(t)).toBe(true);
  });

  it('nevhodné úlohy se nepoužijí', () => {
    // bez úvodního tahu
    expect(lineEndTask({ ...BACK_RANK, pre: undefined })).toBeNull();
    // sudá délka (poslední slovo by měl soupeř) a moc krátká varianta
    expect(lineEndTask({ ...BACK_RANK, moves: ['d2d8', 'e8d8'] })).toBeNull();
    expect(lineEndTask({ ...BACK_RANK, moves: ['d2d8'] })).toBeNull();
    // tah řešitele bez šachu a braní (Vd2–d7) – varianta není vynucená
    expect(lineEndTask({ ...BACK_RANK, moves: ['d2d7', 'e8e7', 'd7e7'] })).toBeNull();
    // nelegální tah
    expect(lineEndTask({ ...BACK_RANK, moves: ['d2d8', 'e8d8', 'd1h5'] })).toBeNull();
  });
});

describe('kolo a statistika', () => {
  const raw = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as [string, string, string, number, string][];
  const puzzles = raw.map(([id, fen, moves, rating]) => {
    const m = moves.split(' ');
    return { id, fen, pre: m[0], moves: m.slice(1), rating };
  });

  it('kolo z databáze: 8 variant, nejvýš třetina matů, něco visí aspoň jednou, od kratších', () => {
    for (const seed of [1, 2, 3]) {
      const tasks = pickLineEndTasks(puzzles, 1500, LINEEND_ROUNDS, seeded(seed));
      expect(tasks).toHaveLength(LINEEND_ROUNDS);
      expect(new Set(tasks.map((t) => t.id)).size).toBe(LINEEND_ROUNDS);
      expect(tasks.filter((t) => t.ending === 'mat').length).toBeLessThanOrEqual(3);
      expect(tasks.some(hangs)).toBe(true);
      for (let i = 1; i < tasks.length; i++) expect(tasks[i].moves.length).toBeGreaterThanOrEqual(tasks[i - 1].moves.length);
      for (const t of tasks) {
        expect(t.moves.length % 2).toBe(1);
        expect(t.questions.length).toBeGreaterThanOrEqual(2);
        for (const q of t.questions) {
          const ids = q.options.map((o) => o.id);
          expect(new Set(ids).size).toBe(ids.length);
          expect(ids.filter((id) => id === q.correct)).toHaveLength(1);
        }
      }
    }
  });

  it('souhrn, rada a statistika', () => {
    const s = summarizeLineEnd([
      { answers: { material: true, end: true, hang: true } },
      { answers: { material: false, end: true, hang: true } },
      { answers: { material: false, end: true } },
    ]);
    expect(s).toMatchObject({ lines: 3, perfect: 1, questions: 8, correct: 6 });
    expect(s.byKind).toEqual({ material: { ok: 1, n: 3 }, end: { ok: 3, n: 3 }, hang: { ok: 2, n: 2 } });
    expect(lineEndAdvice(s)).toContain('materiálu');
    const partial = addLineEndRound(EMPTY_LINEEND, s, '2026-12-20T10:00:00.000Z');
    expect(partial.newBest).toBe(false);
    expect(partial.stats).toMatchObject({ best: 0, sessions: 1, lines: 3, correct: 6 });
    const full = summarizeLineEnd(Array.from({ length: 8 }, () => ({ answers: { material: true, end: true } })));
    const r = addLineEndRound(partial.stats, full, '2026-12-21T10:00:00.000Z');
    expect(r.newBest).toBe(true);
    expect(r.stats).toMatchObject({ best: 8, sessions: 2, lines: 11, perfect: 9 });
    expect(r.stats.byKind.material).toEqual({ ok: 9, n: 11 });
    expect(r.stats.log).toHaveLength(2);
    expect(lineEndAdvice(full)).toContain('Bezchybné');
    expect(EMPTY_LINEEND.byKind.material.n).toBe(0);
  });

  it('synchronizace: součty se sečtou, rekord platí vyšší, historie kol se sjednotí', () => {
    const base = { ...EMPTY_LINEEND, best: 3, sessions: 1, questions: 24, log: [{ at: 'a', lines: 8 }] };
    const a = { ...base, best: 4, sessions: 2, questions: 48, log: [...base.log, { at: 'b', lines: 8 }] };
    const b = { ...base, best: 6, sessions: 3, questions: 72, byKind: { ...base.byKind, end: { ok: 5, n: 8 } }, log: [...base.log, { at: 'c', lines: 8 }, { at: 'd', lines: 8 }] };
    const m = JSON.parse(mergeValue('sachmat.lineend', JSON.stringify(a), JSON.stringify(b), JSON.stringify(base)));
    expect(m.best).toBe(6);
    expect(m.sessions).toBe(4);
    expect(m.questions).toBe(96);
    expect(m.byKind.end).toEqual({ ok: 5, n: 8 });
    expect(m.log.map((l: { at: string }) => l.at)).toEqual(['a', 'b', 'c', 'd']);
    // bez společného základu: vyšší hodnoty
    const m2 = JSON.parse(mergeValue('sachmat.lineend', JSON.stringify(a), JSON.stringify(b)));
    expect(m2.sessions).toBe(3);
    expect(m2.log).toHaveLength(4);
  });
});
