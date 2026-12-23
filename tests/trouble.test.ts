import { describe, expect, it } from 'vitest';
import { clockBefore, lichessClockBefore, chesscomClockBefore } from '../src/lib/clocktimes';
import { troubleLimit, troubleRisk, troubleStats, troubleText, TROUBLE_MIN_MS } from '../src/lib/tempo';

const ok = { cls: 'good' };
const bad = { cls: 'blunder' };

describe('stav hodin před tahem', () => {
  it('před prvním tahem základní čas, pak stav po vlastním předchozím tahu', () => {
    // 5 minut bez přídavku; stavy po půltazích (ms): bílý 295, černý 290, bílý 280, černý 285, bílý 200
    const clocks = [295_000, 290_000, 280_000, 285_000, 200_000];
    expect(clockBefore(clocks, { initial: 300, increment: 0 }, 5, 'w')).toEqual({ before: [300_000, null, 295_000, null, 280_000], initialMs: 300_000 });
    expect(clockBefore(clocks, { initial: 300, increment: 0 }, 5, 'b')!.before).toEqual([null, 300_000, null, 290_000, null]);
    expect(clockBefore(null, { initial: 300, increment: 0 }, 5, 'w')).toBeUndefined();
    expect(clockBefore(clocks, null, 5, 'w')).toBeUndefined();
  });
  it('z partie Lichess (setiny vteřiny) i z PGN Chess.com', () => {
    const li = lichessClockBefore({ speed: 'blitz', clock: { initial: 180, increment: 0 }, clocks: [17900, 17800, 17000, 17500] }, 4, 'w')!;
    expect(li).toEqual({ before: [180_000, null, 179_000, null], initialMs: 180_000 });
    expect(lichessClockBefore({ speed: 'correspondence' }, 4, 'w')).toBeUndefined();
    const pgn = '[TimeControl "600"]\n\n1. e4 {[%clk 0:09:58]} e5 {[%clk 0:09:55]} 2. Nf3 {[%clk 0:09:40]} Nc6 {[%clk 0:09:30]} *';
    expect(chesscomClockBefore({ pgn, time_control: '600', time_class: 'rapid' }, 4, 'b')!.before).toEqual([null, 600_000, null, 595_000]);
    expect(chesscomClockBefore({ pgn, time_control: '1/259200', time_class: 'daily' }, 4, 'b')).toBeUndefined();
  });
});

describe('časová tíseň', () => {
  it('hranice je desetina základního času, nejmíň 20 vteřin', () => {
    expect(troubleLimit(600_000)).toBe(60_000);
    expect(troubleLimit(60_000)).toBe(TROUBLE_MIN_MS);
  });

  it('partie: tahy v tísni, rychlé tahy mimo tíseň a chyby v obou skupinách', () => {
    // deset vlastních tahů (sudé půltahy), 10 minut: posledních pět už pod minutou
    const reviews = Array.from({ length: 20 }, (_, i) => (i % 2 ? null : i === 2 || i === 16 || i === 18 ? bad : ok));
    const times = Array.from({ length: 20 }, (_, i) => (i % 2 ? null : i < 6 ? 2000 : 30_000));
    const before = Array.from({ length: 20 }, (_, i) => (i % 2 ? null : i < 10 ? 500_000 : 40_000));
    const s = troubleStats(reviews, times, { before, initialMs: 600_000 })!;
    // tahy 0, 2, 4 rychlé s dostatkem času (chyba na tahu 2); tahy 10–18 v tísni (chyby na 16 a 18)
    expect(s).toEqual({ known: 10, low: 5, lowErr: 2, calmFast: 3, calmFastErr: 1, errors: 3 });
    expect(troubleStats(reviews, times, undefined)).toBeNull();
    expect(troubleStats(reviews, undefined, { before, initialMs: 600_000 })).toBeNull();
  });

  const rec = (o: Partial<Record<'tKnown' | 'tLow' | 'tLowErr' | 'tCalmFast' | 'tCalmFastErr' | 'tErr', number>>) => ({ tKnown: 30, tLow: 0, tLowErr: 0, tCalmFast: 0, tCalmFastErr: 0, tErr: 0, ...o });

  it('rozliší spěch bez důvodu od tísně', () => {
    expect(troubleRisk([rec({})])).toBeNull();
    // spěch: rychlé tahy s dostatkem času mají 30 % chyb, rozmyšlené 5 %; do tísně se hráč nedostává
    const haste = troubleRisk(Array.from({ length: 8 }, () => rec({ tCalmFast: 10, tCalmFastErr: 3, tErr: 4 })))!;
    expect(haste).toMatchObject({ hasteVerdict: 1, troubleVerdict: 0, troubleGames: 0, low: null });
    expect(troubleText(haste)).toMatch(/^Spěcháš zbytečně: rychlé tahy s dostatkem času: chyba v 30 %/);
    // tíseň: v každé partii šest tahů pod hranicí a třetina z nich chyba
    const tr = troubleRisk(Array.from({ length: 8 }, () => rec({ tLow: 6, tLowErr: 2, tErr: 3 })))!;
    expect(tr).toMatchObject({ troubleVerdict: 1, hasteVerdict: 0, troubleGames: 8 });
    expect(troubleText(tr)).toMatch(/^Dostáváš se do tísně: V tísni .* v 8 z 8 partií/);
    // obojí
    const both = troubleRisk(Array.from({ length: 8 }, () => rec({ tLow: 6, tLowErr: 2, tCalmFast: 8, tCalmFastErr: 3, tErr: 6 })))!;
    expect(troubleText(both)).toMatch(/^Spěcháš zbytečně a k tomu se dostáváš do tísně/);
  });

  it('bez prokazatelného rozdílu nic netvrdí; staré záznamy bez stavu hodin se nepočítají', () => {
    const calm = troubleRisk(Array.from({ length: 8 }, () => rec({ tLow: 4, tLowErr: 0, tCalmFast: 6, tCalmFastErr: 0, tErr: 2 })))!;
    expect(calm).toMatchObject({ troubleVerdict: 0, hasteVerdict: 0 });
    expect(troubleText(calm)).toContain('prokazatelně nepřidávají');
    expect(troubleRisk(Array.from({ length: 20 }, () => ({})))).toBeNull();
    // málo tahů v tísni: jen podíl partií, žádné srovnání
    const few = troubleRisk(Array.from({ length: 6 }, () => rec({ tLow: 1, tErr: 1 })))!;
    expect(few.low).toBeNull();
    expect(troubleText(few)).toContain('zatím nemám dost tahů');
  });
});
