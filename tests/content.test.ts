// Kontrola obsahu: všechny pozice, tahy a řešení musí být legální podle chess.js.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { readFileSync, readdirSync } from 'node:fs';
import { BOOK, PARTS } from '../src/content/book';
import { QUIZZES } from '../src/content/quizzes';
import { GLOSSARY } from '../src/content/glossary';
import { FAMOUS_GAMES } from '../src/content/games';
import { PLAN_PUZZLES } from '../src/content/plans';
import { TYPICAL } from '../src/content/typical';
import { REPERTOIRES } from '../src/content/repertoire';
import { OWN_PUZZLES } from '../src/content/puzzles';
import { ENDGAMES } from '../src/content/endgames';

const SQ = /^[a-h][1-8]$/;
const uci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const clean = (s: string) => s.replace(/[+#!?]/g, '');

function play(fen: string | undefined, moves: string[] = []): Chess {
  const c = fen ? new Chess(fen) : new Chess();
  for (const m of moves) c.move(m);
  return c;
}

describe('knížka', () => {
  it('má unikátní kapitoly a všechny jsou v nějaké části', () => {
    const ids = BOOK.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const inParts = PARTS.flatMap((p) => p.ids);
    expect(new Set(inParts)).toEqual(new Set(ids));
  });

  for (const ch of BOOK) {
    it(`kapitola ${ch.id}: diagramy, kvízy a volby jsou platné`, () => {
      for (const b of ch.blocks) {
        if (b.t === 'board') {
          const c = play(b.fen, b.moves);
          for (const m of b.line ?? []) c.move(m);
          const last = (b.line ?? []).at(-1) ?? '';
          if (last.endsWith('#')) expect(c.isCheckmate(), `${ch.id}: ${b.caption}`).toBe(true);
          for (const a of b.arrows ?? []) for (const s of a.slice(0, 2)) expect(s).toMatch(SQ);
        } else if (b.t === 'quiz') {
          const c = play(b.fen, b.moves);
          expect(b.solution.length).toBeGreaterThan(0);
          for (const m of b.solution) expect(() => c.move(m), `${ch.id}: ${b.question} – ${m}`).not.toThrow();
        } else if (b.t === 'choice') {
          expect(b.correct).toBeGreaterThanOrEqual(0);
          expect(b.correct).toBeLessThan(b.options.length);
          if (b.fen || b.moves) play(b.fen, b.moves);
        }
      }
    });
  }
});

describe('závěrečné kvízy kapitol', () => {
  it('každá kapitola má kvíz', () => {
    for (const ch of BOOK) expect(QUIZZES[ch.id]?.length, ch.id).toBeGreaterThan(0);
  });
  for (const [id, blocks] of Object.entries(QUIZZES)) {
    it(`kvíz ${id}`, () => {
      expect(BOOK.some((c) => c.id === id)).toBe(true);
      for (const b of blocks) {
        if (b.t === 'quiz') {
          const c = play(b.fen, b.moves);
          for (const m of b.solution) expect(() => c.move(m), `${id}: ${b.question} – ${m}`).not.toThrow();
        } else if (b.t === 'choice') {
          expect(b.correct).toBeLessThan(b.options.length);
          if (b.fen || b.moves) play(b.fen, b.moves);
        } else throw new Error(`neočekávaný blok ${b.t} v kvízu ${id}`);
      }
    });
  }
});

describe('slovníček', () => {
  it('má unikátní id a odkazy na existující kapitoly', () => {
    const ids = GLOSSARY.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of GLOSSARY) {
      expect(t.def.length).toBeGreaterThan(10);
      if (t.chapter) expect(BOOK.some((c) => c.id === t.chapter), `${t.id} → ${t.chapter}`).toBe(true);
    }
  });
});

describe('slavné partie', () => {
  for (const g of FAMOUS_GAMES) {
    it(`${g.id}: tahy, poznámky a zastávky`, () => {
      const c = new Chess();
      const fens = [c.fen()];
      for (const m of g.moves) {
        c.move(m);
        fens.push(c.fen());
      }
      // poznámka notes[i] patří k tahu moves[i]
      for (const k of Object.keys(g.notes)) expect(Number(k)).toBeLessThan(g.moves.length);
      for (const s of g.stops) {
        // zastávka je před tahem moves[ply] – na tahu musí být strana, za kterou hrajeme
        expect(s.ply).toBeGreaterThanOrEqual(0);
        expect(s.ply).toBeLessThan(g.moves.length);
        const turn = new Chess(fens[s.ply]).turn();
        expect(turn).toBe(g.orientation === 'white' ? 'w' : 'b');
        expect(s.answer.map(clean)).toContain(clean(g.moves[s.ply]));
        for (const a of s.answer) expect(() => new Chess(fens[s.ply]).move(a)).not.toThrow();
      }
    });
  }
});

describe('strategické úlohy a typické pozice', () => {
  it('plány: platná pozice a právě jedna správná možnost ze tří', () => {
    const ids = new Set<string>();
    for (const p of PLAN_PUZZLES) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      const c = new Chess(p.fen);
      expect(c.turn()).toBe(p.side);
      expect(p.options).toHaveLength(3);
      expect(p.options.filter((o) => o.correct)).toHaveLength(1);
      for (const a of p.arrows ?? []) for (const s of a.slice(0, 2)) expect(s).toMatch(SQ);
    }
  });
  it('typické pozice: platná pozice a plán', () => {
    for (const t of TYPICAL) {
      const c = new Chess(t.fen);
      expect(c.turn()).toBe(t.side);
      expect(c.isGameOver()).toBe(false);
      expect(t.plan.length).toBeGreaterThan(0);
    }
  });
});

describe('repertoár zahájení', () => {
  it('všechny varianty jsou legální a unikátní', () => {
    const ids = new Set<string>();
    for (const r of REPERTOIRES)
      for (const l of r.lines) {
        expect(ids.has(l.id), l.id).toBe(false);
        ids.add(l.id);
        expect(l.side).toBe(r.side);
        play(undefined, l.moves);
        for (const k of Object.keys(l.comments)) expect(Number(k)).toBeLessThan(l.moves.length);
      }
  });
});

describe('úlohy', () => {
  it('vlastní úlohy mají legální řešení', () => {
    for (const p of OWN_PUZZLES) {
      const c = new Chess(p.fen);
      for (const m of p.moves) expect(() => c.move(uci(m)), p.id).not.toThrow();
    }
  });
  it('rozšířená sada z databáze Lichess je platná', () => {
    const dir = 'public/data/puzzles';
    let n = 0;
    for (const f of [...readdirSync(dir).map((f) => `${dir}/${f}`), 'public/data/lichess-puzzles.json']) {
      const list = JSON.parse(readFileSync(f, 'utf8')) as [string, string, string, number, string][];
      expect(list.length).toBeGreaterThan(100);
      for (const [id, fen, moves, rating] of list) {
        const c = new Chess(fen);
        for (const m of moves.split(' ')) {
          try {
            c.move(uci(m));
          } catch {
            throw new Error(`${f} ${id}: nelegální tah ${m}`);
          }
        }
        expect(rating).toBeGreaterThan(300);
        n++;
      }
    }
    expect(n).toBeGreaterThan(30_000);
  });
  it('koncovky mají platné pozice', () => {
    for (const e of ENDGAMES) new Chess(e.fen);
  });
});

describe('názvy zahájení', () => {
  it('soubor obsahuje známá zahájení', () => {
    const d = JSON.parse(readFileSync('public/data/openings.json', 'utf8')) as Record<string, string>;
    expect(Object.keys(d).length).toBeGreaterThan(3000);
    const c = play(undefined, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    const key = c.fen().split(' ').slice(0, 2).join(' ');
    expect(d[key]).toMatch(/^C50\|/);
  });
});
