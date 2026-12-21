// Cvičení „Rychlý sken“ – ručně ověřené pozice.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess, type Square } from 'chess.js';
import {
  EMPTY_SCAN,
  SCAN_MAX_ANSWERS,
  addScanRound,
  explainSquare,
  gradeScan,
  isPerfect,
  parseKey,
  pickScanTasks,
  scanAdvice,
  scanAnswers,
  scanLines,
  scanTask,
  strikingPieces,
  summarizeScan,
  tappable,
  undefendedPieces,
} from '../src/lib/scan';
import { mergeValue } from '../src/lib/sync';
import { seeded } from '../src/lib/drillutil';

// Bílý: Ke1, Va1, Sd4. Černý: Ke8, Jc6.
// Va1 kryje střelec d4 (úhlopříčka d4–a1). Sd4 nikdo nekryje a napadá ho jezdec c6 → visí.
// Jc6 nikdo nekryje (král e8 na c6 nedosáhne), bílý na něj neútočí.
const TWO_LOOSE = '4k3/8/2n5/8/3B4/8/8/R3K3 w - - 0 1';

// Bílý: Ke1, Je2, Sd4, černý: Ke8, Ve7, pěšec g3. Jezdec e2 je svázaný věží e7, přesto kryje d4.
// Jezdec by mohl brát g3, ale vazba to nedovolí.
const PINNED = '4k3/4r3/8/8/3B4/6p1/4N3/4K3 w - - 0 1';

// Bílý na tahu: Jd6+ a Jf6+ dávají šach, Vh8+ taky. Braní žádné.
const CHECKS = 'r3k3/8/8/3p4/4N3/8/8/4K2R w K - 0 1';

describe('nekryté figury', () => {
  it('najde nekryté figury obou barev, nejcennější první', () => {
    expect(undefendedPieces(TWO_LOOSE)).toEqual([
      { sq: 'c6', type: 'n', color: 'b' },
      { sq: 'd4', type: 'b', color: 'w' },
    ]);
    expect(scanAnswers(TWO_LOOSE, 'nekryte')).toEqual(['c6', 'd4']);
  });

  it('svázaná figura kryje taky (počítá se geometricky), král kryje', () => {
    expect(undefendedPieces(PINNED)).toEqual([]);
  });

  it('pěšci a králové se nepočítají; ve výchozí pozici po 1. e4 jsou nekryté jen věže v rozích', () => {
    const fen = new Chess();
    fen.move('e4');
    expect(scanAnswers(fen.fen(), 'nekryte')).toEqual(['a1', 'a8', 'h1', 'h8']);
  });

  it('vysvětlení: visící, jen nekrytá a krytá figura', () => {
    expect(explainSquare(TWO_LOOSE, 'nekryte', 'd4', 'missed')).toBe('Bílý střelec d4 – nikdo ho nekryje a černý na něj útočí: visí!');
    expect(explainSquare(TWO_LOOSE, 'nekryte', 'c6', 'missed')).toBe('Černý jezdec c6 – nikdo ho nekryje.');
    expect(explainSquare(TWO_LOOSE, 'nekryte', 'a1', 'wrong')).toBe('Bílá věž a1 je krytá: kryje ji střelec d4.');
    expect(explainSquare(PINNED, 'nekryte', 'e2', 'wrong')).toBe('Bílý jezdec e2 je krytý: kryje ho král e1.');
  });

  it('ťuknout jde jen na jezdce, střelce, věže a dámy', () => {
    expect(tappable(TWO_LOOSE, 'nekryte', 'a1')).toBe(true);
    expect(tappable(TWO_LOOSE, 'nekryte', 'c6')).toBe(true);
    expect(tappable(TWO_LOOSE, 'nekryte', 'e1')).toBe(false);
    expect(tappable(TWO_LOOSE, 'nekryte', 'e4')).toBe(false);
    expect(tappable(CHECKS, 'nekryte', 'd5')).toBe(false);
  });
});

describe('šachy a braní', () => {
  it('figury strany na tahu se šachem nebo braním a jejich tahy', () => {
    const s = strikingPieces(CHECKS);
    expect(s.map((x) => x.sq)).toEqual(['h1', 'e4']);
    expect(s[0].moves).toEqual(['Vh8+']);
    expect([...s[1].moves].sort()).toEqual(['Jd6+', 'Jf6+']);
    expect(scanAnswers(CHECKS, 'utok')).toEqual(['h1', 'e4']);
  });

  it('braní se počítá, i když nedává šach; svázaná figura ne', () => {
    // střelec d4 nic nebere ani nešachuje, věž dá šach po osmé řadě: Va8+
    expect(scanAnswers(TWO_LOOSE, 'utok')).toEqual(['a1']);
    // jezdec e2 je svázaný: g3 vzít nesmí
    expect(scanAnswers(PINNED, 'utok')).toEqual([]);
    expect(explainSquare(PINNED, 'utok', 'e2', 'wrong')).toBe(
      'Jezdec e2 sice na soupeřovu figuru míří, ale takový tah teď není povolený (vazba nebo šach).',
    );
    expect(explainSquare(CHECKS, 'utok', 'e1', 'wrong')).toBe('Král e1 nemůže dát šach ani nic sebrat.');
    // král míří na krytého jezdce: brát nesmí (žádná vazba ani šach)
    expect(explainSquare('4k3/8/8/8/8/2b5/3n4/4K3 w - - 0 1', 'utok', 'e1', 'wrong')).toBe('Král e1 nemůže brát krytou figuru.');
    expect(explainSquare(CHECKS, 'utok', 'h1', 'missed')).toBe('Věž h1: Vh8+');
    // černý na tahu po 1. e4 d5 2. exd5: Dxd5 a Jf6 nic – bere jen dáma
    const c = new Chess();
    for (const m of ['e4', 'd5', 'exd5']) c.move(m);
    expect(scanAnswers(c.fen(), 'utok')).toEqual(['d8']);
  });

  it('ťuknout jde jen na figury strany na tahu (i krále a pěšce)', () => {
    expect(tappable(CHECKS, 'utok', 'e1')).toBe(true);
    expect(tappable(CHECKS, 'utok', 'h1')).toBe(true);
    expect(tappable(CHECKS, 'utok', 'a8')).toBe(false);
    expect(tappable(CHECKS, 'utok', 'a3')).toBe(false);
  });
});

describe('vyhodnocení', () => {
  it('nalezené, přehlédnuté a omyly (dvojí ťuknutí se počítá jednou)', () => {
    const r = gradeScan(['c6', 'd4'] as Square[], ['d4', 'a1', 'd4'] as Square[]);
    expect(r).toEqual({ found: ['d4'], missed: ['c6'], wrong: ['a1'] });
    expect(isPerfect(r)).toBe(false);
    expect(isPerfect(gradeScan(['c6'] as Square[], ['c6'] as Square[]))).toBe(true);
    const lines = scanLines(TWO_LOOSE, 'nekryte', r);
    expect(lines.map((l) => [l.sq, l.status])).toEqual([
      ['c6', 'missed'],
      ['a1', 'wrong'],
      ['d4', 'found'],
    ]);
  });

  it('souhrn, rada a statistika (rekord jen z úplného kola, podle režimu a času)', () => {
    const perfect = gradeScan(['a1'] as Square[], ['a1'] as Square[]);
    const miss = gradeScan(['a1', 'b2'] as Square[], [] as Square[]);
    const half = gradeScan(['a1', 'b2'] as Square[], ['a1'] as Square[]);
    const s = summarizeScan([perfect, perfect, half]);
    expect(s).toEqual({ positions: 3, perfect: 2, found: 3, answers: 4, wrong: 0 });
    expect(scanAdvice(s, 'nekryte')).toContain('Dobrá práce');
    expect(scanAdvice(summarizeScan([miss, miss]), 'nekryte')).toContain('systematicky');
    expect(scanAdvice(summarizeScan([perfect]), 'utok')).toContain('Bezchybné');

    const partial = addScanRound(EMPTY_SCAN, 'nekryte', 10, s, '2026-12-20T10:00:00.000Z');
    expect(partial.newBest).toBe(false);
    expect(partial.stats.best).toEqual({});
    expect(partial.stats.sessions).toBe(1);
    const full = { positions: 10, perfect: 7, found: 20, answers: 24, wrong: 2 };
    const r = addScanRound(partial.stats, 'utok', 5, full, '2026-12-21T10:00:00.000Z');
    expect(r.newBest).toBe(true);
    expect(r.stats).toMatchObject({ best: { 'utok-5': 7 }, sessions: 2, positions: 13, perfect: 9, found: 23, last: 'utok-5' });
    expect(r.stats.log.map((l) => l.at)).toEqual(['2026-12-20T10:00:00.000Z', '2026-12-21T10:00:00.000Z']);
    expect(EMPTY_SCAN.sessions).toBe(0);
    expect(parseKey('utok-5')).toEqual({ mode: 'utok', sec: 5 });
    expect(parseKey('nesmysl')).toEqual({ mode: 'nekryte', sec: 10 });
  });

  it('synchronizace: součty se sečtou, rekord platí vyšší, historie kol se sjednotí', () => {
    const base = { ...EMPTY_SCAN, best: { 'nekryte-10': 5 }, sessions: 2, positions: 20, log: [{ at: '1', mode: 'nekryte', sec: 10 }], last: 'nekryte-10' };
    const a = { ...base, best: { 'nekryte-10': 6 }, sessions: 3, positions: 30, log: [...base.log, { at: '2', mode: 'nekryte', sec: 10 }], seen: ['x'] };
    const b = { ...base, best: { 'nekryte-10': 8, 'utok-5': 3 }, sessions: 4, positions: 40, log: [...base.log, { at: '3', mode: 'utok', sec: 5 }], seen: ['y'], last: 'utok-5' };
    const m = JSON.parse(mergeValue('sachmat.scan', JSON.stringify(a), JSON.stringify(b), JSON.stringify(base)));
    expect(m.best).toEqual({ 'nekryte-10': 8, 'utok-5': 3 });
    expect(m.sessions).toBe(5);
    expect(m.positions).toBe(50);
    expect(m.log.map((l: { at: string }) => l.at)).toEqual(['1', '2', '3']);
    expect([...m.seen].sort()).toEqual(['x', 'y']);
    expect(m.last).toBe('utok-5');
  });

  it('synchronizace: místní změna volby „last“ se nepřepíše, když ji druhé zařízení nezměnilo', () => {
    const base = { ...EMPTY_SCAN, sessions: 2, last: 'nekryte-10' };
    const local = { ...base, sessions: 3, last: 'utok-5' };
    const remote = { ...base, sessions: 4 };
    const m = JSON.parse(mergeValue('sachmat.scan', JSON.stringify(local), JSON.stringify(remote), JSON.stringify(base)));
    expect(m.last).toBe('utok-5');
    expect(m.sessions).toBe(5);
    // změna jen na druhém zařízení platí; změna na obou: přednost má místní
    const m2 = JSON.parse(mergeValue('sachmat.scan', JSON.stringify(base), JSON.stringify({ ...base, last: 'utok-10' }), JSON.stringify(base)));
    expect(m2.last).toBe('utok-10');
    const m3 = JSON.parse(mergeValue('sachmat.scan', JSON.stringify(local), JSON.stringify({ ...base, last: 'utok-10' }), JSON.stringify(base)));
    expect(m3.last).toBe('utok-5');
    // bez základu (první sloučení) platí jako dřív verze z jiného zařízení
    const m4 = JSON.parse(mergeValue('sachmat.scan', JSON.stringify(local), JSON.stringify({ ...base, last: 'utok-10' })));
    expect(m4.last).toBe('utok-10');
  });
});

describe('výběr pozic', () => {
  it('bez úvodního tahu, s málo figurami nebo bez odpovědí se pozice nepoužije', () => {
    expect(scanTask({ id: 'a', fen: TWO_LOOSE, rating: 1500 }, 'nekryte')).toBeNull();
    // po tahu krále: jen 5 figur – na sken moc snadné
    expect(scanTask({ id: 'b', fen: '4k3/8/2n5/8/3B4/8/8/R3K3 b - - 0 1', pre: 'e8d7', rating: 1500 }, 'nekryte')).toBeNull();
    // 1. e4: černý nemá šach ani braní
    const start = new Chess().fen();
    expect(scanTask({ id: 'c', fen: start, pre: 'e2e4', rating: 1500 }, 'utok')).toBeNull();
    const t = scanTask({ id: 'd', fen: start, pre: 'e2e4', rating: 1500 }, 'nekryte');
    expect(t).toMatchObject({ id: 'd', mode: 'nekryte', answers: ['a1', 'a8', 'h1', 'h8'] });
    expect(t!.fen.split(' ')[1]).toBe('b');
  });

  const raw = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as [string, string, string, number, string][];
  const puzzles = raw.map(([id, fen, moves, rating]) => ({ id, fen, pre: moves.split(' ')[0], rating }));

  for (const mode of ['nekryte', 'utok'] as const) {
    it(`kolo z databáze úloh (${mode}): 10 různých pozic, 1–5 odpovědí, nejvýš třetina s jedinou`, () => {
      const seen = new Set(puzzles.slice(0, 2000).map((p) => p.id));
      const tasks = pickScanTasks(puzzles, mode, 10, seeded(7), seen);
      expect(tasks).toHaveLength(10);
      expect(new Set(tasks.map((t) => t.fen)).size).toBe(10);
      expect(tasks.filter((t) => t.answers.length === 1).length).toBeLessThanOrEqual(4);
      // nejdřív nedávno neviděné úlohy
      expect(tasks.every((t) => !seen.has(t.id))).toBe(true);
      for (const t of tasks) {
        expect(t.answers.length).toBeGreaterThanOrEqual(1);
        expect(t.answers.length).toBeLessThanOrEqual(SCAN_MAX_ANSWERS);
        expect(t.answers).toEqual(scanAnswers(t.fen, mode));
      }
    });
  }

  it('malá sada: kolo je kratší, pozice se neopakují', () => {
    const start = new Chess().fen();
    const tasks = pickScanTasks(
      [
        { id: 'a', fen: start, pre: 'e2e4', rating: 1500 },
        { id: 'b', fen: start, pre: 'e2e4', rating: 1500 },
        { id: 'c', fen: start, pre: 'd2d4', rating: 1500 },
      ],
      'nekryte',
      10,
      seeded(1),
    );
    expect(tasks.map((t) => t.id).sort()).toHaveLength(2);
  });
});
