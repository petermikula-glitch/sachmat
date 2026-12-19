// Cvičení „Co se změnilo?“ – ručně ověřené pozice.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { whatChanged, pickRounds, addsAttacker } from '../src/lib/changed';
import { OWN_PUZZLES, type Puzzle } from '../src/content/puzzles';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** jednoduchý opakovatelný generátor náhodných čísel */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

describe('whatChanged', () => {
  it('přímý útok: jezdcová vidlička na krále a dámu', () => {
    // Jb5 před tahem napadá jen pěšce a7; po Jc7+ napadá krále e8 a dámu a8, a7 už ne
    const c = whatChanged('q3k3/pp3ppp/8/1N6/8/8/PPP2PPP/4K3 w - - 0 1', 'b5c7')!;
    expect(c.san).toBe('Nc7+');
    expect(c.me).toBe('b');
    expect(c.check).toBe(true);
    expect(c.newlyAttacked).toEqual(['e8', 'a8']);
    expect(c.attackers).toEqual({ e8: ['c7'], a8: ['c7'] });
    expect(c.unguarded).toEqual([]);
    expect(c.fenAfter.split(' ')[1]).toBe('b');
  });

  it('odkrytý útok: střelec uhne s šachem a věž za ním napadne dámu', () => {
    // Ve1 míří po sloupci e na dámu e7, v cestě stojí vlastní střelec e4
    const c = whatChanged('6k1/4q3/8/8/4B3/8/8/4R1K1 w - - 0 1', 'e4h7')!;
    expect(c.san).toBe('Bh7+');
    expect(c.newlyAttacked).toEqual(['g8', 'e7']);
    expect(c.attackers).toEqual({ g8: ['h7'], e7: ['e1'] });
    expect(c.check).toBe(true);
  });

  it('dvojitý šach: král je napadený táhnoucí i odkrytou figurou', () => {
    // Jf6+ napadá krále h7 a dámu d7, zároveň odkryje střelce b1 na krále
    const c = whatChanged('8/3q2pk/7p/8/4N3/8/5PPP/1B4K1 w - - 0 1', 'e4f6')!;
    expect(c.newlyAttacked).toEqual(['h7', 'd7']);
    expect([...c.attackers.h7].sort()).toEqual(['b1', 'f6']);
    expect(c.attackers.d7).toEqual(['f6']);
  });

  it('šach: napadený je jen král', () => {
    const c = whatChanged('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1d8')!;
    expect(c.san).toBe('Rd8#');
    expect(c.newlyAttacked).toEqual(['g8']);
    expect(c.attackers.g8).toEqual(['d8']);
    expect(c.check).toBe(true);
  });

  it('nic nového: klidný tah z výchozí pozice', () => {
    const c = whatChanged(START, 'e2e4')!;
    expect(c.san).toBe('e4');
    expect(c.me).toBe('b');
    expect(c.newlyAttacked).toEqual([]);
    expect(c.attackers).toEqual({});
    expect(c.unguarded).toEqual([]);
    expect(c.check).toBe(false);
  });

  it('figura, která už napadená byla, se nepočítá jako nově napadená', () => {
    // dámu d4 napadá dáma d5 už před tahem; pěšec c5 je jen další útočník
    const fen = 'r3kb1r/p4ppp/b1p1p3/3q4/3Q4/4BN2/PPP2PPP/R3K2R b KQkq - 0 11';
    const c = whatChanged(fen, 'c6c5')!;
    expect(c.me).toBe('w');
    expect(c.newlyAttacked).toEqual([]);
    // pěšec c6 přestal krýt dámu d5 a bílá dáma na ni útočí
    expect(c.unguarded).toEqual(['d5']);
    // takové kolo je dvojznačné a výběr ho vynechá
    expect(addsAttacker(fen, 'c6c5')).toBe(true);
    expect(addsAttacker(START, 'e2e4')).toBe(false);
  });

  it('přestal krýt: jezdec odskočil od pěšce, na kterého útočím', () => {
    // Jf3 kryl pěšce e5, na kterého útočí Jc6; po Jg5 je pěšec bez krytí
    const c = whatChanged('4k3/8/2n5/4P3/8/5N2/8/6K1 w - - 0 1', 'f3g5')!;
    expect(c.san).toBe('Ng5');
    expect(c.newlyAttacked).toEqual([]);
    expect(c.unguarded).toEqual(['e5']);
  });

  it('přestal krýt jen tehdy, když figura z nového pole už nekryje', () => {
    const fen = '4k3/8/5b2/8/3N4/8/8/3R2K1 w - - 0 1';
    // Vd2 kryje jezdce d4 dál
    expect(whatChanged(fen, 'd1d2')!.unguarded).toEqual([]);
    // Ve1+ dává šach, ale jezdce d4 (napadeného střelcem f6) nechá bez krytí
    const c = whatChanged(fen, 'd1e1')!;
    expect(c.newlyAttacked).toEqual(['e8']);
    expect(c.unguarded).toEqual(['d4']);
  });

  it('ztracené krytí figury, na kterou neútočím, se nepočítá', () => {
    // Jg1 kryl pěšce e2, ale černý na něj neútočí
    expect(whatChanged(START, 'g1f3')!.unguarded).toEqual([]);
  });

  it('neplatný tah nebo pozice vrací null', () => {
    expect(whatChanged(START, 'e2e5')).toBeNull();
    expect(whatChanged('nesmysl', 'e2e4')).toBeNull();
  });
});

describe('pickRounds', () => {
  const raw = JSON.parse(readFileSync('public/data/lichess-puzzles.json', 'utf8')) as [string, string, string, number, string][];
  const puzzles: Puzzle[] = raw.map(([id, fen, moves, rating, themes]) => {
    const m = moves.split(' ');
    return { id, fen, pre: m[0], moves: m.slice(1), rating, tags: themes.split(' '), source: 'lichess' };
  });

  it('vybere 8 platných kol kolem ratingu, z toho 1–2 klidná', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rating = 900 + seed * 40;
      const rounds = pickRounds(puzzles, rating, 8, seeded(seed));
      expect(rounds).toHaveLength(8);
      expect(new Set(rounds.map((r) => r.id)).size).toBe(8);
      const quiet = rounds.filter((r) => r.quiet);
      expect(quiet.length).toBeGreaterThanOrEqual(1);
      expect(quiet.length).toBeLessThanOrEqual(2);
      for (const r of rounds) {
        expect(Math.abs(r.rating - rating)).toBeLessThanOrEqual(300);
        // kolo odpovídá tomu, co spočítá whatChanged nad jeho pozicí a tahem
        expect(whatChanged(r.fen, r.uci)).toEqual(r.change);
        const k = r.change.newlyAttacked.length;
        if (r.quiet) expect(k).toBe(0);
        else {
          expect(k).toBeGreaterThanOrEqual(1);
          expect(k).toBeLessThanOrEqual(3);
          expect(new Chess(r.change.fenAfter).isCheckmate()).toBe(false);
        }
        // hráč je na tahu a všechna označená pole jsou jeho figury
        const after = new Chess(r.change.fenAfter);
        expect(after.turn()).toBe(r.change.me);
        for (const sq of r.change.newlyAttacked) expect(after.get(sq as never)?.color).toBe(r.change.me);
        for (const sq of r.change.unguarded) expect(after.get(sq as never)?.color).not.toBe(r.change.me);
      }
    }
  });

  it('se stejným generátorem dává stejný výběr', () => {
    const a = pickRounds(puzzles, 1300, 8, seeded(7)).map((r) => r.id + r.uci);
    const b = pickRounds(puzzles, 1300, 8, seeded(7)).map((r) => r.id + r.uci);
    expect(a).toEqual(b);
  });

  it('bere i vzdálenější ratingy, když blízkých úloh není dost', () => {
    const rounds = pickRounds(puzzles, 5000, 8, seeded(3));
    expect(rounds).toHaveLength(8);
  });

  it('z vlastních úloh bez tahu „pre“ skládá jen kola s hrozbou a vrátí jich klidně méně', () => {
    const rounds = pickRounds(OWN_PUZZLES, 1000, 8, seeded(1));
    expect(rounds.length).toBeGreaterThan(0);
    expect(rounds.length).toBeLessThanOrEqual(8);
    expect(rounds.every((r) => !r.quiet && r.change.newlyAttacked.length >= 1)).toBe(true);
  });
});
