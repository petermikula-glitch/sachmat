// Koncovky z vlastních partií: hledání tahů, kterými hráč pustil výhru nebo remízu (src/lib/ownEndgames.ts).
// Odpovědi databáze koncovek v tests/fixtures/tablebase-kpk.json jsou skutečné (stažené z tablebase.lichess.ovh).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  DONE,
  DONE_NONE,
  MAX_OWN,
  cleanState,
  endgamePlies,
  findOwn,
  findingFrom,
  judgePly,
  moveLabel,
  ownRoute,
  ownSummary,
  ownTask,
  scanGames,
  sortOwn,
  type OwnEndgame,
  type ScanGame,
} from '../src/lib/ownEndgames';
import type { TbAnswer, TbPosition } from '../src/lib/tablebase';
import { mergeValue } from '../src/lib/sync';

const REAL: Record<string, TbPosition> = JSON.parse(readFileSync('tests/fixtures/tablebase-kpk.json', 'utf8'));

/** Král a pěšec proti králi: bílý (hráč) stojí na výhru, tahem 42. e4? ji pustí a partie skončí patem. */
const KPK: ScanGame = {
  id: 'gkpk17',
  date: '2026-12-12',
  opponent: 'Počítač · Začátečník',
  startFen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 41',
  moves: 'e4d4 e6d6 e2e4 d6e6 e4e5 e6e7 d4d5 e7d7 e5e6 d7e7 d5e5 e7e8 e5d6 e8d8 e6e7 d8e8 d6e6'.split(' '),
  myColor: 'w',
};
/** partie, která do koncovky se 7 figurami nedošla */
const SHORT: ScanGame = { id: 'gshort4', date: '2026-12-13', opponent: 'x', startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'], myColor: 'w' };

/** napodobená databáze: odpovídá ze skutečných odpovědí a počítá dotazy */
function fakeTb(over: (fen: string, n: number) => TbAnswer | undefined = () => undefined) {
  const asked: string[] = [];
  let busy = 0;
  let overlap = false;
  const probe = async (fen: string): Promise<TbAnswer> => {
    asked.push(fen);
    if (busy++) overlap = true;
    await Promise.resolve();
    busy--;
    const o = over(fen, asked.length);
    if (o) return o;
    const pos = REAL[fen];
    return pos ? { ok: true, pos } : { ok: false, reason: 'unknown' };
  };
  return { probe, asked, overlapped: () => overlap };
}
const noSleep = async () => {};
const run = (games: ScanGame[], scanned: Record<string, number>, tb: ReturnType<typeof fakeTb>, extra: Partial<Parameters<typeof scanGames>[2]> = {}) =>
  scanGames(games, scanned, { probe: tb.probe, maxRequests: 100, delayMs: 0, sleep: noSleep, now: () => 1000, ...extra });

const pos = (category: string, moves: [string, string, number | null?, boolean?][]): TbPosition => ({
  category,
  moves: moves.map(([uci, cat, dtm = null, checkmate = false]) => ({ uci, category: cat, dtm, checkmate })),
});

describe('které pozice se kontrolují', () => {
  it('jen hráčovy tahy v pozicích se 7 a méně figurami; počítadlo 50 tahů se nuluje', () => {
    const plies = endgamePlies(KPK);
    expect(plies.map((p) => p.ply)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16]);
    expect(plies[1].fen).toBe('8/8/3k4/8/3K4/8/4P3/8 w - - 0 42');
    for (const p of plies) expect(REAL[p.fen], p.fen).toBeTruthy();
    expect(endgamePlies(SHORT)).toEqual([]);
  });

  it('koncovka začíná až po výměně na 7 figur; platí i pro černého', () => {
    const g: ScanGame = { id: 'g8', date: '2026-12-01', opponent: 'x', startFen: '4k3/p7/8/8/3pK3/8/PP6/R6r w - - 0 30', moves: ['e4d4', 'h1h2', 'a2a3', 'h2b2'], myColor: 'w' };
    expect(endgamePlies(g).map((p) => p.ply)).toEqual([2]);
    expect(endgamePlies({ ...g, myColor: 'b' }).map((p) => p.ply)).toEqual([1, 3]);
  });

  it('nesmyslný zápis nebo pozice nic nerozbije', () => {
    expect(endgamePlies({ ...KPK, startFen: 'nesmysl' })).toEqual([]);
    // po neplatném tahu se dál nepokračuje
    expect(endgamePlies({ ...KPK, moves: ['e4d4', 'e6d6', 'a1a8', 'd6e6'] }).map((p) => p.ply)).toEqual([0]);
  });
});

describe('posouzení tahu podle databáze', () => {
  it('skutečná odpověď: 41. Kd4 výhru drží, 42. e4 ji pouští', () => {
    const ok = judgePly(REAL['8/8/4k3/8/4K3/8/4P3/8 w - - 0 41'], 'e4d4')!;
    expect(ok).toMatchObject({ before: 'win', after: 'win', keeps: 3 });
    expect(ok.keep.uci).toBe('e4d4');
    const bad = judgePly(REAL['8/8/3k4/8/3K4/8/4P3/8 w - - 0 42'], 'e2e4')!;
    expect(bad).toMatchObject({ before: 'win', after: 'draw', keeps: 2 });
    expect(bad.keep.uci).toBe('e2e3');
  });

  it('kategorie tahu platí pro soupeře – obrací se; výhra jen na papíře (pravidlo 50 tahů) je remíza', () => {
    // soupeř po mém tahu „vyhrává“ = já prohrávám
    expect(judgePly(pos('draw', [['a1a2', 'win'], ['a1b1', 'draw']]), 'a1a2')).toMatchObject({ before: 'draw', after: 'loss', keeps: 1 });
    expect(judgePly(pos('win', [['a1a2', 'blessed-loss'], ['a1b1', 'loss']]), 'a1a2')).toMatchObject({ before: 'win', after: 'draw' });
    expect(judgePly(pos('cursed-win', [['a1a2', 'draw'], ['a1b1', 'win']]), 'a1b1')).toMatchObject({ before: 'draw', after: 'loss' });
  });

  it('nejistý nebo neznámý výsledek se neposuzuje', () => {
    expect(judgePly(pos('unknown', [['a1a2', 'loss']]), 'a1a2')).toBeNull();
    expect(judgePly(pos('win', [['a1a2', 'maybe-loss'], ['a1b1', 'loss']]), 'a1a2')).toBeNull();
    // zahraný tah v seznamu chybí
    expect(judgePly(pos('win', [['a1b1', 'loss']]), 'a1a2')).toBeNull();
    expect(judgePly({ moves: [] }, 'a1a2')).toBeNull();
  });

  it('tah, který výhru drží: mat hned, jinak nejkratší mat, bez vzdálenosti pořadí databáze', () => {
    const j = (moves: [string, string, number | null?, boolean?][]) => judgePly(pos('win', [['h1h2', 'draw'], ...moves]), 'h1h2')!.keep.uci;
    expect(j([['a1a2', 'loss', -20], ['a1a3', 'loss', -6], ['a1a4', 'loss', -8]])).toBe('a1a3');
    expect(j([['a1a2', 'loss', -4], ['a1a8', 'loss', null, true]])).toBe('a1a8');
    expect(j([['a1a2', 'loss', null], ['a1a3', 'loss', -2]])).toBe('a1a2');
    // u remízy první tah, který ji drží
    expect(judgePly(pos('draw', [['a1a2', 'win'], ['a1a3', 'draw'], ['a1a4', 'draw']]), 'a1a2')!.keep.uci).toBe('a1a3');
  });

  it('cvičení vznikne jen ze zhoršení výsledku', () => {
    const f = (before: string, after: string) => {
      const v = judgePly(pos(before, [['e4d4', after], ['e4f4', before === 'win' ? 'loss' : before === 'loss' ? 'win' : 'draw', -11]]), 'e4d4');
      return v && findingFrom(KPK, 0, KPK.startFen, v, 5);
    };
    expect(f('win', 'draw')).toMatchObject({ from: 'win', to: 'draw', id: 'gkpk17-0', keep: 'e4f4', mate: 6, tries: 0, solved: 0, at: 5 });
    expect(f('win', 'win')).toMatchObject({ from: 'win', to: 'loss' });
    expect(f('draw', 'win')).toMatchObject({ from: 'draw', to: 'loss' });
    expect(f('draw', 'win')!.mate).toBeUndefined();
    // výsledek zůstal nebo už bylo prohráno
    expect(f('win', 'loss')).toBeNull();
    expect(f('draw', 'draw')).toBeNull();
    expect(f('loss', 'win')).toBeNull();
  });
});

describe('prohledání partií', () => {
  it('najde jediný tah, který výhru pustil – jeden dotaz na každý hráčův tah v koncovce', async () => {
    const tb = fakeTb();
    const steps: number[] = [];
    const r = await run([SHORT, KPK], {}, tb, { onStep: (s) => steps.push(s.gamesDone) });
    expect(r.end).toBe('done');
    expect(r.requests).toBe(9);
    expect(tb.asked).toHaveLength(9);
    expect(r.scanned).toEqual({ gshort4: DONE_NONE, gkpk17: DONE });
    expect(r.gamesLeft).toBe(0);
    expect(r.found).toHaveLength(1);
    expect(r.found[0]).toEqual({
      id: 'gkpk17-2',
      gameId: 'gkpk17',
      ply: 2,
      fen: '8/8/3k4/8/3K4/8/4P3/8 w - - 0 42',
      me: 'w',
      date: '2026-12-12',
      opponent: 'Počítač · Začátečník',
      from: 'win',
      to: 'draw',
      played: 'e2e4',
      keep: 'e2e3',
      keeps: 2,
      mate: 20,
      at: 1000,
      tries: 0,
      solved: 0,
    });
    expect(steps.at(-1)).toBe(2);
  });

  it('prohledané partie se podruhé neptají', async () => {
    const tb = fakeTb();
    const first = await run([SHORT, KPK], {}, tb);
    const again = await run([SHORT, KPK], first.scanned, tb);
    expect(again).toMatchObject({ requests: 0, end: 'done', found: [] });
    expect(tb.asked).toHaveLength(9);
  });

  it('dotazy jdou po jednom a mezi nimi je pauza', async () => {
    const tb = fakeTb();
    const slept: number[] = [];
    await run([KPK], {}, tb, { delayMs: 350, sleep: async (ms) => void slept.push(ms) });
    expect(tb.overlapped()).toBe(false);
    expect(slept).toEqual(Array(8).fill(350));
  });

  it('strop dotazů: běh skončí, nález zůstane a příště se naváže na stejném místě', async () => {
    const tb = fakeTb();
    const a = await run([KPK], {}, tb, { maxRequests: 3 });
    expect(a).toMatchObject({ end: 'cap', requests: 3, gamesLeft: 1 });
    expect(a.scanned.gkpk17).toBe(5);
    expect(a.found.map((e) => e.id)).toEqual(['gkpk17-2']);
    const b = await run([KPK], a.scanned, tb, { known: a.found.map((e) => e.fen.split(' ').slice(0, 4).join(' ')) });
    expect(b).toMatchObject({ end: 'done', requests: 6, found: [], gamesLeft: 0 });
    expect(b.scanned.gkpk17).toBe(DONE);
    // žádná pozice se neptala dvakrát
    expect(new Set(tb.asked).size).toBe(9);
  });

  it('bez připojení, při chybě a při „moc dotazů“ se hned přestane a nic se neoznačí jako hotové', async () => {
    for (const reason of ['offline', 'error', 'limit'] as const) {
      const first = await run([KPK, SHORT], {}, fakeTb(() => ({ ok: false, reason })));
      expect(first).toMatchObject({ end: reason, requests: 1, found: [], gamesLeft: 2 });
      expect(first.scanned).toEqual({});
      // uprostřed partie: co je prohledané, zůstává
      const tb = fakeTb((_, n) => (n === 4 ? { ok: false, reason } : undefined));
      const mid = await run([KPK], {}, tb);
      expect(mid).toMatchObject({ end: reason, requests: 4 });
      expect(mid.scanned.gkpk17).toBe(5);
      expect(mid.found).toHaveLength(1);
    }
  });

  it('pozici, kterou databáze nezná, přeskočí a pokračuje', async () => {
    const tb = fakeTb((fen) => (fen.startsWith('8/8/3k4/8/3K4') ? { ok: false, reason: 'unknown' } : undefined));
    const r = await run([KPK], {}, tb);
    expect(r).toMatchObject({ end: 'done', requests: 9, found: [] });
    expect(r.scanned.gkpk17).toBe(DONE);
  });

  it('přerušení zvenčí', async () => {
    const tb = fakeTb();
    const r = await run([KPK], {}, tb, { shouldStop: () => tb.asked.length >= 2 });
    expect(r).toMatchObject({ end: 'stopped', requests: 2 });
  });

  it('stejná pozice se mezi cvičení nedostane dvakrát', async () => {
    const twin = { ...KPK, id: 'gdruha17', date: '2026-12-14' };
    const tb = fakeTb();
    const r = await run([twin, KPK], {}, tb);
    expect(r.found.map((e) => e.id)).toEqual(['gdruha17-2']);
    // odpovědi na stejné pozice se v jednom běhu berou z paměti
    expect(r.requests).toBe(9);
    const known = await run([KPK], {}, fakeTb(), { known: ['8/8/3k4/8/3K4/8/4P3/8 w - -'] });
    expect(known.found).toEqual([]);
  });

  it('černý pouští remízu do prohry; z jedné partie nejvýš tři cvičení', async () => {
    // vymyšlená partie: černý král chodí sem a tam, databáze (napodobená) každý jeho tah označí za chybu
    const g: ScanGame = { id: 'gb', date: '2026-12-02', opponent: 'x', startFen: '7k/8/8/8/8/8/4P3/4K3 b - - 0 60', moves: ['h8g8', 'e1d1', 'g8h8', 'd1c1', 'h8g8', 'c1b1', 'g8h8', 'b1a1', 'h8g7'], myColor: 'b' };
    let n = 0;
    const tb = fakeTb((fen) => {
      n++;
      const king = fen.startsWith('7k') ? 'h8' : 'g8';
      const other = king === 'h8' ? 'g8' : 'h8';
      return { ok: true, pos: pos('draw', [[king + other, 'win'], [king + 'g7', 'win'], [king + 'h7', 'draw']]) };
    });
    const r = await run([g], {}, tb);
    // pět chybných tahů v pěti různých pozicích → jen první tři, dál se už databáze neptá
    expect(r.found.map((e) => e.ply)).toEqual([0, 2, 4]);
    expect(r.found[0]).toMatchObject({ me: 'b', from: 'draw', to: 'loss', keep: 'h8h7', keeps: 1 });
    expect(n).toBe(3);
    expect(r.scanned.gb).toBe(DONE);
  });
});

describe('zadání pro trenažér a texty', () => {
  const base: OwnEndgame = {
    id: 'gkpk17-2',
    gameId: 'gkpk17',
    ply: 2,
    fen: '8/8/3k4/8/3K4/8/4P3/8 w - - 0 42',
    me: 'w',
    date: '2026-12-12',
    opponent: 'Počítač · Začátečník',
    from: 'win',
    to: 'draw',
    played: 'e2e4',
    keep: 'e2e3',
    keeps: 2,
    mate: 20,
    at: 1,
    tries: 0,
    solved: 0,
  };

  it('popis na kartě a číslování tahů', () => {
    expect(ownSummary(base)).toBe('Výhra → remíza po 42. e4?');
    expect(moveLabel('7k/8/8/8/8/8/4P3/4K3 b - - 0 60', 'h8g7')).toBe('60… Kg7');
    expect(ownSummary({ ...base, from: 'draw', to: 'loss', fen: '7k/8/8/8/8/8/4P3/4K3 b - - 0 60', played: 'h8g7', me: 'b' })).toBe('Remíza → prohra po 60… Kg7?');
  });

  it('adresa cvičení snese jakékoli id partie', () => {
    expect(ownRoute(base)).toBe('moje-gkpk17-2');
    const odd = { ...base, id: 'https://x.cz/hra/5?a=1-12' };
    expect(ownRoute(odd)).not.toMatch(/[/?#]/);
    expect(findOwn([base, odd], ownRoute(odd))).toBe(odd);
    expect(findOwn([base, odd], 'moje-gkpk17-2')).toBe(base);
    expect(findOwn([base], 'mat-damou')).toBeUndefined();
    expect(findOwn([base], undefined)).toBeUndefined();
    expect(findOwn([base], 'moje-neni')).toBeUndefined();
  });

  it('dlouhá výhra: stačí ji 10 tahů nepustit', () => {
    const t = ownTask(base);
    expect(t).toMatchObject({ id: 'moje-gkpk17-2', goal: 'win', moves: 10, fen: base.fen });
    expect(t.intro).toContain('12. 12. 2026');
    expect(t.intro).toContain('**42. e4?**');
    expect(t.intro).toContain('udrž ji 10 tahů');
    expect(t.idea[1]).toBe('Výhru tu drží **42. e3** a ještě 1 další tah.');
  });

  it('krátká výhra se hraje do matu, remíza se drží', () => {
    const mate = ownTask({ ...base, mate: 6, keeps: 1 });
    expect(mate).toMatchObject({ goal: 'mate', moves: 9 });
    expect(mate.idea[1]).toBe('Výhru tu drží jediný tah: **42. e3**.');
    expect(ownTask({ ...base, keeps: 4 }).idea[1]).toBe('Výhru tu drží **42. e3** a ještě 3 další tahy.');
    // bez známé vzdálenosti do matu se hraje „na udržení“
    expect(ownTask({ ...base, mate: undefined }).goal).toBe('win');
    const draw = ownTask({ ...base, from: 'draw', to: 'loss', keeps: 7 });
    expect(draw).toMatchObject({ goal: 'draw', moves: 10 });
    expect(draw.title).toContain('udrž remízu');
    expect(draw.idea[0]).toContain('prohraná');
    expect(draw.idea[1]).toBe('Remízu tu drží 7 tahů, například **42. e3**. Tah z partie mezi ně nepatří.');
  });

  it('uložený stav: nesmysly se zahodí, seznam je od nejnovější partie a má strop', () => {
    expect(cleanState(null)).toEqual({ scanned: {}, items: [] });
    expect(cleanState([1, 2])).toEqual({ scanned: {}, items: [] });
    const s = cleanState({ scanned: { a: 5, b: 'x', c: DONE }, items: [base, null, { id: 'x' }, { ...base, id: 'novejsi', date: '2026-12-20', tries: 'x' }] });
    expect(s.scanned).toEqual({ a: 5, c: DONE });
    expect(s.items.map((e) => e.id)).toEqual(['novejsi', 'gkpk17-2']);
    expect(s.items[0].tries).toBe(0);
    // poškozená pozice nebo tah, který v ní nejde zahrát, by shodily seznam – zahodí se
    expect(cleanState({ items: [{ ...base, fen: 'nesmysl' }, { ...base, keep: 'a1a8' }, { ...base, date: 5, opponent: null, mate: 'x' }] }).items).toEqual([
      { ...base, date: '', opponent: '', mate: undefined },
    ]);
    const many = Array.from({ length: MAX_OWN + 10 }, (_, i) => ({ ...base, id: `g${i}`, date: `2026-${String(1 + (i % 12)).padStart(2, '0')}-10` }));
    const sorted = sortOwn(many);
    expect(sorted).toHaveLength(MAX_OWN);
    expect(sorted[0].date).toBe('2026-12-10');
  });

  it('slučování mezi zařízeními: nálezy z obou stran, vyšší počty pokusů, prohledané partie se nevracejí', () => {
    const m = (a: unknown, b: unknown) => JSON.parse(mergeValue('sachmat.ownEndgames', JSON.stringify(a), JSON.stringify(b)));
    const other = { ...base, id: 'gjina-8', gameId: 'gjina', date: '2026-12-15' };
    const local = { scanned: { gkpk17: DONE, gjina: 4 }, items: [{ ...base, tries: 3, solved: 1 }] };
    const remote = { scanned: { gkpk17: 6, gjina: DONE, gtreti: DONE_NONE }, items: [other, { ...base, tries: 1, solved: 0 }] };
    for (const out of [m(local, remote), m(remote, local)]) {
      expect(out.scanned).toEqual({ gkpk17: DONE, gjina: DONE, gtreti: DONE_NONE });
      expect(out.items.map((e: OwnEndgame) => e.id)).toEqual(['gjina-8', 'gkpk17-2']);
      expect(out.items[1]).toMatchObject({ tries: 3, solved: 1, keep: 'e2e3' });
    }
    // strop 60 a nečekaný tvar dat
    const many = { scanned: {}, items: Array.from({ length: 50 }, (_, i) => ({ ...base, id: `a${i}` })) };
    const many2 = { scanned: {}, items: Array.from({ length: 50 }, (_, i) => ({ ...base, id: `b${i}` })) };
    expect(m(many, many2).items).toHaveLength(MAX_OWN);
    const shapes: unknown[] = [null, 5, 'x', [], {}, { scanned: 5, items: 'x' }, { scanned: [1], items: [null, { id: 5 }, 7] }];
    for (const a of shapes)
      for (const b of shapes) {
        let out = '';
        expect(() => (out = mergeValue('sachmat.ownEndgames', JSON.stringify(a), JSON.stringify(b)))).not.toThrow();
        expect(() => cleanState(JSON.parse(out))).not.toThrow();
      }
  });
});
