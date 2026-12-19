// v0.14: vzorové partie podle strategického tématu a nové strategické úlohy.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { FAMOUS_GAMES, GAME_THEMES } from '../src/content/games';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const clean = (s: string) => s.replace(/[+#!?]/g, '');

/** id → [počet půltahů, výsledek, koncová pozice podle zdrojového PGN] */
const MODEL_GAMES: Record<string, [number, string, string]> = {
  'botvinnik-vidmar': [47, '1-0', '2r1q1k1/pp1R1rpp/5b2/8/3P4/1B5Q/PP4PP/3R2K1 b'],
  'botvinnik-zagorjanskij': [83, '1-0', '3Q1k2/1r2r2b/1p6/p2p1pR1/5R2/1P2PB1P/P4PK1/q7 b'],
  'smyslov-keres': [81, '1-0', 'r5k1/5pp1/2q3n1/5Q2/P2R2P1/4PN1P/5P2/6K1 b'],
  'smyslov-rudakovskij': [55, '1-0', '6rk/p4pRp/5Q2/1pqpp3/4P3/1PP5/P5PP/3R3K b'],
  'fischer-petrosjan': [67, '1-0', 'r3k3/1R3R2/p2r2p1/5p2/1nBp1P1p/8/P2K2PP/8 b'],
  'tajmanov-najdorf': [85, '0-1', '5r1k/8/3p4/1p1Pp1Rp/4Pn2/5P1q/1P1N1b1B/3RN2K b'],
  'fischer-spasskij': [81, '1-0', '4q2k/2r1r3/4PR1p/p1p5/P1Bp1Q1P/1P6/6P1/6K1 b'],
  'englisch-steinitz': [86, '0-1', '8/8/1p6/2p5/p1P4P/P3Kpk1/1P6/8 w'],
};

function replay(moves: string[]): { fens: string[]; last: Chess } {
  const c = new Chess();
  const fens = [c.fen()];
  for (const m of moves) {
    const r = c.move(m);
    // zápis v souboru je přesný SAN včetně + a #
    expect(r.san).toBe(m);
    fens.push(c.fen());
  }
  return { fens, last: c };
}

describe('v0.14: vzorové partie podle strategického tématu', () => {
  it('id všech partií jsou jedinečná a bez diakritiky', () => {
    const ids = FAMOUS_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(KEBAB);
  });

  it('je jich osm, každá má téma a původní partie zůstaly', () => {
    for (const id of Object.keys(MODEL_GAMES)) expect(FAMOUS_GAMES.some((g) => g.id === id), id).toBe(true);
    const themed = FAMOUS_GAMES.filter((g) => g.theme);
    expect(themed.map((g) => g.id).sort()).toEqual(Object.keys(MODEL_GAMES).sort());
    for (const g of themed) expect(GAME_THEMES[g.theme!].length, g.id).toBeGreaterThan(5);
    expect(FAMOUS_GAMES.length).toBe(18);
    expect(FAMOUS_GAMES[0].id).toBe('morphy-opera');
    // vzorové partie tvoří v seznamu jeden souvislý blok (kvůli nadpisu skupiny)
    const first = FAMOUS_GAMES.findIndex((g) => g.theme);
    expect(FAMOUS_GAMES.slice(first).every((g) => g.theme)).toBe(true);
  });

  for (const [id, [plies, result, endFen]] of Object.entries(MODEL_GAMES)) {
    it(`${id}: tahy jsou legální a partie končí jako ve zdroji`, () => {
      const g = FAMOUS_GAMES.find((x) => x.id === id)!;
      const { fens, last } = replay(g.moves);
      expect(g.moves.length).toBe(plies);
      expect(g.result).toBe(result);
      expect(last.fen().split(' ').slice(0, 2).join(' ')).toBe(endFen);
      // partie skončily vzdáním: na šachovnici není mat ani pat a prohrávající je ten, kdo se vzdal
      expect(last.isGameOver()).toBe(false);
      // sledujeme vítěze
      expect(g.orientation).toBe(result === '1-0' ? 'white' : 'black');

      expect(g.lead.length).toBeGreaterThan(80);
      expect(g.lesson.length).toBeGreaterThan(80);
      const noteKeys = Object.keys(g.notes).map(Number);
      expect(noteKeys.length).toBeGreaterThanOrEqual(15);
      for (const k of noteKeys) {
        expect(Number.isInteger(k) && k >= 0 && k < g.moves.length, `${id}: poznámka ${k}`).toBe(true);
        expect(g.notes[k].length).toBeGreaterThan(10);
      }
      // poslední tah má komentář (jak partie skončila)
      expect(g.notes[g.moves.length - 1], `${id}: komentář k poslednímu tahu`).toBeTruthy();

      expect(g.stops.length).toBeGreaterThanOrEqual(3);
      expect(g.stops.length).toBeLessThanOrEqual(5);
      const stopPlies = g.stops.map((s) => s.ply);
      expect(new Set(stopPlies).size).toBe(stopPlies.length);
      expect([...stopPlies].sort((a, b) => a - b)).toEqual(stopPlies);
      for (const s of g.stops) {
        expect(s.ply).toBeGreaterThan(0);
        expect(s.ply).toBeLessThan(g.moves.length);
        expect(new Chess(fens[s.ply]).turn()).toBe(g.orientation === 'white' ? 'w' : 'b');
        expect(s.answer.map(clean)).toContain(clean(g.moves[s.ply]));
        for (const a of s.answer) expect(() => new Chess(fens[s.ply]).move(a), `${id}: ${a}`).not.toThrow();
        expect(s.question.length).toBeGreaterThan(15);
        expect(s.hint?.length ?? 0).toBeGreaterThan(5);
      }
    });
  }
});
