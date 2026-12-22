import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { NOTATION_UNITS, canCastle, escapeWay, isMatingMove, matingMoves, verdictOf, PIECE_VALUE, RULE_TASKS, RULE_UNITS, SPECIAL_UNITS } from '../src/lib/firstRules';
import { STEP_TASKS } from '../src/lib/firstSteps';

describe('první kroky: šach, mat a pat', () => {
  it('každá pozice je platná a odpověď sedí s pravidly', () => {
    for (const t of RULE_TASKS) {
      // otázky bez pozice a prázdná šachovnice pro názvy polí pravidly ověřit nejdou
      if (t.kind === 'square' || !t.fen) continue;
      const c = new Chess(t.fen);
      if (t.kind === 'check') expect(c.inCheck(), t.id).toBe(t.answer);
      if (t.kind === 'verdict') expect(verdictOf(t.fen), t.id).toBe(t.answer);
      if (t.kind === 'mate1') expect(matingMoves(t.fen).length, t.id).toBeGreaterThanOrEqual(1);
      if (t.kind === 'escape') {
        expect(c.inCheck(), t.id).toBe(true);
        const ways = c.moves({ verbose: true }).map((m) => escapeWay(t.fen, m.from + m.to));
        // požadovaný způsob v pozici jde zahrát
        expect(ways, t.id).toContain(t.way);
      }
    }
    // id se nekryjí ani s úlohami na tahy figur (postup je v jednom záznamu)
    const ids = [...RULE_TASKS.map((t) => t.id), ...STEP_TASKS.map((t) => t.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(RULE_UNITS.map((u) => u.id)).toEqual(['sach', 'ze-sachu', 'mat-pat', 'mat-1']);
  });

  it('tři způsoby ze šachu se poznají podle tahu', () => {
    expect(escapeWay('4r2k/8/8/8/8/8/8/4K3 w - - 0 1', 'e1d2')).toBe('move');
    expect(escapeWay('4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'd2e3')).toBe('block');
    expect(escapeWay('4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'e1f1')).toBe('move');
    expect(escapeWay('4r2k/8/8/1B6/8/8/8/4K3 w - - 0 1', 'b5e8')).toBe('capture');
    // tah, který šach neruší, není povolený
    expect(escapeWay('4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'd2c3')).toBeNull();
    // král bere figuru, která šach dává
    expect(escapeWay('7k/8/8/8/8/8/4r3/4K3 w - - 0 1', 'e1e2')).toBe('capture');
    expect(escapeWay('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2')).toBeNull();
  });

  it('mat jedním tahem: správný tah ano, šach bez matu ne', () => {
    expect(isMatingMove('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toBe(true);
    expect(isMatingMove('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a7')).toBe(false);
    expect(matingMoves('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1')).toContain('f1f8');
    expect(matingMoves('6k1/R7/8/8/8/8/8/1R2K3 w - - 0 1')).toEqual(['b1b8']);
    expect(isMatingMove('6k1/R7/8/8/8/8/8/1R2K3 w - - 0 1', 'b1b9')).toBe(false);
  });

  it('zvláštní tahy: žádaný tah je povolený a je to opravdu rošáda, braní mimochodem nebo proměna', () => {
    const flag: Record<string, string> = { o1: 'k', o2: 'q', x1: 'e', x2: 'p' };
    for (const t of RULE_TASKS) {
      if (t.kind !== 'move') continue;
      const legal = new Chess(t.fen).moves({ verbose: true });
      for (const uci of t.accept) {
        const m = legal.find((x) => x.from + x.to + (x.promotion ?? '') === uci);
        expect(m, `${t.id} ${uci}`).toBeTruthy();
        expect(m!.flags, t.id).toContain(flag[t.id]);
      }
    }
    expect(Object.keys(flag).every((id) => RULE_TASKS.some((t) => t.id === id))).toBe(true);
  });

  it('rošáda: odpověď sedí s pravidly (přes napadené pole a ze šachu ne, napadená věž nevadí)', () => {
    for (const t of RULE_TASKS) if (t.kind === 'castle') expect(canCastle(t.fen, t.side), t.id).toBe(t.answer);
    expect(RULE_TASKS.filter((t) => t.kind === 'castle').map((t) => t.kind === 'castle' && t.answer)).toEqual([false, false, true]);
  });

  it('hodnota figur: výměny v úlohách vycházejí podle tabulky 1-3-3-5-9', () => {
    expect(PIECE_VALUE).toEqual({ p: 1, n: 3, b: 3, r: 5, q: 9 });
    const pick = (id: string) => RULE_TASKS.find((t) => t.id === id) as Extract<(typeof RULE_TASKS)[number], { kind: 'choice' }>;
    // střelec bere věž krytou pěšcem: +5 −3 > 0 → vyplatí (odpověď 0)
    const h3 = new Chess(pick('h3').fen!);
    expect(h3.moves({ verbose: true }).some((m) => m.from === 'e4' && m.to === 'd5' && m.captured === 'r')).toBe(true);
    expect(PIECE_VALUE.r - PIECE_VALUE.b > 0 ? 0 : 1).toBe(pick('h3').answer);
    // dáma bere pěšce krytého pěšcem: +1 −9 < 0 → nevyplatí (odpověď 1)
    const h4 = new Chess(pick('h4').fen!);
    h4.move({ from: 'd1', to: 'd5' });
    expect(h4.moves({ verbose: true }).some((m) => m.to === 'd5' && m.captured === 'q')).toBe(true);
    expect(PIECE_VALUE.p - PIECE_VALUE.q > 0 ? 0 : 1).toBe(pick('h4').answer);
    for (const t of RULE_TASKS) if (t.kind === 'choice') expect(t.options[t.answer], t.id).toBeTruthy();
    expect(SPECIAL_UNITS.map((u) => u.id)).toEqual(['rosada', 'pesec-zvlast', 'hodnota']);
  });

  it('zápis tahů: správná možnost je přesně to, jak tah zapíše aplikace', async () => {
    const { cz } = await import('../src/lib/chessutil');
    const noted = RULE_TASKS.filter((t) => t.kind === 'choice' && t.arrow);
    expect(noted).toHaveLength(5);
    for (const t of noted) {
      if (t.kind !== 'choice' || !t.arrow || !t.fen) continue;
      const m = new Chess(t.fen).move({ from: t.arrow[0], to: t.arrow[1] });
      expect(cz(m.san), t.id).toBe(t.options[t.answer]);
    }
  });

  it('názvy polí a remízy sedí s pravidly', () => {
    const squares = RULE_TASKS.filter((t) => t.kind === 'square');
    expect(squares.map((t) => t.kind === 'square' && t.target)).toEqual(['e4', 'a1', 'h8', 'c6']);
    expect(squares.map((t) => t.kind === 'square' && t.coords)).toEqual([true, true, false, false]);
    const fenOf = (id: string) => (RULE_TASKS.find((t) => t.id === id) as { fen: string }).fen;
    expect(new Chess(fenOf('d1')).isStalemate()).toBe(true);
    expect(new Chess(fenOf('d2')).isInsufficientMaterial()).toBe(true);
    expect(new Chess(fenOf('d4')).isInsufficientMaterial()).toBe(false);
    expect(NOTATION_UNITS.map((u) => u.id)).toEqual(['pole', 'zapis', 'remizy']);
  });
});
