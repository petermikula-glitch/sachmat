import { describe, expect, it } from 'vitest';
import { openingsDue, puzzlesDue, queueTotal, reviewQueue, type QueueInput } from '../src/lib/reviewQueue';

const none: QueueInput = { mistakesDue: 0, lessonReviews: [], lessonConfirms: [], openingsDue: 0, puzzlesDue: 0 };

describe('jedna fronta opakování', () => {
  it('nic na řadě = prázdná fronta', () => {
    expect(reviewQueue(none)).toEqual([]);
    expect(queueTotal([])).toEqual({ n: 0, minutes: 0 });
  });
  it('sečte všechna místa od nejdůležitějšího: vlastní chyby, kurz, zahájení, úlohy', () => {
    const q = reviewQueue({
      mistakesDue: 6,
      lessonReviews: [{ id: 'vidlicka', title: 'Vidlička' }, { id: 'vazba', title: 'Vazba' }],
      lessonConfirms: [{ id: 'mat-jednim-tahem', title: 'Mat jedním tahem' }],
      openingsDue: 3,
      puzzlesDue: 1,
    });
    expect(q.map((i) => i.kind)).toEqual(['chyby', 'lekce', 'potvrzeni', 'zahajeni', 'ulohy']);
    expect(q[0]).toMatchObject({ label: '6 pozic z tvých partií', href: '#/trenink/chyby', n: 6 });
    expect(q[1]).toMatchObject({ label: '2 lekce kurzu (první: Vidlička)', href: '#/kurz/vidlicka/opakovani' });
    expect(q[2]).toMatchObject({ label: 'Potvrdit lekci: Mat jedním tahem', href: '#/kurz/mat-jednim-tahem' });
    expect(q[3].label).toBe('3 varianty zahájení');
    expect(q[4].label).toBe('1 zkažená úloha');
    expect(queueTotal(q)).toEqual({ n: 13, minutes: 5 + 6 + 8 + 6 + 1 });
  });
  it('skloňuje a u jedné lekce ji jmenuje', () => {
    expect(reviewQueue({ ...none, mistakesDue: 1 })[0].label).toBe('1 pozice z tvých partií');
    expect(reviewQueue({ ...none, lessonReviews: [{ id: 'a', title: 'Vazba' }] })[0].label).toBe('Lekce: Vazba');
    expect(reviewQueue({ ...none, openingsDue: 5 })[0].label).toBe('5 variant zahájení');
    expect(reviewQueue({ ...none, puzzlesDue: 5 })[0].label).toBe('5 zkažených úloh');
  });
  it('zkažené úlohy a varianty na řadě', () => {
    expect(puzzlesDue({ a: { fail: 1, due: 10 }, b: { fail: 1, due: 30 }, c: { fail: 0, due: 0 }, d: { fail: 2, due: 20 } }, 20)).toBe(2);
    expect(openingsDue({ a: { due: '2026-12-01' }, b: { due: '2026-12-22' }, c: { due: '2026-12-23' }, d: {} }, '2026-12-22')).toBe(2);
  });
});
