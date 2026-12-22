// Obsah kurzu: 24 lekcí, platné příklady, témata úloh, odkazy do knížky a na cvičení.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { LESSONS, LEVELS } from '../src/content/curriculum';
import { BOOK } from '../src/content/book';
import { selectPuzzles } from '../src/lib/courseutil';
import type { Puzzle } from '../src/content/puzzles';

const raw: [string, string, string, number, string][] = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8'));
const base: Puzzle[] = raw.map(([id, fen, moves, rating, tags]) => ({ id, fen, moves: moves.split(' '), rating, tags: tags.split(' '), source: 'lichess' }) as Puzzle);
const ROUTES = ['#/trenink/propocet', '#/trenink/hodnoceni', '#/trenink/technika', '#/trenink/hadej', '#/trenink/datel', '#/trenink/strazce', '#/trenink/koncovky', '#/trenink/plany', '#/trenink/typicke', '#/trenink/bourka', '#/trenink/chyby', '#/ulohy', '#/hra'];

describe('kurz', () => {
  it('3 úrovně × 8 lekcí, unikátní id', () => {
    expect(LEVELS.map((l) => l.level)).toEqual([1, 2, 3]);
    expect(LESSONS).toHaveLength(24);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(24);
    for (const lv of [1, 2, 3]) expect(LESSONS.filter((l) => l.level === lv)).toHaveLength(8);
    // úrovně jdou po sobě
    const levels = LESSONS.map((l) => l.level);
    expect([...levels].sort()).toEqual(levels);
  });
  for (const l of LESSONS) {
    it(`lekce ${l.id}`, () => {
      expect(l.title.length).toBeGreaterThan(2);
      expect(l.text.length).toBeGreaterThan(150);
      expect(l.steps.length).toBeGreaterThanOrEqual(2);
      // příklad se dá zahrát
      const c = new Chess(l.example.fen);
      for (const m of l.example.moves) expect(() => c.move(m), `${l.id}: ${m}`).not.toThrow();
      if (l.read) expect(BOOK.some((b) => b.id === l.read!.chapter), `${l.id}: kapitola ${l.read.chapter}`).toBe(true);
      expect(l.rating[0]).toBeLessThan(l.rating[1]);
      if (l.practice.kind === 'puzzles') {
        expect(selectPuzzles(base, l.practice.themes, l.rating, l.practice.count, 1)).toHaveLength(l.practice.count);
      } else {
        expect(ROUTES.some((r) => l.practice.kind === 'drill' && l.practice.href.startsWith(r)), `${l.id}: ${l.practice.href}`).toBe(true);
      }
      if (l.test.kind === 'puzzles') {
        const [lo, hi] = l.rating;
        expect(selectPuzzles(base, l.test.themes, [Math.round((lo + hi) / 2) - 50, hi + 50], l.test.count, 2)).toHaveLength(l.test.count);
      }
      expect(l.test.pass).toBeLessThanOrEqual(l.test.count);
      expect(l.test.pass).toBeGreaterThan(l.test.count / 2);
    });
  }
});

import { LESSONS as ALL_LESSONS } from '../src/content/curriculum';
import { PLAN_PUZZLES as ALL_PLANS } from '../src/content/plans';
describe('testy strategických lekcí zkoušejí, co lekce učí', () => {
  it('lekce o struktuře a o plánu se testují strategickými úlohami na svá témata, a je jich dost na víc pokusů', () => {
    const planned = ALL_LESSONS.filter((l) => l.test.kind === 'plans');
    expect(planned.map((l) => l.title)).toEqual(['Pěšcová struktura a slabá pole', 'Plán ve střední hře', 'Realizace výhody']);
    for (const l of planned) {
      if (l.test.kind !== 'plans') continue;
      const pool = ALL_PLANS.filter((p) => p.theme && (l.test as { themes: string[] }).themes.includes(p.theme));
      expect(pool.length, l.title).toBeGreaterThanOrEqual(l.test.count * 2);
      expect(l.test.pass).toBeLessThanOrEqual(l.test.count);
    }
    // lekce o hodnocení pozice se dál testuje hodnocením pozic – to je přesně to, co učí
    expect(ALL_LESSONS.filter((l) => l.test.kind === 'eval')).toHaveLength(1);
  });
});
