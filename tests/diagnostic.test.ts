// Vstupní / kontrolní test: každý test má jiné úlohy a pozice, rozdělaný test se obnoví stejný.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  addDiagnosis,
  diagCountOf,
  diagUsedOf,
  diagnosticPuzzles,
  drawDiagnostic,
  markDiagnosticUsed,
  pickIndexes,
  DIAG_EVALS,
  type CourseState,
  type Diagnosis,
} from '../src/lib/courseutil';
import { seeded } from '../src/lib/drillutil';
import { pickFresh } from '../src/content/positions';
import { mergeValue } from '../src/lib/sync';
import type { Puzzle } from '../src/content/puzzles';

type Raw = [string, string, string, number, string];
const ALL: Puzzle[] = (JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as Raw[]).map(([id, fen, moves, rating, themes]) => {
  const m = moves.split(' ');
  return { id, fen, pre: m[0], moves: m.slice(1), rating, tags: themes.split(' '), source: 'lichess' as const };
});
const EVALS = (JSON.parse(readFileSync('public/data/positions.json', 'utf8')) as { eval: unknown[] }).eval.length;

const diag = (date: string, rating = 1200): Diagnosis => ({ date, rating, level: 2, areas: {}, eval: { ok: 3, n: 6 } });
const ids = (d: ReturnType<typeof drawDiagnostic>) => d.puzzles.map((p) => p.puzzle.id);
const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n * 28)).toISOString().slice(0, 10);

/** Projde celý test tak, jak to dělá obrazovka: vylosuje sadu, všechno zapíše jako viděné a uloží výsledek. */
function runTest(c: CourseState, date: string, seen: string[] = []) {
  const d = drawDiagnostic(c, ALL, EVALS, seen);
  c.diagUsed ??= diagUsedOf(c, ALL, EVALS);
  markDiagnosticUsed(c, ids(d), d.evals);
  addDiagnosis(c, diag(date));
  return d;
}

describe('každý test je jiný', () => {
  it('první test: 18 úloh (6 oblastí × 3 obtížnosti) a 6 pozic', () => {
    const d = drawDiagnostic({ lessons: {} }, ALL, EVALS);
    expect(d.puzzles).toHaveLength(18);
    expect(new Set(ids(d)).size).toBe(18);
    expect(d.evals).toHaveLength(DIAG_EVALS);
    expect(new Set(d.evals).size).toBe(DIAG_EVALS);
    // od lehčích k těžším
    const r = d.puzzles.map((p) => p.puzzle.rating);
    expect(Math.max(...r.slice(0, 6))).toBeLessThan(Math.min(...r.slice(12)));
  });

  it('dva testy po sobě nemají společnou úlohu ani pozici', () => {
    const c: CourseState = { lessons: {} };
    const a = runTest(c, day(0));
    const b = runTest(c, day(1));
    expect(ids(b).filter((id) => ids(a).includes(id))).toEqual([]);
    expect(b.evals.filter((i) => a.evals.includes(i))).toEqual([]);
    expect(b.puzzles).toHaveLength(18);
    expect(b.evals).toHaveLength(DIAG_EVALS);
  });

  it('dvanáct testů za sebou: nic se neopakuje a obtížnost zůstává ve stejných pásmech', () => {
    const c: CourseState = { lessons: {} };
    const seenP = new Set<string>();
    const seenE = new Set<number>();
    for (let t = 0; t < 12; t++) {
      const d = runTest(c, day(t));
      for (const p of d.puzzles) {
        expect(seenP.has(p.puzzle.id), `úloha ${p.puzzle.id} v testu ${t + 1} už byla`).toBe(false);
        seenP.add(p.puzzle.id);
      }
      for (const i of d.evals) {
        expect(seenE.has(i), `pozice ${i} v testu ${t + 1} už byla`).toBe(false);
        seenE.add(i);
      }
      const r = d.puzzles.map((p) => p.puzzle.rating).sort((x, y) => x - y);
      expect(r[0]).toBeGreaterThanOrEqual(800);
      expect(r[17]).toBeLessThanOrEqual(1800);
    }
    expect(seenP.size).toBe(12 * 18);
    expect(diagCountOf(c)).toBe(12);
  });

  it('dva testy ve stejný den: historie má jeden záznam, ale sada je i tak nová', () => {
    const c: CourseState = { lessons: {} };
    const a = runTest(c, '2026-12-22');
    const b = runTest(c, '2026-12-22');
    expect(c.diagHistory).toHaveLength(1);
    expect(diagCountOf(c)).toBe(2);
    expect(ids(b).filter((id) => ids(a).includes(id))).toEqual([]);
    const third = drawDiagnostic(c, ALL, EVALS);
    expect(ids(third).filter((id) => [...ids(a), ...ids(b)].includes(id))).toEqual([]);
  });

  it('úlohy, které hráč zná z tréninku, se do testu nedostanou', () => {
    const first = drawDiagnostic({ lessons: {} }, ALL, EVALS);
    const known = ids(first).slice(0, 5);
    const d = drawDiagnostic({ lessons: {} }, ALL, EVALS, known);
    expect(ids(d).filter((id) => known.includes(id))).toEqual([]);
    expect(d.puzzles).toHaveLength(18);
  });

  it('starší data bez seznamu použitých: dopočítá se tehdejší (vždy stejná) sada a nový test ji vynechá', () => {
    // přesně to, co testy losovaly před zavedením střídání
    const oldPuzzles = diagnosticPuzzles(ALL).map((p) => p.puzzle.id);
    const oldEvals = pickFresh(Array.from({ length: EVALS }, (_, i) => i), new Set(), 6, seeded(7)).map((x) => x.index);
    const c: CourseState = { lessons: {}, diagnosis: diag('2026-11-01'), diagHistory: [diag('2026-10-01'), diag('2026-11-01')] };
    expect(diagCountOf(c)).toBe(2);
    expect(diagUsedOf(c, ALL, EVALS)).toEqual({ puzzles: oldPuzzles, evals: oldEvals });
    const d = drawDiagnostic(c, ALL, EVALS);
    expect(ids(d).filter((id) => oldPuzzles.includes(id))).toEqual([]);
    expect(d.evals.filter((i) => oldEvals.includes(i))).toEqual([]);
    // úplně první test nového hráče je ta původní sada
    expect(ids(drawDiagnostic({ lessons: {} }, ALL, EVALS))).toEqual(oldPuzzles);
    expect(drawDiagnostic({ lessons: {} }, ALL, EVALS).evals).toEqual(oldEvals);
  });

  it('když už nové pozice nejsou, losuje se ze všech (test nikdy nezůstane bez pozic)', () => {
    expect(pickIndexes(8, new Set([0, 1, 2, 3, 4]), 6, seeded(1))).toHaveLength(6);
    expect(pickIndexes(0, new Set(), 6, seeded(1))).toEqual([]);
  });
});

describe('rozdělaný test', () => {
  /** rozdělaný test, jak ho ukládá obrazovka (sachmat.resume → JSON) */
  const saveRun = (d: ReturnType<typeof drawDiagnostic>, i: number) =>
    JSON.stringify({ items: [...d.puzzles.map((p) => ({ kind: 'puzzle', area: p.area, puzzle: p.puzzle })), ...d.evals.map((index) => ({ kind: 'eval', index }))], i });
  const itemIds = (raw: string) => (JSON.parse(raw).items as { kind: string; puzzle?: Puzzle; index?: number }[]).map((it) => (it.kind === 'puzzle' ? it.puzzle!.id : `e${it.index}`));

  it('pokračování obnoví přesně tu samou sadu, i když se mezitím změnil stav kurzu', () => {
    const c: CourseState = { lessons: {} };
    runTest(c, day(0));
    const d = drawDiagnostic(c, ALL, EVALS);
    const saved = saveRun(d, 7);
    // obrazovka průběžně zapisuje, co hráč viděl (0…7) – a hráč mezitím řeší úlohy v tréninku
    markDiagnosticUsed(c, ids(d).slice(0, 8), []);
    expect(itemIds(saved)).toEqual([...ids(d), ...d.evals.map((i) => `e${i}`)]);
    expect(JSON.parse(saved).i).toBe(7);
  });

  it('stejný stav kurzu dá stejnou sadu (ztracená rozdělaná práce před první otázkou)', () => {
    const c: CourseState = { lessons: {} };
    runTest(c, day(0));
    const a = drawDiagnostic(c, ALL, EVALS);
    const b = drawDiagnostic(JSON.parse(JSON.stringify(c)), ALL, EVALS);
    expect(ids(b)).toEqual(ids(a));
    expect(b.evals).toEqual(a.evals);
  });

  it('„Začít znovu“: co hráč v rozdělaném testu už viděl, nová sada nepoužije', () => {
    const c: CourseState = { lessons: {} };
    const a = drawDiagnostic(c, ALL, EVALS);
    c.diagUsed ??= diagUsedOf(c, ALL, EVALS);
    const shown = ids(a).slice(0, 6);
    markDiagnosticUsed(c, shown, []);
    const b = drawDiagnostic(c, ALL, EVALS);
    expect(ids(b).filter((id) => shown.includes(id))).toEqual([]);
    expect(b.puzzles).toHaveLength(18);
    // test nebyl dokončen, takže se nepočítá
    expect(diagCountOf(c)).toBe(0);
  });
});

describe('použité položky přežijí synchronizaci', () => {
  const m = (local: unknown, remote: unknown) => JSON.parse(mergeValue('sachmat.course', JSON.stringify(local), JSON.stringify(remote))) as CourseState;

  it('sjednocení použitých úloh a pozic, vyšší počet testů', () => {
    const out = m(
      { lessons: {}, diagCount: 2, diagUsed: { puzzles: ['a', 'b'], evals: [1, 2] }, diagnosis: diag('2026-12-01') },
      { lessons: {}, diagCount: 3, diagUsed: { puzzles: ['b', 'c'], evals: [2, 3] }, diagnosis: diag('2026-12-09') },
    );
    expect(out.diagCount).toBe(3);
    expect([...out.diagUsed!.puzzles].sort()).toEqual(['a', 'b', 'c']);
    expect([...out.diagUsed!.evals].sort()).toEqual([1, 2, 3]);
  });

  it('jedno zařízení ještě nic neukládá: údaje z druhého zůstanou', () => {
    const withUsed = { lessons: {}, diagCount: 1, diagUsed: { puzzles: ['a'], evals: [5] } };
    for (const out of [m(withUsed, { lessons: {} }), m({ lessons: {} }, withUsed)]) {
      expect(out.diagCount).toBe(1);
      expect(out.diagUsed).toEqual({ puzzles: ['a'], evals: [5] });
    }
    expect(m({ lessons: {} }, { lessons: {} }).diagUsed).toBeUndefined();
  });

  it('dva testy na dvou zařízeních: po sloučení třetí test nepoužije nic z obou', () => {
    const base: CourseState = { lessons: {} };
    const a: CourseState = JSON.parse(JSON.stringify(base));
    const b: CourseState = JSON.parse(JSON.stringify(base));
    const da = runTest(a, '2026-12-01');
    const db = runTest(b, '2026-12-02', ids(da).slice(0, 9)); // jiná sada (druhé zařízení zná část úloh z tréninku)
    const merged = m(a, b);
    const next = drawDiagnostic(merged, ALL, EVALS);
    expect(ids(next).filter((id) => [...ids(da), ...ids(db)].includes(id))).toEqual([]);
    expect(next.evals.filter((i) => [...da.evals, ...db.evals].includes(i))).toEqual([]);
  });

  it('seznam použitých neroste donekonečna', () => {
    const c: CourseState = { lessons: {} };
    markDiagnosticUsed(c, Array.from({ length: 500 }, (_, i) => `p${i}`), Array.from({ length: 300 }, (_, i) => i));
    expect(c.diagUsed!.puzzles).toHaveLength(400);
    expect(c.diagUsed!.puzzles.at(-1)).toBe('p499');
    expect(c.diagUsed!.evals).toHaveLength(240);
  });
});
