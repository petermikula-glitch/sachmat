// „Přehraj si zlom znovu“: cíl podle šance ve výchozí pozici, posouzení tahů, úroveň soupeře, zápis a slučování pokusů.
import { describe, it, expect } from 'vitest';
import {
  replaySpec,
  judgeMove,
  judgeOver,
  replayLevel,
  replayKey,
  momentLabel,
  addAttempt,
  replayBadge,
  mergeReplays,
  REPLAY_MOVES,
  REPLAYS_MAX,
  type Replays,
} from '../src/lib/replay';
import { mergeValue } from '../src/lib/sync';

const RATINGS = [600, 900, 1100, 1300, 1500, 1800, 2100, 2500];

describe('cíl cvičení', () => {
  it('výhoda, vyrovnaná pozice, horší pozice', () => {
    expect(replaySpec(95)).toMatchObject({ goal: 'keep', title: 'Udrž výhodu', failBelow: 75 });
    expect(replaySpec(95).task).toContain('Stál jsi na výhru');
    expect(replaySpec(70)).toMatchObject({ goal: 'keep', failBelow: 55 });
    expect(replaySpec(80)).toMatchObject({ goal: 'keep', failBelow: 65 });
    expect(replaySpec(64.6)).toMatchObject({ goal: 'keep', start: 65 });
    expect(replaySpec(60)).toMatchObject({ goal: 'hold', title: 'Nepusť soupeře do výhody', failBelow: 35 });
    expect(replaySpec(40)).toMatchObject({ goal: 'hold', failBelow: 30 });
    expect(replaySpec(30)).toMatchObject({ goal: 'defend', title: 'Ubraň se', failBelow: 10 });
    expect(replaySpec(12)).toMatchObject({ goal: 'defend', failBelow: 3 });
    expect(replaySpec(50).moves).toBe(REPLAY_MOVES);
  });

  it('po tahu: pád pod hranici končí, varování těsně nad ní, splnění po daném počtu tahů', () => {
    const keep = replaySpec(90); // hranice 75
    expect(judgeMove(keep, 70, 2, 'Jf3').end).toEqual({ won: false, text: 'Výhoda utekla – po tahu Jf3 už pozice není lepší. Zkus to znovu.' });
    expect(judgeMove(keep, 80, 2, 'Jf3')).toEqual({ warn: 'Pozor, pozice se kazí – ještě kousek a cíl je pryč.' });
    expect(judgeMove(keep, 90, 2, 'Jf3')).toEqual({});
    expect(judgeMove(keep, 76, REPLAY_MOVES, 'Jf3').end).toMatchObject({ won: true });
    expect(judgeMove(replaySpec(50), 20, 1, 'Dxb7').end?.text).toContain('soupeř dostal do výhody');
    expect(judgeMove(replaySpec(20), 2, 1, 'Kf1').end?.text).toContain('obrana zhroutila');
    expect(judgeMove(replaySpec(20), 15, REPLAY_MOVES, 'Kf1').end?.text).toBe(`Ubránil ses ${REPLAY_MOVES} tahů. Zvládnuto!`);
  });

  it('mat a remíza na šachovnici', () => {
    expect(judgeOver(replaySpec(90), { mate: 'me' })).toMatchObject({ won: true });
    expect(judgeOver(replaySpec(20), { mate: 'them' })).toMatchObject({ won: false });
    expect(judgeOver(replaySpec(90), { drawWhy: 'pat' })).toMatchObject({ won: false, text: 'Remíza (pat) – výhoda se rozplynula. Zkus to znovu.' });
    expect(judgeOver(replaySpec(20), { drawWhy: 'opakování' })).toMatchObject({ won: true });
    expect(judgeOver(replaySpec(50), {})).toBeNull();
  });
});

describe('moment a soupeř', () => {
  it('klíč a zápis tahu', () => {
    expect(replayKey('gabc40', 23)).toBe('gabc40:23');
    expect(momentLabel('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'Sb5')).toBe('3. Sb5');
    expect(momentLabel('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'Dh4')).toBe('2… Dh4');
  });

  it('úroveň soupeře z partie s počítačem, z ratingu importu, jinak hráčova', () => {
    expect(replayLevel({ opponent: 'Lidský soupeř · Úroveň 4' }, RATINGS, 0)).toBe(3);
    expect(replayLevel({ opponent: 'Maia · Úroveň 9' }, RATINGS, 0)).toBe(7);
    expect(replayLevel({ opponent: 'Pepa', oppRating: 1450 }, RATINGS, 0)).toBe(4);
    expect(replayLevel({ opponent: 'Pepa' }, RATINGS, 2)).toBe(2);
  });
});

describe('pokusy', () => {
  it('zápis, štítek a omezení počtu', () => {
    const all: Replays = {};
    addAttempt(all, 'g1:5', false, '2026-12-01');
    expect(replayBadge(all['g1:5'])).toBe('pokusů 1');
    addAttempt(all, 'g1:5', true, '2026-12-02');
    addAttempt(all, 'g1:5', true, '2026-12-03');
    expect(all['g1:5']).toEqual({ tries: 3, solved: 2, last: '2026-12-03' });
    expect(replayBadge(all['g1:5'])).toBe('zvládnuto 2×');
    expect(replayBadge(undefined)).toBe('');
    for (let i = 0; i < REPLAYS_MAX + 5; i++) addAttempt(all, `x${i}:1`, false, `2026-12-${String(4 + (i % 20)).padStart(2, '0')}`);
    expect(Object.keys(all)).toHaveLength(REPLAYS_MAX);
  });

  it('slučování ze dvou zařízení: se základem se pokusy sečtou, bez něj vyšší', () => {
    const base = { 'g:5': { tries: 2, solved: 1, last: '2026-12-01' } };
    const a = { 'g:5': { tries: 3, solved: 1, last: '2026-12-02' }, 'h:7': { tries: 1, solved: 1 } };
    const b = { 'g:5': { tries: 4, solved: 2, last: '2026-12-03' } };
    expect(mergeReplays(a, b, base)).toEqual({ 'g:5': { tries: 5, solved: 2, last: '2026-12-03' }, 'h:7': { tries: 1, solved: 1 } });
    expect(mergeReplays(a, b)).toEqual({ 'g:5': { tries: 4, solved: 2, last: '2026-12-03' }, 'h:7': { tries: 1, solved: 1 } });
    expect(mergeReplays([], b)).toBeUndefined();
    // přes mergeValue (synchronizace) a s nečekanými hodnotami
    const m = (x: unknown, y: unknown, z?: unknown) =>
      JSON.parse(mergeValue('sachmat.replays', JSON.stringify(x), JSON.stringify(y), z === undefined ? undefined : JSON.stringify(z)));
    expect(m(a, b, base)['g:5'].tries).toBe(5);
    expect(m({ 'g:5': 'nesmysl' }, { 'g:5': { tries: 'x', solved: -1 } })).toEqual({ 'g:5': { tries: 0, solved: 0 } });
  });
});
