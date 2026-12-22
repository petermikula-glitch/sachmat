import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { openingChecks } from '../src/lib/firstGame';
import { examTasks, unitOfTask, EXAM_SIZE, RULE_UNITS, SPECIAL_UNITS, NOTATION_UNITS } from '../src/lib/firstRules';

const START = new Chess().fen();
const uci = (sans: string) => {
  const c = new Chess();
  return sans.split(' ').map((s) => {
    const m = c.move(s);
    return m.from + m.to + (m.promotion ?? '');
  });
};

describe('první partie: tři zásady zahájení', () => {
  it('odškrtávají se podle zahraných tahů', () => {
    expect(openingChecks(START, [], 'w')).toMatchObject({ centre: false, developed: 0, castled: false, done: false });
    const italian = uci('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 Nc3 d6');
    expect(openingChecks(START, italian.slice(0, 1), 'w')).toMatchObject({ centre: true, developed: 0 });
    expect(openingChecks(START, italian.slice(0, 7), 'w')).toMatchObject({ centre: true, developed: 2, castled: true, done: false });
    expect(openingChecks(START, italian, 'w')).toMatchObject({ developed: 3, done: true, movedTwice: false });
    // černý: střed je e5 / d5
    expect(openingChecks(START, italian, 'b')).toMatchObject({ centre: true, developed: 3, castled: false, done: false });
  });
  it('pěšec na kraji střed není; tah stejnou figurou dvakrát se pozná', () => {
    expect(openingChecks(START, uci('a4 e5'), 'w').centre).toBe(false);
    expect(openingChecks(START, uci('Nf3 d5 Ng5 e5'), 'w').movedTwice).toBe(true);
    // braní stejnou figurou podruhé se nevytýká
    expect(openingChecks(START, uci('Nf3 e5 Nxe5'), 'w').movedTwice).toBe(false);
  });
});

describe('první kroky: závěrečná zkouška', () => {
  it('patnáct úloh napříč všemi okruhy, žádná dvakrát', () => {
    let seed = 5;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296);
    for (let k = 0; k < 20; k++) {
      const tasks = examTasks(rnd);
      expect(tasks).toHaveLength(EXAM_SIZE);
      expect(new Set(tasks.map((t) => t.id)).size).toBe(EXAM_SIZE);
      const units = new Set(tasks.map((t) => unitOfTask(t.id)!.id));
      expect(units.size).toBe(RULE_UNITS.length + SPECIAL_UNITS.length + NOTATION_UNITS.length);
    }
  });
});
