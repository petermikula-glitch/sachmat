// Partie hrané jinde (Lichess, Chess.com, vlastní zápis) se počítají do týdne, kdy se opravdu hrály.
import { describe, it, expect } from 'vitest';
import { hasPlayedDate, localDay, insertByDate, applyPlayedDates, type PlayedRecord } from '../src/lib/played';
import { weekStats, gamesPlayed, type WeekGame } from '../src/lib/week';
import { trends, type LevelGame, type LevelInput } from '../src/lib/level';
import { buildWeekContext } from '../src/lib/weekReport';

describe('den, kdy se partie hrála', () => {
  it('partie z aplikace ho má vždy, partie odjinud jen s příznakem', () => {
    expect(hasPlayedDate({ source: 'hra' })).toBe(true);
    expect(hasPlayedDate({ source: 'online' })).toBe(true);
    expect(hasPlayedDate({ source: 'import', dated: true })).toBe(true);
    // import ze starší verze: v `date` je den rozboru
    expect(hasPlayedDate({ source: 'import' })).toBe(false);
    expect(hasPlayedDate({ source: 'import', dated: false })).toBe(false);
  });
  it('den z času bere místní datum', () => {
    const noon = new Date(2026, 11, 14, 12, 0).getTime();
    expect(localDay(noon)).toBe('2026-12-14');
    expect(localDay(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    expect(localDay(new Date(2026, 0, 5, 0, 1).getTime())).toBe('2026-01-05');
  });
  it('záznam se zařadí mezi partie své doby, dnešní na konec', () => {
    const list = [{ date: '2026-12-01', n: 1 }, { date: '2026-12-10', n: 2 }, { date: '2026-12-10', n: 3 }, { date: '2026-12-18', n: 4 }];
    insertByDate(list, { date: '2026-12-20', n: 5 });
    insertByDate(list, { date: '2026-12-10', n: 6 });
    insertByDate(list, { date: '2026-11-02', n: 7 });
    insertByDate(list, { date: '2026-12-18', n: 8 });
    expect(list.map((x) => x.n)).toEqual([7, 1, 2, 3, 6, 4, 8, 5]);
    const empty: { date: string }[] = [];
    insertByDate(empty, { date: '2026-12-20' });
    expect(empty).toHaveLength(1);
  });
  it('starším importům doplní den partie, když ho zná, a seznam nechá seřazený', () => {
    const list: PlayedRecord[] = [
      { date: '2026-12-01', source: 'hra', key: 'a', at: 1 },
      { date: '2026-12-19', source: 'import', key: 'import-lichess-x1', at: 999 },
      { date: '2026-12-19', source: 'import', key: 'vlastni-vl-g1', at: 998 },
      { date: '2026-12-19', source: 'import', key: 'import-lichess-nezname', at: 997 },
      { date: '2026-12-19', source: 'import', key: 'import-lichess-x2', dated: true, at: 5 },
      { date: '2026-12-20', source: 'hra', key: 'a', at: 2 },
    ];
    const known = new Map<string, { date: string; at?: number }>([
      ['import-lichess-x1', { date: '2026-11-20', at: 123 }],
      ['vlastni-vl-g1', { date: '2026-12-05' }],
      // už opravený záznam ani partie z aplikace se nemění
      ['import-lichess-x2', { date: '2026-01-01', at: 1 }],
      ['a', { date: '2026-01-01' }],
    ]);
    expect(applyPlayedDates(list, known)).toBe(true);
    expect(list.map((r) => [r.key, r.date, r.dated ?? false, r.at])).toEqual([
      ['import-lichess-x1', '2026-11-20', true, 123],
      ['a', '2026-12-01', false, 1],
      // čas rozboru není čas partie – u vlastní partie se zahodí
      ['vlastni-vl-g1', '2026-12-05', true, undefined],
      ['import-lichess-nezname', '2026-12-19', false, 997],
      ['import-lichess-x2', '2026-12-19', true, 5],
      ['a', '2026-12-20', false, 2],
    ]);
    // podruhé už není co měnit
    expect(applyPlayedDates(list, known)).toBe(false);
    expect(applyPlayedDates(list, new Map([['import-lichess-nezname', { date: 'nesmysl' }]]))).toBe(false);
  });
});

describe('týdenní čísla', () => {
  const g = (date: string, blunders: number, extra: Partial<WeekGame> = {}): WeekGame => ({ date, blunders, accuracy: 70, source: 'hra', ...extra });
  const imp = (date: string, blunders: number, accuracy = 70): WeekGame => g(date, blunders, { source: 'import', dated: true, accuracy });
  const WEEK = ['2026-12-14', '2026-12-20'] as const;
  const PREV = ['2026-12-07', '2026-12-13'] as const;

  it('vlastní partie a partie z Lichess se počítají do týdne, kdy se hrály, jako partie bez pomoci', () => {
    const history = [g('2026-12-15', 2), imp('2026-12-16', 0, 90), imp('2026-12-09', 4)];
    // hrubé chyby a přesnost jen z partie bez pomoci (ta z Lichess); partie s trenérem se do nich nepočítá
    expect(weekStats(history, {}, ...WEEK)).toMatchObject({ games: 2, real: 1, blunders: 0, accuracy: 90 });
    expect(weekStats(history, {}, ...PREV)).toMatchObject({ games: 1, real: 1, blunders: 4 });
  });
  it('hromadný import starých partií aktuální ani minulý týden nezmění', () => {
    const mine = [g('2026-12-08', 1), g('2026-12-15', 2, { mode: 'real' })];
    const before = [weekStats(mine, {}, ...WEEK), weekStats(mine, {}, ...PREV)];
    // dvacet partií z léta, rozebraných dnes: v historii mají den, kdy se hrály
    const old = Array.from({ length: 20 }, (_, i) => imp(`2026-07-${String(i + 1).padStart(2, '0')}`, 5, 40));
    const history = [...old, ...mine];
    expect([weekStats(history, {}, ...WEEK), weekStats(history, {}, ...PREV)]).toEqual(before);
    // do svého týdne ale patří
    expect(weekStats(history, {}, '2026-06-29', '2026-07-05')).toMatchObject({ games: 5, real: 5, blunders: 5 });
  });
  it('import ze starší verze (den rozboru místo dne partie) se dál nepočítá', () => {
    const history = [g('2026-12-15', 2), g('2026-12-16', 0, { source: 'import' })];
    expect(weekStats(history, {}, ...WEEK)).toMatchObject({ games: 1, real: 0, blunders: null });
    expect(gamesPlayed(history, ...WEEK)).toHaveLength(1);
  });
  it('podklady týdenní zprávy počítají výsledky ze stejných partií jako čísla týdne', () => {
    const history = [
      { ...g('2026-12-15', 2), outcome: 'loss' },
      { ...imp('2026-12-16', 0), outcome: 'win', fastErr: 1, timedErr: 2 },
      // starý import bez dne partie a partie z jiného týdne
      { ...g('2026-12-17', 3, { source: 'import' }), outcome: 'loss' },
      { ...imp('2026-07-01', 5), outcome: 'loss' },
    ];
    const text = buildWeekContext({ from: WEEK[0], to: WEEK[1], prevFrom: PREV[0], prevTo: PREV[1], history, days: {}, kindDays: {}, kindLabels: {}, moments: [] });
    expect(text).toContain('Tento týden: 0 dní tréninku, 2 partie (1 naostro)');
    expect(text).toContain('Výsledky partií: 1 výhra, 0 remíz, 1 prohra.');
    expect(text).toContain('1 z 2 chyb zahráno do 5 vteřin');
  });
});

describe('vývoj za 30 dní', () => {
  const base: LevelInput = {
    today: '2026-12-19',
    puzzleRating: 1000,
    puzzlesDone: 0,
    gameRating: 800,
    ratedGames: 0,
    history: [],
    themeStats: {},
    guard: { ok: 0, fail: 0 },
    thinking: { threatAsked: 0, threatOk: 0, whyAsked: 0, whyOk: 0 },
    evalQuiz: { total: 0, points: 0 },
    plans: { ok: 0, total: 0 },
    repertoire: { cards: 0, avgBox: 0, total: 10 },
    openingMistakes: 0,
    endgames: { mastered: 0, total: 10 },
    technique: { ok: 0, tries: 0 },
    course: { passed: 0, total: 10 },
  };
  const g = (date: string, accuracy: number, blunders: number, extra: Partial<LevelGame> = {}): LevelGame => ({ date, accuracy, blunders, mistakes: 1, moves: 30, source: 'hra', mode: 'real', ...extra });
  const mine = [g('2026-10-25', 60, 3), g('2026-11-05', 62, 3), g('2026-11-28', 75, 1), g('2026-12-10', 78, 1)];
  const blund = (history: LevelGame[]) => trends({ ...base, history }, {}).find((t) => t.label.startsWith('Hrubé'));

  it('hromadný import starých partií srovnání nezmění', () => {
    const before = blund(mine);
    // dvě partie proti dvěma: čísla se ukážou, šipka ne (na to je dat málo)
    expect(before).toMatchObject({ before: '3,0', now: '1,0', dir: 0 });
    // partie z jara rozebrané dnes: mají svůj den, do žádného z obou období nepatří
    const old = Array.from({ length: 15 }, (_, i) => g(`2026-04-${String(i + 1).padStart(2, '0')}`, 30, 6, { source: 'import', dated: true }));
    expect(blund([...old, ...mine])).toEqual(before);
  });
  it('import ze starší verze (den rozboru) se do období nepočítá', () => {
    const legacy = Array.from({ length: 10 }, () => g('2026-12-18', 30, 6, { source: 'import' }));
    expect(blund([...mine, ...legacy])).toEqual(blund(mine));
  });
  it('partie hraná jinde v posledních 30 dnech se počítá podle dne, kdy se hrála', () => {
    const recent = [g('2026-12-12', 70, 5, { source: 'import', dated: true }), g('2026-11-01', 60, 1, { source: 'import', dated: true })];
    // posledních 30 dní: 1, 1, 5 → 2,3; předchozích 30: 3, 3, 1 → 2,3
    expect(blund([...mine, ...recent])).toMatchObject({ before: '2,3', now: '2,3', dir: 0 });
  });
});
