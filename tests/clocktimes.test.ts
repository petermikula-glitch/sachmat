import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { parseTimeControl, parseClk, pgnClocks, pgnHeader, spentTimes, ownTimes, lichessTimes, chesscomTimes } from '../src/lib/clocktimes';
import { tempoStats } from '../src/lib/tempo';
import { SANS, CLOCKS_CS, lichessGame, chesscomGame, movetext } from './fixtures/importGames';

const PLIES = SANS.length;

describe('tempo partie', () => {
  it('čte základní čas a přídavek', () => {
    expect(parseTimeControl('600+5')).toEqual({ initial: 600, increment: 5 });
    expect(parseTimeControl('180')).toEqual({ initial: 180, increment: 0 });
    expect(parseTimeControl(' 900+10 ')).toEqual({ initial: 900, increment: 10 });
    // Lichess ultrabullet ¼+0 a tempo jen s přídavkem
    expect(parseTimeControl('15+0')).toEqual({ initial: 15, increment: 0 });
    expect(parseTimeControl('0+2')).toEqual({ initial: 0, increment: 2 });
  });
  it('korespondenční partie, partie bez hodin a složená tempa nemají čas na tah', () => {
    for (const tc of ['1/259200', '1/86400', '-', '?', '', '40/7200:3600', '0', '0+0', 'abc', undefined, null, 600]) expect(parseTimeControl(tc)).toBeNull();
  });
});

describe('komentáře hodin v PGN', () => {
  it('čte oba zápisy času', () => {
    expect(parseClk(' [%clk 0:05:00] ')).toBe(300_000);
    expect(parseClk('[%clk 0:09:58.3]')).toBe(598_300);
    expect(parseClk('[%eval 0.3] [%clk 1:00:07]')).toBe(3_607_000);
    expect(parseClk('[%clk 0:00:00.9]')).toBe(900);
    expect(parseClk('klidná varianta')).toBeNull();
    expect(parseClk('[%clk 5:00]')).toBeNull();
  });
  it('přiřadí časy půltahům hlavní varianty', () => {
    const pgn = `[Event "x"]\n[TimeControl "180+2"]\n\n1. e4 { [%clk 0:03:00] } 1... e5 { [%clk 0:02:59] } 2. Nf3 {[%clk 0:02:55.5]} (2. f4 {[%clk 0:00:01]} exf4) 2... Nc6 $1 { dobrý tah } 3.Bb5 { [%eval 0.2] [%clk 0:02:50] } 1/2-1/2`;
    expect(pgnClocks(pgn)).toEqual([180_000, 179_000, 175_500, null, 170_000]);
    expect(pgnHeader(pgn, 'TimeControl')).toBe('180+2');
    expect(pgnHeader(pgn, 'White')).toBeNull();
  });
  it('počet půltahů sedí na zápis, jak ho čte chess.js', () => {
    for (const pgn of [lichessGame().pgn, chesscomGame().pgn, lichessGame({ clocks: null }).pgn]) {
      const c = new Chess();
      c.loadPgn(pgn);
      expect(c.history()).toEqual(SANS);
      expect(pgnClocks(pgn)).toHaveLength(PLIES);
    }
    expect(pgnClocks(lichessGame({ clocks: null }).pgn).every((v) => v === null)).toBe(true);
    // zalomený zápis: komentář hodin může zůstat na řádku sám a nesmí se splést s hlavičkou
    const wrapped = `[Event "x"]\n\n1. e4 {\n[%clk 0:03:00]\n} e5 {\n[%clk 0:02:58]\n} 1-0`;
    expect(pgnClocks(wrapped)).toEqual([180_000, 178_000]);
  });
});

describe('čas strávený nad tahem', () => {
  const TC = { initial: 180, increment: 2 };
  it('předchozí stav + přídavek − stav po tahu; první tah od základního času', () => {
    // bílý: 180 → 179 (1 s) → 176 (5 s s přídavkem); černý: 180 → 170 (10 s) → 172 (0 s)
    expect(spentTimes([179_000, 170_000, 176_000, 172_000], TC, 4)).toEqual([1000, 10_000, 5000, 0]);
    // bez přídavku
    expect(spentTimes([60_000, 59_000, 50_000, 30_000], { initial: 60, increment: 0 }, 4)).toEqual([0, 1000, 10_000, 29_000]);
  });
  it('server, který přídavek připíše už po prvním tahu, nedá záporný čas', () => {
    // Chess.com 600+5: po prvním tahu za 0,1 s ukazují hodiny 10:04.9
    expect(spentTimes([604_900, 603_000], { initial: 600, increment: 5 }, 2)).toEqual([100, 2000]);
    // vyrovnání zpoždění: hodiny o chlup nad předchozím stavem → 0, ne záporné číslo
    expect(spentTimes([180_030, 180_030, 180_050, 179_000], { initial: 180, increment: 0 }, 4)).toEqual([0, 0, 0, 1030]);
  });
  it('chybějící údaj vynechá jen dotčené tahy', () => {
    expect(spentTimes([179_000, null, 176_000, 172_000, undefined, 171_000, 170_000], TC, 7)).toEqual([1000, null, 5000, null, null, 3000, null]);
    // kratší pole než partie: zbytek bez času
    expect(spentTimes([179_000, 178_000], TC, 4)).toEqual([1000, 2000, null, null]);
    // delší pole se ořízne na počet tahů
    expect(spentTimes([179_000, 178_000, 170_000], TC, 2)).toEqual([1000, 2000]);
  });
  it('bez tempa nebo bez údajů nejsou žádné časy', () => {
    expect(spentTimes([179_000, 178_000], null, 2)).toBeUndefined();
    expect(spentTimes([], TC, 2)).toBeUndefined();
    expect(spentTimes(undefined, TC, 2)).toBeUndefined();
    expect(spentTimes(null, TC, 2)).toBeUndefined();
    expect(spentTimes([null, null], TC, 2)).toBeUndefined();
    expect(spentTimes([-5, Number.NaN, 'x' as never], TC, 3)).toBeUndefined();
  });
  it('nechá jen vlastní tahy', () => {
    const spent = [1000, 2000, 3000, 4000, 5000];
    expect(ownTimes(spent, 'w')).toEqual([1000, null, 3000, null, 5000]);
    expect(ownTimes(spent, 'b')).toEqual([null, 2000, null, 4000, null]);
    // partie z pozice, kde začíná černý
    expect(ownTimes(spent, 'b', 'b')).toEqual([1000, null, 3000, null, 5000]);
    expect(ownTimes(undefined, 'w')).toBeUndefined();
    expect(ownTimes([null, 2000], 'w')).toBeUndefined();
  });
});

// časy bílého ve vzorové partii (3+2): první tah 0 s, pak 2,5 s, 1,5 s (hrubá chyba), dál po 3 s
const WHITE = [0, 2500, 1500, 3000, 3000, 3000, 3000, 3000, 3000, 3000, 3000, 3000];
const BLACK = [0, 4000, 3000, 4000, 4000, 4000, 4000, 4000, 4000, 4000, 4000, 4000];
const interleave = (mine: number[], first: boolean) => Array.from({ length: PLIES }, (_, i) => ((i % 2 === 0) === first ? mine[Math.floor(i / 2)] : null));

describe('Lichess', () => {
  it('pole clocks (setiny vteřiny) a objekt clock', () => {
    const g = lichessGame();
    expect(g.clocks).toHaveLength(PLIES);
    expect(lichessTimes(g, PLIES, 'w')).toEqual(interleave(WHITE, true));
    expect(lichessTimes(g, PLIES, 'b')).toEqual(interleave(BLACK, false));
  });
  it('bez pole clocks vezme komentáře [%clk] z PGN (na celé vteřiny)', () => {
    const g = lichessGame({ clocks: false });
    expect('clocks' in g).toBe(false);
    // 179,5 s se v PGN zapíše jako 0:02:59 → čas tahu vyjde o půl vteřiny jinak
    const t = lichessTimes(g, PLIES, 'w')!;
    expect(t.filter((x) => x !== null)).toHaveLength(12);
    expect(t[0]).toBe(0);
    expect(t[2]).toBe(3000);
    expect(t[1]).toBeNull();
    // bez objektu clock stačí hlavička TimeControl
    expect(lichessTimes({ ...g, clock: undefined }, PLIES, 'w')).toEqual(t);
  });
  it('korespondenční partie a partie bez hodin nemají časy', () => {
    expect(lichessTimes(lichessGame({ speed: 'correspondence', clock: null, clocks: null }), PLIES, 'w')).toBeUndefined();
    // i kdyby korespondenční partie nějaké údaje nesla
    expect(lichessTimes(lichessGame({ speed: 'correspondence' }), PLIES, 'w')).toBeUndefined();
    expect(lichessTimes(lichessGame({ clock: null, clocks: null }), PLIES, 'w')).toBeUndefined();
    expect(lichessTimes({}, PLIES, 'w')).toBeUndefined();
    expect(lichessTimes(null as never, PLIES, 'w')).toBeUndefined();
  });
  it('berserk (poloviční čas bez přídavku) časy hráče znehodnotí – raději žádné', () => {
    const g = lichessGame();
    const berserk = { ...g, players: { ...g.players, white: { ...g.players.white, berserk: true } } };
    expect(lichessTimes(berserk, PLIES, 'w')).toBeUndefined();
    // soupeřův berserk se mých časů netýká
    expect(lichessTimes(berserk, PLIES, 'b')).toEqual(interleave(BLACK, false));
  });
  it('neúplné nebo poškozené údaje nevadí', () => {
    const g = lichessGame();
    // kratší pole: změřené jsou jen tahy, ke kterým údaj je
    const short = lichessTimes({ ...g, clocks: CLOCKS_CS.slice(0, 10) }, PLIES, 'w')!;
    expect(short.slice(0, 10)).toEqual(interleave(WHITE, true).slice(0, 10));
    expect(short.slice(10).every((x) => x === null)).toBe(true);
    // nesmysly v poli
    expect(lichessTimes({ ...g, clocks: ['a', null, {}] }, PLIES, 'w')).toBeUndefined();
    expect(lichessTimes({ ...g, clocks: 'x', pgn: undefined }, PLIES, 'w')).toBeUndefined();
    // PGN s jiným počtem tahů, než má partie → raději nic než časy u cizích tahů
    expect(lichessTimes({ ...g, clocks: undefined }, PLIES - 2, 'w')).toBeUndefined();
    expect(lichessTimes({ ...g, clock: { initial: 'x' }, pgn: undefined }, PLIES, 'w')).toBeUndefined();
  });
});

describe('Chess.com', () => {
  it('komentáře {[%clk 0:02:59.5]} a tempo z time_control', () => {
    const g = chesscomGame();
    expect(g.pgn).toContain('{[%clk 0:02:59.5]}');
    expect(chesscomTimes(g, PLIES, 'w')).toEqual(interleave(WHITE, true));
    expect(chesscomTimes(g, PLIES, 'b')).toEqual(interleave(BLACK, false));
    // bez pole time_control stačí hlavička v PGN
    expect(chesscomTimes({ pgn: g.pgn }, PLIES, 'w')).toEqual(interleave(WHITE, true));
  });
  it('tempo bez přídavku', () => {
    const clocks = [18000, 18000, 17700, 17000, 17500, 16000];
    const sans = SANS.slice(0, 6);
    const pgn = `[TimeControl "180"]\n\n${movetext(sans, clocks, 'chesscom')}`;
    expect(chesscomTimes({ pgn, time_control: '180' }, 6, 'w')).toEqual([0, null, 3000, null, 2000, null]);
    expect(chesscomTimes({ pgn, time_control: '180' }, 6, 'b')).toEqual([null, 0, null, 10_000, null, 10_000]);
  });
  it('korespondenční (daily) partie nemá časy', () => {
    expect(chesscomTimes(chesscomGame({ timeControl: '1/259200', timeClass: 'daily' }), PLIES, 'w')).toBeUndefined();
    // i bez time_class to pozná podle tempa
    expect(chesscomTimes({ ...chesscomGame({ timeControl: '1/86400' }), time_class: undefined }, PLIES, 'w')).toBeUndefined();
  });
  it('chybějící údaje', () => {
    expect(chesscomTimes(chesscomGame({ clocks: null }), PLIES, 'w')).toBeUndefined();
    expect(chesscomTimes({}, PLIES, 'w')).toBeUndefined();
    // část tahů bez komentáře: ostatní se změří
    const partial = CLOCKS_CS.map((c, i) => (i === 4 || i === 5 ? null : c));
    const t = chesscomTimes(chesscomGame({ clocks: partial }), PLIES, 'w')!;
    expect(t[4]).toBeNull();
    // tah po díře nemá předchozí stav hodin
    expect(t[6]).toBeNull();
    expect(t[8]).toBe(3000);
  });
});

describe('napojení na rozbor tempa', () => {
  it('časy z importu dají stejný souhrn jako u partie v aplikaci', () => {
    const times = lichessTimes(lichessGame(), PLIES, 'w')!;
    const reviews = Array.from({ length: PLIES }, (_, i) => (i % 2 === 0 ? { cls: i === 4 ? 'blunder' : 'ok' } : null));
    expect(tempoStats(reviews, times)).toMatchObject({ timed: 12, errors: 1, fastErrors: 1, avgErrMs: 1500 });
  });
});
