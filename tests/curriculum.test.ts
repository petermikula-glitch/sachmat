// Obsah kurzu: 34 lekcí (části 1–3 po 8, část 4 má 10), platné příklady, témata úloh, odkazy do knížky a na cvičení.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { LESSONS, LEVELS } from '../src/content/curriculum';
import { BOOK } from '../src/content/book';
import { selectPuzzles } from '../src/lib/courseutil';
import type { Puzzle } from '../src/content/puzzles';

const raw: [string, string, string, number, string][] = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8'));
const base: Puzzle[] = raw.map(([id, fen, moves, rating, tags]) => ({ id, fen, moves: moves.split(' '), rating, tags: tags.split(' '), source: 'lichess' }) as Puzzle);
const ROUTES = ['#/trenink/najdi-plan', '#/trenink/propocet', '#/trenink/hodnoceni', '#/trenink/technika', '#/trenink/hadej', '#/trenink/datel', '#/trenink/strazce', '#/trenink/koncovky', '#/trenink/plany', '#/trenink/typicke', '#/trenink/bourka', '#/trenink/chyby', '#/ulohy', '#/hra'];

describe('kurz', () => {
  it('4 úrovně (8 + 8 + 8 + 10 lekcí), unikátní id', () => {
    expect(LEVELS.map((l) => l.level)).toEqual([1, 2, 3, 4]);
    expect(LESSONS).toHaveLength(34);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(34);
    for (const lv of [1, 2, 3]) expect(LESSONS.filter((l) => l.level === lv)).toHaveLength(8);
    // část 4: osm lekcí taktiky a koncovek + dvě strategické
    expect(LESSONS.filter((l) => l.level === 4)).toHaveLength(10);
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
import { masterPlansFor } from '../src/lib/planLike';
describe('testy strategických lekcí zkoušejí, co lekce učí', () => {
  it('lekce o struktuře a o plánu se testují strategickými úlohami na svá témata, a je jich dost na víc pokusů', () => {
    const planned = ALL_LESSONS.filter((l) => l.test.kind === 'plans');
    expect(planned.map((l) => l.title)).toEqual(['Pěšcová struktura a slabá pole', 'Plán ve střední hře', 'Realizace výhody', 'Plán podle pěšcové struktury', 'Zavřený střed: kam míří řetěz']);
    for (const l of planned) {
      if (l.test.kind !== 'plans') continue;
      // strategické lekce části 4 berou pozice z velmistrovských partií podle struktury
      const pool = l.test.structures ? masterPlansFor(l.test.structures) : ALL_PLANS.filter((p) => p.theme && (l.test as { themes: string[] }).themes.includes(p.theme));
      expect(pool.length, l.title).toBeGreaterThanOrEqual(l.test.count * 2);
      expect(l.test.pass).toBeLessThanOrEqual(l.test.count);
    }
    // lekce o hodnocení pozice se dál testuje hodnocením pozic – to je přesně to, co učí
    expect(ALL_LESSONS.filter((l) => l.test.kind === 'eval')).toHaveLength(1);
  });
});

describe('test lekce Obrana horší pozice', () => {
  it('úlohy na obranu jsou platné: tahy povolené, nejlepší obrana mezi správnými, past ne', async () => {
    const { DEFEND_TASKS } = await import('../src/content/defendTest');
    const { Chess } = await import('chess.js');
    const lesson = ALL_LESSONS.find((l) => l.id === 'obrana-horsi-pozice')!;
    expect(lesson.test).toMatchObject({ kind: 'defend' });
    // dost pozic na víc pokusů bez opakování
    expect(DEFEND_TASKS.length).toBeGreaterThanOrEqual(lesson.test.count * 2);
    expect(new Set(DEFEND_TASKS.map((t) => t.id)).size).toBe(DEFEND_TASKS.length);
    for (const t of DEFEND_TASKS) {
      const legal = new Chess(t.fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
      for (const u of [...t.ok, t.trap]) expect(legal, `${t.id} ${u}`).toContain(u);
      expect(t.ok, t.id).toContain(t.best);
      expect(t.ok.length, t.id).toBeLessThanOrEqual(3);
      expect(t.ok, t.id).not.toContain(t.trap);
      // hráč stojí hůř, ale ne beznadějně; past pozici znatelně zhorší
      expect(t.cp, t.id).toBeLessThan(0);
      expect(t.cp, t.id).toBeGreaterThan(-350);
      expect(t.cp - t.trapCp, t.id).toBeGreaterThanOrEqual(120);
    }
  });
});

