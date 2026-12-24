// Milníky (medaile): výpočet zpětně z dat, první spuštění bez zahlcení a synchronizace viděných medailí.
import { describe, it, expect } from 'vitest';
import {
  computeMilestones,
  streakRecord,
  firstRunSeen,
  unseenMilestones,
  topMilestone,
  mergeSeen,
  milestoneDate,
  MILESTONES,
  type MilestoneInput,
} from '../src/lib/milestones';
import { mergeValue, COUNTER_KEYS } from '../src/lib/sync';
import { ILLUSTRATIONS } from '../src/content/illustrations';

const TODAY = '2026-12-21';
/** n dní po sobě končících dnem `end` */
const run = (end: string, n: number) =>
  Array.from({ length: n }, (_, i) => new Date(Date.parse(end + 'T12:00:00Z') - i * 86_400_000).toISOString().slice(0, 10));

const empty: MilestoneInput = { activeDays: [], puzzlesSolved: 0, history: [], cycles: [], tests: [], today: TODAY };
const byId = (list: ReturnType<typeof computeMilestones>) => Object.fromEntries(list.map((m) => [m.id, m]));

describe('milníky', () => {
  it('každá medaile má obrázek a české texty', () => {
    expect(MILESTONES).toHaveLength(8);
    for (const m of MILESTONES) {
      expect(ILLUSTRATIONS[`milnik-${m.id}`]).toBeTruthy();
      expect(m.title.length).toBeGreaterThan(3);
      expect(m.howTo.length).toBeGreaterThan(10);
    }
  });

  it('bez dat nic získáno, u nezískaných postup', () => {
    const m = byId(computeMilestones(empty));
    expect(Object.values(m).every((x) => !x.achieved)).toBe(true);
    expect(m['serie-30'].progress).toBe('0 / 30 dní');
    expect(m['ulohy-100'].progress).toBe('0 / 100');
    expect(m['test-zlepseni'].progress).toBe('Zatím bez testu');
  });

  it('série: nejdelší kdy (i když už skončila) a den, kdy jí poprvé dosáhla', () => {
    const days = [...run('2026-10-10', 9), ...run(TODAY, 3)];
    const s = streakRecord(days, TODAY, [7, 30]);
    expect(s.best).toBe(9);
    expect(s.current).toBe(3);
    expect(s.reached[7]).toBe('2026-10-08');
    expect(s.reached[30]).toBeUndefined();
    const m = byId(computeMilestones({ ...empty, activeDays: days }));
    expect(m['serie-7']).toMatchObject({ achieved: true, date: '2026-10-08' });
    expect(m['serie-30']).toMatchObject({ achieved: false, progress: '3 / 30 dní (rekord 9)' });
  });

  it('kolečko kolem zamčené medaile: podíl splnění, kde ho jde vyjádřit číslem', () => {
    const none = byId(computeMilestones(empty));
    expect(none['ulohy-100'].ratio).toBe(0);
    expect(none['serie-7'].ratio).toBe(0);
    // slovní postup („zatím bez výhry“, „zatím bez testu“) kolečko nemá
    expect(none['vyhra-naostro'].ratio).toBeUndefined();
    expect(none['test-zlepseni'].ratio).toBeUndefined();
    const m = byId(computeMilestones({ ...empty, puzzlesSolved: 130, activeDays: [...run('2026-10-10', 9), ...run(TODAY, 3)] }));
    expect(m['ulohy-1000'].ratio).toBeCloseTo(0.13);
    // rozběhnutá série 3 dny z 30 (rekord 9 je jen pro informaci)
    expect(m['serie-30'].ratio).toBeCloseTo(0.1);
    // získaná medaile podíl nepotřebuje
    expect(m['ulohy-100'].achieved).toBe(true);
    expect(m['ulohy-100'].ratio).toBeUndefined();
  });

  it('série: dnešek se počítá, i když ještě neproběhl; přes přelom měsíce i roku', () => {
    expect(streakRecord(run('2026-12-20', 5), TODAY).current).toBe(5);
    expect(streakRecord(run('2027-01-02', 40), '2027-01-02', [30]).reached[30]).toBe('2026-12-23');
    expect(streakRecord(['2026-12-01', '2026-12-03'], TODAY).best).toBe(1);
  });

  it('úlohy: počítají se vyřešené napoprvé', () => {
    const m = byId(computeMilestones({ ...empty, puzzlesSolved: 345 }));
    expect(m['ulohy-100'].achieved).toBe(true);
    expect(m['ulohy-100'].date).toBeUndefined();
    expect(m['ulohy-1000']).toMatchObject({ achieved: false, progress: '345 / 1000' });
  });

  it('výhra naostro: partie bez trenéra nebo online, ne s trenérem ani import', () => {
    const g = (date: string, source: string, mode: string | undefined, outcome: string) => ({ date, source, mode, outcome });
    const no = computeMilestones({ ...empty, history: [g('2026-12-01', 'hra', 'coach', 'win'), g('2026-12-02', 'import', undefined, 'win'), g('2026-12-03', 'hra', 'real', 'loss')] });
    expect(byId(no)['vyhra-naostro'].achieved).toBe(false);
    const yes = computeMilestones({ ...empty, history: [g('2026-12-10', 'hra', 'real', 'win'), g('2026-12-05', 'online', undefined, 'win')] });
    expect(byId(yes)['vyhra-naostro']).toMatchObject({ achieved: true, date: '2026-12-05' });
  });

  it('měsíční plán: jen uzavřený kontrolním testem, ne zrušený ani nahrazený', () => {
    const cancelled = { start: '2026-10-01', closed: '2026-10-10', cancelled: true };
    const replaced = { start: '2026-10-11', closed: '2026-10-20' };
    const running = { start: '2026-12-05' };
    const m = byId(computeMilestones({ ...empty, cycles: [cancelled, replaced, running] }));
    expect(m['mesicni-plan']).toMatchObject({ achieved: false, progress: 'Týden 3 ze 4' });
    const done = { start: '2026-11-01', closed: '2026-11-29', result: { testPct: 70, perGame: 0.5 } };
    expect(byId(computeMilestones({ ...empty, cycles: [cancelled, done] }))['mesicni-plan']).toMatchObject({ achieved: true, date: '2026-11-29' });
  });

  it('zlepšení v testu: lepší výsledek než předchozí test', () => {
    const t = (date: string, rating: number) => ({ date, rating });
    expect(byId(computeMilestones({ ...empty, tests: [t('2026-10-01', 1200), t('2026-11-01', 1150)] }))['test-zlepseni']).toMatchObject({
      achieved: false,
      progress: 'Testů: 2',
    });
    // o 30 bodů lepší test je v rámci kolísání testu – medaile až za zlepšení aspoň o 100 bodů
    const tests = [t('2026-11-01', 1150), t('2026-10-01', 1200), t('2026-12-01', 1180)];
    expect(byId(computeMilestones({ ...empty, tests }))['test-zlepseni'].achieved).toBe(false);
    const m = byId(computeMilestones({ ...empty, tests: [...tests, t('2027-01-05', 1280)] }));
    expect(m['test-zlepseni']).toMatchObject({ achieved: true, date: '2027-01-05' });
  });

  it('viděná medaile zůstane získaná, i když data zmizela', () => {
    const m = byId(computeMilestones(empty, ['vyhra-naostro']));
    expect(m['vyhra-naostro'].achieved).toBe(true);
    expect(m['vyhra-naostro'].date).toBeUndefined();
  });

  it('první spuštění: dřívější medaile se neohlašují, nejvýš jedna nedávná (ta nejvýznamnější)', () => {
    const input: MilestoneInput = {
      ...empty,
      activeDays: run('2026-12-19', 35),
      puzzlesSolved: 150,
      history: [{ date: '2026-12-18', source: 'hra', mode: 'real', outcome: 'win' }],
      tests: [
        { date: '2026-09-01', rating: 1000 },
        { date: '2026-10-01', rating: 1100 },
      ],
    };
    const list = computeMilestones(input);
    const seen = firstRunSeen(list, TODAY);
    // serie-30 dosažena 2026-12-14 (v posledních 7 dnech) a je významnější než výhra naostro z 18. 12.
    expect(seen.sort()).toEqual(['serie-7', 'test-zlepseni', 'ulohy-100', 'vyhra-naostro']);
    const fresh = unseenMilestones(list, seen);
    expect(fresh.map((m) => m.id)).toEqual(['serie-30']);
    // nic nedávného → všechno se označí jako viděné
    const old = computeMilestones({ ...input, activeDays: run('2026-11-01', 8), history: [] });
    expect(unseenMilestones(old, firstRunSeen(old, TODAY))).toEqual([]);
    // úplně nový hráč: nic
    expect(firstRunSeen(computeMilestones(empty), TODAY)).toEqual([]);
  });

  it('nové medaile: nejvýznamnější první', () => {
    const list = computeMilestones({ ...empty, activeDays: run(TODAY, 8), puzzlesSolved: 1200 });
    expect(unseenMilestones(list, ['serie-7']).map((m) => m.id)).toEqual(['ulohy-1000', 'ulohy-100']);
    expect(topMilestone([])).toBeNull();
  });

  it('synchronizace: viděné medaile se sjednotí (nesčítají se, neznámá id zůstanou)', () => {
    expect(COUNTER_KEYS.has('sachmat.milestonesSeen')).toBe(false);
    expect(JSON.parse(mergeValue('sachmat.milestonesSeen', '["serie-7"]', '["ulohy-100","serie-7"]', '[]'))).toEqual(['serie-7', 'ulohy-100']);
    expect(JSON.parse(mergeValue('sachmat.milestonesSeen', '["budouci-medaile"]', '[]'))).toEqual(['budouci-medaile']);
    expect(mergeSeen(['a', 3], ['b'])).toEqual(['a', 'b']);
    expect(mergeSeen({}, ['b'])).toBeUndefined();
  });

  it('datum česky', () => {
    expect(milestoneDate('2026-12-05')).toBe('5. 12. 2026');
  });
});
