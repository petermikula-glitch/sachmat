import { describe, it, expect } from 'vitest';
import { kindOf, kindLabel, fold, filterGames, byPlayed, isFiltered, gamesWord, NO_FILTER, PAGE_SIZE, type ListGame } from '../src/lib/archiveList';

const g = (id: string, extra: Partial<ListGame> = {}): ListGame => ({ id, date: '2026-12-10', at: 1, source: 'hra', outcome: 'win', opponent: 'Počítač (úroveň 3)', ...extra });

const GAMES: ListGame[] = [
  g('a', { opening: 'Sicilská obrana: Najdorfova varianta', outcome: 'loss' }),
  g('b', { mode: 'real', opening: 'Italská hra', outcome: 'draw' }),
  g('c', { source: 'online', opponent: 'Petr Svoboda', opening: 'Dámský gambit' }),
  g('d', { source: 'import', site: 'Lichess', opponent: 'DrNykterstein', opening: 'Španělská hra', outcome: 'loss' }),
  g('e', { source: 'import', site: 'Chess.com', opponent: 'Žížala99', outcome: 'win' }),
  g('f', { source: 'vlastni', opponent: 'Šárka Čermáková', opening: 'Sicilská obrana' }),
];
const ids = (list: ListGame[]) => list.map((x) => x.id).join('');

describe('Moje partie – druh partie', () => {
  it('rozliší partie s trenérem, naostro, online, import a vlastní', () => {
    expect(GAMES.map(kindOf)).toEqual(['trener', 'naostro', 'online', 'import', 'import', 'vlastni']);
    expect(GAMES.map(kindLabel)).toEqual(['s trenérem', 'naostro', 'online', 'Lichess', 'Chess.com', 'vlastní partie']);
    expect(kindLabel({ source: 'import' })).toBe('import');
    expect(kindOf({ source: 'hra', mode: 'coach' })).toBe('trener');
  });
});

describe('Moje partie – filtr a hledání', () => {
  it('bez filtru vrátí všechno', () => {
    expect(ids(filterGames(GAMES, NO_FILTER))).toBe('abcdef');
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, query: '   ' })).toBe(false);
    expect(isFiltered({ ...NO_FILTER, query: 'x' })).toBe(true);
    expect(isFiltered({ ...NO_FILTER, kind: 'import' })).toBe(true);
  });
  it('podle výsledku a druhu, i obojí naráz', () => {
    expect(ids(filterGames(GAMES, { ...NO_FILTER, result: 'loss' }))).toBe('ad');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, result: 'draw' }))).toBe('b');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, kind: 'import' }))).toBe('de');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, kind: 'trener' }))).toBe('a');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, kind: 'naostro' }))).toBe('b');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, kind: 'online' }))).toBe('c');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, kind: 'vlastni' }))).toBe('f');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, kind: 'import', result: 'win' }))).toBe('e');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, kind: 'online', result: 'loss' }))).toBe('');
  });
  it('hledání nerozlišuje velikost písmen ani háčky a čárky', () => {
    expect(fold('  Šárka ČERMÁKOVÁ ')).toBe('sarka cermakova');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, query: 'sicilska' }))).toBe('af');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, query: 'SICILSKÁ' }))).toBe('af');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, query: 'zizala' }))).toBe('e');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, query: 'svoboda' }))).toBe('c');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, query: 'lichess' }))).toBe('d');
    // všechna slova musí sedět (zahájení i soupeř)
    expect(ids(filterGames(GAMES, { ...NO_FILTER, query: 'sicilská šárka' }))).toBe('f');
    expect(ids(filterGames(GAMES, { ...NO_FILTER, query: 'sicilská petr' }))).toBe('');
    // hledání spolu s filtrem
    expect(ids(filterGames(GAMES, { result: 'loss', kind: 'vse', query: 'sicil' }))).toBe('a');
  });
});

describe('Moje partie – pořadí a stránkování', () => {
  it('řadí podle dne partie, ve stejný den podle času partie nebo uložení', () => {
    const list = [
      g('dnes-ulozena-stara', { date: '2026-11-01', at: 900 }),
      g('vcera', { date: '2026-12-19', at: 100 }),
      g('dnes-rano', { date: '2026-12-20', at: 950, playedAt: 200 }),
      g('dnes-vecer', { date: '2026-12-20', at: 940, playedAt: 800 }),
      g('dnes-v-aplikaci', { date: '2026-12-20', at: 500 }),
    ];
    expect(byPlayed(list).map((x) => x.id)).toEqual(['dnes-vecer', 'dnes-v-aplikaci', 'dnes-rano', 'vcera', 'dnes-ulozena-stara']);
    // vstup se nemění
    expect(list[0].id).toBe('dnes-ulozena-stara');
  });
  it('stránka má rozumnou velikost a počty se skloňují', () => {
    expect(PAGE_SIZE).toBeGreaterThanOrEqual(10);
    expect(PAGE_SIZE).toBeLessThanOrEqual(30);
    expect([1, 2, 4, 5, 21, 60].map(gamesWord)).toEqual(['1 partie', '2 partie', '4 partie', '5 partií', '21 partií', '60 partií']);
  });
});
