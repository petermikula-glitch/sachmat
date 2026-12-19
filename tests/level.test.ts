// Profil hráče: odhad úrovně, dovednosti a vývoj.
import { describe, it, expect } from 'vitest';
import { estimateRating, tierOf, skillScores, trends, verdict, weekKey, snapshotBefore, modeCompare, TIERS, type LevelInput, type LevelGame } from '../src/lib/level';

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

describe('odhad úrovně', () => {
  it('bez dat vrací výchozí odhad s nulovou jistotou', () => {
    const e = estimateRating(base);
    expect(e.confidence).toBe(0);
    expect(e.rating).toBe(1100);
  });
  it('s partiemi a úlohami váží rating z partií víc a rating úloh snižuje', () => {
    const e = estimateRating({ ...base, ratedGames: 12, gameRating: 1300, puzzlesDone: 100, puzzleRating: 1500 });
    expect(e.confidence).toBe(2);
    expect(e.rating).toBeGreaterThan(1300);
    expect(e.rating).toBeLessThan(1380);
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

describe('dovednosti', () => {
  it('bez dat jsou všechny „málo dat“', () => {
    expect(skillScores(base).every((s) => s.score === null)).toBe(true);
  });
  it('pozornost klesá s hrubými chybami a všechna skóre jsou v 0–100', () => {
    const few = skillScores({ ...base, history: [g('2026-12-10', 85, 0), g('2026-12-11', 82, 0), g('2026-12-12', 80, 1)] });
    const many = skillScores({ ...base, history: [g('2026-12-10', 60, 3), g('2026-12-11', 55, 4), g('2026-12-12', 58, 3)] });
    const a1 = few.find((s) => s.id === 'pozornost')!.score!;
    const a2 = many.find((s) => s.id === 'pozornost')!.score!;
    expect(a1).toBeGreaterThan(a2);
    for (const s of [...few, ...many]) if (s.score !== null) expect(s.score).toBeGreaterThanOrEqual(0), expect(s.score).toBeLessThanOrEqual(100);
    expect(few.find((s) => s.id === 'pozornost')!.detail).toContain('0,3 hrubé chyby');
  });
  it('taktika vychází z ratingu úloh', () => {
    const s = skillScores({ ...base, puzzlesDone: 50, puzzleRating: 1300 }).find((x) => x.id === 'taktika')!;
    expect(s.score).toBe(50);
  });
});

describe('vývoj', () => {
  it('týdenní klíč je pondělí', () => {
    expect(weekKey('2026-12-19')).toBe('2026-12-14');
    expect(weekKey('2026-12-14')).toBe('2026-12-14');
    expect(weekKey('2026-12-20')).toBe('2026-12-14');
  });
  it('porovná posledních 30 dní s předchozími a pozná zlepšení', () => {
    const history = [g('2026-10-25', 60, 3), g('2026-11-05', 62, 3), g('2026-11-28', 75, 1), g('2026-12-10', 78, 1)];
    const log = { '2026-11-16': { r: 1100, pr: 1200, gr: 1000, sk: {}, pn: 25, gn: 3 } };
    const t = trends({ ...base, history, puzzlesDone: 40, puzzleRating: 1290, ratedGames: 4, gameRating: 1005 }, log);
    expect(t.find((x) => x.label.startsWith('Hrubé'))).toMatchObject({ before: '3,0', now: '1,0', dir: 1 });
    expect(t.find((x) => x.label === 'Rating úloh')).toMatchObject({ before: '1200', now: '1290', dir: 1 });
    expect(t.find((x) => x.label === 'Rating z partií')!.dir).toBe(0);
    expect(verdict(t)).toMatch(/^Zlepšuješ se/);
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
