// „Po špatném výsledku nejdřív krátký rozbor“: kdy se brána otevře, výběr pozic, souhrn a synchronizace.
import { describe, it, expect } from 'vitest';
import {
  TILT_WINDOW,
  tiltTrigger,
  tiltReason,
  gamePositions,
  pickGatePositions,
  pickGeneral,
  mergeGate,
  tiltSummary,
  EMPTY_TILT,
  type GateState,
} from '../src/lib/tilt';
import { mergeValue, COUNTER_KEYS } from '../src/lib/sync';

const NOW = 1_800_000_000_000;
const MIN = 60_000;

describe('kdy se brána otevře', () => {
  it('po prohře v aplikaci do 15 minut', () => {
    const loss = { at: NOW - 5 * MIN, outcome: 'loss' as const, blunders: 0, source: 'hra' };
    expect(tiltTrigger([loss], NOW, 0)).toBe(loss);
    expect(tiltTrigger([{ ...loss, source: 'online' }], NOW, 0)).not.toBeNull();
    // později už to není „hned další partie“
    expect(tiltTrigger([{ ...loss, at: NOW - TILT_WINDOW - MIN }], NOW, 0)).toBeNull();
  });

  it('po partii se dvěma hrubými chybami i bez prohry; jedna hrubá chyba ve výhře ne', () => {
    expect(tiltTrigger([{ at: NOW - MIN, outcome: 'win', blunders: 2, source: 'hra' }], NOW, 0)).not.toBeNull();
    expect(tiltTrigger([{ at: NOW - MIN, outcome: 'draw', blunders: 1, source: 'hra' }], NOW, 0)).toBeNull();
  });

  it('rozhoduje poslední partie; importované partie se nepočítají', () => {
    const loss = { at: NOW - 10 * MIN, outcome: 'loss' as const, blunders: 0, source: 'hra' };
    expect(tiltTrigger([loss, { at: NOW - 2 * MIN, outcome: 'win', blunders: 0, source: 'hra' }], NOW, 0)).toBeNull();
    expect(tiltTrigger([loss, { at: NOW - 2 * MIN, outcome: 'win', blunders: 0, source: 'import' }], NOW, 0)).toBe(loss);
    expect(tiltTrigger([{ ...loss, source: 'import' }], NOW, 0)).toBeNull();
    // partie bez času dohrání (starší záznamy) bránu neotevře
    expect(tiltTrigger([{ outcome: 'loss', blunders: 3, source: 'hra' }], NOW, 0)).toBeNull();
  });

  it('po vyřešení (nebo „Přesto hrát hned“) se kvůli stejné partii znovu neotevře', () => {
    const loss = { at: NOW - 5 * MIN, outcome: 'loss' as const, blunders: 0, source: 'hra' };
    expect(tiltTrigger([loss], NOW, NOW - 4 * MIN)).toBeNull();
    // další prohra po vyřešení ji otevře znovu
    expect(tiltTrigger([loss, { ...loss, at: NOW - MIN }], NOW, NOW - 4 * MIN)).not.toBeNull();
  });

  it('úvodní věta podle důvodu', () => {
    expect(tiltReason({ outcome: 'loss' })).toBe('Po prohře se chyby sčítají.');
    expect(tiltReason({ outcome: 'win', blunders: 3 })).toContain('V partii byly 3 hrubé chyby');
    expect(tiltReason({ outcome: 'draw', blunders: 5 })).toContain('V partii bylo 5 hrubých chyb');
  });
});

describe('výběr pozic', () => {
  const r = (cls: string, fen: string, drop: number, best: string | null = 'e2e4') => ({
    cls,
    fenBefore: fen,
    uci: 'a2a3',
    san: 'a3',
    bestUci: best,
    bestSan: best ? 'e4' : null,
    drop,
  });
  const F1 = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const F2 = 'rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2';
  const F3 = 'rnbqkbnr/pp1ppppp/8/2p5/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2';

  it('z partie: jen chyby s lepším tahem, nejdřív hrubé a největší propady', () => {
    const list = gamePositions([null, r('mistake', F1, 30), r('best', F2, 0), r('blunder', F2, 20), r('blunder', F3, 40), r('mistake', F3, 50, null)]);
    expect(list.map((p) => p.fen)).toEqual([F3, F2, F1]);
    expect(list[0]).toMatchObject({ best: 'e2e4', bestSan: 'e4', playedSan: 'a3', from: 'game' });
  });

  it('doplní se z Mých chyb bez opakování pozice; víc než dvě ne', () => {
    const game = gamePositions([r('blunder', F1, 30)]);
    const mistakes = [
      { id: 'm1', fen: F1.replace(' 0 1', ' 3 9'), best: 'd2d4', bestSan: 'd4', playedSan: 'h3' },
      { id: 'm2', fen: F2, best: 'g1f3', bestSan: 'Jf3' },
      { id: 'm3', fen: F3, best: 'g1f3', bestSan: 'Jf3' },
    ];
    const pick = pickGatePositions(game, mistakes);
    expect(pick.map((p) => p.id)).toEqual([game[0].id, 'm:m2']);
    expect(pick[1].from).toBe('mistakes');
    expect(pickGatePositions([], [])).toEqual([]);
  });

  it('obecné úlohy: blízko ratingu hráče', () => {
    const list = [
      { id: 'a', rating: 600, tags: ['mate'] },
      { id: 'b', rating: 1210, tags: ['fork'] },
      { id: 'c', rating: 1500, tags: ['pin'] },
      { id: 'd', rating: 1180, tags: ['fork'] },
    ];
    expect(pickGeneral(list, 1200, 2).map((p) => p.id)).toEqual(['b', 'd']);
    expect(pickGeneral(list, 1200, 1, new Set(['b'])).map((p) => p.id)).toEqual(['d']);
  });
});

describe('stav a statistika', () => {
  const open: GateState['open'] = {
    for: 100,
    items: [],
    solved: 1,
    opts: { mode: 'coach', color: 'w', level: 2, style: 'human', clock: '15+10' },
  };

  it('synchronizace brány: platí pozdější vyřešení, rozdělaná brána jen k novější partii', () => {
    expect(mergeGate({ done: 50, open }, { done: 20 })).toEqual({ done: 50, open });
    expect(mergeGate({ done: 50, open }, { done: 200 })).toEqual({ done: 200 });
    const m = JSON.parse(mergeValue('sachmat.tiltGate', JSON.stringify({ done: 20 }), JSON.stringify({ done: 50, open })));
    expect(m).toEqual({ done: 50, open });
  });

  it('počítadla brány se sčítají a souhrn do profilu', () => {
    expect(COUNTER_KEYS.has('sachmat.tiltStats')).toBe(true);
    const m = JSON.parse(
      mergeValue('sachmat.tiltStats', JSON.stringify({ gates: 3, reviewed: 2, skipped: 1 }), JSON.stringify({ gates: 2, reviewed: 1, skipped: 1 }), JSON.stringify({ gates: 1, reviewed: 1, skipped: 0 })),
    );
    expect(m).toEqual({ gates: 4, reviewed: 2, skipped: 2 });
    expect(tiltSummary(EMPTY_TILT)).toBeNull();
    expect(tiltSummary({ gates: 4, reviewed: 3, skipped: 1 })).toBe('Po špatné partii (4×) 3× sis nejdřív prošel chyby, 1× jsi hrál hned.');
    expect(tiltSummary({ gates: 1, reviewed: 0, skipped: 1 })).toBe('Po špatné partii (1×) chyby sis zatím ani jednou neprošel, 1× jsi hrál hned.');
  });
});
