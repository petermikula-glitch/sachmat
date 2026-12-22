// Tah soupeře (lib/opponent.ts): hledá se pro partii, jaká byla při zavolání – i když hráč mezitím
// (kniha zahájení se stahuje, Maia počítá) založí novou.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Book } from '../src/lib/human';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

const mocks = vi.hoisted(() => ({
  loadBook: vi.fn(),
  play: vi.fn(),
  analyse: vi.fn(),
  maiaGameMove: vi.fn(),
}));

vi.mock('../src/lib/engine', () => ({
  LEVELS: [
    { label: 'Úroveň 1', rating: 600, strength: { skill: 0 } },
    { label: 'Úroveň 2', rating: 900, strength: { skill: 2 } },
    { label: 'Úroveň 3', rating: 1100, strength: { skill: 4 } },
  ],
  engine: { play: mocks.play, analyse: mocks.analyse },
}));
vi.mock('../src/lib/human', async (orig) => ({ ...(await orig<typeof import('../src/lib/human')>()), loadBook: mocks.loadBook }));
vi.mock('../src/lib/maia', () => ({ maiaGameMove: mocks.maiaGameMove, loadMaia: vi.fn() }));

import { opponentMove, humanSearch } from '../src/lib/opponent';

/** kniha, která se „stahuje“, dokud ji test nepustí */
function slowBook(book: Book) {
  let release = () => {};
  mocks.loadBook.mockReturnValue(new Promise<Book>((r) => (release = () => r(book))));
  return () => release();
}

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset();
});

describe('rozbor soupeře „jako člověk“', () => {
  it('o síle rozhoduje hloubka, čas je pojistka; naostro se paměť motoru nemaže, s trenérem ano', () => {
    expect(humanSearch(1100, 'real')).toEqual({ depth: 10, movetime: 1500, multipv: 6 });
    expect(humanSearch(2100, 'real')).toEqual({ depth: 14, movetime: 2500, multipv: 6 });
    expect(humanSearch(1100, 'coach').clearHash).toBe(true);
    expect(humanSearch(1100).clearHash).toBe(true);
  });
});

describe('tah soupeře', () => {
  it('„jako člověk“: tah z knihy patří partii, pro kterou se začal hledat', async () => {
    // po 1.e4 kniha odpovídá e5; na začátku partie by (za bílého) táhla d4
    const release = slowBook({ '': [['d4', 1]], e4: [['e5', 1]] });
    const game = { style: 'human' as const, level: 2, startFen: START, moves: ['e2e4'] };
    const pending = opponentMove(game, AFTER_E4, () => {});
    // hráč mezitím začal jinou partii (bez tahů) – rozběhnuté hledání ji nesmí číst
    game.moves = [];
    release();
    expect(await pending).toEqual({ bestmove: 'e7e5' });
    expect(mocks.loadBook).toHaveBeenCalledWith(1200);
    expect(mocks.analyse).not.toHaveBeenCalled();
  });

  it('styl a síla soupeře se berou z partie při zavolání', async () => {
    const release = slowBook({});
    mocks.analyse.mockResolvedValue({ fen: AFTER_E4, bestmove: 'e7e5', lines: [] });
    const game = { style: 'human' as 'human' | 'engine', level: 0, startFen: START, moves: ['e2e4'] };
    const pending = opponentMove(game, AFTER_E4, () => {});
    game.style = 'engine';
    game.level = 2;
    release();
    // pozice v knize není → výběr z kandidátů enginu silou původní partie (úroveň 1: hloubka 10)
    expect(await pending).toEqual({ bestmove: 'e7e5' });
    expect(mocks.loadBook).toHaveBeenCalledWith(900);
    // strop hloubky rozhoduje, čas je pojistka; mimo partii naostro se maže paměť motoru (trenérův rozbor)
    expect(mocks.analyse).toHaveBeenCalledWith(AFTER_E4, { depth: 10, movetime: 1500, multipv: 6, clearHash: true });
    expect(mocks.play).not.toHaveBeenCalled();
  });

  it('„počítač“: hraje engine s omezenou silou, bez knihy', async () => {
    mocks.play.mockResolvedValue({ fen: AFTER_E4, bestmove: 'c7c5', lines: [] });
    const game = { style: 'engine' as const, level: 1, startFen: START, moves: ['e2e4'] };
    expect(await opponentMove(game, AFTER_E4, () => {})).toMatchObject({ bestmove: 'c7c5' });
    expect(mocks.play).toHaveBeenCalledWith(AFTER_E4, { skill: 2 });
    expect(mocks.loadBook).not.toHaveBeenCalled();
  });

  it('Maia: dostane tahy partie při zavolání; když hrát nemůže, řekne to a zahraje „lidský“ soupeř', async () => {
    mocks.maiaGameMove.mockResolvedValueOnce({ uci: 'g8f6', note: '' });
    const game = { style: 'maia' as const, level: 2, startFen: START, moves: ['e2e4'] };
    const pending = opponentMove(game, AFTER_E4, () => {});
    // Maia se načítá (dynamický import) – partie se mezitím změnila
    game.moves = [];
    expect(await pending).toEqual({ bestmove: 'g8f6' });
    expect(mocks.maiaGameMove).toHaveBeenCalledWith(START, ['e2e4'], 1100);

    mocks.maiaGameMove.mockResolvedValueOnce({ uci: null, note: 'Maia se stahuje.' });
    mocks.loadBook.mockResolvedValue({ e4: [['e5', 1]] });
    const notes: string[] = [];
    game.moves = ['e2e4'];
    expect(await opponentMove(game, AFTER_E4, (n) => notes.push(n))).toEqual({ bestmove: 'e7e5' });
    expect(notes).toEqual(['Maia se stahuje.']);
  });
});
