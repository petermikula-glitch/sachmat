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
  const all4 = LESSONS.filter((l) => l.level === 4);
  // osm lekcí taktiky a koncovek; dvě strategické (testované pozicemi z partií) jsou níž
  const l4 = all4.filter((l) => l.test.kind === 'puzzles');
  it('osm lekcí pro sílu 1700–2300, všechny za třetí částí', () => {
    expect(l4).toHaveLength(8);
    expect(all4).toHaveLength(10);
    expect(LESSONS.slice(-10)).toEqual(all4);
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
    for (const l of all4) expect(isUnlocked(LESSONS, l.id, fresh), l.id).toBe(true);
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

describe('strategie pro pokročilé: pozice z velmistrovských partií', () => {
  it('úloha z partie se převede na strategickou úlohu: platná pozice, jeden správný plán, šipka prvního tahu', async () => {
    const { MASTER_PLANS } = await import('../src/content/masterPlans');
    const { masterAsPlan, masterPlansFor, planById, MASTER_PREFIX } = await import('../src/lib/planLike');
    for (const ex of MASTER_PLANS) {
      const p = masterAsPlan(ex);
      expect(p.id).toBe(MASTER_PREFIX + ex.id);
      expect(() => new Chess(p.fen), ex.id).not.toThrow();
      expect(p.fen.split(' ')[1]).toBe(p.side);
      expect(p.options.filter((o) => o.correct), ex.id).toHaveLength(1);
      expect(p.arrows, ex.id).toHaveLength(1);
      expect(planById(p.id)?.fen).toBe(p.fen);
    }
    expect(planById('mistr:neexistuje')).toBeUndefined();
    expect(masterPlansFor(['iqp']).every((p) => p.id.startsWith(MASTER_PREFIX))).toBe(true);
  });
  it('obě strategické lekce mají dost pozic na dva různé pokusy', async () => {
    const { masterPlansFor } = await import('../src/lib/planLike');
    for (const id of ['plan-podle-struktury', 'zavreny-stred']) {
      const l = LESSONS.find((x) => x.id === id)!;
      expect(l.test.kind).toBe('plans');
      if (l.test.kind !== 'plans') continue;
      expect(masterPlansFor(l.test.structures!).length, id).toBeGreaterThanOrEqual(l.test.count * 2);
    }
  });
  it('správný plán není vždy první: pořadí možností se míchá podle úlohy a při opakování se nemění', async () => {
    const { PLAN_PUZZLES } = await import('../src/content/plans');
    const { shuffleOptions } = await import('../src/lib/planPick');
    // v datech je správný plán první – tak se do 0.99 i ukazoval
    expect(PLAN_PUZZLES.every((p) => p.options[0].correct)).toBe(true);
    const at = PLAN_PUZZLES.map((p) => shuffleOptions(p).options.findIndex((o) => o.correct));
    for (const i of [0, 1, 2]) expect(at.filter((x) => x === i).length, `pozice ${i}`).toBeGreaterThanOrEqual(8);
    const p = PLAN_PUZZLES[0];
    expect(shuffleOptions(p).options).toEqual(shuffleOptions(p).options);
    expect([...shuffleOptions(p).options].sort((a, b) => a.text.localeCompare(b.text))).toEqual([...p.options].sort((a, b) => a.text.localeCompare(b.text)));
  });
});

describe('logická kontrola 26. 12. 2026: plán a rating', () => {
  const day = (i: number) => `2026-11-${String(1 + i).padStart(2, '0')}`;
  const base = (over: Partial<PlanInput>): PlanInput => ({
    dueMistakes: 0,
    themeStats: {},
    kinds: [{ kind: 'visici', n: 20 }],
    today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
    puzzleRating: 900,
    budget: 30,
    used: {},
    recent: {},
    date: day(0),
    strength: 800,
    ratedPuzzles: { daysSince: 0 },
    rated: { daysSince: 0, games: 9 },
    ...over,
  });
  /** dvacet dní plánů; hráč všechno splní (záznam použití se plní jako v aplikaci) */
  function run(over: Partial<PlanInput>, days = 20) {
    const recent: Record<string, Record<string, number>> = {};
    const out: string[][] = [];
    for (let i = 0; i < days; i++) {
      const plan = dailyPlan(base({ ...over, date: day(i), dayIndex: i, recent: { ...recent } }));
      out.push(plan.steps.map((s) => s.href));
      recent[day(i)] = {};
      for (const s of plan.steps) {
        if (s.ex) recent[day(i)][s.ex] = 1;
        if (s.href === '#/trenink/typicke') recent[day(i)].typicke = 1;
      }
    }
    return out;
  }
  const longestRun = (days: string[][], href: string) => {
    let best = 0;
    let cur = 0;
    for (const d of days) {
      cur = d.includes(href) ? cur + 1 : 0;
      best = Math.max(best, cur);
    }
    return best;
  };

  it('začátečník nedostává totéž cvičení propočtu každý den (dřív „Spočítej a ohodnoť“ 53 dní v řadě)', () => {
    const days = run({ strength: 800, budget: 10 });
    const calc = days.flat().filter((h) => h.startsWith('#/trenink/propocet/'));
    expect(new Set(calc).size).toBeGreaterThanOrEqual(2);
    for (const h of new Set(calc)) expect(longestRun(days, h), h).toBeLessThanOrEqual(2);
  });
  it('Strážce je mezi rozcvičkami – hráč v kurzu ho dostane víckrát za týden, ne jednou za dva měsíce', () => {
    const days = run({ strength: 1300, lesson: { id: 'vazba', title: 'Vazba', doneToday: false } });
    expect(days.filter((d) => d.includes('#/trenink/strazce')).length).toBeGreaterThanOrEqual(4);
  });
  it('pokročilý: měřená partie má přednost před partií z typické pozice a ta není každý den', () => {
    const strategic = { strength: 1700, kinds: [{ kind: 'pozicni' as const, n: 9 }] };
    // je čas na měřenou partii → krok je měřená partie, i když je dnes na řadě strategie
    const due = dailyPlan(base({ ...strategic, rated: { daysSince: 5, games: 30 } })).steps.find((s) => s.id === 'partie');
    expect(due?.href).toBe('#/hra?rezim=naostro');
    const days = run(strategic);
    expect(longestRun(days, '#/trenink/typicke')).toBeLessThanOrEqual(1);
    expect(days.filter((d) => d.includes('#/trenink/typicke')).length).toBeGreaterThanOrEqual(3);
  });
  it('mistrovská šablona střídá Strážce a „Taktika, nebo klid?“', () => {
    const days = run({ strength: 2100, kinds: [{ kind: 'pozicni', n: 6 }] });
    for (const h of ['#/trenink/strazce', '#/trenink/jetu']) {
      expect(days.filter((d) => d.includes(h)).length, h).toBeGreaterThanOrEqual(5);
      expect(longestRun(days, h), h).toBeLessThanOrEqual(2);
    }
  });
  it('úloha daleko od ratingu hráče se do ratingu nepočítá – prohra by nestála nic a výhra dala plný zisk', async () => {
    const { puzzleInRatedSpan, puzzleDelta, RATED_PUZZLE_SPAN } = await import('../src/lib/ratedLog');
    expect(RATED_PUZZLE_SPAN).toBe(400);
    expect(puzzleInRatedSpan(1600, 1750)).toBe(true);
    expect(puzzleInRatedSpan(1600, 2000)).toBe(true);
    expect(puzzleInRatedSpan(1600, 2400)).toBe(false);
    expect(puzzleInRatedSpan(1600, 1100)).toBe(false);
    // proč: u rozdílu 800 bodů je prohra zadarmo a výhra za plný počet
    expect(puzzleDelta(1600, 2400, false, 50)).toBe(-0);
    expect(puzzleDelta(1600, 2400, true, 50)).toBe(20);
    // uvnitř pásma je to férové: prohra něco stojí
    expect(puzzleDelta(1600, 2000, false, 50)).toBeLessThanOrEqual(-1);
  });
});
