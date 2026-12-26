// Obsah pro pokročilé (0.98): těžká sada úloh, mistrovská šablona plánu, čtvrtá část kurzu a silnější soupeři.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { FILTERS } from '../src/content/themes';
import { CHUNKED, HARD_SET, HARD_SET_FROM } from '../src/content/puzzles';
import { MASTER_FROM, TEMPLATE_SKIP, TEMPLATE_WEIGHTS, dailyPlan, planTemplate, type PlanInput } from '../src/lib/plan';
import { LESSONS } from '../src/content/curriculum';
import { LEVEL_4, currentLesson, diagnose, isUnlocked, startIndex, type CourseState } from '../src/lib/courseutil';
import { BASE_LEVELS, LEVELS } from '../src/lib/engine';
import { OPPONENT_STRENGTH, opponentStrength, styleMaxLevel } from '../src/lib/ratedLog';
import { measuredRange, proposeLevel } from '../src/lib/measured';
import { humanDepth, temperature } from '../src/lib/human';

describe('těžké úlohy pro pokročilé', () => {
  const raw: [string, string, string, number, string][] = JSON.parse(readFileSync(`public/data/puzzles/${HARD_SET}.json`, 'utf8'));
  it('sada má přes tisíc úloh od 2300 výš, seřazených a bez opakování', () => {
    expect(raw.length).toBeGreaterThan(1000);
    expect(new Set(raw.map((p) => p[0])).size).toBe(raw.length);
    expect(Math.min(...raw.map((p) => p[3]))).toBeGreaterThanOrEqual(2300);
    expect(Math.max(...raw.map((p) => p[3]))).toBeGreaterThan(2700);
    expect(raw.map((p) => p[3])).toEqual([...raw.map((p) => p[3])].sort((a, b) => a - b));
  });
  it('žádná úloha se neopakuje s ostatními sadami', () => {
    const have = new Set<string>(JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')).map((p: [string]) => p[0]));
    for (const c of CHUNKED) for (const p of JSON.parse(readFileSync(`public/data/puzzles/${c}.json`, 'utf8'))) have.add(p[0]);
    expect(raw.filter((p) => have.has(p[0]))).toHaveLength(0);
  });
  it('řešení jdou zahrát (vzorek každé desáté úlohy)', () => {
    for (const [id, fen, moves] of raw.filter((_, i) => i % 10 === 0)) {
      const c = new Chess(fen);
      for (const u of moves.split(' ')) expect(() => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), id).not.toThrow();
    }
  });
  it('filtr vybírá podle obtížnosti, ne podle tématu, a do mixu se sada přidává jen silným řešitelům', () => {
    const f = FILTERS.find((x) => x.id === HARD_SET)!;
    expect(f).toMatchObject({ themes: [], minRating: 2300, sets: [HARD_SET] });
    expect(CHUNKED).not.toContain(HARD_SET);
    expect(HARD_SET_FROM).toBeGreaterThan(2000);
  });
});

describe('plán pro pokročilé', () => {
  it('od 1900 platí mistrovská šablona: nejvíc propočtu a strategie, bez rozcviček očí', () => {
    expect(planTemplate(MASTER_FROM - 10)).toBe('pokrocily');
    expect(planTemplate(MASTER_FROM)).toBe('mistr');
    const w = TEMPLATE_WEIGHTS.mistr;
    expect(Object.values(w).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(w.propocet).toBeGreaterThan(TEMPLATE_WEIGHTS.pokrocily.propocet);
    expect(w.pozornost).toBeLessThan(TEMPLATE_WEIGHTS.pokrocily.pozornost);
    expect(TEMPLATE_SKIP.mistr).toEqual(expect.arrayContaining(['sken', 'zmena']));
  });
  it('plán hráče se silou 2100 nenabízí Rychlý sken ani „Co se změnilo?“', () => {
    const base: PlanInput = {
      dueMistakes: 0,
      themeStats: {},
      kinds: [{ kind: 'visici', n: 12 }],
      today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
      puzzleRating: 2300,
      budget: 40,
      used: {},
      recent: {},
      date: '2026-12-26',
      strength: 2100,
      ratedPuzzles: { daysSince: 0 },
      rated: { daysSince: 0, games: 30 },
    };
    for (let d = 0; d < 7; d++) {
      const hrefs = dailyPlan({ ...base, date: `2026-12-${20 + d}` }).steps.map((s) => s.href);
      expect(hrefs).not.toContain('#/trenink/sken');
      expect(hrefs).not.toContain('#/trenink/zmena');
    }
  });
});

describe('čtvrtá část kurzu', () => {
  const l4 = LESSONS.filter((l) => l.level === 4);
  it('osm lekcí pro sílu 1700–2300, všechny za třetí částí', () => {
    expect(l4).toHaveLength(8);
    expect(LESSONS.slice(-8)).toEqual(l4);
    for (const l of l4) {
      expect(l.rating[0], l.id).toBeGreaterThanOrEqual(1700);
      expect(l.text.length, l.id).toBeGreaterThan(600);
      expect(l.steps, l.id).toHaveLength(4);
    }
  });
  it('ukázky končí tak, jak popisek říká: mat, proměna nebo zisk materiálu', () => {
    const end = (id: string) => {
      const l = l4.find((x) => x.id === id)!;
      const c = new Chess(l.example.fen);
      for (const m of l.example.moves) c.move(m);
      return c;
    };
    expect(end('obet-za-utok').isCheckmate()).toBe(true);
    expect(end('matove-obrazce').isCheckmate()).toBe(true);
    // přerušení: po Dxd4 má černý o figuru víc než před kombinací
    const count = (c: Chess, color: 'w' | 'b') => c.board().flat().filter((p) => p && p.color === color && p.type !== 'p' && p.type !== 'k').length;
    const pre = l4.find((x) => x.id === 'preruseni-a-uvolneni')!;
    expect(count(end('preruseni-a-uvolneni'), 'w')).toBe(count(new Chess(pre.example.fen), 'w') - 1);
    // volný pěšec a koncovka střelců končí novou dámou
    expect(end('volny-pesec').board().flat().filter((p) => p?.type === 'q' && p.color === 'w')).toHaveLength(1);
    expect(end('koncovky-figur').board().flat().filter((p) => p?.type === 'q' && p.color === 'b')).toHaveLength(1);
    // zugzwang: bílý sebral pěšce d5
    expect(end('zugzwang').get('d5')).toMatchObject({ type: 'k', color: 'w' });
  });
  it('lekce čtvrté části jsou otevřené komukoli; plán ale dál vede kurzem popořadě', () => {
    const fresh = { lessons: {} } as CourseState;
    for (const l of l4) expect(isUnlocked(LESSONS, l.id, fresh), l.id).toBe(true);
    // části 1–3 se dál odemykají postupně
    expect(isUnlocked(LESSONS, LESSONS[1].id, fresh)).toBe(false);
    expect(isUnlocked(LESSONS, LESSONS[23].id, fresh)).toBe(false);
    expect(currentLesson(LESSONS, fresh)!.id).toBe(LESSONS[0].id);
  });
  it('kdo vyjde ze vstupního testu od 2000 výš, začíná čtvrtou částí', () => {
    expect(LEVEL_4).toBe(2000);
    const hard = Array.from({ length: 12 }, () => ({ area: 'taktika' as const, rating: 2100, ok: true }));
    const d = diagnose(hard, 5, 5, '2026-12-26');
    expect(d.level).toBe(4);
    const state = { lessons: {}, diagnosis: d } as unknown as CourseState;
    expect(LESSONS[startIndex(LESSONS, state)].id).toBe('preruseni-a-uvolneni');
  });
});

describe('silnější soupeři', () => {
  it('dvě nové úrovně nad osmou: plná síla motoru, liší se hloubkou', () => {
    expect(LEVELS).toHaveLength(BASE_LEVELS + 2);
    for (const l of LEVELS.slice(BASE_LEVELS)) expect(l.strength.skill).toBe(20);
    expect(LEVELS[9].strength.depth).toBeGreaterThan(LEVELS[8].strength.depth);
    expect(LEVELS[8].strength.depth).toBeGreaterThan(LEVELS[7].strength.depth);
  });
  it('„lidský“ soupeř na nových úrovních počítá hlouběji a chybuje méně; úrovní 1–8 se změna netýká', () => {
    expect(humanDepth(2500)).toBe(14);
    expect(humanDepth(2700)).toBe(16);
    expect(humanDepth(3000)).toBe(18);
    expect(temperature(3000)).toBeLessThan(temperature(2700));
    expect(temperature(2700)).toBeLessThan(temperature(2500));
    // stejný vzorec jako dřív pro všechny dosavadní úrovně
    for (const l of LEVELS.slice(0, BASE_LEVELS)) expect(temperature(l.rating)).toBeCloseTo(Math.max(1, Math.min(12, 12 * Math.exp(-(l.rating - 600) / 850))), 6);
  });
  it('stupnice síly: nové úrovně jsou nad osmou, staré hodnoty zůstaly; Maia končí osmou', () => {
    expect(OPPONENT_STRENGTH.engine.slice(0, 8)).toEqual([770, 890, 1100, 1330, 1550, 1890, 2030, 2240]);
    expect(OPPONENT_STRENGTH.human.slice(0, 8)).toEqual([950, 1110, 1280, 1370, 1490, 1690, 1990, 2130]);
    for (const st of ['engine', 'human'] as const) {
      expect(OPPONENT_STRENGTH[st]).toHaveLength(10);
      expect(OPPONENT_STRENGTH[st][8]).toBeGreaterThan(OPPONENT_STRENGTH[st][7]);
      expect(OPPONENT_STRENGTH[st][9]).toBeGreaterThanOrEqual(OPPONENT_STRENGTH[st][8]);
      expect(styleMaxLevel(st)).toBe(9);
    }
    expect(OPPONENT_STRENGTH.maia).toHaveLength(8);
    expect(styleMaxLevel('maia')).toBe(7);
    expect(opponentStrength(9, 'maia')).toBe(opponentStrength(7, 'maia'));
  });
  it('návrh soupeře: silný hráč dostane novou úroveň, proti Maie nejvýš osmou', () => {
    expect(proposeLevel(3500, 'engine')).toBe(9);
    expect(proposeLevel(3500, 'maia')).toBe(7);
    expect(measuredRange(9, 'engine')).toEqual([8, 9]);
    expect(measuredRange(7, 'maia')).toEqual([6, 7]);
  });
});

describe('zařízení a přezdívka, kterou server už nezná', () => {
  it('identitu zapomene jen přezdívka bez účtu po odpovědi 401 na svůj současný token', async () => {
    const { forgetsIdentity } = await import('../src/lib/online');
    const anon = { id: '1', name: 'Hráč', token: 't1' };
    expect(forgetsIdentity(401, anon, anon)).toBe(true);
    expect(forgetsIdentity(403, anon, anon)).toBe(false);
    expect(forgetsIdentity(0, anon, anon)).toBe(false);
    // účet řeší odhlášení jinak (signedOut.ts); požadavek pod starou identitou se nepočítá
    expect(forgetsIdentity(401, { ...anon, login: 'ucet' }, { ...anon, login: 'ucet' })).toBe(false);
    expect(forgetsIdentity(401, anon, { ...anon, token: 't2' })).toBe(false);
    expect(forgetsIdentity(401, null, null)).toBe(false);
  });
});
