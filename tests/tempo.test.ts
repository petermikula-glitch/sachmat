import { describe, it, expect } from 'vitest';
import { tempoStats, tempoSentence, fastShare, secText, FAST_MS, hastyNudge, HASTY_MAX } from '../src/lib/tempo';
import { fatigueAdvice, lastSession } from '../src/lib/fatigue';

const R = (cls: string) => ({ cls });
const MIN = 60_000;

describe('čas na tah', () => {
  it('počítá jen vlastní tahy se změřeným časem a chyby zahrané ve spěchu', () => {
    const reviews = [R('best'), null, R('blunder'), null, R('good'), null, R('mistake'), null, R('ok'), null, R('blunder')];
    const times = [3000, null, 2000, null, 20000, null, 30000, null, 8000, null, 4000];
    const s = tempoStats(reviews, times)!;
    expect(s.timed).toBe(6);
    expect(s.errors).toBe(3);
    expect(s.fastErrors).toBe(2);
    expect(s.avgErrMs).toBe(12000);
    expect(tempoSentence(s)).toContain('2 z 3 chyb');
  });
  it('bez časů nebo s málo tahy nic netvrdí', () => {
    expect(tempoStats([R('best')], undefined)).toBeNull();
    expect(tempoStats([R('best'), R('blunder')], [1000, 1000])).toBeNull();
    expect(tempoSentence(null)).toBeNull();
  });
  it('dlouhý odchod od šachovnice se ořízne a nezkreslí průměr', () => {
    const s = tempoStats([R('ok'), R('ok'), R('ok'), R('ok'), R('ok')], [1000, 1000, 1000, 1000, 3 * 3600_000])!;
    expect(s.avgMs).toBeLessThanOrEqual(10 * MIN);
  });
  it('rozliší spěch od propočtu', () => {
    const slow = tempoStats([R('blunder'), R('mistake'), R('ok'), R('ok'), R('ok')], [40000, 30000, 5000, 5000, 5000])!;
    expect(slow.fastErrors).toBe(0);
    expect(tempoSentence(slow)).toContain('neuspěchal');
    const none = tempoStats([R('ok'), R('ok'), R('ok'), R('ok'), R('ok')], [1, 1, 1, 1, 1])!;
    expect(tempoSentence(none)).toBeNull();
  });
  it('souhrn přes partie potřebuje dost dat', () => {
    expect(fastShare([{ fastErr: 1, timedErr: 1 }])).toBeNull();
    const s = fastShare([{ fastErr: 2, timedErr: 3 }, { fastErr: 1, timedErr: 2 }, { fastErr: 0, timedErr: 1 }, { accuracy: 1 } as never])!;
    expect(s).toMatchObject({ pct: 50, fast: 3, errors: 6, games: 3 });
  });
  it('čte se česky', () => {
    expect(secText(3400)).toBe('3,4 s');
    expect(secText(12_400)).toBe('12 s');
    expect(secText(65_000)).toBe('1:05 min');
    expect(FAST_MS).toBe(5000);
  });
});

describe('hlídání únavy', () => {
  const now = 1_800_000_000_000;
  const g = (minAgo: number, outcome: 'win' | 'loss' | 'draw', accuracy = 80, blunders = 0) => ({ at: now - minAgo * MIN, outcome, accuracy, blunders });
  it('po dvou prohrách za sebou radí pauzu', () => {
    const a = fatigueAdvice([g(40, 'win'), g(25, 'loss'), g(5, 'loss')], now, 15);
    expect(a?.kind).toBe('losses');
    expect(a?.text).toContain('Dvě prohry');
  });
  it('stará partie radu nespouští', () => {
    expect(fatigueAdvice([g(200, 'loss'), g(120, 'loss')], now, 15)).toBeNull();
    expect(lastSession([g(200, 'loss')], now)).toEqual([]);
  });
  it('klesající přesnost ve třetí partii v řadě', () => {
    const a = fatigueAdvice([g(60, 'win', 88), g(35, 'draw', 80), g(5, 'win', 70)], now, 15);
    expect(a?.kind).toBe('dropping');
    expect(a?.text).toContain('88 % → 70 %');
  });
  it('tři hrubé chyby v poslední partii', () => {
    expect(fatigueAdvice([g(5, 'win', 75, 3)], now, 15)?.kind).toBe('blunders');
  });
  it('pozdě v noci po víc partiích', () => {
    expect(fatigueAdvice([g(30, 'win'), g(5, 'win')], now, 23)?.kind).toBe('late');
    expect(fatigueAdvice([g(30, 'win'), g(5, 'win')], now, 20)).toBeNull();
  });
  it('partie bez času (starší záznamy) se ignorují', () => {
    expect(fatigueAdvice([{ outcome: 'loss', accuracy: 50, blunders: 5 }, { outcome: 'loss', accuracy: 50, blunders: 5 }], now, 15)).toBeNull();
  });
  it('sezení končí delší pauzou', () => {
    const s = lastSession([g(300, 'loss'), g(60, 'loss'), g(20, 'win'), g(2, 'win')], now);
    expect(s.length).toBe(3);
  });
});

describe('„Zpomal“ během partie', () => {
  it('ozve se jen u slabšího tahu zahraného do tří vteřin, po zahájení a nejvýš třikrát', () => {
    expect(hastyNudge('mistake', 1800, 12, 0)).toContain('1,8 s');
    expect(hastyNudge('blunder', 900, 20, 1)).toContain('Zase rychlý tah');
    expect(hastyNudge('inaccuracy', 2500, 9, 2)).not.toBeNull();
    expect(hastyNudge('mistake', 1800, 12, HASTY_MAX)).toBeNull();
    expect(hastyNudge('mistake', 3000, 12, 0)).toBeNull();
    expect(hastyNudge('best', 500, 12, 0)).toBeNull();
    expect(hastyNudge('good', 500, 12, 0)).toBeNull();
    expect(hastyNudge('mistake', 500, 4, 0)).toBeNull();
    expect(hastyNudge('mistake', null, 12, 0)).toBeNull();
    expect(hastyNudge('mistake', undefined, 12, 0)).toBeNull();
  });
});

import { hasteRisk, hasteRiskText, tempoStats as ts2 } from '../src/lib/tempo';

describe('dělá hráč víc chyb, když hraje rychle?', () => {
  const rec = (fastMoves: number, timedMoves: number, fastErr: number, timedErr: number) => ({ fastMoves, timedMoves, fastErr, timedErr });
  it('porovnává chybovost rychlých a pomalých tahů, ne podíl uspěchaných chyb', () => {
    // 200 rychlých tahů s 24 chybami (12 %) proti 200 pomalým s 8 (4 %): spěch chyby přidává
    const yes = hasteRisk([rec(100, 200, 12, 16), rec(100, 200, 12, 16)])!;
    expect(yes).toMatchObject({ verdict: 1, fastMoves: 200, slowMoves: 200, errors: 32 });
    expect(yes.ratio).toBeCloseTo(3, 5);
    expect(hasteRiskText(yes)).toContain('chyba v 12 % případů, pomalé: 4 %');
    expect(hasteRiskText(yes)).toContain('zdvojnásobuje');
    // rychlá partie: 75 % chyb je „uspěchaných“, ale rychlých je i 75 % tahů – spěch nic nepřidává
    const blitz = hasteRisk([rec(300, 400, 15, 20)])!;
    expect(blitz.verdict).toBe(0);
    expect(hasteRiskText(blitz)).toContain('prokázaný není');
    // chyby po dlouhém přemýšlení
    expect(hasteRisk([rec(200, 400, 4, 24)])!.verdict).toBe(-1);
  });
  it('málo chyb nebo starší záznamy bez počtu rychlých tahů: nic netvrdí', () => {
    expect(hasteRisk([rec(100, 200, 5, 8)])).toBeNull();
    expect(hasteRisk([{ fastErr: 20, timedErr: 30 }])).toBeNull();
  });
  it('statistika partie počítá i rychlé tahy bez chyby', () => {
    const reviews = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? { cls: i === 4 ? 'blunder' : 'good' } : null));
    const times = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? (i < 6 ? 2000 : 20000) : null));
    expect(ts2(reviews, times)).toMatchObject({ timed: 6, fast: 3, errors: 1, fastErrors: 1 });
  });
});
