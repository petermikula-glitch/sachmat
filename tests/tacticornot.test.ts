// Cvičení „Taktika, nebo klid?“ – výběr pozic, test klidné pozice, vyhodnocení odpovědi a součty.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  EMPTY_JETU,
  JETU_ROUNDS,
  QUIET_MAX_GAP,
  addJetuRound,
  classify,
  isCorrect,
  isQuiet,
  isSolutionMove,
  jetuAdvice,
  pickTactics,
  pieceCount,
  pieceRange,
  planKinds,
  quietOrder,
  remember,
  summarize,
  tacticItem,
  themeGroup,
  type JetuAnswer,
  type TacticSource,
  type Verdict,
} from '../src/lib/tacticornot';
import { seeded } from '../src/lib/drillutil';
import { mergeValue } from '../src/lib/sync';

type Raw = [string, string, string, number, string];
const RAW: Raw[] = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8'));
const PUZZLES: TacticSource[] = RAW.map(([id, fen, moves, rating, themes]) => {
  const m = moves.split(' ');
  return { id, fen, pre: m[0], moves: m.slice(1), rating, tags: themes.split(' ') };
});
const QUIET: { fen: string; cp: number; best: string }[] = JSON.parse(readFileSync('public/data/positions.json', 'utf8')).eval;
const byId = (id: string) => PUZZLES.find((p) => p.id === id)!;

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('je tu: taktická pozice z úlohy', () => {
  it('počet figur', () => {
    expect(pieceCount(START)).toBe(32);
    expect(pieceCount('8/8/pK6/1p6/1P1k4/8/8/8 w - - 8 70')).toBe(5);
  });

  it('pozice je až po tahu soupeře a na tahu je řešitel', () => {
    const p = byId('nR9IL');
    const t = tacticItem(p)!;
    expect(t.kind).toBe('tactic');
    expect(t.fen).toBe('r2qkb1r/p2bnp1p/1pn1p1p1/2p1P3/3pNP2/3P1N2/PPPBB1PP/R2QK2R w KQkq - 2 10');
    expect(t.fen.split(' ')[1]).not.toBe(p.fen.split(' ')[1]);
    expect(t.moves).toEqual(['e4d6']);
  });

  it('úloha bez úvodního tahu nebo s nelegálním tahem se nepoužije', () => {
    const p = byId('nR9IL');
    expect(tacticItem({ ...p, pre: undefined })).toBeNull();
    expect(tacticItem({ ...p, pre: 'a1a8' })).toBeNull();
    expect(tacticItem({ ...p, moves: ['a1a8'] })).toBeNull();
    expect(tacticItem({ ...p, moves: [] })).toBeNull();
  });

  it('všechny úlohy ze základního výběru dají platnou taktickou pozici', () => {
    let n = 0;
    for (const p of PUZZLES) {
      const t = tacticItem(p);
      if (!t) continue;
      n++;
      if (n % 40 === 0) expect(isSolutionMove(t, t.moves[0])).toBe(true);
    }
    expect(n).toBe(PUZZLES.length);
  });

  it('správný první tah: tah z řešení, u matu 1. tahem jakýkoli mat', () => {
    const t = tacticItem(byId('nR9IL'))!;
    expect(isSolutionMove(t, 'e4d6')).toBe(true);
    // jiný mat než v řešení
    expect(isSolutionMove(t, 'e4f6')).toBe(true);
    expect(isSolutionMove(t, 'e1g1')).toBe(false);
    // nelegální tah
    expect(isSolutionMove(t, 'a1a8')).toBe(false);
    const fork = tacticItem(byId('0aCQH'))!;
    expect(isSolutionMove(fork, 'b4c2')).toBe(true);
    expect(isSolutionMove(fork, 'b4d3')).toBe(false);
  });
});

describe('je tu: výběr taktických pozic', () => {
  const range = pieceRange(QUIET.map((q) => q.fen));

  it('rozsah figur klidných pozic je střední hra', () => {
    expect(range.minPieces).toBeGreaterThanOrEqual(14);
    expect(range.maxPieces).toBeLessThanOrEqual(32);
    expect(pieceRange([])).toEqual({ minPieces: 0, maxPieces: 32 });
  });

  it('pestrý výběr kolem ratingu hráče, podobně plné pozice jako klidné', () => {
    for (const rating of [700, 1200, 1500, 1900, 2400]) {
      for (let seed = 1; seed <= 15; seed++) {
        const picked = pickTactics(PUZZLES, rating, 6, range, seeded(seed * 31 + rating));
        expect(picked).toHaveLength(6);
        expect(new Set(picked.map((t) => t.id)).size).toBe(6);
        expect(picked.filter((t) => t.tags.includes('mateIn1')).length).toBeLessThanOrEqual(1);
        const groups: Record<string, number> = {};
        for (const t of picked) {
          // obrana a udržení remízy nejsou kombinace
          expect(t.tags).not.toContain('equality');
          expect(t.tags).not.toContain('defensiveMove');
          groups[themeGroup(t.tags)] = (groups[themeGroup(t.tags)] ?? 0) + 1;
          const n = pieceCount(t.fen);
          expect(n).toBeGreaterThanOrEqual(range.minPieces);
          expect(n).toBeLessThanOrEqual(range.maxPieces);
          expect(t.rating).toBeGreaterThanOrEqual(rating - 500);
          expect(t.rating).toBeLessThanOrEqual(rating + 300);
          // hráč je na tahu a první tah řešení je legální
          expect(new Chess(t.fen).moves({ verbose: true }).some((m) => m.lan === t.moves[0])).toBe(true);
        }
        expect(Math.max(...Object.values(groups))).toBeLessThanOrEqual(2);
      }
    }
  });

  it('stejné semínko = stejný výběr; nedávno viděné úlohy se vynechají', () => {
    const a = pickTactics(PUZZLES, 1300, 5, range, seeded(7));
    const b = pickTactics(PUZZLES, 1300, 5, range, seeded(7));
    expect(a.map((t) => t.id)).toEqual(b.map((t) => t.id));
    const c = pickTactics(PUZZLES, 1300, 5, { ...range, skip: new Set(a.map((t) => t.id)) }, seeded(7));
    expect(c).toHaveLength(5);
    expect(c.some((t) => a.some((x) => x.id === t.id))).toBe(false);
  });

  it('malá sada: omezení pestrosti padají, kolo se přesto naplní', () => {
    const mates = PUZZLES.filter((p) => p.tags.includes('mateIn1')).slice(0, 8);
    const picked = pickTactics(mates, 800, 4, {}, seeded(3));
    expect(picked).toHaveLength(4);
    expect(pickTactics(mates.slice(0, 2), 800, 4, {}, seeded(3))).toHaveLength(2);
    expect(pickTactics([], 800, 4)).toEqual([]);
    // samé obranné úlohy: raději nic než pozice, kterou by hráč právem označil za klidnou
    const defensive = PUZZLES.filter((p) => p.tags.includes('defensiveMove') || p.tags.includes('equality'));
    expect(defensive.length).toBeGreaterThan(100);
    expect(pickTactics(defensive, 1500, 4, {}, seeded(3))).toEqual([]);
    expect(pickTactics(PUZZLES, 1200, 0)).toEqual([]);
  });

  it('skupina tématu', () => {
    expect(themeGroup(['mate', 'mateIn1', 'backRankMate'])).toBe('mateIn1');
    expect(themeGroup(['fork', 'short'])).toBe('fork');
    expect(themeGroup(['mate', 'mateIn2', 'short'])).toBe('mate');
    expect(themeGroup(['short', 'endgame'])).toBe('jine');
  });
});

describe('je tu: skladba kola', () => {
  it('zhruba polovina taktických (4–6 z 10), pokaždé jinak', () => {
    const counts = new Set<number>();
    const orders = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const kinds = planKinds(JETU_ROUNDS, seeded(seed));
      expect(kinds).toHaveLength(JETU_ROUNDS);
      const t = kinds.filter((k) => k === 'tactic').length;
      expect(t).toBeGreaterThanOrEqual(4);
      expect(t).toBeLessThanOrEqual(6);
      counts.add(t);
      orders.add(kinds.join(''));
    }
    expect([...counts].sort()).toEqual([4, 5, 6]);
    expect(orders.size).toBeGreaterThan(50);
  });

  it('krátké kolo má aspoň jednu taktickou i klidnou pozici', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const kinds = planKinds(2, seeded(seed));
      expect([...kinds].sort()).toEqual(['quiet', 'tactic']);
    }
    expect(planKinds(0)).toEqual([]);
  });

  it('klidné pozice: nejdřív ty, které hráč neviděl', () => {
    const order = quietOrder(10, [0, 1, 2, 3], seeded(5));
    expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(order.slice(0, 6).every((i) => i >= 4)).toBe(true);
    expect(order.slice(6).every((i) => i < 4)).toBe(true);
    expect(quietOrder(0)).toEqual([]);
  });
});

describe('je tu: je pozice opravdu klidná?', () => {
  const line = (cp: number | undefined, mate?: number) => ({ score: { cp, mate }, pv: ['e2e4'] });

  it('malý rozdíl mezi dvěma nejlepšími tahy = klidná', () => {
    expect(isQuiet([line(30), line(10)], 'w')).toBe(true);
    expect(isQuiet([line(250), line(190)], 'w')).toBe(true);
    // černý na tahu: hodnocení je z pohledu bílého, lepší pro černého je nižší
    expect(isQuiet([line(-40), line(-5)], 'b')).toBe(true);
  });

  it('jediný vyhrávající tah = není klidná', () => {
    expect(isQuiet([line(310), line(20)], 'w')).toBe(false);
    expect(isQuiet([line(-310), line(-20)], 'b')).toBe(false);
    // jediný tah, který drží pozici (ostatní prohrávají), taky není „klidný tah“
    expect(isQuiet([line(0), line(-400)], 'w')).toBe(false);
  });

  it('hranice rozdílu', () => {
    expect(isQuiet([line(QUIET_MAX_GAP - 1), line(0)], 'w')).toBe(true);
    expect(isQuiet([line(QUIET_MAX_GAP), line(0)], 'w')).toBe(false);
    expect(isQuiet([line(100), line(0)], 'w', 80)).toBe(false);
  });

  it('mat v kterékoli variantě nebo chybějící druhá varianta = není klidná', () => {
    expect(isQuiet([line(undefined, 3), line(500)], 'w')).toBe(false);
    expect(isQuiet([line(20), line(undefined, -2)], 'w')).toBe(false);
    expect(isQuiet([line(20)], 'w')).toBe(false);
    expect(isQuiet([], 'w')).toBe(false);
    expect(isQuiet([line(20), { score: { cp: 10 }, pv: [] }], 'w')).toBe(false);
  });
});

describe('je tu: vyhodnocení a součty', () => {
  it('zařazení odpovědi', () => {
    expect(classify('tactic', 'tactic', true)).toBe('hit');
    expect(classify('tactic', 'tactic', false)).toBe('wrongMove');
    expect(classify('tactic', 'quiet')).toBe('missed');
    expect(classify('quiet', 'quiet')).toBe('calm');
    // u klidné pozice na zahraném tahu nezáleží
    expect(classify('quiet', 'tactic', true)).toBe('falseAlarm');
    expect(classify('quiet', 'tactic', false)).toBe('falseAlarm');
    expect((['hit', 'wrongMove', 'missed', 'calm', 'falseAlarm'] as Verdict[]).filter(isCorrect)).toEqual(['hit', 'calm']);
  });

  const round = (v: Verdict[], ms = 4000): JetuAnswer[] => v.map((verdict) => ({ verdict, ms }));

  it('souhrn kola', () => {
    const s = summarize([
      ...round(['hit', 'hit', 'hit', 'missed', 'wrongMove'], 10_000),
      ...round(['calm', 'calm', 'calm', 'falseAlarm', 'falseAlarm'], 6000),
    ]);
    expect(s).toEqual({ total: 10, correct: 6, tactics: 5, quiet: 5, hits: 3, wrongMove: 1, missed: 1, calm: 3, falseAlarms: 2, avgMs: 8000 });
    expect(summarize([])).toMatchObject({ total: 0, correct: 0, avgMs: 0 });
  });

  it('rada podle převažující chyby', () => {
    const adv = (v: Verdict[]) => jetuAdvice(summarize(round(v)));
    expect(adv(['hit', 'calm', 'hit', 'calm'])).toContain('Bezchybné');
    expect(adv(['missed', 'missed', 'calm', 'hit'])).toContain('utíkají');
    expect(adv(['falseAlarm', 'falseAlarm', 'calm', 'hit'])).toContain('kde nejsou');
    expect(adv(['wrongMove', 'wrongMove', 'calm', 'hit'])).toContain('první tah');
    expect(adv(['missed', 'falseAlarm', 'calm', 'hit'])).toContain('na obě strany');
    expect(jetuAdvice(summarize([]))).toBe('');
  });

  it('statistika: součty se přičítají, rekord jen z úplného kola', () => {
    const full = summarize(round(['hit', 'hit', 'missed', 'wrongMove', 'calm', 'calm', 'calm', 'calm', 'falseAlarm', 'hit'], 5000));
    const r1 = addJetuRound(EMPTY_JETU, full);
    expect(r1.newBest).toBe(true);
    expect(r1.stats).toMatchObject({ best: 7, sessions: 1, ok: 7, total: 10, tactics: 5, hits: 3, missed: 1, wrong: 1, quiet: 5, falseAlarms: 1, ms: 50_000 });
    // horší kolo rekord nepřepíše
    const worse = summarize(round(['missed', 'missed', 'missed', 'missed', 'missed', 'calm', 'calm', 'calm', 'calm', 'calm']));
    const r2 = addJetuRound(r1.stats, worse);
    expect(r2.newBest).toBe(false);
    expect(r2.stats).toMatchObject({ best: 7, sessions: 2, ok: 12, total: 20, missed: 6 });
    // neúplné kolo se do rekordu nepočítá
    const partial = addJetuRound(EMPTY_JETU, summarize(round(['hit', 'calm'])));
    expect(partial.newBest).toBe(false);
    expect(partial.stats.best).toBe(0);
    expect(partial.stats.sessions).toBe(1);
    // původní objekt zůstal nedotčený
    expect(EMPTY_JETU.sessions).toBe(0);
  });

  it('paměť viděných pozic: bez duplicit, jen poslední', () => {
    expect(remember([1, 2, 3], 2)).toEqual([1, 3, 2]);
    expect(remember([1, 2, 3], 4, 3)).toEqual([2, 3, 4]);
    expect(remember<string>([], 'a')).toEqual(['a']);
  });

  it('synchronizace: z obou zařízení zůstane lepší rekord a vyšší součty', () => {
    const a = { ...EMPTY_JETU, best: 7, sessions: 3, total: 30, seenQuiet: [1, 2] };
    const b = { ...EMPTY_JETU, best: 9, sessions: 2, total: 20, seenQuiet: [2, 5] };
    const m = JSON.parse(mergeValue('sachmat.jetu', JSON.stringify(a), JSON.stringify(b)));
    expect(m).toMatchObject({ best: 9, sessions: 3, total: 30 });
    expect([...m.seenQuiet].sort()).toEqual([1, 2, 5]);
  });
});
