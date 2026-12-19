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
