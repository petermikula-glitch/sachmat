import { describe, expect, it } from 'vitest';
import { evalWord, trailPoints } from '../src/lib/evalText';
import { endBanner, onlineEndBanner } from '../src/lib/mate';

describe('hodnocení pozice slovy', () => {
  it('je z pohledu hráče, ne bílého', () => {
    expect(evalWord({ cp: 120 }, 'w')).toEqual({ num: '+1,2', word: 'mírně lepší', tone: 'good' });
    expect(evalWord({ cp: 120 }, 'b')).toEqual({ num: '−1,2', word: 'mírně horší', tone: 'bad' });
  });
  it('stupně podle velikosti výhody', () => {
    expect(evalWord({ cp: 30 }, 'w').word).toBe('vyrovnané');
    expect(evalWord({ cp: -40 }, 'w')).toMatchObject({ word: 'vyrovnané', tone: 'even', num: '−0,4' });
    expect(evalWord({ cp: 0 }, 'w').num).toBe('0,0');
    expect(evalWord({ cp: 250 }, 'w').word).toBe('lepší');
    expect(evalWord({ cp: -250 }, 'w').word).toBe('horší');
    expect(evalWord({ cp: 500 }, 'w').word).toBe('o hodně lepší');
    expect(evalWord({ cp: -900 }, 'w').word).toBe('prohrané');
    expect(evalWord({ cp: 900 }, 'b').word).toBe('prohrané');
    expect(evalWord({ cp: 900 }, 'w').word).toBe('vyhrané');
  });
  it('mat', () => {
    expect(evalWord({ mate: 3 }, 'w')).toEqual({ num: 'M3', word: 'mat do 3 tahů', tone: 'good' });
    expect(evalWord({ mate: 1 }, 'w').word).toBe('mat jedním tahem');
    expect(evalWord({ mate: 2 }, 'b')).toEqual({ num: '−M2', word: 'hrozí mat do 2 tahů', tone: 'bad' });
    expect(evalWord({ mate: -1 }, 'b').word).toBe('mat jedním tahem');
  });
  it('graf průběhu: šance hráče, neznámé hodnoty vynechá, bere jen poslední tahy', () => {
    expect(trailPoints([50, null, 60, 70], 'w')).toEqual([
      [0, 50],
      [2 / 3, 60],
      [1, 70],
    ]);
    expect(trailPoints([50, 60], 'b')).toEqual([
      [0, 50],
      [1, 40],
    ]);
    const long = Array.from({ length: 50 }, (_, i) => i);
    const pts = trailPoints(long, 'w', 30);
    expect(pts).toHaveLength(30);
    expect(pts[0]).toEqual([0, 20]);
    expect(pts.at(-1)).toEqual([1, 49]);
    expect(trailPoints([], 'w')).toEqual([]);
  });
});

describe('cedulka při konci partie, který není mat', () => {
  it('partie s počítačem', () => {
    expect(endBanner('Remíza – pat.', 'draw')).toEqual({ tone: 'draw', title: 'Remíza', sub: 'pat' });
    expect(endBanner('Remíza – 50 tahů bez braní a tahu pěšcem.', 'draw').sub).toBe('50 tahů bez braní a tahu pěšcem');
    expect(endBanner('Prohrál jsi na čas.', 'loss')).toEqual({ tone: 'loss', title: 'Prohra', sub: 'na čas' });
    expect(endBanner('Vzdal ses.', 'loss')).toEqual({ tone: 'loss', title: 'Prohra', sub: 'vzdal ses' });
    expect(endBanner('Partie opuštěna – počítá se jako prohra.', 'loss').sub).toBe('partie opuštěna');
  });
  it('online partie: hráč, soupeř, remíza, divák, zrušená', () => {
    expect(onlineEndBanner('Vyhrál jsi (na čas)', '1-0', 'w')).toEqual({ tone: 'win', title: 'Výhra', sub: 'na čas' });
    expect(onlineEndBanner('Prohrál jsi (vzdání)', '1-0', 'b')).toEqual({ tone: 'loss', title: 'Prohra', sub: 'vzdání' });
    expect(onlineEndBanner('Remíza (dohodou)', '1/2-1/2', 'w')).toEqual({ tone: 'draw', title: 'Remíza', sub: 'dohodou' });
    expect(onlineEndBanner('Vyhrál černý', '0-1', null)).toEqual({ tone: 'neutral', title: 'Vyhrál černý', sub: '' });
    expect(onlineEndBanner('Partie zrušena před začátkem', null, 'w')).toBeUndefined();
  });
});
