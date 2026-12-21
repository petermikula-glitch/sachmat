// Cvičení „Ubraň horší pozici“: konec partie, verdikt, zlom obrany, výběr pozic, síla soupeře, uložený stav a data.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  DEFEND_ATTEMPTS,
  DEFEND_GOAL,
  EMPTY_DEFEND,
  breakText,
  breakingPoint,
  defendLevel,
  defendSummary,
  defendVerdict,
  evalText,
  gameEnd,
  mergeDefend,
  parseDefend,
  pickDefend,
  progressText,
  recordDefend,
  type DefendAttempt,
  type DefendPosition,
  type DefendStep,
} from '../src/lib/defend';
import { LEVELS } from '../src/lib/engine';
import { mergeValue } from '../src/lib/sync';

describe('konec partie', () => {
  it('mat, pat, nedostatek materiálu, pravidlo 50 tahů', () => {
    // černý dostal mat (Dg7#), hraje-li hráč bílými, vyhrál
    const mate = '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1';
    expect(gameEnd([mate], 'w')).toEqual({ kind: 'mate', iWon: true });
    expect(gameEnd([mate], 'b')).toEqual({ kind: 'mate', iWon: false });
    expect(gameEnd(['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'], 'b')).toEqual({ kind: 'draw', reason: 'stalemate' });
    expect(gameEnd(['8/8/8/8/8/5k2/8/4K1n1 w - - 0 1'], 'w')).toEqual({ kind: 'draw', reason: 'insufficient' });
    expect(gameEnd(['8/8/8/8/8/5k2/8/R3K1n1 w - - 100 80'], 'w')).toEqual({ kind: 'draw', reason: 'fifty' });
    expect(gameEnd(['8/8/8/8/8/5k2/8/R3K1n1 w - - 99 80'], 'w')).toBeNull();
    expect(gameEnd([], 'w')).toBeNull();
  });

  it('trojí opakování pozice (počítají se jen rozestavení, tah, rošády a mimochodem)', () => {
    const a = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
    const b = '6k1/5ppp/8/8/8/8/5PPP/R6K b - - 1 1';
    const c = '7k/5ppp/8/8/8/8/5PPP/R6K w - - 2 2';
    const d = '7k/5ppp/8/8/8/8/5PPP/R5K1 b - - 3 2';
    const fens = [a, b, c, d, a.replace('0 1', '4 3'), b, c, d];
    expect(gameEnd(fens.slice(0, 5), 'w')).toBeNull();
    expect(gameEnd([...fens, a.replace('0 1', '8 5')], 'w')).toEqual({ kind: 'draw', reason: 'repetition' });
  });
});

describe('verdikt obrany', () => {
  it('cíl, vyrovnání, zhroucení a konec partie', () => {
    expect(defendVerdict({ myMoves: 0, cp: -40 })).toMatchObject({ status: 'play', over: false });
    expect(defendVerdict({ myMoves: 1, cp: -50 })).toMatchObject({ status: 'equal', over: true, ok: true, text: 'Hodnocení je −0,5 – pozici jsi vyrovnal. Ubráněno!' });
    expect(defendVerdict({ myMoves: 3, cp: -51 })).toMatchObject({ status: 'play' });
    expect(defendVerdict({ myMoves: 3, cp: -401 })).toMatchObject({ status: 'collapsed', over: true, ok: false, text: 'Hodnocení kleslo na −4,0 – tohle se už udržet nedá.' });
    expect(defendVerdict({ myMoves: 3, cp: -400 })).toMatchObject({ status: 'play' });
    expect(defendVerdict({ myMoves: 3, cp: -9995 }).text).toBe('Soupeř má teď vynucený mat – tohle se už udržet nedá.');
    expect(defendVerdict({ myMoves: DEFEND_GOAL - 1, cp: -390 })).toMatchObject({ status: 'play' });
    expect(defendVerdict({ myMoves: DEFEND_GOAL, cp: -390 })).toMatchObject({ status: 'held', ok: true, text: 'Vydržel jsi 25 tahů a pozice pořád drží. Ubráněno!' });
    expect(defendVerdict({ myMoves: DEFEND_GOAL, cp: -450 })).toMatchObject({ status: 'collapsed', ok: false });
    expect(defendVerdict({ myMoves: 10, cp: null, goal: 10 })).toMatchObject({ status: 'held' });
    expect(defendVerdict({ myMoves: 4, cp: -300, end: { kind: 'draw', reason: 'repetition' } })).toMatchObject({
      status: 'draw',
      ok: true,
      text: 'Remíza (trojí opakování pozice) – ubránil ses!',
    });
    expect(defendVerdict({ myMoves: 4, cp: -300, end: { kind: 'mate', iWon: false } })).toMatchObject({ status: 'lost', ok: false });
    expect(defendVerdict({ myMoves: 4, cp: -300, end: { kind: 'mate', iWon: true } })).toMatchObject({ status: 'won', ok: true });
  });

  it('hodnocení a postup slovy', () => {
    expect(evalText(-180)).toBe('−1,8');
    expect(evalText(-184)).toBe('−1,8');
    expect(evalText(30)).toBe('+0,3');
    expect(evalText(4)).toBe('0,0');
    expect(evalText(-9990)).toBe('mat proti tobě');
    expect(evalText(9990)).toBe('vynucený mat pro tebe');
    expect(progressText(12, -180)).toBe('Vydrž 25 tahů. Teď: 12/25, hodnocení −1,8');
    expect(progressText(0, null)).toBe('Vydrž 25 tahů. Teď: 0/25');
    expect(progressText(30, -100)).toBe('Vydrž 25 tahů. Teď: 25/25, hodnocení −1,0');
  });
});

describe('kde se obrana zlomila', () => {
  // bílý (hráč) stojí o pěšce hůř; 3. Dd7?? nechá dámu bez ochrany proti Dd8
  const FEN = '3q2k1/p4ppp/8/8/8/8/3Q1PPP/6K1 w - - 0 1';
  const steps: DefendStep[] = [
    { n: 1, fen: FEN, played: 'h2h3', before: -120, after: -130, best: 'h2h3' },
    { n: 2, fen: FEN, played: 'g1h2', before: -130, after: -200, best: 'h2h3' },
    { n: 3, fen: FEN, played: 'd2d7', before: -120, after: -950, best: 'g1f1', reply: 'd8d7' },
    { n: 4, fen: FEN, played: 'h2h4', before: -950, after: null },
  ];

  it('největší pokles hodnocení (aspoň půl pěšce)', () => {
    expect(breakingPoint(steps)?.n).toBe(3);
    expect(breakingPoint(steps.slice(0, 1))).toBeNull();
    expect(breakingPoint([])).toBeNull();
    expect(breakText({ ...steps[2], after: -9996 }, 'w').text).toContain('Ve 3. tahu: po Dd7 má soupeř vynucený mat (předtím −1,2).');
    // mat se počítá jako velký, ale konečný pokles
    expect(breakingPoint([steps[1], { ...steps[2], after: -9999 }])?.n).toBe(3);
  });

  it('vysvětlení: nekrytá figura a lepší obrana', () => {
    expect(breakText(steps[2], 'w')).toEqual({
      title: 'Tady se obrana zlomila',
      text: 'Ve 3. tahu: po Dd7 kleslo hodnocení z −1,2 na −9,5. Dáma na d7 zůstala bez ochrany. Lepší obrana byla Kf1 – král se zapojí do obrany.',
    });
  });

  it('vysvětlení: tahem odkrytý pěšec, soupeřovo braní a šach', () => {
    // 1. Vb1?? – věž přestane krýt pěšce a2
    const fen = 'r5k1/5ppp/8/8/8/8/P4PPP/R5K1 w - - 0 1';
    const t = breakText({ n: 1, fen, played: 'a1b1', before: -100, after: -260, best: 'a2a4', reply: 'a8a2' }, 'w');
    expect(t.text).toBe('V 1. tahu: po Vb1 kleslo hodnocení z −1,0 na −2,6. Pěšec na a2 zůstal bez ochrany. Lepší obrana byla a4.');
    // pěšec a2 visel už předtím – hráč ho přehlédl a soupeř ho vezme
    const fen2 = 'r5k1/5ppp/8/8/8/8/P4PPP/1R4K1 w - - 0 1';
    const t2 = breakText({ n: 2, fen: fen2, played: 'g1f1', before: -100, after: -300, best: 'b1a1', reply: 'a8a2' }, 'w');
    expect(t2.text).toBe('Ve 2. tahu: po Kf1 kleslo hodnocení z −1,0 na −3,0. Soupeř odpoví Vxa2 a vezme pěšce. Lepší obrana byla Va1.');
    // soupeřův šach; lepší byl vlastní šach
    const fen3 = 'r5k1/5ppp/8/8/8/8/2R2PPP/6K1 w - - 0 1';
    const t3 = breakText({ n: 4, fen: fen3, played: 'g2g3', before: -100, after: -300, best: 'c2c8', reply: 'a8a1' }, 'w');
    expect(t3.text).toBe(
      'Ve 4. tahu: po g3 kleslo hodnocení z −1,0 na −3,0. Soupeř odpoví šachem Va1+. Lepší obrana byla Vc8+ – aktivní obrana se šachem, soupeř musí reagovat.',
    );
    // krytá věž napadená pěšcem: „bez ochrany“ by nebyla pravda
    const fen4 = '6k1/5ppp/8/3p4/8/8/2R2PPP/2R3K1 w - - 0 1';
    const t4 = breakText({ n: 2, fen: fen4, played: 'c2c4', before: -100, after: -300 }, 'w');
    expect(t4.text).toBe('Ve 2. tahu: po Vc4 kleslo hodnocení z −1,0 na −3,0. Věž na c4 je napadená levnější figurou (pěšec d5) – nestačí, že je krytá.');
    // bez hodnocení a bez lepšího tahu
    expect(breakText({ n: 5, fen: fen2, played: 'g2g3', before: null, after: null }, 'w').text).toBe('V 5. tahu: po g3 se pozice zhoršila.');
  });
});

describe('výběr pozice a soupeře', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ id, fen: '8/8/8/8/8/5k2/8/R3K1n1 w - - 0 1', cp: -150, best: 'a1a2', phase: 'koncovka' }) as DefendPosition);

  it('nejdřív neviděné, pak nejdéle neviděná', () => {
    expect(pickDefend(list, ['a', 'c'])?.id).toBe('b');
    expect(pickDefend(list, ['c', 'a', 'b'])?.id).toBe('c');
    expect(pickDefend([], [])).toBeNull();
    expect(pickDefend(list, [], () => 0.99)?.id).toBe('c');
  });

  it('soupeř zřetelně silnější než hráč, aspoň úroveň ≈ 1800', () => {
    const r = LEVELS.map((l) => l.rating);
    expect(LEVELS[defendLevel(800, r)].rating).toBe(1800);
    expect(LEVELS[defendLevel(1400, r)].rating).toBe(1800);
    expect(LEVELS[defendLevel(1500, r)].rating).toBe(2100);
    expect(LEVELS[defendLevel(1800, r)].rating).toBe(2500);
    expect(defendLevel(2400, r)).toBe(LEVELS.length - 1);
    expect(LEVELS[defendLevel(NaN, r)].rating).toBe(1800);
  });
});

describe('uložený stav a synchronizace', () => {
  const att = (id: string, at: string, ok = true): DefendAttempt => ({ id, at, ok, status: ok ? 'held' : 'collapsed', moves: 10 });

  it('zápis pokusu', () => {
    let s = recordDefend(EMPTY_DEFEND, att('a', '2026-12-01T10:00:00Z'));
    s = recordDefend(s, att('b', '2026-12-02T10:00:00Z', false));
    s = recordDefend(s, att('a', '2026-12-03T10:00:00Z'));
    expect(s.tries).toBe(3);
    expect(s.ok).toBe(2);
    expect(s.seen).toEqual(['b', 'a']);
    expect(s.attempts.map((x) => x.at.slice(8, 10))).toEqual(['01', '02', '03']);
    expect(defendSummary(s)).toBe('ubráněno 2 z 3');
    expect(defendSummary(EMPTY_DEFEND)).toBe('');
    let many = EMPTY_DEFEND;
    for (let i = 0; i < DEFEND_ATTEMPTS + 5; i++) many = recordDefend(many, att(`p${i}`, `2026-12-01T10:${String(i).padStart(2, '0')}:00Z`));
    expect(many.attempts).toHaveLength(DEFEND_ATTEMPTS);
    expect(many.attempts.at(-1)?.id).toBe(`p${DEFEND_ATTEMPTS + 4}`);
  });

  it('dvě zařízení: počty se sečtou vůči základu, pokusy a viděné pozice se sjednotí', () => {
    const base = { tries: 2, ok: 1, seen: ['a', 'b'], attempts: [att('a', '2026-12-01T10:00:00Z'), att('b', '2026-12-02T10:00:00Z', false)] };
    const a = recordDefend(base, att('c', '2026-12-05T10:00:00Z'));
    const b = recordDefend(base, att('d', '2026-12-04T10:00:00Z', false));
    const m = JSON.parse(mergeValue('sachmat.defend', JSON.stringify(a), JSON.stringify(b), JSON.stringify(base)));
    expect(m.tries).toBe(4);
    expect(m.ok).toBe(2);
    expect(m.attempts.map((x: DefendAttempt) => x.id)).toEqual(['a', 'b', 'd', 'c']);
    // naposledy hraná pozice (c) je na konci – vybere se až jako poslední
    expect(m.seen).toEqual(['a', 'b', 'd', 'c']);
    // bez základu vyšší počty; nesmysly se vynechají
    const n = mergeDefend({ tries: 3, ok: 9, seen: ['x', 5], attempts: [{ id: 1 }, att('x', '2026-12-01T00:00:00Z')] }, { tries: 1, ok: 1 });
    expect(n).toEqual({ tries: 3, ok: 3, seen: ['x'], attempts: [att('x', '2026-12-01T00:00:00Z')] });
    expect(mergeDefend([], {})).toBeUndefined();
  });
});

describe('pozice v public/data/defend.json', () => {
  const raw = JSON.parse(readFileSync('public/data/defend.json', 'utf8'));
  const list = parseDefend(raw);

  it('aspoň 20 platných pozic ze střední hry i koncovek, hráč stojí hůř o 1,1 až 2,5 pěšce', () => {
    expect(list.length).toBe(raw.positions.length);
    expect(list.length).toBeGreaterThanOrEqual(20);
    expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
    expect(list.filter((p) => p.phase === 'stredni').length).toBeGreaterThanOrEqual(10);
    expect(list.filter((p) => p.phase === 'koncovka').length).toBeGreaterThanOrEqual(10);
    for (const p of list) {
      const c = new Chess(p.fen);
      expect(c.isGameOver(), p.fen).toBe(false);
      expect(c.inCheck(), p.fen).toBe(false);
      expect(p.cp, p.fen).toBeGreaterThanOrEqual(-250);
      expect(p.cp, p.fen).toBeLessThanOrEqual(-110);
      // nejlepší obrana je legální tah
      expect(c.moves({ verbose: true }).some((m) => m.lan === p.best), p.fen).toBe(true);
    }
  });

  it('vadné položky se vynechají', () => {
    expect(parseDefend({ positions: [{ id: 'x', fen: 'nesmysl' }, { id: 'y' }, 5, { id: 'z', fen: list[0].fen }] })).toEqual([
      { id: 'z', fen: list[0].fen, cp: -150, best: '', phase: 'stredni' },
    ]);
    expect(parseDefend(null)).toEqual([]);
  });
});
