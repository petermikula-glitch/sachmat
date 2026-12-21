// „Lidský“ soupeř: kniha zahájení a výběr tahu podle síly.
import { describe, it, expect } from 'vitest';
import { bookBand, bookMove, chooseHumanMove, temperature, type Book } from '../src/lib/human';
import type { Line } from '../src/lib/engine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('kniha zahájení', () => {
  const book: Book = { '': [['e4', 70], ['d4', 30]], 'e4 e5': [['Nf3', 10]] };
  it('vybírá podle četnosti', () => {
    expect(bookMove(book, START, [], () => 0.1)).toBe('e2e4');
    expect(bookMove(book, START, [], () => 0.95)).toBe('d2d4');
    expect(bookMove(book, START, ['e2e4', 'e7e5'], () => 0.5)).toBe('g1f3');
  });
  it('mimo knihu nebo z jiné výchozí pozice vrací null', () => {
    expect(bookMove(book, START, ['e2e4', 'c7c5'])).toBeNull();
    expect(bookMove(book, '4k3/8/8/8/8/8/8/4K3 w - - 0 1', [])).toBeNull();
  });
  it('pásma ratingu', () => {
    expect(bookBand(600)).toBe(900);
    expect(bookBand(1300)).toBe(1200);
    expect(bookBand(2500)).toBe(1800);
  });
});

describe('výběr tahu jako člověk', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
  const lines: Line[] = [
    { score: { cp: 30 }, pv: ['b8c6'], depth: 10 },
    { score: { cp: 60 }, pv: ['d7d6'], depth: 10 },
    { score: { cp: 400 }, pv: ['f7f6'], depth: 10 },
  ];
  it('silnější hráč chybuje méně', () => {
    expect(temperature(800)).toBeGreaterThan(temperature(1800));
    const count = (rating: number) => {
      let bad = 0;
      for (let i = 0; i < 400; i++) if (chooseHumanMove(fen, lines, 'b', rating, undefined, () => i / 400) === 'f7f6') bad++;
      return bad;
    };
    expect(count(700)).toBeGreaterThan(count(2000));
    expect(count(2000)).toBe(0);
  });
  it('mat jedním tahem nepustí', () => {
    const mate: Line[] = [
      { score: { mate: -1 }, pv: ['d8h4'], depth: 10 },
      { score: { cp: 0 }, pv: ['b8c6'], depth: 10 },
    ];
    for (let i = 0; i < 20; i++) expect(chooseHumanMove(fen, mate, 'b', 600, undefined, () => i / 20)).toBe('d8h4');
  });
});

describe('data knihy z Lichess', () => {
  it('všechny tahy v knize jsou legální', async () => {
    const { readFileSync } = await import('node:fs');
    const { Chess } = await import('chess.js');
    for (const band of [900, 1200, 1500, 1800]) {
      const book: Book = JSON.parse(readFileSync(`public/data/book/${band}.json`, 'utf8'));
      expect(book[''].length).toBeGreaterThan(3);
      for (const [key, moves] of Object.entries(book)) {
        const c = new Chess();
        for (const s of key ? key.split(' ') : []) c.move(s);
        for (const [s] of moves) expect(() => new Chess(c.fen()).move(s)).not.toThrow();
      }
    }
  }, 180_000);
});
