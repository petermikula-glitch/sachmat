import { describe, expect, it } from 'vitest';
import { materialOf } from '../src/lib/material';
import { cz, setFigurines, FIGURINE } from '../src/lib/chessutil';
import { linkSquares } from '../src/lib/squareLinks';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const T = '\uFE0E';

describe('sebraný materiál', () => {
  it('výchozí pozice: nikdo nic nesebral', () => {
    expect(materialOf(START)).toEqual({ diff: 0, taken: { w: '', b: '' }, count: { w: 0, b: 0 } });
  });
  it('bílý ztratil dámu, černý pěšce: černý vede o 8', () => {
    // 1.e4 e5 2.Dh5 Jc6 3.Sc4 g6 4.Dxe5+ Jxe5
    const m = materialOf('r1bqkbnr/pppp1p1p/6p1/4n3/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 5');
    expect(m.diff).toBe(-8);
    // co sebral bílý, je černé (plný znak), co sebral černý, je bílé (obrysový znak)
    expect(m.taken.w).toBe('♟' + T);
    expect(m.taken.b).toBe('♕' + T);
    expect(m.count).toEqual({ w: 1, b: 1 });
  });
  it('řadí od dámy po pěšce a pěšec má textovou podobu znaku', () => {
    const m = materialOf('4k3/8/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1');
    expect(m.taken.w).toBe(['♛', '♜', '♜', '♝', '♝', '♞', '♞', ...Array(8).fill('♟')].map((g) => g + T).join(''));
    expect(m.count.w).toBe(15);
    expect(m.diff).toBe(39);
  });
});

describe('zápis tahů figurkami', () => {
  it('výchozí je česká písmena, figurky jen na přání', () => {
    setFigurines(false);
    expect(cz('Nf3')).toBe('Jf3');
    expect(cz('Qxd8+')).toBe('Dxd8+');
    expect(cz('Nf3', true)).toBe('♞' + T + 'f3');
    expect(cz('e8=Q#', true)).toBe('e8=♛' + T + '#');
    expect(cz('O-O', true)).toBe('O-O');
  });
  it('volba z Nastavení přepne výchozí chování', () => {
    setFigurines(true);
    expect(cz('Bc4')).toBe(FIGURINE.B + 'c4');
    expect(cz('Bc4', false)).toBe('Sc4');
    setFigurines(false);
    expect(cz('Bc4')).toBe('Sc4');
  });
  it('tah zapsaný figurkou je v textu trenéra pořád odkaz na pole', () => {
    const html = linkSquares(`Lepší bylo ${cz('Nxe5', true)} a pak ${cz('e8=Q', true)}.`);
    expect(html).toContain(`data-sq="e5"`);
    expect(html).toContain(`>♞${T}xe5</button>`);
    expect(html).toContain(`data-sq="e8"`);
    // písmena fungují dál
    expect(linkSquares('Lepší bylo Jxe5.')).toContain('>Jxe5</button>');
  });
});
