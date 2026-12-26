import { describe, it, expect } from 'vitest';
import { verdictOf, forPlayer, pieceCount } from '../src/lib/tablebase';
import { FILTERS } from '../src/content/themes';
import { CHUNKED } from '../src/content/puzzles';
import { readFileSync } from 'node:fs';

describe('databáze koncovek', () => {
  it('kategorie z databáze na výhru / remízu / prohru', () => {
    expect(verdictOf('win')).toBe('win');
    expect(verdictOf('loss')).toBe('loss');
    expect(verdictOf('draw')).toBe('draw');
    // kvůli pravidlu 50 tahů se výhra nedá dotáhnout
    expect(verdictOf('cursed-win')).toBe('draw');
    expect(verdictOf('blessed-loss')).toBe('draw');
    expect(verdictOf('maybe-win')).toBeNull();
    expect(verdictOf('unknown')).toBeNull();
    expect(verdictOf(undefined)).toBeNull();
  });
  it('pohled hráče: soupeř na tahu prohrává = já vyhrávám', () => {
    expect(forPlayer('loss', 'b', 'w')).toBe('win');
    expect(forPlayer('win', 'b', 'w')).toBe('loss');
    expect(forPlayer('win', 'w', 'w')).toBe('win');
    expect(forPlayer('draw', 'b', 'w')).toBe('draw');
  });
  it('počet figur', () => {
    expect(pieceCount('8/8/8/4k3/8/8/8/4K2Q w - - 0 1')).toBe(3);
    expect(pieceCount('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(32);
  });
});

describe('nová témata úloh', () => {
  type Raw = [string, string, string, number, string];
  const base = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as Raw[];
  it('každé téma bez vlastní sady má dost úloh v základním výběru a ve svých sadách', () => {
    // (těžká sada pro pokročilé má vlastní soubor a vybírá podle obtížnosti – tests/advanced.test.ts)
    const extra = FILTERS.filter((f) => f.sets && !f.minRating);
    expect(extra.map((f) => f.id)).toEqual(['zakladni-rada', 'utok-na-krale', 'promena', 'vezovky', 'pescovky', 'zugzwang']);
    for (const f of extra) {
      for (const s of f.sets!) expect(CHUNKED, `${f.id}: sada ${s}`).toContain(s);
      const has = (r: Raw) => r[4].split(' ').some((t) => f.themes.includes(t));
      const inBase = base.filter(has).length;
      let inSets = 0;
      for (const s of f.sets!) inSets += (JSON.parse(readFileSync(`public/data/puzzles/${s}.json`, 'utf8')) as Raw[]).filter(has).length;
      expect(inBase, `${f.id} v základním výběru`).toBeGreaterThanOrEqual(150);
      expect(inBase + inSets, `${f.id} celkem`).toBeGreaterThanOrEqual(400);
    }
  });
  it('názvy témat jsou jedinečné', () => {
    expect(new Set(FILTERS.map((f) => f.id)).size).toBe(FILTERS.length);
    expect(new Set(FILTERS.map((f) => f.label)).size).toBe(FILTERS.length);
  });
});

import { addDiagnosis, diagHistoryOf, compareDiagnoses, retestDue, daysSinceDiagnosis, AREAS, type CourseState, type Diagnosis } from '../src/lib/courseutil';
import { mergeValue } from '../src/lib/sync';

describe('opakovaný test', () => {
  const diag = (date: string, rating: number, ok: number): Diagnosis => ({
    date,
    rating,
    level: 1,
    areas: { pozornost: { ok, n: 3 }, dvojity: { ok: 1, n: 3 } },
    eval: { ok: 3, n: 6 },
  });
  it('ukládá všechny testy, jeden na den, a starší data doplní', () => {
    const c: CourseState = { lessons: {}, diagnosis: diag('2026-10-01', 1000, 1) };
    expect(diagHistoryOf(c).map((d) => d.date)).toEqual(['2026-10-01']);
    addDiagnosis(c, diag('2026-11-01', 1100, 2));
    addDiagnosis(c, diag('2026-11-01', 1150, 3));
    expect(c.diagHistory!.map((d) => d.rating)).toEqual([1000, 1150]);
    expect(c.diagnosis!.rating).toBe(1150);
    for (let i = 0; i < 20; i++) addDiagnosis(c, diag(`2027-01-${String(i + 1).padStart(2, '0')}`, 1200 + i, 2));
    expect(c.diagHistory).toHaveLength(12);
    expect(c.diagHistory!.at(-1)!.date).toBe('2027-01-20');
  });
  it('porovná oblasti dvou testů', () => {
    const ch = compareDiagnoses(diag('2026-10-01', 1000, 1), diag('2026-11-01', 1100, 3), AREAS);
    expect(ch.find((x) => x.id === 'pozornost')).toMatchObject({ before: 33, now: 100, dir: 1 });
    expect(ch.find((x) => x.id === 'dvojity')).toMatchObject({ dir: 0 });
    expect(ch.find((x) => x.id === 'eval')).toMatchObject({ before: 50, now: 50 });
  });
  it('kontrolní test je na řadě po čtyřech týdnech', () => {
    const c = { diagnosis: diag('2026-11-20', 1000, 1) };
    expect(daysSinceDiagnosis(c, '2026-12-19')).toBe(29);
    expect(retestDue(c, '2026-12-19')).toBe(true);
    expect(retestDue(c, '2026-12-10')).toBe(false);
    expect(retestDue({}, '2026-12-10')).toBe(false);
  });
  it('synchronizace historii testů sjednotí', () => {
    const a = { lessons: {}, diagnosis: diag('2026-11-01', 1100, 2), diagHistory: [diag('2026-10-01', 1000, 1), diag('2026-11-01', 1100, 2)] };
    const b = { lessons: {}, diagnosis: diag('2026-12-01', 1200, 3) };
    const out = JSON.parse(mergeValue('sachmat.course', JSON.stringify(a), JSON.stringify(b)));
    expect(out.diagHistory.map((d: Diagnosis) => d.date)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']);
    expect(out.diagnosis.date).toBe('2026-12-01');
  });
});

import { buildWeekContext, pickMoments, weekHasActivity, WEEK_QUESTION, type WeekMoment } from '../src/lib/weekReport';

describe('týdenní zpráva trenéra – podklady', () => {
  const g = (date: string, blunders: number, accuracy: number, outcome: string, extra = {}) => ({ date, blunders, accuracy, source: 'hra' as const, mode: 'real' as const, outcome, ...extra });
  const history = [
    g('2026-12-08', 1, 80, 'win'),
    g('2026-12-14', 3, 62, 'loss', { fastErr: 3, timedErr: 4 }),
    g('2026-12-16', 2, 70, 'loss', { fastErr: 2, timedErr: 3 }),
    g('2026-12-18', 1, 84, 'win', { fastErr: 0, timedErr: 1 }),
  ];
  const days = { '2026-12-14': { games: 1, puzzles: 12 }, '2026-12-16': { games: 1 }, '2026-12-18': { games: 1, puzzles: 8 }, '2026-12-08': { games: 1 } };
  const m = (date: string, drop: number, cls = 'blunder'): WeekMoment => ({ date, opponent: 'Lidský soupeř', moveNo: 14, fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', played: 'Jd4', best: 'Jf6', cls, kind: 'visici', drop });

  it('pozná, jestli je o čem psát', () => {
    expect(weekHasActivity({ history, days, from: '2026-12-14', to: '2026-12-20' })).toBe(true);
    expect(weekHasActivity({ history: [], days: {}, from: '2026-12-14', to: '2026-12-20' })).toBe(false);
  });
  it('vybere nejhorší momenty, nejvýš jeden z partie', () => {
    const picked = pickMoments([m('2026-12-14', 30), m('2026-12-14', 55), m('2026-12-16', 40), m('2026-12-18', 20), m('2026-12-18', 90, 'inaccuracy'), m('2026-12-15', 35)]);
    expect(picked.map((x) => x.drop)).toEqual([55, 40, 35]);
  });
  it('podklady obsahují čísla týdne, srovnání, tempo, typy chyb a momenty', () => {
    const text = buildWeekContext({
      from: '2026-12-14',
      to: '2026-12-20',
      prevFrom: '2026-12-07',
      prevTo: '2026-12-13',
      history,
      days,
      kindDays: { '2026-12-14': { visici: 2, vidlicka: 1 }, '2026-12-01': { mat: 5 } },
      kindLabels: { visici: 'Nechal jsem figuru bez ochrany', vidlicka: 'Přehlédl jsem soupeřovu vidličku', mat: 'Dovolil jsem mat' },
      moments: [m('2026-12-14', 55), m('2026-12-16', 40)],
      goal: 'Trénovat 4 dny: nesplněno',
      lesson: 'rozdělaná lekce „Vidličky“',
    });
    expect(text).toContain('Tento týden: 3 dny tréninku, 3 partie (3 naostro), 20 úloh');
    expect(text).toContain('Týden předtím: 1 den tréninku, 1 partie');
    expect(text).toContain('1 výhra, 0 remíz, 2 prohry');
    expect(text).toContain('5 z 8 chyb zahráno do 5 vteřin');
    expect(text).toContain('Nechal jsem figuru bez ochrany 2×');
    expect(text).not.toContain('Dovolil jsem mat');
    expect(text).toContain('zahráno Jd4, lepší bylo Jf6 (ztráta 55 %');
    expect(text).toContain('Cíl týdne: Trénovat 4 dny: nesplněno');
    expect(text.length).toBeLessThanOrEqual(5500);
    // otázka se musí vejít do limitu serveru (600 znaků)
    expect(WEEK_QUESTION.length).toBeLessThanOrEqual(600);
  });
});

import { pickDuelPuzzles, duelVerdict, clock } from '../src/lib/duel';

describe('souboj v úlohách – výběr a verdikt', () => {
  type Raw = [string, string, string, number, string];
  const base = (JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as Raw[]).map(([id, , , rating]) => ({ id, rating, source: 'lichess' }));
  const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);

  it('deset různých úloh ze základní sady, od lehčích po těžší kolem ratingu', () => {
    for (const r of [600, 900, 1200, 1500, 1800, 2400]) {
      const p = pickDuelPuzzles(base, r, seeded(r));
      expect(p, `rating ${r}`).toHaveLength(10);
      expect(new Set(p.map((x) => x.id)).size).toBe(10);
      for (let i = 1; i < p.length; i++) expect(p[i].rating).toBeGreaterThanOrEqual(p[i - 1].rating);
      // v běžném rozsahu leží rating mezi nejlehčí a nejtěžší úlohou (na krajích sada tak těžké / lehké úlohy nemá)
      if (r >= 900 && r <= 1800) {
        expect(p[0].rating).toBeLessThan(r);
        expect(p.at(-1)!.rating).toBeGreaterThan(r);
      }
      expect(p.at(-1)!.rating).toBeGreaterThan(p[0].rating);
    }
  });
  it('nebere úlohy z rozšířených sad ani vlastní úvodní úlohy (soupeř je mít nemusí)', () => {
    const mixed = [...base.slice(0, 2000), { id: 'x1', rating: 1200, source: 'lichess', set: 'mat2' }, { id: 'x2', rating: 1200, source: 'vlastni' }];
    for (let s = 1; s < 30; s++) {
      const ids = pickDuelPuzzles(mixed, 1200, seeded(s)).map((p) => p.id);
      expect(ids).not.toContain('x1');
      expect(ids).not.toContain('x2');
    }
  });
  it('verdikt a čas', () => {
    const r = (solved: number, ms: number) => ({ solved, ms, answers: [] });
    expect(duelVerdict(r(7, 1), r(5, 1), 'Petr')).toBe('Vyhrál jsi 7 : 5!');
    expect(duelVerdict(r(4, 1), r(5, 1), 'Petr')).toBe('Petr vyhrává 5 : 4.');
    expect(duelVerdict(r(5, 100), r(5, 200), 'Petr')).toContain('byl jsi rychlejší');
    expect(duelVerdict(r(5, 300), r(5, 200), 'Petr')).toContain('Petr byl(a) rychlejší');
    expect(clock(155_000)).toBe('2:35');
  });
});

import { runCheck, summarize } from '../src/lib/devicecheck';
import { WHATS_NEW } from '../src/content/whatsnew';

describe('zkouška zařízení a co je nového (v0.15)', () => {
  it('zkouška s výjimkou nebo po limitu je neúspěch s popisem, ne pád', async () => {
    const ok = await runCheck({ id: 'a', label: 'A', run: async () => ({ status: 'ok', detail: 'jde' }) });
    expect(ok).toMatchObject({ id: 'a', status: 'ok', detail: 'jde' });
    const bad = await runCheck({ id: 'b', label: 'B', run: async () => { throw new Error('spadlo'); } });
    expect(bad).toMatchObject({ status: 'fail', detail: 'spadlo' });
    const slow = await runCheck({ id: 'c', label: 'C', run: () => new Promise(() => {}) }, 30);
    expect(slow.status).toBe('fail');
    expect(slow.detail).toContain('nedoběhlo');
  });
  it('shrnutí říká, kolik věcí nefunguje', () => {
    const r = (status: 'ok' | 'warn' | 'fail' | 'skip') => ({ id: status, label: status, status, detail: '' });
    expect(summarize([r('ok'), r('ok'), r('skip')]).text).toBe('Všechno funguje.');
    expect(summarize([r('ok'), r('warn')]).text).toContain('1 věc jen částečně');
    expect(summarize([r('fail'), r('ok'), r('warn')]).text).toBe('1 věc nefunguje, 1 v pořádku.');
  });
  it('přehled novinek začíná verzí z package.json a odkazy vedou do aplikace', () => {
    const version = JSON.parse(readFileSync('package.json', 'utf8')).version as string;
    expect(WHATS_NEW[0].version).toBe(version.split('.').slice(0, 2).join('.'));
    for (const b of WHATS_NEW) {
      expect(b.items.length).toBeGreaterThan(2);
      for (const it of b.items) {
        expect(it.title.length).toBeGreaterThan(3);
        if (it.href) expect(it.href).toMatch(/^#\//);
      }
    }
  });
});
