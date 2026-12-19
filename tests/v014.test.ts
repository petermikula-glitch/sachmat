import { describe, it, expect } from 'vitest';
import { verdictOf, forPlayer, pieceCount } from '../src/lib/tablebase';
import { FILTERS } from '../src/content/themes';
import { CHUNKED } from '../src/content/puzzles';
import { readFileSync } from 'node:fs';

describe('databáze koncovek', () => {
  it('kategorie z databáze na výhru / remízu / prohru', () => {
    expect(verdictOf('win')).toBe('win');
    expect(verdictOf('loss')).toBe('loss');
    expect(verdictOf('draw')).toBe('draw');
    // kvůli pravidlu 50 tahů se výhra nedá dotáhnout
    expect(verdictOf('cursed-win')).toBe('draw');
    expect(verdictOf('blessed-loss')).toBe('draw');
    expect(verdictOf('maybe-win')).toBeNull();
    expect(verdictOf('unknown')).toBeNull();
    expect(verdictOf(undefined)).toBeNull();
  });
  it('pohled hráče: soupeř na tahu prohrává = já vyhrávám', () => {
    expect(forPlayer('loss', 'b', 'w')).toBe('win');
    expect(forPlayer('win', 'b', 'w')).toBe('loss');
    expect(forPlayer('win', 'w', 'w')).toBe('win');
    expect(forPlayer('draw', 'b', 'w')).toBe('draw');
  });
  it('počet figur', () => {
    expect(pieceCount('8/8/8/4k3/8/8/8/4K2Q w - - 0 1')).toBe(3);
    expect(pieceCount('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(32);
  });
});

describe('nová témata úloh', () => {
  type Raw = [string, string, string, number, string];
  const base = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as Raw[];
  it('každé téma bez vlastní sady má dost úloh v základním výběru a ve svých sadách', () => {
    const extra = FILTERS.filter((f) => f.sets);
    expect(extra.map((f) => f.id)).toEqual(['zakladni-rada', 'utok-na-krale', 'promena', 'vezovky', 'pescovky', 'zugzwang']);
    for (const f of extra) {
      for (const s of f.sets!) expect(CHUNKED, `${f.id}: sada ${s}`).toContain(s);
      const has = (r: Raw) => r[4].split(' ').some((t) => f.themes.includes(t));
      const inBase = base.filter(has).length;
      let inSets = 0;
      for (const s of f.sets!) inSets += (JSON.parse(readFileSync(`public/data/puzzles/${s}.json`, 'utf8')) as Raw[]).filter(has).length;
      expect(inBase, `${f.id} v základním výběru`).toBeGreaterThanOrEqual(150);
      expect(inBase + inSets, `${f.id} celkem`).toBeGreaterThanOrEqual(400);
    }
  });
  it('názvy témat jsou jedinečné', () => {
    expect(new Set(FILTERS.map((f) => f.id)).size).toBe(FILTERS.length);
    expect(new Set(FILTERS.map((f) => f.label)).size).toBe(FILTERS.length);
  });
});

import { addDiagnosis, diagHistoryOf, compareDiagnoses, retestDue, daysSinceDiagnosis, AREAS, type CourseState, type Diagnosis } from '../src/lib/courseutil';
import { mergeValue } from '../src/lib/sync';

describe('opakovaný test', () => {
  const diag = (date: string, rating: number, ok: number): Diagnosis => ({
    date,
    rating,
    level: 1,
    areas: { pozornost: { ok, n: 3 }, dvojity: { ok: 1, n: 3 } },
    eval: { ok: 3, n: 6 },
  });
  it('ukládá všechny testy, jeden na den, a starší data doplní', () => {
    const c: CourseState = { lessons: {}, diagnosis: diag('2026-10-01', 1000, 1) };
    expect(diagHistoryOf(c).map((d) => d.date)).toEqual(['2026-10-01']);
    addDiagnosis(c, diag('2026-11-01', 1100, 2));
    addDiagnosis(c, diag('2026-11-01', 1150, 3));
    expect(c.diagHistory!.map((d) => d.rating)).toEqual([1000, 1150]);
    expect(c.diagnosis!.rating).toBe(1150);
    for (let i = 0; i < 20; i++) addDiagnosis(c, diag(`2027-01-${String(i + 1).padStart(2, '0')}`, 1200 + i, 2));
    expect(c.diagHistory).toHaveLength(12);
    expect(c.diagHistory!.at(-1)!.date).toBe('2027-01-20');
  });
  it('porovná oblasti dvou testů', () => {
    const ch = compareDiagnoses(diag('2026-10-01', 1000, 1), diag('2026-11-01', 1100, 3), AREAS);
    expect(ch.find((x) => x.id === 'pozornost')).toMatchObject({ before: 33, now: 100, dir: 1 });
    expect(ch.find((x) => x.id === 'dvojity')).toMatchObject({ dir: 0 });
    expect(ch.find((x) => x.id === 'eval')).toMatchObject({ before: 50, now: 50 });
  });
  it('kontrolní test je na řadě po čtyřech týdnech', () => {
    const c = { diagnosis: diag('2026-11-20', 1000, 1) };
    expect(daysSinceDiagnosis(c, '2026-12-19')).toBe(29);
    expect(retestDue(c, '2026-12-19')).toBe(true);
    expect(retestDue(c, '2026-12-10')).toBe(false);
    expect(retestDue({}, '2026-12-10')).toBe(false);
  });
  it('synchronizace historii testů sjednotí', () => {
    const a = { lessons: {}, diagnosis: diag('2026-11-01', 1100, 2), diagHistory: [diag('2026-10-01', 1000, 1), diag('2026-11-01', 1100, 2)] };
    const b = { lessons: {}, diagnosis: diag('2026-12-01', 1200, 3) };
    const out = JSON.parse(mergeValue('sachmat.course', JSON.stringify(a), JSON.stringify(b)));
    expect(out.diagHistory.map((d: Diagnosis) => d.date)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
    expect(out.diagnosis.date).toBe('2026-12-01');
  });
});
