// Profil hráče: odhad úrovně, dovednosti a vývoj.
import { describe, it, expect } from 'vitest';
import { recommendFocus, estimateRating, realChange, tierLabel, tierOf, trends, verdict, weekKey, snapshotBefore, modeCompare, TIERS, type LevelInput, type LevelGame } from '../src/lib/level';

const base: LevelInput = {
  today: '2026-12-19',
  puzzleRating: 1200,
  puzzlesDone: 0,
  gameRating: 1000,
  ratedGames: 0,
  history: [],
  themeStats: {},
  guard: { ok: 0, fail: 0 },
  thinking: { threatAsked: 0, threatOk: 0, whyAsked: 0, whyOk: 0 },
  evalQuiz: { total: 0, points: 0 },
  plans: { ok: 0, total: 0 },
  repertoire: { cards: 0, avgBox: 0, total: 33 },
  openingMistakes: 0,
  endgames: { mastered: 0, total: 8 },
  technique: { ok: 0, tries: 0 },
  course: { passed: 0, total: 24 },
};
const g = (date: string, accuracy: number, blunders: number, extra: Partial<LevelGame> = {}): LevelGame => ({ date, accuracy, blunders, mistakes: 1, moves: 30, source: 'hra', ...extra });
const real = { mode: 'real' as const };

describe('odhad úrovně', () => {
  it('bez dat vrací výchozí odhad s nulovou jistotou', () => {
    const e = estimateRating(base);
    expect(e.confidence).toBe(0);
    expect(e.rating).toBe(1100);
  });
  it('s partiemi a úlohami dává rozsah; rating úloh se převádí změřeným rozdílem a zdroje váží podle přesnosti', () => {
    const e = estimateRating({ ...base, ratedGames: 12, gameRating: 1300, puzzlesDone: 100, puzzleRating: 1500 });
    // převod úloh na partie má mezi hráči rozptyl ± 210 bodů – samotné úlohy a pár partií jistotu nedají
    expect(e.confidence).toBe(1);
    // úlohy 1500 → 1277 (rozdíl 223 bodů podle změřené křivky), partie 1300
    expect(e.rating).toBe(1290);
    expect(e.lo).toBe(1000);
    expect(e.hi).toBe(1570);
    expect(e.sources.map((s) => [s.id, s.n, s.mid])).toEqual([['games', 12, 1300], ['puzzles', 100, 1277]]);
    expect(e.conflict).toBeNull();
  });
  it('málo dat: jedna dvě partie ani pár úloh odhad nedělají; se samotným testem je rozsah široký', () => {
    expect(estimateRating({ ...base, ratedGames: 2, puzzlesDone: 9 }).confidence).toBe(0);
    const t = estimateRating({ ...base, diagnosisRating: 1300 });
    expect(t).toMatchObject({ rating: 1300, confidence: 1, lo: 970, hi: 1630 });
    // víc výkonů = užší rozsah, ale nejistota převodu nezmizí
    const few = estimateRating({ ...base, puzzlesDone: 20, puzzleRating: 1500 });
    const many = estimateRating({ ...base, puzzlesDone: 2000, puzzleRating: 1500 });
    expect(many.hi - many.lo).toBeLessThan(few.hi - few.lo);
    expect(many.hi - many.lo).toBeGreaterThanOrEqual(690);
  });
  it('přizpůsobivý test je na stupnici úloh a nejistota převodu se s úlohami započte jen jednou', () => {
    // test 1500 ± 90 na stupnici úloh → síla kolem 1280 (rozdíl 223 bodů)
    const t = estimateRating({ ...base, diagnosisRating: 1500, diagnosisSe: 90 });
    expect(t.rating).toBe(1280);
    expect(t.sources[0]).toMatchObject({ id: 'test', mid: 1277 });
    // ne užší než nejistota převodu úlohy → partie (210)
    expect(t.sd).toBeGreaterThan(210);
    expect(t.sd).toBeLessThan(240);
    // s úlohami k tomu: rozsah se zúží jen o statistickou část, pod 210 se nedostane
    const both = estimateRating({ ...base, diagnosisRating: 1500, diagnosisSe: 90, puzzlesDone: 400, puzzleRating: 1500 });
    expect(both.rating).toBe(1280);
    expect(both.sd).toBeGreaterThan(210);
    expect(both.sd).toBeLessThan(t.sd);
    expect(both.sources.map((s) => s.id)).toEqual(['puzzles', 'test']);
  });
  it('zdroje, které se rozcházejí víc než jejich nejistota, se nezprůměrují mlčky', () => {
    const e = estimateRating({ ...base, ratedGames: 60, gameRating: 900, puzzlesDone: 800, puzzleRating: 2000 });
    expect(e.conflict).toContain('Úlohy ti jdou výrazně líp než partie');
    expect(estimateRating({ ...base, ratedGames: 60, gameRating: 1900, puzzlesDone: 800, puzzleRating: 1400 }).conflict).toContain('V partiích');
  });
  it('změna v čase je skutečná až nad dvojnásobkem nejistoty změny', () => {
    const e = estimateRating({ ...base, puzzlesDone: 300, puzzleRating: 1500 });
    expect(e.sdChange).toBeGreaterThan(45);
    expect(e.sdChange).toBeLessThan(60);
    expect(realChange(60, e.sdChange)).toBe(false);
    expect(realChange(-200, e.sdChange)).toBe(true);
  });
  it('název úrovně: jedna úroveň u úzkého rozsahu, jinak „A až B“, bez dat nic', () => {
    expect(tierLabel({ rating: 1250, lo: 1120, hi: 1380, confidence: 2 })).toEqual({ name: 'Mírně pokročilý', between: false });
    expect(tierLabel({ rating: 1300, lo: 970, hi: 1630, confidence: 1 })).toEqual({ name: 'Hráč pro radost až Pokročilý', between: true });
    expect(tierLabel({ rating: 1100, lo: 1100, hi: 1100, confidence: 0 })).toBeNull();
  });
  it('úrovně na sebe navazují a pásmo má postup 0–100', () => {
    expect(tierOf(0).index).toBe(0);
    expect(tierOf(799).name).toBe(TIERS[0].name);
    expect(tierOf(800).index).toBe(1);
    const t = tierOf(1250);
    expect(t.name).toBe('Mírně pokročilý');
    expect(t.toNext).toBe(150);
    expect(t.progress).toBe(50);
    expect(tierOf(2400).next).toBeUndefined();
  });
});

describe('na čem teď pracovat', () => {
  const weak = { id: 'vidlicka', label: 'Vidličky a dvojí údery', note: 'o 110 ± 70 bodů pod tvým průměrem' };
  const games = (n: number, blunders: number, extra: Partial<LevelGame> = real) => Array.from({ length: n }, (_, i) => g(`2026-12-${String(i + 1).padStart(2, '0')}`, 70, blunders, extra));
  it('hrubé chyby v partiích bez pomoci mají přednost', () => {
    const f = recommendFocus(games(6, 2), weak)!;
    expect(f.text).toContain('Pozornost: v posledních 6 partiích bez pomoci děláš 2,0 hrubé chyby na partii');
    expect(f.href).toBe('#/trenink/strazce');
  });
  it('jinak téma úloh prokazatelně pod průměrem', () => {
    expect(recommendFocus(games(6, 0), weak)).toEqual({ text: 'Úlohy na téma „Vidličky a dvojí údery“: o 110 ± 70 bodů pod tvým průměrem.', href: '#/ulohy?filtr=vidlicka' });
    // málo partií bez pomoci nebo jen partie s trenérem: o pozornosti se nic netvrdí
    expect(recommendFocus(games(4, 3), weak)!.href).toBe('#/ulohy?filtr=vidlicka');
    expect(recommendFocus(games(8, 3, { mode: 'coach' }), weak)!.href).toBe('#/ulohy?filtr=vidlicka');
  });
  it('bez prokazatelné slabiny neradí nic', () => {
    expect(recommendFocus(games(8, 0))).toBeNull();
    expect(recommendFocus([])).toBeNull();
  });
});

describe('vývoj', () => {
  it('týdenní klíč je pondělí', () => {
    expect(weekKey('2026-12-19')).toBe('2026-12-14');
    expect(weekKey('2026-12-14')).toBe('2026-12-14');
    expect(weekKey('2026-12-20')).toBe('2026-12-14');
  });
  it('porovná posledních 30 dní s předchozími: šipku dostane jen změna větší než běžné kolísání', () => {
    // dvě partie proti dvěma: řádek se ukáže, ale šipka ne (na to je dat málo)
    const few = [g('2026-10-25', 60, 3, real), g('2026-11-05', 62, 3, real), g('2026-11-28', 75, 1, real), g('2026-12-10', 78, 1, real)];
    const log = { '2026-11-16': { r: 1100, pr: 1200, gr: 1000, sk: {}, pn: 15, gn: 3 } };
    const t = trends({ ...base, history: few, puzzlesDone: 40, puzzleRating: 1340, ratedGames: 4, gameRating: 1005 }, log);
    expect(t.find((x) => x.label.startsWith('Hrubé'))).toMatchObject({ before: '3,0', now: '1,0', dir: 0 });
    expect(t.find((x) => x.label.startsWith('Přesnost'))!.dir).toBe(0);
    // rating úloh: +140 bodů a 25 hodnocených úloh mezi tím → skutečná změna; rating z partií +5 ne
    expect(t.find((x) => x.label === 'Rating úloh')).toMatchObject({ before: '1200', now: '1340', dir: 1 });
    // dvě partie proti dvěma: směr se netestuje a řádek to přizná
    expect(t.find((x) => x.label.startsWith('Hrubé'))!.unsure).toBe(true);
    // +90 bodů je v mezích vlastního kolísání ratingu (hranice je 2 · √2 · 45 ≈ 127), i po spoustě úloh
    const small = trends({ ...base, history: [], puzzlesDone: 240, puzzleRating: 1290 }, log);
    expect(small.find((x) => x.label === 'Rating úloh')!.dir).toBe(0);
    expect(t.find((x) => x.label === 'Rating z partií')!.dir).toBe(0);
    expect(verdict(t)).toMatch(/^Zlepšuješ se: rating úloh/);
    // stejných +140 bodů po deseti úlohách je kolísání
    const noisy = trends({ ...base, history: [], puzzlesDone: 25, puzzleRating: 1340 }, log);
    expect(noisy.find((x) => x.label === 'Rating úloh')!.dir).toBe(0);
    expect(verdict(noisy)).toMatch(/^Beze změny, kterou by šlo odlišit od náhody/);

    // osm partií proti osmi, hrubé chyby 3 → 1 a přesnost 60 → 77: zlepšení
    const day = (m: number, d: number) => `2026-${m}-${String(d).padStart(2, '0')}`;
    const many = [
      ...Array.from({ length: 8 }, (_, i) => g(day(10, 22 + i), 58 + (i % 5), 3, real)),
      ...Array.from({ length: 8 }, (_, i) => g(day(12, 1 + i), 75 + (i % 5), 1, real)),
    ];
    const t2 = trends({ ...base, history: many }, {});
    expect(t2.find((x) => x.label.startsWith('Hrubé'))!.dir).toBe(1);
    expect(t2.find((x) => x.label.startsWith('Přesnost'))!.dir).toBe(1);
    // partie s trenérem se do srovnání neberou (se Strážcem je hrubých chyb míň z principu)
    expect(trends({ ...base, history: many.map((x) => ({ ...x, mode: 'coach' as const })) }, {})).toEqual([]);
    expect(verdict([])).toMatch(/sbírám data/);
  });
  it('snapshotBefore bere záznam starý aspoň měsíc, jinak nejstarší starší než týden', () => {
    const log = { '2026-11-02': { r: 1, pr: 1, gr: 1, sk: {} }, '2026-11-16': { r: 2, pr: 2, gr: 2, sk: {} }, '2026-12-14': { r: 3, pr: 3, gr: 3, sk: {} } };
    expect(snapshotBefore(log, '2026-12-19')!.date).toBe('2026-11-16');
    expect(snapshotBefore({ '2026-12-07': log['2026-11-02'] }, '2026-12-19')!.date).toBe('2026-12-07');
    expect(snapshotBefore({ '2026-12-14': log['2026-11-02'] }, '2026-12-19')).toBeNull();
  });
  it('srovná partie naostro a s trenérem', () => {
    const c = modeCompare([g('2026-12-01', 80, 1), g('2026-12-02', 70, 3, { mode: 'real' }), g('2026-12-03', 74, 2, { source: 'online' })]);
    expect(c.coach).toMatchObject({ n: 1, accuracy: 80 });
    expect(c.real).toMatchObject({ n: 2, accuracy: 72 });
    expect(c.real!.blunders).toBe(2.5);
  });
});

describe('graf úrovně za celou dobu', () => {
  const snap = (r: number, over: Record<string, unknown> = {}) => ({ r, pr: r + 200, gr: 1000, sk: {}, b: 2 as const, ...over });
  const est = { rating: 1300, lo: 1100, hi: 1500, confidence: 1 as const, sd: 120, sdChange: 60, sources: [{ id: 'puzzles' }], conflict: null } as never;

  it('týdenní záznamy po řadě, nakonec dnešek; pásmo jen kde je známá nejistota', async () => {
    const { levelSeries } = await import('../src/lib/level');
    const log = {
      '2026-11-30': snap(1150),
      '2026-12-07': snap(1200, { src: 'puzzles', u: 100 }),
      '2026-12-14': snap(1250, { src: 'puzzles', u: 100 }),
      // starý záznam na jiné stupnici se nekreslí
      '2026-11-23': { r: 900, pr: 1100, gr: 1000, sk: {} },
      // záznam z právě běžícího týdne nahradí dnešní stav
      '2026-12-21': snap(1290, { src: 'puzzles', u: 100 }),
    };
    const s = levelSeries(log, '2026-12-23', est);
    expect(s.map((p) => [p.date, p.rating])).toEqual([['2026-11-30', 1150], ['2026-12-07', 1200], ['2026-12-14', 1250], ['2026-12-23', 1300]]);
    expect(s[0].lo).toBeUndefined();
    expect(s[1]).toMatchObject({ lo: 1040, hi: 1360 });
    expect(s[3]).toMatchObject({ now: true, lo: 1100, hi: 1500 });
    expect(s.some((p) => p.changed)).toBe(false);
  });

  it('označí místo, kde se změnily zdroje odhadu; bez dat graf není', async () => {
    const { levelSeries } = await import('../src/lib/level');
    const log = { '2026-12-07': snap(1200, { src: 'puzzles', u: 100 }), '2026-12-14': snap(1600, { src: 'outside+puzzles', u: 70 }) };
    const s = levelSeries(log, '2026-12-23', { ...(est as object), sources: [{ id: 'outside' }, { id: 'puzzles' }] } as never);
    expect(s.map((p) => !!p.changed)).toEqual([false, true, false]);
    // dnes zdroj ubyl → značka u dnešního bodu
    expect(levelSeries(log, '2026-12-23', est).at(-1)).toMatchObject({ now: true, changed: true });
    expect(levelSeries({}, '2026-12-23', { ...(est as object), confidence: 0 } as never)).toEqual([]);
  });
});
