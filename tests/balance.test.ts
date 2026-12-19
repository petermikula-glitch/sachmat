import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  BALANCE_LABEL,
  BALANCE_ROUNDS,
  balanceDistractors,
  balanceExplain,
  balanceOptions,
  balanceTask,
  classifyGain,
  evaluateLine,
  lineText,
  lineTokens,
  materialDiff,
  pickBalanceTasks,
  type BalanceOutcome,
} from '../src/lib/balance';
import { seeded } from '../src/lib/drillutil';

// Ručně zkontrolované pozice (po tahu soupeře) a vynucené varianty.
const MAT = { fen: '4r1k1/1p2qppp/p4n2/3p4/3N2B1/1QP5/PP3PPP/3R2K1 b - - 0 25', moves: ['e7e1', 'd1e1', 'e8e1'] };
const VEZ = { fen: 'R7/8/6pk/4Kp2/8/p6r/8/8 w - - 16 78', moves: ['a8h8', 'h6g5', 'h8h3'] };
const DAMA = { fen: '8/1N3ppk/P1b5/7p/8/1Q2K2P/5r2/8 b - - 2 41', moves: ['f2f3', 'e3d4', 'f3b3'] };
const KVALITA = { fen: '3r1k2/5p1p/p4p2/1p6/2bN4/P4P2/3R1KPP/8 w - - 3 32', moves: ['d4e6', 'f7e6', 'd2d8'] };
const PESEC = { fen: '8/8/pK6/1p6/1P1k4/8/8/8 w - - 8 70', moves: ['b6a6', 'd4c4', 'a6a5'] };
const FIGURA = { fen: '2kr1b1r/p4ppp/1p6/2pn4/8/2P1B1P1/PP1N1PKP/R3R3 b - - 5 16', moves: ['d5e3', 'e1e3', 'd8d2'] };
const NIC = { fen: '2r5/8/8/4k3/2R3p1/2K3P1/8/8 b - - 0 41', moves: ['c8c4', 'c3c4', 'e5e4'] };
const OUTCOMES = Object.keys(BALANCE_LABEL) as BalanceOutcome[];

describe('bilance: zápis varianty', () => {
  it('bílý na tahu – čísla tahů a české figury', () => {
    expect(lineText(VEZ.fen, VEZ.moves)).toBe('1. Vh8+ Kg5 2. Vxh3');
    expect(lineText(KVALITA.fen, KVALITA.moves)).toBe('1. Je6+ fxe6 2. Vxd8+');
  });
  it('černý na tahu – začíná „1…“', () => {
    expect(lineText(MAT.fen, MAT.moves)).toBe('1… De1+ 2. Vxe1 Vxe1#');
    expect(lineText(FIGURA.fen, FIGURA.moves)).toBe('1… Jxe3+ 2. Vxe3 Vxd2');
  });
  it('tokeny odpovídají tahům; nelegální tah vrátí null', () => {
    const t = lineTokens(DAMA.fen, DAMA.moves)!;
    expect(t.map((x) => x.san)).toEqual(['Vf3+', 'Kd4', 'Vxb3']);
    expect(t.map((x) => x.num)).toEqual(['1…', '2.', '']);
    expect(lineTokens(DAMA.fen, ['a1a8'])).toBeNull();
    expect(lineText(DAMA.fen, ['a1a8'])).toBe('');
  });
});

describe('bilance: výsledek varianty', () => {
  it('rozpozná všechny kategorie na ručně ověřených pozicích', () => {
    expect(evaluateLine(MAT.fen, MAT.moves)!.outcome).toBe('mat');
    expect(evaluateLine(DAMA.fen, DAMA.moves)!.outcome).toBe('dama');
    expect(evaluateLine(VEZ.fen, VEZ.moves)!.outcome).toBe('vez');
    expect(evaluateLine(FIGURA.fen, FIGURA.moves)!.outcome).toBe('figura');
    expect(evaluateLine(KVALITA.fen, KVALITA.moves)!.outcome).toBe('kvalita');
    expect(evaluateLine(PESEC.fen, PESEC.moves)!.outcome).toBe('pesec');
    expect(evaluateLine(NIC.fen, NIC.moves)!.outcome).toBe('nic');
  });
  it('eviduje, co kdo sebral, a pozice po každém tahu', () => {
    const r = evaluateLine(FIGURA.fen, FIGURA.moves)!;
    expect(r.won).toEqual(['b', 'n']);
    expect(r.lost).toEqual(['n']);
    expect(r.fens.length).toBe(4);
    expect(r.fens[0]).toBe(FIGURA.fen);
    expect(r.lastSan).toBe('Vxd2');
    // kontrola proti prostému součtu materiálu: +3
    expect(materialDiff(r.fens[3], 'b') - materialDiff(r.fens[0], 'b')).toBe(3);
    const k = evaluateLine(KVALITA.fen, KVALITA.moves)!;
    expect(materialDiff(k.fens[3], 'w') - materialDiff(k.fens[0], 'w')).toBe(2);
  });
  it('čistý zisk → kategorie; nejednoznačné případy vrací null', () => {
    expect(classifyGain([], [])).toBe('nic');
    expect(classifyGain(['q'], ['q'])).toBe('nic');
    expect(classifyGain(['q', 'r'], ['r'])).toBe('dama');
    expect(classifyGain(['r', 'n'], ['b'])).toBe('vez');
    expect(classifyGain(['b'], [])).toBe('figura');
    expect(classifyGain(['r'], ['n'])).toBe('kvalita');
    expect(classifyGain(['p'], [])).toBe('pesec');
    expect(classifyGain(['p', 'p'], [])).toBe('pesec');
    // dáma za věž (rozdíl 4), figura za pěšce, tři pěšci, ztráta, dvě figury za věž
    expect(classifyGain(['q'], ['r'])).toBeNull();
    expect(classifyGain(['n'], ['p'])).toBeNull();
    expect(classifyGain(['p', 'p', 'p'], [])).toBeNull();
    expect(classifyGain([], ['p'])).toBeNull();
    expect(classifyGain(['n', 'b'], ['r'])).toBeNull();
    expect(classifyGain(['q', 'p'], [])).toBeNull();
  });
  it('odmítne proměnu, braní s okamžitým dobráním, výměnu dámy za věž a „nic“ bez výměny', () => {
    // proměna
    expect(evaluateLine('8/P7/8/8/8/8/k7/7K w - - 0 1', ['a7a8q'])).toBeNull();
    // Dxd8+ a dámu hned bere věž e8
    const f = '3rr1k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1';
    expect(evaluateLine(f, ['d1d8'])).toBeNull();
    expect(evaluateLine(f, ['d1d8', 'e8d8'])).toBeNull();
    // tichá varianta bez jediného braní
    expect(evaluateLine('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', ['a1a7', 'e8d8', 'e1e2'])).toBeNull();
    // prázdná varianta a nelegální tah
    expect(evaluateLine(f, [])).toBeNull();
    expect(evaluateLine(f, ['d1d9'])).toBeNull();
  });
  it('odmítne konec s dvojím úderem (řešitel hned bere dál)', () => {
    // 1. Jxe5 – sebraný pěšec, ale jezdec teď napadá nekrytou dámu d7 i věž f7
    const fen = '6k1/3q1r2/8/4p3/8/5N2/8/6K1 w - - 0 1';
    expect(evaluateLine(fen, ['f3e5'])).toBeNull();
  });
});

describe('bilance: možnosti odpovědi', () => {
  it('čtyři různé možnosti, správná právě jednou', () => {
    for (const o of OUTCOMES)
      for (let seed = 1; seed <= 25; seed++) {
        const opts = balanceOptions(o, seeded(seed));
        expect(opts.length).toBe(4);
        expect(new Set(opts).size).toBe(4);
        expect(opts.filter((x) => x === o).length).toBe(1);
        for (const x of opts) expect(BALANCE_LABEL[x].label.length).toBeGreaterThan(1);
      }
  });
  it('špatné odpovědi neobsahují tu správnou a mění se podle semínka', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const d = balanceDistractors('figura', seeded(seed));
      expect(d.length).toBe(3);
      expect(d).not.toContain('figura');
      seen.add([...d].sort().join());
    }
    expect(seen.size).toBeGreaterThan(1);
  });
  it('správná odpověď není vždy na stejném místě', () => {
    const pos = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) pos.add(balanceOptions('vez', seeded(seed)).indexOf('vez'));
    expect(pos.size).toBe(4);
  });
});

describe('bilance: vysvětlení', () => {
  it('jedna věta o bilanci', () => {
    expect(balanceExplain(evaluateLine(MAT.fen, MAT.moves)!)).toBe('Varianta končí matem (Vxe1#) – materiál už nehraje roli.');
    expect(balanceExplain(evaluateLine(VEZ.fen, VEZ.moves)!)).toBe('Sebral jsi věž a nic jsi neztratil – čistý zisk: věž.');
    expect(balanceExplain(evaluateLine(FIGURA.fen, FIGURA.moves)!)).toBe(
      'Sebral jsi střelce a jezdce, soupeř ti vzal jezdce – čistý zisk: lehká figura.',
    );
    expect(balanceExplain(evaluateLine(KVALITA.fen, KVALITA.moves)!)).toBe(
      'Sebral jsi věž, soupeř ti vzal jezdce – čistý zisk: kvalita (věž za lehkou figuru).',
    );
    expect(balanceExplain(evaluateLine(PESEC.fen, PESEC.moves)!)).toBe('Sebral jsi pěšce a nic jsi neztratil – čistý zisk: pěšec.');
    expect(balanceExplain(evaluateLine(NIC.fen, NIC.moves)!)).toContain('Sebral jsi věž, soupeř ti vzal věž – materiál je stejný.');
  });
});

describe('bilance: výběr úloh z databáze', () => {
  const raw = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as [string, string, string, number, string][];
  const all = raw.map(([id, fen, moves, rating]) => {
    const m = moves.split(' ');
    return { id, fen, pre: m[0], moves: m.slice(1), rating };
  });

  it('úloha s tahem soupeře předem: pozice je až po něm a řešitel je na tahu', () => {
    const p = all.find((x) => x.id === 'vKQAB')!;
    const t = balanceTask(p)!;
    expect(t.fen).toBe(VEZ.fen);
    expect(t.result.outcome).toBe('vez');
    // příliš krátká / dlouhá varianta se nepoužije
    expect(balanceTask({ ...p, moves: p.moves.slice(0, 1) })).toBeNull();
    expect(balanceTask({ ...p, moves: [...p.moves, ...p.moves] })).toBeNull();
    expect(balanceTask({ ...p, pre: 'a1a8' })).toBeNull();
  });

  it('série má 8 různých jednoznačných úloh kolem ratingu hráče', () => {
    for (const rating of [700, 1200, 1500, 1900]) {
      const s = pickBalanceTasks(all, rating, BALANCE_ROUNDS, seeded(rating));
      expect(s.length).toBe(BALANCE_ROUNDS);
      expect(new Set(s.map((t) => t.id)).size).toBe(BALANCE_ROUNDS);
      const count: Record<string, number> = {};
      for (const t of s) {
        expect(Math.abs(t.rating - rating), `${t.id} @${rating}`).toBeLessThanOrEqual(250);
        expect(t.moves.length).toBeGreaterThanOrEqual(3);
        expect(t.moves.length).toBeLessThanOrEqual(5);
        expect(lineText(t.fen, t.moves)).not.toBe('');
        expect(balanceExplain(t.result).length).toBeGreaterThan(10);
        count[t.result.outcome] = (count[t.result.outcome] ?? 0) + 1;
      }
      // pestrost: žádný výsledek víc než 3×, mat nejvýš 2×
      for (const [o, n] of Object.entries(count)) expect(n, o).toBeLessThanOrEqual(o === 'mat' ? 2 : 3);
    }
  });

  it('stejné semínko dá stejnou sérii; malá sada se vyčerpá bez opakování', () => {
    const a = pickBalanceTasks(all, 1300, 8, seeded(7)).map((t) => t.id);
    const b = pickBalanceTasks(all, 1300, 8, seeded(7)).map((t) => t.id);
    expect(a).toEqual(b);
    const few = all.filter((p) => ['vKQAB', 'dkdzk', 'AFDq0', 'Xg98O'].includes(p.id));
    const s = pickBalanceTasks(few, 1500, 8, seeded(1));
    expect(s.length).toBe(4);
    expect(pickBalanceTasks([], 1500)).toEqual([]);
  });

  it('databáze dává dost úloh ve všech kategoriích', () => {
    const count: Record<string, number> = {};
    for (const p of all) {
      const t = balanceTask(p);
      if (t) count[t.result.outcome] = (count[t.result.outcome] ?? 0) + 1;
    }
    for (const o of OUTCOMES) expect(count[o] ?? 0, o).toBeGreaterThan(20);
  });
});
