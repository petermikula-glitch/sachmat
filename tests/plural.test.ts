// České skloňování po číslovce: 0, 1, 2–4, 5+ (dřív „0 dny“, „4 úloh“, „2 proher“).
import { describe, it, expect } from 'vitest';
import { plural, count, dny, ulohy, partie, pozice, pokusy, vyhry, remizy, prohry, tydny } from '../src/lib/plural';
import { goalLines, weekSentence, type WeekStats } from '../src/lib/week';

describe('množná čísla', () => {
  it.each([
    [0, 'dní'],
    [1, 'den'],
    [2, 'dny'],
    [3, 'dny'],
    [4, 'dny'],
    [5, 'dní'],
    [11, 'dní'],
    [12, 'dní'],
    [21, 'dní'],
    [22, 'dní'],
    [100, 'dní'],
  ])('%i → %s', (n, word) => {
    expect(dny(n)).toBe(word);
  });

  it('úlohy, partie, pozice, pokusy, týdny', () => {
    expect([0, 1, 2, 4, 5].map(ulohy)).toEqual(['úloh', 'úloha', 'úlohy', 'úlohy', 'úloh']);
    expect([0, 1, 2, 4, 5].map(partie)).toEqual(['partií', 'partie', 'partie', 'partie', 'partií']);
    expect([0, 1, 2, 4, 5].map(pozice)).toEqual(['pozic', 'pozice', 'pozice', 'pozice', 'pozic']);
    expect([0, 1, 2, 4, 5].map(pokusy)).toEqual(['pokusů', 'pokus', 'pokusy', 'pokusy', 'pokusů']);
    expect([0, 1, 2, 4, 5].map(tydny)).toEqual(['týdnů', 'týden', 'týdny', 'týdny', 'týdnů']);
  });

  it('výhry, remízy, prohry', () => {
    expect([0, 1, 2, 4, 5].map(vyhry)).toEqual(['výher', 'výhra', 'výhry', 'výhry', 'výher']);
    expect([0, 1, 2, 4, 5].map(remizy)).toEqual(['remíz', 'remíza', 'remízy', 'remízy', 'remíz']);
    expect([0, 1, 2, 4, 5].map(prohry)).toEqual(['proher', 'prohra', 'prohry', 'prohry', 'proher']);
  });

  it('count spojí číslo se slovem; necelá čísla berou tvar pro „mnoho“', () => {
    expect(count(0, 'den', 'dny', 'dní')).toBe('0 dní');
    expect(count(1, 'den', 'dny', 'dní')).toBe('1 den');
    expect(count(3, 'den', 'dny', 'dní')).toBe('3 dny');
    expect(count(7, 'den', 'dny', 'dní')).toBe('7 dní');
    expect(plural(2.5, 'bod', 'body', 'bodů')).toBe('bodů');
    expect(plural(-1, 'bod', 'body', 'bodů')).toBe('bod');
  });

  it('týdenní karta: „0 dní“, ne „0 dny“', () => {
    const w = (days: number, games: number): WeekStats => ({ days, games, real: games, puzzles: 0, blunders: null, accuracy: null });
    expect(weekSentence(w(0, 0), w(0, 3))).toBe('Minulý týden: 0 dní tréninku, 3 partie.');
    expect(weekSentence(w(1, 0), w(1, 0))).toBe('Minulý týden: 1 den tréninku, 0 partií.');
    expect(weekSentence(w(1, 0), w(3, 5))).toBe('Minulý týden: 3 dny tréninku, 5 partií.');
    const lines = goalLines({ week: '2026-12-21', days: 5, real: 1, blunders: null }, w(0, 0));
    expect(lines[0].label).toBe('Trénovat 5 dní');
    expect(lines[1].label).toBe('1 partie naostro nebo online');
  });
});
