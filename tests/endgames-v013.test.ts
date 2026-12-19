import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { ENDGAMES } from '../src/content/endgames';

const NEW_IDS = [
  'opozice-vyhra',
  'opozice-obrana',
  'krajni-pesec',
  'spatny-strelec',
  'vzdaleny-pesec',
  'vez-za-pescem',
  'odriznuti-krale',
  'mat-dvema-strelci',
];
const byId = (id: string) => ENDGAMES.find((e) => e.id === id)!;
/** zahraje tahy v SAN a vrátí pozici */
function play(fen: string, sans: string[]): Chess {
  const c = new Chess(fen);
  for (const s of sans) c.move(s);
  return c;
}

describe('koncovky v0.13', () => {
  it('je jich 16 a nové jsou všechny v seznamu', () => {
    expect(ENDGAMES.length).toBe(16);
    for (const id of NEW_IDS) expect(byId(id), id).toBeTruthy();
  });

  it('id jsou jedinečná, kebab-case bez diakritiky', () => {
    const ids = ENDGAMES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('pozice jsou legální, hra neskončila a limity jsou kladné', () => {
    for (const e of ENDGAMES) {
      const c = new Chess(e.fen);
      expect(c.isGameOver(), e.id).toBe(false);
      expect(c.moves().length, e.id).toBeGreaterThan(0);
      expect(Number.isInteger(e.moves) && e.moves > 0, e.id).toBe(true);
      expect([1, 2, 3]).toContain(e.level);
      expect(['mate', 'promote', 'draw']).toContain(e.goal);
    }
  });

  it('texty: úvod a 2–4 body myšlenky', () => {
    for (const e of ENDGAMES) {
      expect(e.title.length, e.id).toBeGreaterThan(3);
      expect(e.intro.length, e.id).toBeGreaterThan(20);
      expect(e.idea.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.idea.length, e.id).toBeLessThanOrEqual(4);
    }
  });

  it('na tahu je cvičící: ten, kdo má vyhrát / proměnit / se ubránit', () => {
    // pohled Endgames.svelte: barva cvičícího = strana na tahu ve FEN
    const count = (fen: string, re: RegExp) => (fen.split(' ')[0].match(re) ?? []).length;
    for (const e of ENDGAMES) {
      const me = e.fen.split(' ')[1] as 'w' | 'b';
      const mine = count(e.fen, me === 'w' ? /[QRBNP]/g : /[qrbnp]/g);
      const theirs = count(e.fen, me === 'w' ? /[qrbnp]/g : /[QRBNP]/g);
      const myPawns = count(e.fen, me === 'w' ? /P/g : /p/g);
      if (e.goal === 'mate') expect(mine, e.id).toBeGreaterThan(0);
      if (e.goal === 'promote') expect(myPawns, e.id).toBeGreaterThan(0);
      // u remíz se brání slabší strana (soupeř má aspoň pěšce navíc)
      if (e.goal === 'draw') expect(theirs, e.id).toBeGreaterThan(0);
    }
    // nové obranné úlohy hraje černý, nové výhry bílý
    for (const id of ['opozice-obrana', 'krajni-pesec', 'spatny-strelec', 'vez-za-pescem']) {
      expect(byId(id).goal).toBe('draw');
      expect(byId(id).fen.split(' ')[1]).toBe('b');
    }
    for (const id of ['opozice-vyhra', 'vzdaleny-pesec', 'odriznuti-krale', 'mat-dvema-strelci']) {
      expect(byId(id).goal).not.toBe('draw');
      expect(byId(id).fen.split(' ')[1]).toBe('w');
    }
  });

  it('mat dvěma střelci: ověřená cesta dá mat v 8 tazích (limit 12)', () => {
    const e = byId('mat-dvema-strelci');
    const line = ['Kf6', 'Kf8', 'Bg6', 'Kg8', 'Bf7+', 'Kh8', 'Be6', 'Kh7', 'Bd5', 'Kh8', 'Kf7', 'Kh7', 'Be4+', 'Kh8', 'Bd4#'];
    expect(play(e.fen, line).isCheckmate()).toBe(true);
    expect(Math.ceil(line.length / 2)).toBeLessThan(e.moves);
  });

  it('opozice – výhra: ověřená cesta promění pěšce před limitem', () => {
    const e = byId('opozice-vyhra');
    const line = ['Ke3', 'Kf6', 'Kf4', 'Ke6', 'Ke4', 'Kd6', 'Kf5', 'Kc5', 'Ke5', 'Kc4', 'e4', 'Kc5', 'Kf6', 'Kd6', 'e5+', 'Kd5', 'e6', 'Kc6', 'e7', 'Kd5', 'e8=Q'];
    const c = play(e.fen, line);
    expect(c.board().flat().some((p) => p?.type === 'q' && p.color === 'w')).toBe(true);
    // proměna musí přijít dřív než poslední tah limitu (tak to počítá Endgames.svelte)
    expect(Math.ceil(line.length / 2)).toBeLessThan(e.moves);
  });

  it('krajní pěšec: král v rohu dostane pat', () => {
    const e = byId('krajni-pesec');
    const c = play(e.fen, ['Kd7', 'Kb6', 'Kc8', 'a5', 'Kb8', 'a6', 'Ka8', 'a7']);
    expect(c.isStalemate()).toBe(true);
  });

  it('obrana opozicí: správná obrana končí patem', () => {
    const e = byId('opozice-obrana');
    const c = play(e.fen, ['Kc7', 'd6+', 'Kd7', 'Kd5', 'Kd8', 'Kc6', 'Kc8', 'd7+', 'Kd8', 'Kd6']);
    expect(c.isStalemate()).toBe(true);
  });

  it('věž za pěšcem: Kf7 prohrává věž po Vh8 (past z myšlenky úlohy)', () => {
    const e = byId('vez-za-pescem');
    const c = play(e.fen, ['Kf7', 'Rh8', 'Rxa7', 'Rh7+', 'Kg6', 'Rxa7']);
    expect(c.board().flat().filter((p) => p?.type === 'r').length).toBe(1);
  });

  it('špatný střelec: střelec je bělopolný a pole proměny h8 je černé', () => {
    const e = byId('spatny-strelec');
    const c = new Chess(e.fen);
    const b = c.board().flat().find((p) => p?.type === 'b')!;
    expect(c.squareColor(b.square)).toBe('light');
    expect(c.squareColor('h8')).toBe('dark');
  });
});
