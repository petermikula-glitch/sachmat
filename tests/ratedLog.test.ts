import { describe, expect, it } from 'vitest';
import { comparableEngineLevel, opponentStrength, OPPONENT_STRENGTH, addGame, addPuzzle, emptyLog, gameRatingOf, gameTally, mergeLogs, parseLog, puzzleRatingOf, setRating, GAMES_CAP, PUZZLES_CAP, type RatedGame, type RatedLog, type RatedPuzzle } from '../src/lib/ratedLog';
import { ratingDelta } from '../src/lib/game';
import { mergeValue } from '../src/lib/sync';

const game = (at: number, o: RatedGame['o'] = 'w', lvl = 2): RatedGame => ({ at, lvl, st: 'engine', o, n: 40 });
const puzzle = (at: number, w: 0 | 1 = 1, r = 1200): RatedPuzzle => ({ at, id: `p${at}`, r, w });
const withGames = (log: RatedLog, ...gs: RatedGame[]) => gs.reduce((l, g) => addGame(l, g).log, log);
const withPuzzles = (log: RatedLog, ...ps: RatedPuzzle[]) => ps.reduce((l, p) => addPuzzle(l, p).log, log);

describe('záznam měřených výkonů', () => {
  it('partie mění rating stejně jako dosavadní výpočet (Elo proti úrovni, prvních 10 rychleji)', () => {
    const r = addGame(emptyLog({ r: 1000, n: 0 }), game(10, 'w', 2));
    expect(r.delta).toBe(ratingDelta(1000, opponentStrength(2, 'engine'), 'win', 1));
    expect(gameRatingOf(r.log)).toEqual({ rating: 1000 + r.delta, rated: 1 });
    // jedenáctá partie už s menším krokem
    const late = addGame(emptyLog({ r: 1000, n: 10 }), game(10, 'w', 2));
    expect(late.delta).toBe(ratingDelta(1000, opponentStrength(2, 'engine'), 'win', 11));
    expect(gameTally(withGames(emptyLog(), game(1, 'w'), game(2, 'l'), game(3, 'l'), game(4, 'd')))).toEqual({ w: 1, d: 1, l: 2 });
  });

  it('síla soupeře je změřená zvlášť pro každý styl: stejná úroveň, jiná změna ratingu', () => {
    // „Počítač“ a „Jako člověk“ mají od 0.98 deset úrovní, Maia osm
    expect(OPPONENT_STRENGTH.engine).toHaveLength(10);
    expect(OPPONENT_STRENGTH.human).toHaveLength(10);
    expect(OPPONENT_STRENGTH.maia).toHaveLength(8);
    // Maia na úrovni 6 je o stovky bodů slabší než „Počítač“ na úrovni 6 – výhra nad ní dá míň
    const vs = (st: 'engine' | 'human' | 'maia') => addGame(emptyLog({ r: 1500, n: 20 }), { at: 1, lvl: 5, st, o: 'w', n: 60 }).delta;
    expect(vs('maia')).toBeLessThan(vs('human'));
    expect(vs('human')).toBeLessThan(vs('engine'));
    // poctivý popis v nabídce: Maia na úrovni 8 hraje jako „Počítač“ na úrovni 4, na úrovni 1 jako na úrovni 1
    expect(comparableEngineLevel(7, 'maia')).toBe(3);
    expect(comparableEngineLevel(0, 'maia')).toBe(0);
    expect(comparableEngineLevel(5, 'engine')).toBe(5);
    // „Počítač“ a „Jako člověk“ sílí s úrovní
    for (const st of ['engine', 'human'] as const) for (let i = 1; i < 8; i++) expect(opponentStrength(i, st)).toBeGreaterThan(opponentStrength(i - 1, st));
  });

  it('úloha: prvních 29 hodnocených s krokem 32, potom 20; rating neklesne pod 400', () => {
    expect(addPuzzle(emptyLog(undefined, { r: 1200, n: 0 }), puzzle(1, 1, 1200)).delta).toBe(16);
    expect(addPuzzle(emptyLog(undefined, { r: 1200, n: 29 }), puzzle(1, 1, 1200)).delta).toBe(10);
    expect(puzzleRatingOf(addPuzzle(emptyLog(undefined, { r: 405, n: 0 }), puzzle(1, 0, 400)).log).rating).toBe(400);
  });

  it('sloučení dvou zařízení: výsledky z obou se započtou, na pořadí slučování nezáleží', () => {
    const base = withGames(emptyLog({ r: 1200, n: 12 }, { r: 1500, n: 500 }), game(100, 'w'));
    const phone = withPuzzles(withGames(base, game(200, 'l', 3), game(400, 'w', 3)), puzzle(210, 0), puzzle(220, 0));
    const tablet = withPuzzles(withGames(base, game(300, 'w', 4)), puzzle(250, 1, 1600), puzzle(260, 1, 1700));
    const ab = mergeLogs(phone, tablet);
    const ba = mergeLogs(tablet, phone);
    expect(ab).toEqual(ba);
    expect(ab.games.map((g) => g.at)).toEqual([100, 200, 300, 400]);
    expect(gameRatingOf(ab).rated).toBe(16);
    expect(puzzleRatingOf(ab).rated).toBe(504);
    // stejné, jako kdyby se všechno odehrálo na jednom zařízení
    const one = withPuzzles(withGames(base, game(200, 'l', 3), game(300, 'w', 4), game(400, 'w', 3)), puzzle(210, 0), puzzle(220, 0), puzzle(250, 1, 1600), puzzle(260, 1, 1700));
    expect(gameRatingOf(ab)).toEqual(gameRatingOf(one));
    expect(puzzleRatingOf(ab)).toEqual(puzzleRatingOf(one));
    // opakované sloučení nic nezmění
    expect(mergeLogs(ab, phone)).toEqual(ab);
  });

  it('nové zařízení bez dat nepřebije účet; volba při prvním spuštění přebije jen výchozí hodnotu', () => {
    const account = withGames(emptyLog({ r: 1350, n: 20 }, { r: 1600, n: 300 }), game(500));
    const fresh = setRating(setRating(emptyLog(), 'game', 800, 9999, true), 'puzzle', 700, 9999, true);
    expect(fresh.gb).toEqual({ r: 800, n: 0, at: 1 });
    const m = mergeLogs(fresh, account);
    expect(m.gb).toEqual(account.gb);
    expect(m.pb).toEqual(account.pb);
    expect(m.games).toHaveLength(1);
    expect(mergeLogs(fresh, emptyLog()).gb.r).toBe(800);
    // výchozí hodnota aplikace (1000 / 1200 bez výkonů) nepřebije ani nižší převedený rating bez partií
    const migrated = emptyLog({ r: 930, n: 0 }, { r: 1150, n: 0 });
    for (const m2 of [mergeLogs(emptyLog(), migrated), mergeLogs(migrated, emptyLog())]) {
      expect(m2.gb).toEqual({ r: 930, n: 0, at: 0 });
      expect(m2.pb).toEqual({ r: 1150, n: 0, at: 0 });
    }
    expect(emptyLog().gb.at).toBe(-1);
  });

  it('nastavení ratingu natvrdo (vstupní test) složí dosavadní řádky a platí i po sloučení', () => {
    const log = withPuzzles(emptyLog(), puzzle(10), puzzle(20, 0));
    const set = setRating(log, 'puzzle', 1000, 30);
    expect(set.pb).toEqual({ r: 1000, n: 2, at: 30 });
    expect(set.puzzles).toEqual([]);
    const other = withPuzzles(log, puzzle(25), puzzle(40, 1, 1000));
    const m = mergeLogs(set, other);
    expect(m.puzzles.map((p) => p.at)).toEqual([40]);
    expect(puzzleRatingOf(m)).toEqual({ rating: 1016, rated: 3 });
  });

  it('dlouhý seznam se zkrátí a rating se nezmění', () => {
    let g = emptyLog();
    let p = emptyLog();
    let full = { r: 1000, n: 0 };
    for (let i = 1; i <= GAMES_CAP + 5; i++) g = addGame(g, game(i, i % 3 ? 'w' : 'l', i % 8)).log;
    expect(g.games.length).toBeLessThanOrEqual(GAMES_CAP);
    for (let i = 1; i <= GAMES_CAP + 5; i++) {
      full.n++;
      full.r = Math.max(400, full.r + ratingDelta(full.r, opponentStrength(i % 8, 'engine'), i % 3 ? 'win' : 'loss', full.n));
    }
    expect(gameRatingOf(g)).toEqual({ rating: full.r, rated: GAMES_CAP + 5 });
    for (let i = 1; i <= PUZZLES_CAP + 3; i++) p = addPuzzle(p, puzzle(i, i % 2 ? 1 : 0)).log;
    expect(p.puzzles.length).toBeLessThanOrEqual(PUZZLES_CAP);
    expect(puzzleRatingOf(p).rated).toBe(PUZZLES_CAP + 3);
    // zkrácený záznam + nezkrácený z druhého zařízení: starší řádky se nezapočtou dvakrát
    expect(gameRatingOf(mergeLogs(g, withGames(emptyLog(), game(3, 'l', 3))))).toEqual(gameRatingOf(g));
  });

  it('poškozená data: vadné řádky se vynechají, cizí tvar se odmítne', () => {
    expect(parseLog(null)).toBeNull();
    expect(parseLog({ games: [] })).toBeNull();
    const ok = parseLog({ gb: { r: 1, n: 0, at: 0 }, pb: { r: 1, n: 0, at: 0 }, games: [game(2), { at: 'x' }, null, game(1)], puzzles: [{ at: 1, id: 5 }, puzzle(3)] });
    expect(ok?.games.map((x) => x.at)).toEqual([1, 2]);
    expect(ok?.puzzles).toHaveLength(1);
  });

  it('synchronizace: klíč sachmat.ratedLog se slučuje sjednocením', () => {
    const a = withGames(emptyLog({ r: 1200, n: 3 }), game(10));
    const b = withGames(emptyLog({ r: 1200, n: 3 }), game(20, 'l'));
    const m = JSON.parse(mergeValue('sachmat.ratedLog', JSON.stringify(a), JSON.stringify(b)));
    expect(m.games.map((g: RatedGame) => g.at)).toEqual([10, 20]);
    // i při „přidání do účtu“ (prázdný základ) se nic nezdvojí
    expect(JSON.parse(mergeValue('sachmat.ratedLog', JSON.stringify(m), JSON.stringify(a), '{}')).games).toHaveLength(2);
    // nečitelná protistrana: platí čitelná
    expect(JSON.parse(mergeValue('sachmat.ratedLog', JSON.stringify(a), '{"x":1}')).games).toHaveLength(1);
  });
});
