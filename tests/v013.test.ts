// v0.13: týdenní shrnutí a cíl, repertoár z vlastních partií, archiv partií (id, slučování).
import { describe, it, expect } from 'vitest';
import { weekRange, prevWeek, weekStats, suggestGoal, goalLines, weekSentence, type WeekGame } from '../src/lib/week';
import { repertoireDeviations, type OpeningGame } from '../src/lib/repdev';
import { REPERTOIRES } from '../src/content/repertoire';
import { mergeValue } from '../src/lib/sync';

describe('týdenní shrnutí', () => {
  it('týden je pondělí až neděle', () => {
    expect(weekRange('2026-12-19')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(weekRange('2026-12-14').from).toBe('2026-12-14');
    expect(prevWeek('2026-12-19')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });
  const g = (date: string, blunders: number, extra: Partial<WeekGame> = {}): WeekGame => ({ date, blunders, accuracy: 70, source: 'hra', ...extra });
  const history = [g('2026-12-08', 3), g('2026-12-10', 2, { mode: 'real' }), g('2026-12-15', 1, { source: 'online' }), g('2026-12-16', 2), g('2026-12-16', 0, { source: 'import' })];
  const days = { '2026-12-08': { puzzles: 5 }, '2026-12-10': { games: 1 }, '2026-12-13': {}, '2026-12-15': { puzzles: 8, games: 1 }, '2026-12-16': { games: 1 }, '2026-12-17': { reading: 1 } };
  it('počítá dny, partie a partie bez pomoci; hrubé chyby jen z partií bez pomoci; importy bez dne partie se nepočítají', () => {
    const cur = weekStats(history, days, '2026-12-14', '2026-12-20');
    // dvě partie, z toho jedna bez pomoci (online, 1 hrubá chyba); partie s trenérem (2 chyby) se do chyb nepočítá
    expect(cur).toEqual({ days: 3, games: 2, real: 1, blunders: 1, accuracy: 70, puzzles: 8 });
    const prev = weekStats(history, days, '2026-12-07', '2026-12-13');
    expect(prev).toMatchObject({ days: 2, games: 2, real: 1, blunders: 2 });
  });
  it('cíl je o kousek nad minulým týdnem a plnění se počítá správně', () => {
    const prev = weekStats(history, days, '2026-12-07', '2026-12-13');
    const goal = suggestGoal('2026-12-14', prev);
    expect(goal).toEqual({ week: '2026-12-14', days: 3, real: 2, blunders: 1.7 });
    const lines = goalLines(goal, weekStats(history, days, '2026-12-14', '2026-12-20'));
    expect(lines.map((l) => l.done)).toEqual([true, false, true]);
    expect(lines[1].text).toBe('1 z 2');
    expect(lines[2].label).toBe('Nejvýš 1,7 hrubé chyby na partii');
  });
  it('bez partií minulý týden nemá cíl na hrubé chyby a věta to řekne lidsky', () => {
    const empty = weekStats([], {}, '2026-12-07', '2026-12-13');
    expect(suggestGoal('2026-12-14', empty)).toEqual({ week: '2026-12-14', days: 3, real: 1, blunders: null });
    expect(weekSentence(empty, empty)).toMatch(/ještě netrénoval/);
    const cur = weekStats(history, days, '2026-12-14', '2026-12-20');
    const prev = weekStats(history, days, '2026-12-07', '2026-12-13');
    expect(weekSentence(cur, prev)).toMatch(/méně hrubých chyb \(2,0 → 1,0 na partii\).*víc dní tréninku \(2 → 3\)/);
  });
});

describe('repertoár z vlastních partií', () => {
  const game = (c: 'w' | 'b', m: string, d = '2026-12-10'): OpeningGame => ({ d, c, m: m.split(' ') });
  it('najde můj odchod z repertoáru a spočítá opakování', () => {
    const ruy = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6';
    const devs = repertoireDeviations([game('w', ruy), game('w', ruy, '2026-12-12'), game('w', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6')], REPERTOIRES);
    const me = devs.filter((d) => d.who === 'me');
    expect(me).toHaveLength(1);
    expect(me[0]).toMatchObject({ count: 2, moveNo: '3.', played: 'Sb5', path: '1.e4 e5 2.Jf3 Jc6', last: '2026-12-12', rep: 'italska' });
    expect(me[0].expected).toContain('Sc4');
  });
  it('pozná, když z repertoáru vyvedl soupeř, a nepočítá partie mimo repertoár', () => {
    const devs = repertoireDeviations([game('w', 'e2e4 e7e5 g1f3 f7f5 f3e5 d8f6'), game('w', 'c2c4 e7e5 b1c3 g8f6')], REPERTOIRES);
    expect(devs.filter((d) => d.who === 'me')).toHaveLength(0);
    const opp = devs.filter((d) => d.who === 'opp');
    expect(opp).toHaveLength(1);
    expect(opp[0]).toMatchObject({ moveNo: '2…', played: 'f5', path: '1.e4 e5 2.Jf3' });
  });
});

describe('archiv partií při synchronizaci', () => {
  const a = { id: 'g1', at: 100, moves: ['e2e4'], reviews: [null] };
  const aRich = { id: 'g1', at: 100, moves: ['e2e4'], reviews: [{ cls: 'best' }], evals: [50, 55] };
  const b = { id: 'g2', at: 200, moves: ['d2d4'], reviews: [] };
  it('sjednotí partie, nechá bohatší verzi a řadí od nejnovější', () => {
    const out = JSON.parse(mergeValue('sachmat.archive', JSON.stringify([a]), JSON.stringify([b, aRich])));
    expect(out.map((g: { id: string }) => g.id)).toEqual(['g2', 'g1']);
    expect(out[1].evals).toEqual([50, 55]);
  });
  it('zahájení z partií se sjednotí bez duplicit', () => {
    const x = { d: '2026-12-01', c: 'w', m: ['e2e4', 'e7e5'] };
    const y = { d: '2026-12-02', c: 'b', m: ['d2d4', 'd7d5'] };
    expect(JSON.parse(mergeValue('sachmat.openingLog', JSON.stringify([x]), JSON.stringify([x, y])))).toEqual([x, y]);
  });
});
