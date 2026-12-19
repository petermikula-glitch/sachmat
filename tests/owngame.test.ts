// Vlastní partie: čtení zápisu (PGN i prostý seznam tahů, česká i anglická písmena) a koncept.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { mergeValue } from '../src/lib/sync';
import { parseGameText, normalizeMove, outcomeOf, finalOutcome, numbered, replay, readDraft, isEmptyDraft, START_FEN } from '../src/lib/owngame';

describe('parseGameText – prostý seznam tahů', () => {
  it('česká notace s čísly tahů', () => {
    const g = parseGameText('1.e4 e5 2.Jf3 Jc6 3.Sc4 Sc5 4.c3 Jf6 5.d4 exd4 6.cxd4 Sb4+ 7.Sd2');
    expect(g.error).toBeNull();
    expect(g.sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2']);
    expect(g.moves.slice(0, 4)).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6']);
    expect(g.startFen).toBe(START_FEN);
    expect(g.result).toBeNull();
  });

  it('anglická notace bez čísel, čísla bez tečky i s mezerou', () => {
    expect(parseGameText('e4 e5 Nf3 Nc6 Bb5 a6').sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    expect(parseGameText('1 e4 e5 2 Nf3 Nc6').sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(parseGameText('1. e4 e5\n2. Jf3 Jc6\n3. Sb5').sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    expect(parseGameText('1.d4 d5 2.c4 e6 3.Jc3 3...Jf6 4. ... ').sans).toEqual(['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6']);
    expect(parseGameText('1.d4 1…d5 2.c4 2… e6').sans).toEqual(['d4', 'd5', 'c4', 'e6']);
  });

  it('rošáda psaná 0-0, O-O, o-o i dlouhá', () => {
    const base = '1.e4 e5 2.Jf3 Jc6 3.Sc4 Sc5 ';
    for (const w of ['0-0', 'O-O', 'o-o', '00', 'O-O!']) {
      const g = parseGameText(`${base}4.${w} Jf6`);
      expect(g.error, w).toBeNull();
      expect(g.sans[6]).toBe('O-O');
      expect(g.moves[6]).toBe('e1g1');
    }
    const long = parseGameText('1.d4 d5 2.Jc3 Jc6 3.Sf4 Sf5 4.Dd2 Dd7 5.0-0-0 O-O-O');
    expect(long.error).toBeNull();
    expect(long.sans.slice(-2)).toEqual(['O-O-O', 'O-O-O']);
    expect(long.moves.slice(-2)).toEqual(['e1c1', 'e8c8']);
  });

  it('proměna pěšce: e8D, e8=D, exd8=J+, anglicky i česky', () => {
    const pre = '[FEN "4k3/P7/8/8/8/8/7p/4K3 w - - 0 1"]\n';
    for (const [w, uci, san] of [
      ['a8D', 'a7a8q', 'a8=Q+'],
      ['a8=D+', 'a7a8q', 'a8=Q+'],
      ['a8=Q', 'a7a8q', 'a8=Q+'],
      ['a8V', 'a7a8r', 'a8=R+'],
      ['a8=J', 'a7a8n', 'a8=N'],
      ['a7a8q', 'a7a8q', 'a8=Q+'],
    ]) {
      const g = parseGameText(`${pre}1.${w}`);
      expect(g.error, w).toBeNull();
      expect(g.moves, w).toEqual([uci]);
      expect(g.sans, w).toEqual([san]);
    }
    const b = parseGameText(`${pre}1.Kd2 h1=D`);
    expect(b.moves).toEqual(['e1d2', 'h2h1q']);
    expect(b.startFen).toBe('4k3/P7/8/8/8/8/7p/4K3 w - - 0 1');
  });

  it('snese dvojtečku místo x, malá písmena figur, „E4“, dlouhou notaci, e.p. a figurky', () => {
    expect(parseGameText('E4 d5 e:d5 D:d5 jc3').sans).toEqual(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3']);
    expect(parseGameText('D4 d5').sans).toEqual(['d4', 'd5']);
    expect(parseGameText('e2-e4 e7-e5 Jg1-f3 Jb8-c6').sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(parseGameText('e4 a6 e5 d5 exd6 e.p. cxd6').sans).toEqual(['e4', 'a6', 'e5', 'd5', 'exd6', 'cxd6']);
    expect(parseGameText('e4 a6 e5 d5 exd6e.p.').sans).toEqual(['e4', 'a6', 'e5', 'd5', 'exd6']);
    expect(parseGameText('1.e4 e5 2.♘f3 ♞c6').sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
  });

  it('výsledek na konci: 1-0, 0:1, ½-½, remis', () => {
    expect(parseGameText('1.e4 e5 1-0').result).toBe('1-0');
    expect(parseGameText('1.e4 e5 0:1').result).toBe('0-1');
    expect(parseGameText('1.e4 e5 ½-½').result).toBe('1/2-1/2');
    expect(parseGameText('1.e4 e5 1/2–1/2').result).toBe('1/2-1/2');
    expect(parseGameText('1.e4 e5 remis').result).toBe('1/2-1/2');
    expect(parseGameText('1.e4 e5 *').result).toBeNull();
    // rošáda se s výsledkem neplete
    const g = parseGameText('1.e4 e5 2.Jf3 Jf6 3.Sc4 Sc5 4.0-0 0-0 0-1');
    expect(g.sans.length).toBe(8);
    expect(g.result).toBe('0-1');
  });
});

describe('parseGameText – PGN', () => {
  const PGN = `[Event "Krajský přebor"]
[Site "Brno"]
[Date "2026.11.07"]
[White "Novák, Jan"]
[Black "Svoboda, Petr"]
[Result "0-1"]

1. e4 {nejlepší tah [%clk 1:30:00]} e5 2. Nf3 $1 Nc6 (2... Nf6 3. Nxe5 (3. d4 exd4) d6) 3. Bb5 a6 ; španělská
4. Ba4 Nf6 5. O-O Be7!? 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 $6 10. d4 Nbd7 0-1
`;
  it('hlavičky, komentáře, varianty a značky se přeskočí', () => {
    const g = parseGameText(PGN);
    expect(g.error).toBeNull();
    expect(g.sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7']);
    expect(g.white).toBe('Novák, Jan');
    expect(g.black).toBe('Svoboda, Petr');
    expect(g.date).toBe('2026-11-07');
    expect(g.result).toBe('0-1');
    expect(g.more).toBe(false);
  });

  it('přečte totéž co chess.js', () => {
    const c = new Chess();
    c.loadPgn(PGN);
    expect(parseGameText(PGN).sans).toEqual(c.history());
  });

  it('z více partií vezme první', () => {
    const g = parseGameText(`${PGN}\n[Event "Druhá"]\n[Result "1-0"]\n\n1. d4 d5 1-0\n`);
    expect(g.more).toBe(true);
    expect(g.sans.length).toBe(20);
    expect(g.result).toBe('0-1');
  });

  it('neúplné datum a neznámá jména nevadí', () => {
    const g = parseGameText('[Date "2026.??.??"]\n[White "?"]\n[Black "Karel"]\n[Result "*"]\n\n1. d4 d5 *');
    expect(g.date).toBe('');
    expect(g.white).toBe('');
    expect(g.black).toBe('Karel');
    expect(g.result).toBeNull();
  });

  it('neplatná výchozí pozice', () => {
    const g = parseGameText('[FEN "nesmysl"]\n1.e4');
    expect(g.error?.reason).toBe('fen');
    expect(g.moves).toEqual([]);
  });
});

describe('parseGameText – chyby', () => {
  it('nemožný tah: řekne který a vrátí tahy před ním', () => {
    const g = parseGameText('1.e4 e5 2.Jf3 Jc6 3.Sb5 a6 4.Sa4 Jf6 5.Sd5 d6');
    expect(g.error).toMatchObject({ token: 'Sd5', ply: 9, reason: 'illegal', where: '5. tah bílého' });
    expect(g.error!.message).toContain('5. tah bílého „Sd5“');
    expect(g.sans.length).toBe(8);
    expect(g.moves.length).toBe(8);
  });

  it('tah černého a šach v pozici', () => {
    const g = parseGameText('1.e4 e5 2.Dh5 Jc6 3.Dxf7+ a6');
    expect(g.error).toMatchObject({ token: 'a6', ply: 6, where: '3. tah černého', reason: 'illegal' });
    expect(g.error!.message).toContain('Černý je tu v šachu');
  });

  it('nejednoznačný tah vyjmenuje možnosti', () => {
    const g = parseGameText('1.Jf3 d5 2.d3 e6 3.Jd2');
    expect(g.error).toMatchObject({ token: 'Jd2', reason: 'ambiguous', ply: 5 });
    expect(g.error!.message).toContain('Jbd2 nebo Jfd2');
  });

  it('nesrozumitelný zápis', () => {
    const g = parseGameText('1.e4 e5 2.Jf3 ahoj');
    expect(g.error).toMatchObject({ token: 'ahoj', reason: 'unknown', ply: 4, where: '2. tah černého' });
  });

  it('prázdný text je prázdná partie bez chyby', () => {
    const g = parseGameText('  \n ');
    expect(g.error).toBeNull();
    expect(g.moves).toEqual([]);
  });
});

describe('pomocné funkce', () => {
  it('normalizeMove', () => {
    expect(normalizeMove('Jf3+')).toBe('Nf3');
    expect(normalizeMove('Dxd8#')).toBe('Qxd8');
    expect(normalizeMove('V:e1!?')).toBe('Rxe1');
    expect(normalizeMove('0-0-0+')).toBe('O-O-O');
    expect(normalizeMove('Bb5')).toBe('Bb5');
    expect(normalizeMove('b8D')).toBe('b8=Q');
    expect(normalizeMove('bxc8=S')).toBe('bxc8=B');
  });

  it('outcomeOf a finalOutcome', () => {
    expect(outcomeOf('1-0', 'w')).toBe('win');
    expect(outcomeOf('1-0', 'b')).toBe('loss');
    expect(outcomeOf('0-1', 'b')).toBe('win');
    expect(outcomeOf('1/2-1/2', 'b')).toBe('draw');
    expect(outcomeOf(null, 'w')).toBeNull();
    const mate = parseGameText('1.f3 e5 2.g4 Dh4#').moves;
    expect(finalOutcome(START_FEN, mate, 'b')).toBe('win');
    expect(finalOutcome(START_FEN, mate, 'w')).toBe('loss');
    expect(finalOutcome(START_FEN, mate.slice(0, 3), 'w')).toBeNull();
  });

  it('numbered a replay', () => {
    const g = parseGameText('e4 e5 Nf3 Nc6 Bb5');
    const r = replay(g.startFen, g.moves);
    expect(r.sans).toEqual(['e4', 'e5', 'Jf3', 'Jc6', 'Sb5']);
    expect(r.fens.length).toBe(6);
    expect(r.lasts[1]).toEqual(['e2', 'e4']);
    expect(numbered(r.sans)).toBe('1.e4 e5 2.Jf3 Jc6 3.Sb5');
    expect(numbered(['Jf6', 'Ve1', 'd6'], '8/8/8/8/8/8/8/8 b - - 0 12')).toBe('12…Jf6 13.Ve1 d6');
    // neplatný tah uprostřed: přehraje se jen začátek
    expect(replay(START_FEN, ['e2e4', 'e2e4', 'e7e5']).sans).toEqual(['e4']);
  });

  it('readDraft očistí uložený koncept', () => {
    expect(readDraft(null)).toMatchObject({ mode: 'text', text: '', moves: [], color: null, outcome: null });
    expect(isEmptyDraft(readDraft('x'))).toBe(true);
    const d = readDraft({ mode: 'board', text: 5, moves: ['e2e4', 'e7e5', 'zz', 'e2e4'], color: 'b', outcome: 'win', opponent: 'Petr', date: '2026-11-07' });
    expect(d).toEqual({ mode: 'board', text: '', moves: ['e2e4', 'e7e5'], color: 'b', outcome: 'win', opponent: 'Petr', date: '2026-11-07' });
    expect(isEmptyDraft(d)).toBe(false);
    expect(readDraft({ color: 'x', outcome: 'vyhra', date: '7. 11.' })).toMatchObject({ color: null, outcome: null, date: null });
  });
});

describe('synchronizace konceptu vlastní partie', () => {
  const merge = (a: unknown, b: unknown) => JSON.parse(mergeValue('sachmat.ownGameDraft', JSON.stringify(a), JSON.stringify(b)));
  it('platí později upravený koncept; hotový (prázdný) přepíše starší rozpracovaný', () => {
    const older = { mode: 'text', text: '1.e4 e5', moves: [], at: 100 };
    const newer = { mode: 'board', text: '', moves: ['e2e4'], at: 200 };
    expect(merge(older, newer)).toEqual(newer);
    expect(merge(newer, older)).toEqual(newer);
    const done = { mode: 'text', text: '', moves: [], at: 300 };
    expect(merge(newer, done)).toEqual(done);
    expect(isEmptyDraft(readDraft(merge(done, newer)))).toBe(true);
    // koncept bez času (starší verze) prohrává; při shodě zůstává místní
    expect(merge({ text: 'a' }, { text: 'b', at: 1 })).toEqual({ text: 'b', at: 1 });
    expect(merge({ text: 'a', at: 5 }, { text: 'b', at: 5 })).toEqual({ text: 'a', at: 5 });
  });
});
