// „Co hrají hráči tvé úrovně“: pásmo knihy, kritická místa repertoáru, pokrytí (i vlastními variantami) a pasti.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { RepLine } from '../src/content/repertoire';
import { REPERTOIRES } from '../src/content/repertoire';
import { toRepLine, type CustomLine } from '../src/lib/repcustom';
import {
  criticalPoints,
  czLine,
  findTraps,
  hasResults,
  isCovered,
  levelBand,
  repPositions,
  sideScore,
  TRAP_MIN_GAMES,
  TRAP_MAX_SHARE,
  TRAP_MIN_OTHER_GAMES,
  type LevelBook,
} from '../src/lib/levelBook';

const line = (id: string, side: 'w' | 'b', moves: string): RepLine => ({ id, opening: id, side, moves: moves.split(' '), comments: {} });

// malá kniha: [tah, partie, výhry bílého, remízy]
const BOOK: LevelBook = {
  '': [
    ['e4', 1000, 520, 50],
    ['d4', 400, 200, 40],
  ],
  e4: [
    ['e5', 600, 300, 60],
    ['c5', 250, 120, 20],
    ['e6', 100, 50, 10],
    ['a6', 20, 15, 0],
  ],
  'e4 e5': [['Nf3', 500, 260, 40]],
  'e4 e5 Nf3': [
    ['Nc6', 300, 150, 30],
    ['d6', 100, 50, 10],
    // past: častý tah, po kterém bílý skóruje mnohem líp
    ['f6', 80, 64, 4],
  ],
  'e4 e5 Nf3 f6': [
    ['Nxe5', 50, 40, 2],
    ['Bc4', 25, 15, 2],
    ['d4', 5, 5, 0],
  ],
};

const ITAL = [line('a', 'w', 'e4 e5 Nf3 Nc6 Bc4'), line('b', 'w', 'e4 e5 Nf3 d6 d4')];

describe('pásmo knihy podle síly hráče', () => {
  it('bere nejbližší pásmo', () => {
    expect(levelBand(400)).toBe(900);
    expect(levelBand(1040)).toBe(900);
    expect(levelBand(1060)).toBe(1200);
    expect(levelBand(1340)).toBe(1200);
    expect(levelBand(1360)).toBe(1500);
    expect(levelBand(1700)).toBe(1800);
    expect(levelBand(2600)).toBe(1800);
  });
});

describe('statistika z knihy', () => {
  it('skóre strany z výher a remíz', () => {
    expect(sideScore(['e4', 100, 50, 10], 'w')).toBeCloseTo(0.55);
    expect(sideScore(['e4', 100, 50, 10], 'b')).toBeCloseTo(0.45);
    // starý formát knihy bez výsledků
    expect(sideScore(['e4', 100], 'w')).toBeNull();
    expect(hasResults(BOOK)).toBe(true);
    expect(hasResults({ '': [['e4', 5]] })).toBe(false);
  });

  it('česky zapsaná varianta', () => {
    expect(czLine(['e4', 'e5', 'Nf3', 'Nc6'])).toBe('1.e4 e5 2.Jf3 Jc6');
    expect(czLine(['Nd4'], 5)).toBe('3…Jd4');
    expect(czLine(['Bc4'], 4)).toBe('3.Sc4');
  });
});

describe('repertoár jako strom', () => {
  it('pozice se soupeřem na tahu a pokryté odpovědi', () => {
    const pos = repPositions(ITAL, 'w');
    const keys = pos.map((p) => p.path.join(' '));
    expect(keys).toEqual(['e4', 'e4 e5 Nf3', 'e4 e5 Nf3 Nc6 Bc4', 'e4 e5 Nf3 d6 d4']);
    const p = pos.find((x) => x.path.join(' ') === 'e4 e5 Nf3')!;
    expect([...p.covered].sort()).toEqual(['Nc6', 'd6']);
    expect(p.lineIds).toEqual(['a', 'b']);
  });

  it('za černého je kritické i základní postavení', () => {
    const pos = repPositions([line('c', 'b', 'e4 c6 d4 d5')], 'b');
    expect(pos.map((p) => p.path.join(' '))).toEqual(['', 'e4 c6', 'e4 c6 d4 d5']);
  });

  it('pokrytí počítá i s vlastní variantou', () => {
    const own: CustomLine = { id: 'moje-1', name: 'Proti f6', side: 'w', moves: ['e4', 'e5', 'Nf3', 'f6', 'Nxe5'], created: '2026-12-01', at: 1 };
    expect(isCovered(ITAL, 'w', ['e4', 'e5', 'Nf3'], 'f6')).toBe(false);
    expect(isCovered([...ITAL, toRepLine(own)], 'w', ['e4', 'e5', 'Nf3'], 'f6')).toBe(true);
  });
});

describe('kritická místa', () => {
  it('odpovědi podle četnosti s podílem, skóre a pokrytím', () => {
    const cps = criticalPoints(BOOK, ITAL, 'w');
    // nejčastější pozice první
    expect(cps.map((c) => c.path.join(' '))).toEqual(['e4', 'e4 e5 Nf3']);
    const first = cps[0];
    expect(first.total).toBe(970);
    expect(first.replies.map((r) => r.san)).toEqual(['e5', 'c5', 'e6']);
    expect(first.replies[0].share).toBeCloseTo(600 / 970);
    expect(first.replies[0].covered).toBe(true);
    expect(first.replies[1].covered).toBe(false);
    expect(first.replies[1].uci).toBe('c7c5');
    // a6 (2 %) je pod prahem – sloučí se do „ostatní“
    expect(first.otherShare).toBeCloseTo(20 / 970);
    // nepokryté a dost časté: c5 (26 %) a e6 (10 %)
    expect(first.uncovered.map((r) => r.san)).toEqual(['c5', 'e6']);
    expect(first.replies[0].score).toBeCloseTo((300 + 30) / 600);
  });

  it('vlastní varianta pokrytí doplní', () => {
    const cover = [...ITAL, line('moje-1', 'w', 'e4 c5 c3'), line('moje-2', 'w', 'e4 e6 d4')];
    const cps = criticalPoints(BOOK, ITAL, 'w', 8, cover);
    expect(cps[0].uncovered).toEqual([]);
    expect(cps[0].replies.every((r) => r.covered || r.share < 0.05)).toBe(true);
  });

  it('pozice s málo partiemi se nehlásí', () => {
    const small: LevelBook = { e4: [['e5', 30, 15, 3], ['c5', 15, 7, 1]] };
    expect(criticalPoints(small, ITAL, 'w')).toEqual([]);
  });

  it('funguje i se starou knihou bez výsledků (bez skóre)', () => {
    const old: LevelBook = Object.fromEntries(Object.entries(BOOK).map(([k, v]) => [k, v.map((m) => [m[0], m[1]])])) as LevelBook;
    const cps = criticalPoints(old, ITAL, 'w');
    expect(cps.length).toBe(2);
    expect(cps[0].replies[0].score).toBeNull();
    expect(cps[0].score).toBeNull();
    expect(findTraps(old, ITAL, 'w')).toEqual([]);
  });
});

describe('pasti', () => {
  it('častý tah s velkým výkyvem skóre je past, odpověď z knihy', () => {
    const traps = findTraps(BOOK, ITAL, 'w');
    expect(traps.length).toBe(1);
    const t = traps[0];
    expect(t.path.join(' ')).toBe('e4 e5 Nf3');
    expect(t.reply.san).toBe('f6');
    expect(t.reply.share).toBeCloseTo(80 / 480);
    expect(t.reply.score).toBeCloseTo((64 + 2) / 80);
    expect(t.othersScore).toBeCloseTo((150 + 15 + 50 + 5) / 400);
    expect(t.swing).toBeGreaterThan(0.2);
    // nejúspěšnější častá odpověď (d4 má jen 5 partií, to je pod prahem)
    expect(t.answer).toMatchObject({ san: 'Nxe5', uci: 'f3e5', fromRep: false, n: 50 });
    expect(t.lineId).toBeNull();
  });

  it('když past repertoár pokrývá, odpověď je z repertoáru a dá se trénovat', () => {
    const withAnswer = [...ITAL, line('c', 'w', 'e4 e5 Nf3 f6 Bc4')];
    const t = findTraps(BOOK, withAnswer, 'w')[0];
    expect(t.answer).toMatchObject({ san: 'Bc4', fromRep: true, n: 25 });
    expect(t.lineId).toBe('c');
  });

  it('prahy: málo partií, malý podíl nebo malý výkyv → žádná past', () => {
    const few: LevelBook = { ...BOOK, 'e4 e5 Nf3': [['Nc6', 300, 150, 30], ['d6', 100, 50, 10], ['f6', TRAP_MIN_GAMES - 1, 35, 1]] };
    expect(findTraps(few, ITAL, 'w')).toEqual([]);
    const rare: LevelBook = { ...BOOK, 'e4 e5 Nf3': [['Nc6', 3000, 1500, 300], ['d6', 1000, 500, 100], ['f6', 80, 64, 4]] };
    expect(findTraps(rare, ITAL, 'w')).toEqual([]);
    const flat: LevelBook = { ...BOOK, 'e4 e5 Nf3': [['Nc6', 300, 150, 30], ['d6', 100, 50, 10], ['f6', 80, 46, 4]] };
    expect(findTraps(flat, ITAL, 'w')).toEqual([]);
  });

  it('hlavní tah, nebo když ostatní odpovědi skoro nikdo nehraje → žádná past', () => {
    // f6 hraje 70 % soupeřů: to je hlavní tah, ne past
    const main: LevelBook = { ...BOOK, 'e4 e5 Nf3': [['f6', 700, 560, 20], ['Nc6', 200, 100, 20], ['d6', 100, 50, 10]] };
    expect(findTraps(main, ITAL, 'w')).toEqual([]);
    // podíl 50 % je ještě v pořádku…
    const half: LevelBook = { ...BOOK, 'e4 e5 Nf3': [['f6', 500, 400, 20], ['Nc6', 400, 200, 40], ['d6', 100, 50, 10]] };
    expect(findTraps(half, ITAL, 'w').map((t) => t.reply.san)).toEqual(['f6']);
    // …ale ostatní odpovědi musí mít dohromady aspoň TRAP_MIN_OTHER_GAMES partií
    const thin = (d6: number): LevelBook => ({ ...BOOK, 'e4 e5 Nf3': [['f6', 50, 40, 2], ['Nc6', 25, 12, 2], ['d6', d6, 7, 1]] });
    expect(findTraps(thin(TRAP_MIN_OTHER_GAMES - 26), ITAL, 'w')).toEqual([]);
    expect(findTraps(thin(TRAP_MIN_OTHER_GAMES - 25), ITAL, 'w').map((t) => t.reply.san)).toEqual(['f6']);
  });

  it('za černého se skóre počítá z pohledu černého', () => {
    const book: LevelBook = {
      '': [['e4', 1000, 500, 100], ['d4', 500, 250, 50], ['f3', 250, 60, 20]],
      e4: [['e5', 100, 50, 10]],
    };
    const t = findTraps(book, [line('x', 'b', 'e4 e5')], 'b');
    expect(t.map((x) => x.reply.san)).toEqual(['f3']);
    expect(t[0].reply.score).toBeCloseTo(1 - 70 / 250);
  });
});

describe('skutečná kniha', () => {
  it('kritická místa vestavěných repertoárů se najdou ve všech pásmech', () => {
    for (const band of [900, 1200, 1500, 1800]) {
      const book: LevelBook = JSON.parse(readFileSync(`public/data/book/${band}.json`, 'utf8'));
      for (const rep of REPERTOIRES) {
        const cps = criticalPoints(book, rep.lines, rep.side);
        expect(cps.length, `${band} ${rep.id}`).toBeGreaterThan(0);
        for (const c of cps) {
          const sum = c.replies.reduce((a, r) => a + r.share, 0) + c.otherShare;
          expect(sum).toBeCloseTo(1, 5);
        }
        // pasti (jen když kniha obsahuje výsledky) musí splnit prahy
        for (const t of findTraps(book, rep.lines, rep.side)) {
          expect(t.reply.share).toBeGreaterThanOrEqual(0.1);
          expect(t.reply.share).toBeLessThanOrEqual(TRAP_MAX_SHARE);
          expect(t.reply.n).toBeGreaterThanOrEqual(TRAP_MIN_GAMES);
          expect(t.swing).toBeGreaterThanOrEqual(0.08);
        }
      }
    }
  });
});
