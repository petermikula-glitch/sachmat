// „Co ti pomáhá“ (použití cvičení a jeho souvislost s partiemi), přizpůsobený plán a Trénink, měsíční zpráva.
import { describe, it, expect } from 'vitest';
import { addUse, useIn, usageRanking, everUsed, USAGE_KEEP_DAYS, type UsageLog } from '../src/lib/usage';
import { mergeValue, COUNTER_KEYS } from '../src/lib/sync';
import {
  classify,
  effectRows,
  measureIn,
  recentWindows,
  kindCountByDay,
  kindCountByMonth,
  helpfulFor,
  suggestExercise,
  effectNumbers,
  MIN_GAMES,
  MIN_USE_DAYS,
  NO_EFFECT_DAYS,
  type EffectGame,
} from '../src/lib/effect';
import { arrangeTiles, weaknessTargets, targetsWeakness, exerciseByHref, EXERCISES } from '../src/lib/exercises';
import { buildPlan, type PlanInput } from '../src/lib/plan';
import { shiftMonth, prevMonth, monthRange, monthNotice, monthsWithData, buildMonthReport, monthName, type MonthInput, type MonthGame } from '../src/lib/monthReport';

const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('záznam použití cvičení', () => {
  it('sčítá po dnech a cvičeních, staré dny zahodí', () => {
    const log: UsageLog = {};
    addUse(log, '2026-12-01', 'sken');
    addUse(log, '2026-12-01', 'sken', 2);
    addUse(log, '2026-12-03', 'strazce');
    expect(log).toEqual({ '2026-12-01': { sken: 3 }, '2026-12-03': { strazce: 1 } });
    // nulové a záporné použití se nezapíše
    addUse(log, '2026-12-03', 'sken', 0);
    expect(log['2026-12-03']).toEqual({ strazce: 1 });
    const later = addDays('2026-12-01', USAGE_KEEP_DAYS + 1);
    addUse(log, later, 'jetu');
    expect(Object.keys(log).sort()).toEqual(['2026-12-03', later]);
  });

  it('počty, dny, pořadí a „někdy použité“', () => {
    const log: UsageLog = { '2026-11-30': { sken: 5 }, '2026-12-01': { sken: 1, jetu: 4 }, '2026-12-02': { sken: 1 }, '2027-01-01': { jetu: 9 } };
    expect(useIn(log, 'sken', '2026-12-01', '2026-12-31')).toEqual({ count: 2, days: 2 });
    expect(useIn(log, 'jetu', '2026-12-01', '2026-12-31')).toEqual({ count: 4, days: 1 });
    // podle dní, pak počtu
    expect(usageRanking(log, '2026-12-01', '2026-12-31').map((x) => x.id)).toEqual(['sken', 'jetu']);
    expect(everUsed(log, 'jetu')).toBe(true);
    expect(everUsed(log, 'strazce')).toBe(false);
  });

  it('synchronizace: počítadlo – přírůstky z obou zařízení se sečtou', () => {
    expect(COUNTER_KEYS.has('sachmat.usage')).toBe(true);
    const base = { '2026-12-01': { sken: 2 } };
    const local = { '2026-12-01': { sken: 3 }, '2026-12-02': { jetu: 1 } };
    const remote = { '2026-12-01': { sken: 4, strazce: 1 } };
    const m = JSON.parse(mergeValue('sachmat.usage', JSON.stringify(local), JSON.stringify(remote), JSON.stringify(base)));
    expect(m).toEqual({ '2026-12-01': { sken: 5, strazce: 1 }, '2026-12-02': { jetu: 1 } });
    // bez základu se nic nezdvojí (vyšší hodnota)
    const m2 = JSON.parse(mergeValue('sachmat.usage', JSON.stringify(local), JSON.stringify(remote)));
    expect(m2['2026-12-01'].sken).toBe(4);
    // „přidat do účtu“ (prázdný základ): sečte se všechno
    const m3 = JSON.parse(mergeValue('sachmat.usage', JSON.stringify(local), JSON.stringify(remote), '{}'));
    expect(m3['2026-12-01'].sken).toBe(7);
  });

  it('synchronizace: nový den na obou zařízeních (v základu ještě není) – použití se sečtou', () => {
    const base = { '2026-12-01': { sken: 2 } };
    const local = { '2026-12-01': { sken: 2 }, '2026-12-02': { sken: 2, jetu: 1 } };
    const remote = { '2026-12-01': { sken: 2 }, '2026-12-02': { sken: 3, strazce: 1 } };
    const m = JSON.parse(mergeValue('sachmat.usage', JSON.stringify(local), JSON.stringify(remote), JSON.stringify(base)));
    expect(m).toEqual({ '2026-12-01': { sken: 2 }, '2026-12-02': { sken: 5, jetu: 1, strazce: 1 } });
    // a stejně u statistik po dnech (sachmat.stats → days)
    const sb = { days: { '2026-12-01': { puzzles: 4 } }, puzzleRating: 1200 };
    const sl = { days: { '2026-12-01': { puzzles: 4 }, '2026-12-02': { puzzles: 3 } }, puzzleRating: 1210 };
    const sr = { days: { '2026-12-01': { puzzles: 4 }, '2026-12-02': { puzzles: 5 } }, puzzleRating: 1205 };
    const ms = JSON.parse(mergeValue('sachmat.stats', JSON.stringify(sl), JSON.stringify(sr), JSON.stringify(sb)));
    expect(ms.days['2026-12-02'].puzzles).toBe(8);
  });

  it('synchronizace: přečtená měsíční zpráva – platí pozdější měsíc, nesčítá se', () => {
    expect(COUNTER_KEYS.has('sachmat.monthSeen')).toBe(false);
    expect(JSON.parse(mergeValue('sachmat.monthSeen', '"2026-11"', '"2026-12"', '"2026-10"'))).toBe('2026-12');
    expect(JSON.parse(mergeValue('sachmat.monthSeen', '"2027-01"', '"2026-12"'))).toBe('2027-01');
  });
});

// ---------- účinek ----------

const TODAY = '2026-12-21';

/** partie: `n` partií v daném dni */
const gamesOn = (date: string, n: number, extra: Partial<EffectGame> = {}): EffectGame[] => Array.from({ length: n }, () => ({ date, blunders: 1, ...extra }));

describe('účinek cvičení: prahy', () => {
  const ok = { before: 1, now: 0.5, gamesBefore: 30, gamesNow: 30, useDays: MIN_USE_DAYS };
  it('pomáhá: pokles aspoň o 0,15 na partii a o pětinu', () => {
    expect(classify(ok).verdict).toBe('helps');
    expect(classify({ ...ok, now: 0.86 }).verdict).toBe('unclear'); // jen o 0,14
    expect(classify({ ...ok, before: 2, now: 1.7 }).verdict).toBe('unclear'); // o 0,3, ale jen o 15 %
  });
  it('pomáhá jen, když je pokles větší než běžné kolísání a chyb bylo dost', () => {
    // 5 chyb v 5 partiích → 3 chyby v 5 partiích: náhoda (kolísání ~0,5 na partii)
    expect(classify({ ...ok, gamesBefore: MIN_GAMES, gamesNow: MIN_GAMES, now: 0.6 }).verdict).toBe('unclear');
    // stejný pokles v 50 + 50 partiích už je vidět (ve 30 + 30 ještě ne): rozdíl musí být dvakrát větší než kolísání
    expect(classify({ ...ok, now: 0.6 }).verdict).toBe('unclear');
    expect(classify({ ...ok, now: 0.6, gamesBefore: 50, gamesNow: 50 }).verdict).toBe('helps');
    // 1 → 0,5 ve 20 + 20 partiích: dřív „pomáhá“ (1,5× kolísání), teď ještě ne
    expect(classify({ ...ok, gamesBefore: 20, gamesNow: 20 }).verdict).toBe('unclear');
    // bez rozdílu v dávce cvičení pokles chyb vysvětlit nemůže: stejně dní cvičení v obou obdobích
    expect(classify({ ...ok, useDaysNow: 5, useDaysBefore: 5 }).verdict).toBe('unclear');
    expect(classify({ ...ok, useDaysNow: 5, useDaysBefore: 1 }).verdict).toBe('helps');
    // z 3 chyb na 0: málo chyb na to, aby se dalo cokoli říct
    expect(classify({ ...ok, before: 0.6, now: 0, gamesBefore: MIN_GAMES, gamesNow: 20 }).verdict).toBe('unclear');
    expect(classify({ ...ok, before: 0.8, now: 0, gamesBefore: MIN_GAMES, gamesNow: 20 }).verdict).toBe('helps');
  });
  it('málo partií nebo málo dní cvičení → zatím nevíme (no-data)', () => {
    expect(classify({ ...ok, gamesBefore: MIN_GAMES - 1 })).toEqual({ verdict: 'no-data', reason: 'games' });
    expect(classify({ ...ok, gamesNow: MIN_GAMES - 1 })).toEqual({ verdict: 'no-data', reason: 'games' });
    expect(classify({ ...ok, useDays: MIN_USE_DAYS - 1 })).toEqual({ verdict: 'no-data', reason: 'uses' });
  });
  it('nezabírá: chyba neubývá, pořád je a cvičí se dost dní', () => {
    expect(classify({ ...ok, now: 1, useDays: NO_EFFECT_DAYS }).verdict).toBe('no-effect');
    expect(classify({ ...ok, now: 1, useDays: NO_EFFECT_DAYS - 1 }).verdict).toBe('unclear');
    // chyba skoro není – není co zlepšovat, nic netvrdíme
    expect(classify({ ...ok, before: 0.1, now: 0.1, useDays: 10 }).verdict).toBe('unclear');
    // málo partií nebo chyb v novějším období → ještě nic netvrdíme
    expect(classify({ ...ok, now: 1, gamesNow: 7, useDays: NO_EFFECT_DAYS }).verdict).toBe('unclear');
    expect(classify({ ...ok, before: 0.25, now: 0.25, gamesNow: 8, useDays: NO_EFFECT_DAYS }).verdict).toBe('unclear'); // 2 chyby
    expect(classify({ ...ok, before: 0.375, now: 0.375, gamesNow: 8, useDays: NO_EFFECT_DAYS }).verdict).toBe('no-effect'); // 3 chyby
  });
});

describe('účinek cvičení: měření v partiích', () => {
  const { before, now } = recentWindows(TODAY);
  it('období: posledních 30 dní a předchozích 30', () => {
    expect(now).toEqual({ from: '2026-11-22', to: '2026-12-21' });
    expect(before).toEqual({ from: '2026-10-23', to: '2026-11-21' });
  });

  // 6 partií v každém období; nekryté figury 12× dřív, 3× teď
  const games = [...gamesOn('2026-11-01', 6), ...gamesOn('2026-12-10', 6)];
  const kindDays = { '2026-11-01': { visici: 12, vidlicka: 1 }, '2026-12-10': { visici: 3, vidlicka: 2 } };
  const usage: UsageLog = {};
  for (const d of ['2026-11-25', '2026-11-28', '2026-12-02', '2026-12-05', '2026-12-09']) addUse(usage, d, 'sken', 2);
  for (const d of ['2026-11-25', '2026-12-01']) addUse(usage, d, 'zmena');
  const src = { games, kindCount: kindCountByDay(kindDays), usage };

  it('měřítka: typy přehlédnutí, chyby po rozmyslu, hrubé chyby', () => {
    expect(measureIn({ kinds: ['visici'] }, before, src)).toEqual({ value: 2, games: 6 });
    expect(measureIn({ kinds: ['visici'] }, now, src)).toEqual({ value: 0.5, games: 6 });
    expect(measureIn('blunders', now, src)).toEqual({ value: 1, games: 6 });
    const timed = { ...src, games: [{ date: '2026-12-01', blunders: 0, timedErr: 4, fastErr: 1 }, { date: '2026-12-02', blunders: 0, timedErr: 2, fastErr: 2 }, { date: '2026-12-03', blunders: 2 }] };
    // jen partie se změřeným časem: (3 + 0) / 2
    expect(measureIn('slow', now, timed)).toEqual({ value: 1.5, games: 2 });
  });

  it('Rychlý sken pomáhá, Co se změnilo? má málo dní; nepoužitá cvičení ve výsledku nejsou', () => {
    const rows = effectRows(src, before, now);
    expect(rows.map((r) => r.id)).toEqual(['sken', 'zmena']);
    expect(rows[0]).toMatchObject({ verdict: 'helps', useDays: 5, uses: 10, before: 2, now: 0.5 });
    expect(rows[1]).toMatchObject({ verdict: 'no-data', reason: 'uses' });
    expect(effectNumbers(rows[0])).toBe('nekryté figury 2,0 → 0,5 na partii');
  });

  it('málo partií: nic se netvrdí', () => {
    const rows = effectRows({ ...src, games: [...gamesOn('2026-11-01', 4), ...gamesOn('2026-12-10', 6)] }, before, now);
    expect(rows.find((r) => r.id === 'sken')).toMatchObject({ verdict: 'no-data', reason: 'games' });
  });

  it('cvičení do plánu: míří na nejčastější chybu a pomáhá', () => {
    const rows = effectRows(src, before, now);
    expect(helpfulFor(rows, ['visici'])?.id).toBe('sken');
    expect(helpfulFor(rows, ['vidlicka'])).toBeNull();
    expect(helpfulFor(rows, ['visici'], ['sken'])).toBeNull();
  });

  it('návrh: co pomáhá; když něco nezabírá, jiné (dosud nepoužité) cvičení na stejnou slabinu', () => {
    const rows = effectRows(src, before, now);
    expect(suggestExercise(rows, ['visici'], () => false)?.id).toBe('sken');
    const stuck = [{ ...rows[0], verdict: 'no-effect' as const }];
    const s = suggestExercise(stuck, ['visici'], (id) => id === 'strazce');
    expect(s?.id).toBe('zmena');
    expect(s?.text).toContain('Rychlý sken');
    expect(suggestExercise(rows, [], () => false)).toBeNull();
    // cvičení, které nezabírá na jinou chybu, návrh pro tuto slabinu neovlivní
    const other = EXERCISES.find((e) => e.measure && !e.targets.includes('visici'))!;
    const s2 = suggestExercise([{ ...rows[0], id: other.id, verdict: 'no-effect' as const }], ['visici'], (id) => id === 'strazce');
    expect(s2?.text).not.toContain('nezabírá');
    expect(s2?.id).toBe('strazce');
  });
});

// ---------- plán ----------

const base: PlanInput = {
  dueMistakes: 0,
  themeStats: {},
  kinds: [],
  today: { puzzles: 0, games: 0, drills: 0, reading: 0, guard: 0, mistakesDone: 0 },
  nextChapter: { id: 'zaklady', title: 'Základy', minutes: 8 },
  puzzleRating: 1200,
};
const helpful = { id: 'sken', label: 'Rychlý sken', href: '#/trenink/sken', numbers: 'nekryté figury 2,0 → 0,5 na partii', done: false };

describe('přizpůsobený plán', () => {
  it('cvičení, které pomáhá, dostane místo cvičení na zlozvyk', () => {
    const steps = buildPlan({ ...base, kinds: [{ kind: 'prilezitost', n: 5 }], helpful });
    const s = steps.find((x) => x.id === 'cviceni')!;
    expect(s.href).toBe('#/trenink/sken');
    expect(s.label).toBe('Rychlý sken – jedno kolo');
    expect(s.why).toContain('vypadá to, že pomáhá');
    expect(s.done).toBe(0);
    expect(buildPlan({ ...base, helpful: { ...helpful, done: true } }).find((x) => x.id === 'cviceni')!.done).toBe(1);
  });
  it('bez něj plán beze změny; slabina, na kterou nic nezabírá, má přednost', () => {
    const plain = buildPlan(base);
    expect(plain.some((s) => s.id === 'cviceni')).toBe(false);
    expect(plain.find((s) => s.id === 'ulohy')?.href).toBe('#/ulohy?filtr=pozornost');
    const steps = buildPlan({ ...base, helpful, stuck: { kind: 'visici', trained: 50 } });
    expect(steps.find((x) => x.id === 'strazce')).toBeTruthy();
    expect(steps.find((x) => x.id === 'cviceni')).toBeUndefined();
  });
});

// ---------- Trénink: co je vidět hned ----------

describe('Trénink: schovaná cvičení', () => {
  const tiles = ['#/trenink/chyby', '#/trenink/strazce', '#/trenink/jetu', '#/trenink/zmena', '#/trenink/sken'].map((href) => ({ href }));
  const hrefs = (xs: { href: string }[]) => xs.map((x) => x.href.split('/').pop());

  it('slabiny: nejčastější typy (aspoň 2×, nejvýš tři) a propočet, když chyby nejsou ze spěchu', () => {
    const kinds = [
      { kind: 'visici' as const, n: 5 },
      { kind: 'vidlicka' as const, n: 2 },
      { kind: 'sach' as const, n: 1 },
    ];
    expect(weaknessTargets(kinds, null)).toEqual(['visici', 'vidlicka']);
    expect(weaknessTargets(kinds, 20)).toEqual(['visici', 'vidlicka', 'propocet']);
    expect(weaknessTargets([], 60)).toEqual([]);
    expect(targetsWeakness('sken', ['visici'])).toBe(true);
    expect(targetsWeakness('jetu', ['visici'])).toBe(false);
    expect(targetsWeakness('varianta', ['propocet'])).toBe(true);
  });

  it('dokud slabiny neznáme: doporučené první a jedno další, zbytek pod „Další“', () => {
    const a = arrangeTiles(tiles, '#/trenink/strazce', { showAll: false, active: false, relevant: () => false });
    expect(hrefs(a.main)).toEqual(['strazce', 'chyby']);
    expect(hrefs(a.rest)).toEqual(['jetu', 'zmena', 'sken']);
    expect(a.hidden).toEqual([]);
  });

  it('se známými slabinami: nepoužívané cvičení mimo slabiny jde pod „Další“, místo dostane cvičení na slabinu', () => {
    const relevant = (id: string) => targetsWeakness(id, ['visici']);
    const a = arrangeTiles(tiles, '#/trenink/chyby', { showAll: false, active: true, relevant });
    expect(hrefs(a.main)).toEqual(['chyby', 'strazce']);
    expect(hrefs(a.rest)).toEqual(['jetu', 'zmena', 'sken']);
    expect(a.hidden).toEqual(['jetu']);
    // doporučené je vidět vždy, i když samo nemíří na slabinu; druhé místo zůstane prázdné, když nic nesedí
    const b = arrangeTiles(tiles, '#/trenink/jetu', { showAll: false, active: true, relevant: () => false });
    expect(hrefs(b.main)).toEqual(['jetu']);
    expect(b.rest.length + b.main.length).toBe(tiles.length);
    // používané cvičení zůstane vidět
    const c = arrangeTiles(tiles, '#/trenink/chyby', { showAll: false, active: true, relevant: (id) => id === 'sken' });
    expect(hrefs(c.main)).toEqual(['chyby', 'sken']);
  });

  it('cvičení z dnešního plánu se neschová a dostane místo přednostně', () => {
    const inPlan = (id: string) => id === 'zmena';
    const relevant = (id: string) => inPlan(id) || targetsWeakness(id, ['visici']);
    const a = arrangeTiles(tiles, '#/trenink/chyby', { showAll: false, active: true, relevant, prefer: inPlan });
    expect(hrefs(a.main)).toEqual(['chyby', 'zmena']);
    expect(a.hidden).toEqual(['jetu']);
    expect(hrefs(a.rest)).toEqual(['strazce', 'jetu', 'sken']);
  });

  it('„Ukazovat všechna cvičení“: všechno vidět', () => {
    const a = arrangeTiles(tiles, '#/trenink/zmena', { showAll: true, active: true, relevant: () => false });
    expect(hrefs(a.main)).toEqual(['zmena', 'chyby', 'strazce', 'jetu', 'sken']);
    expect(a.rest).toEqual([]);
  });

  it('každá dlaždice Tréninku patří ke známému cvičení', () => {
    expect(exerciseByHref('#/ulohy?filtr=vidlicka')?.id).toBe('ulohy');
    expect(exerciseByHref('#/trenink/propocet/varianta')?.id).toBe('varianta');
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
  });
});

// ---------- měsíční zpráva ----------

describe('měsíce', () => {
  it('přelom roku a délka měsíce', () => {
    expect(prevMonth('2027-01')).toBe('2026-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthName('2026-12')).toBe('prosinec 2026');
  });

  it('upozornění: prvních deset dní nového měsíce, aktivita v minulém, ještě nepřečtené', () => {
    const active = (m: string) => m === '2026-12';
    expect(monthNotice('2027-01-03', '', active)).toBe('2026-12');
    expect(monthNotice('2027-01-10', '2026-11', active)).toBe('2026-12');
    expect(monthNotice('2027-01-11', '', active)).toBeNull();
    expect(monthNotice('2027-01-03', '2026-12', active)).toBeNull();
    expect(monthNotice('2027-02-02', '', active)).toBeNull(); // v lednu nic
  });
});

function input(over: Partial<MonthInput> = {}): MonthInput {
  return { month: '2026-12', today: '2027-01-03', games: [], days: {}, kindLog: {}, usage: {}, profileLog: {}, current: { puzzleRating: 1300, gameRating: 1100 }, ...over };
}
const g = (date: string, blunders: number, accuracy = 80): MonthGame => ({ date, blunders, accuracy, source: 'hra' });

describe('měsíční zpráva', () => {
  it('hranice měsíců včetně přelomu roku', () => {
    const games = [g('2026-11-30', 4), g('2026-12-01', 2, 70), g('2026-12-31', 0, 90), g('2027-01-01', 5)];
    const days = { '2026-12-01': { puzzles: 5, games: 1 }, '2026-12-31': { puzzles: 3, games: 1 }, '2027-01-01': { puzzles: 9, games: 1 }, '2026-12-15': { puzzles: 0, games: 0 } };
    const r = buildMonthReport(input({ games, days }));
    expect(r.prev).toBe('2026-11');
    expect(r.cur).toMatchObject({ games: 2, blunders: 1, accuracy: 80, puzzles: 8, days: 2 });
    expect(r.before).toMatchObject({ games: 1, blunders: 4 });
    const jan = buildMonthReport(input({ month: '2027-01', today: '2027-01-05', games, days }));
    expect(jan.prev).toBe('2026-12');
    expect(jan.cur).toMatchObject({ games: 1, puzzles: 9 });
    expect(jan.before.games).toBe(2);
    expect(monthsWithData({ games, days, usage: {} })).toEqual(['2027-01', '2026-12', '2026-11']);
  });

  it('málo partií: bez srovnání trendů, doporučí hrát víc', () => {
    const r = buildMonthReport(
      input({
        games: [g('2026-11-10', 1), g('2026-12-10', 1), g('2026-12-11', 1)],
        kindLog: { '2026-11': { visici: 1 }, '2026-12': { visici: 2, pozicni: 3 } },
        days: { '2026-12-10': { puzzles: 2, games: 1 } },
      }),
    );
    expect(r.enough).toBe(false);
    expect(r.kindChanges.every((k) => k.trend === null)).toBe(true);
    // nejslabší je nejčastější taktická chyba, strategické chyby až když nic jiného není
    expect(r.weakest).toMatchObject({ kind: 'visici', n: 2 });
    expect(r.recommendations.some((x) => x.href === '#/hra')).toBe(true);
    expect(r.recommendations.length).toBeGreaterThanOrEqual(2);
    expect(r.recommendations.length).toBeLessThanOrEqual(3);
  });

  it('dost dat: trendy chyb, rating, nejpoužívanější cvičení a co pomáhá', () => {
    const games = [...Array.from({ length: 8 }, (_, i) => g(`2026-11-0${i + 1}`, 2, 70)), ...Array.from({ length: 8 }, (_, i) => g(`2026-12-0${i + 1}`, 1, 78))];
    const usage: UsageLog = {};
    for (const d of ['2026-12-02', '2026-12-04', '2026-12-08', '2026-12-12', '2026-12-20']) addUse(usage, d, 'sken', 3);
    addUse(usage, '2026-12-03', 'jetu');
    const r = buildMonthReport(
      input({
        games,
        usage,
        kindLog: { '2026-11': { visici: 13, vidlicka: 2 }, '2026-12': { visici: 4, vidlicka: 2 } },
        days: Object.fromEntries(games.map((x) => [x.date, { puzzles: 4, games: 1 }])),
        profileLog: { '2026-11-23': { pr: 1250, gr: 1050 }, '2026-11-30': { pr: 1260, gr: 1060 }, '2026-12-28': { pr: 1290, gr: 1090 } },
      }),
    );
    expect(r.enough).toBe(true);
    expect(r.cur.blunders).toBe(1);
    expect(r.before.blunders).toBe(2);
    const vis = r.kindChanges.find((k) => k.kind === 'visici')!;
    expect(vis).toMatchObject({ n: 4, nBefore: 13, perGame: 0.5, trend: -1 });
    expect(r.kindChanges.find((k) => k.kind === 'vidlicka')!.trend).toBe(0);
    // začátek: poslední záznam z týdne, který začal nejpozději 1. 12.; konec: totéž pro 1. 1. (týden od 28. 12.)
    expect(r.ratings.puzzle).toEqual({ from: 1260, to: 1290 });
    expect(r.ratings.game).toEqual({ from: 1060, to: 1090 });
    expect(r.topUsed.map((u) => u.id)).toEqual(['sken', 'jetu']);
    expect(r.topUsed[0]).toMatchObject({ label: 'Rychlý sken', days: 5, count: 15 });
    expect(r.effects.find((e) => e.id === 'sken')?.verdict).toBe('helps');
    expect(r.recommendations[0].text).toContain('Rychlý sken');
  });

  it('starší měsíc: rating z týdenních záznamů, ne aktuální', () => {
    const r = buildMonthReport(
      input({ month: '2026-10', today: '2027-01-03', games: [g('2026-10-05', 1)], profileLog: { '2026-09-28': { pr: 1200 }, '2026-10-26': { pr: 1240 }, '2026-11-02': { pr: 1255 } } }),
    );
    // konec října = záznam z týdne, který začal nejpozději 1. 11.
    expect(r.ratings.puzzle).toEqual({ from: 1200, to: 1240 });
    expect(r.ratings.game).toBeNull();
  });

  it('minulý měsíc uprostřed dalšího: konec z přelomu měsíců, ne dnešní rating; bez záznamu z přelomu aktuální', () => {
    const profileLog = { '2026-10-26': { pr: 1200, gr: 1000 }, '2026-11-30': { pr: 1230, gr: 1020 }, '2026-12-14': { pr: 1280, gr: 1060 } };
    const nov = buildMonthReport(input({ month: '2026-11', today: '2026-12-21', games: [g('2026-11-05', 1)], profileLog }));
    expect(nov.ratings.puzzle).toEqual({ from: 1200, to: 1230 });
    expect(nov.ratings.game).toEqual({ from: 1000, to: 1020 });
    // běžící měsíc: aktuální stav
    const dec = buildMonthReport(input({ month: '2026-12', today: '2026-12-21', games: [g('2026-12-05', 1)], profileLog }));
    expect(dec.ratings.puzzle).toEqual({ from: 1230, to: 1300 });
    // právě skončený měsíc bez záznamu z přelomu: aktuální stav
    const noEnd = buildMonthReport(input({ month: '2026-11', today: '2026-12-03', games: [g('2026-11-05', 1)], profileLog: { '2026-10-26': { pr: 1200 } } }));
    expect(noEnd.ratings.puzzle).toEqual({ from: 1200, to: 1300 });
  });

  it('měsíc bez dat', () => {
    const r = buildMonthReport(input({ month: '2026-06' }));
    expect(r.cur.games).toBe(0);
    expect(r.cur.blunders).toBeNull();
    expect(r.weakest).toBeNull();
    expect(r.topUsed).toEqual([]);
  });
});

describe('měsíční počty typů', () => {
  it('období z celých měsíců', () => {
    const c = kindCountByMonth({ '2026-11': { visici: 2 }, '2026-12': { visici: 3, sach: 1 }, '2027-01': { visici: 7 } });
    expect(c(['visici', 'sach'], monthRange('2026-12'))).toBe(4);
    expect(c(['visici'], { from: '2026-11-01', to: '2026-12-31' })).toBe(5);
  });
});
