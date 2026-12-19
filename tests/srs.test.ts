import { describe, it, expect, beforeAll } from 'vitest';
import { schedule, srsReady, boxOf, daysUntil, INTERVALS, type SrsItem } from '../src/lib/srs';

const T = '2026-12-19';
const add = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('plánování opakování chyb', () => {
  beforeAll(async () => {
    expect(await srsReady()).toBe(true);
  });

  it('úspěchy rozestup prodlužují, neúspěch ho zkrátí na zítřek', () => {
    const m: SrsItem = { box: 0, due: T, added: T };
    const gaps: number[] = [];
    let day = T;
    for (let i = 0; i < 4; i++) {
      schedule(m, true, day);
      gaps.push(daysUntil(m.due, day));
      day = m.due;
    }
    expect(gaps[0]).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    expect(gaps.at(-1)).toBeLessThanOrEqual(180);
    expect(m.box).toBe(boxOf(gaps.at(-1)!));
    schedule(m, false, day);
    expect(daysUntil(m.due, day)).toBe(1);
    expect(m.box).toBe(0);
    expect(m.srs?.lapses).toBe(1);
    // po chybě rozestup roste znovu od menších hodnot než před ní
    schedule(m, true, m.due);
    expect(daysUntil(m.due, add(day, 1))).toBeLessThan(gaps.at(-1)!);
  });

  it('těžká pozice (opakované chyby) se vrací častěji než lehká', () => {
    const easy: SrsItem = { box: 0, due: T, added: T };
    const hard: SrsItem = { box: 0, due: T, added: T };
    let d = T;
    for (const ok of [false, false, true]) {
      schedule(hard, ok, d);
      d = hard.due;
    }
    schedule(easy, true, T);
    const easyGap = daysUntil(easy.due, T);
    const hardGap = daysUntil(hard.due, d === hard.due ? add(d, -1) : d);
    schedule(easy, true, easy.due);
    schedule(hard, true, hard.due);
    expect(hard.srs!.d).toBeGreaterThan(easy.srs!.d);
    expect(easyGap).toBeGreaterThanOrEqual(1);
    expect(hardGap).toBeGreaterThanOrEqual(1);
  });

  it('starší chyba z krabiček naváže zhruba tam, kde byla', () => {
    const old: SrsItem = { box: 3, due: T, added: '2026-11-01' };
    schedule(old, true, T);
    // krabička 3 znamenala 14 dní; po dalším úspěchu nesmí spadnout na pár dní ani vyletět přes limit
    expect(daysUntil(old.due, T)).toBeGreaterThanOrEqual(14);
    expect(daysUntil(old.due, T)).toBeLessThanOrEqual(45);
    // datum přidání na výsledek nemá vliv (půl roku stará chyba není „opožděné opakování“)
    const older: SrsItem = { box: 3, due: T, added: '2026-03-01' };
    schedule(older, true, T);
    expect(older.due).toBe(old.due);
    for (const [box, lo, hi] of [[1, 5, 14], [2, 5, 20], [4, 45, 100], [5, 45, 100]] as const) {
      const o: SrsItem = { box, due: T, added: '2026-06-01' };
      schedule(o, true, T);
      expect(daysUntil(o.due, T), `krabička ${box}`).toBeGreaterThanOrEqual(lo);
      expect(daysUntil(o.due, T), `krabička ${box}`).toBeLessThanOrEqual(hi);
    }
    const fresh: SrsItem = { box: 0, due: T, added: T };
    schedule(fresh, true, T);
    expect(daysUntil(fresh.due, T)).toBeLessThan(daysUntil(old.due, T));
  });

  it('stav přežije uložení do JSON', () => {
    const m: SrsItem = { box: 0, due: T, added: T };
    schedule(m, true, T);
    const copy = JSON.parse(JSON.stringify(m)) as SrsItem;
    schedule(copy, true, copy.due);
    schedule(m, true, m.due);
    expect(copy.due).toBe(m.due);
    expect(copy.srs).toEqual(m.srs);
  });

  it('přihrádky pro zobrazení odpovídají původním rozestupům', () => {
    expect(INTERVALS).toEqual([1, 3, 7, 14, 30, 60]);
    expect([1, 2, 3, 6, 7, 13, 14, 29, 30, 59, 60, 180].map(boxOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
});
