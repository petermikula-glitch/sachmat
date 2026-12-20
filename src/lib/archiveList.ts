// Seznam Moje partie: druh partie, filtr, hledání a pořadí. Čistá logika (obrazovka je views/Archive.svelte).

export interface ListGame {
  id: string;
  /** den, kdy se partie hrála */
  date: string;
  at: number;
  source: 'hra' | 'online' | 'vlastni' | 'import';
  mode?: 'coach' | 'real';
  outcome: 'win' | 'loss' | 'draw';
  opponent: string;
  opening?: string;
  /** import: „Lichess“ / „Chess.com“ */
  site?: string;
  playedAt?: number;
}

export type GameKind = 'trener' | 'naostro' | 'online' | 'import' | 'vlastni';
export type KindFilter = GameKind | 'vse';
export type ResultFilter = 'win' | 'draw' | 'loss' | 'vse';

export const KIND_LABEL: Record<GameKind, string> = {
  trener: 's trenérem',
  naostro: 'naostro',
  online: 'online',
  import: 'import',
  vlastni: 'vlastní partie',
};

export function kindOf(g: Pick<ListGame, 'source' | 'mode'>): GameKind {
  if (g.source === 'vlastni') return 'vlastni';
  if (g.source === 'import') return 'import';
  if (g.source === 'online') return 'online';
  return g.mode === 'real' ? 'naostro' : 'trener';
}

/** Popisek druhu partie v seznamu; u importu odkud je („Lichess“). */
export function kindLabel(g: Pick<ListGame, 'source' | 'mode' | 'site'>): string {
  const k = kindOf(g);
  return k === 'import' ? g.site || 'import' : KIND_LABEL[k];
}

/** Text pro hledání: malá písmena bez háčků a čárek („Sicilská“ najde i „sicilska“). */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface ListFilter {
  result: ResultFilter;
  kind: KindFilter;
  /** hledá se v názvu zahájení, ve jménu soupeře a v názvu serveru; všechna slova musí sedět */
  query: string;
}

export const NO_FILTER: ListFilter = { result: 'vse', kind: 'vse', query: '' };

export const isFiltered = (f: ListFilter) => f.result !== 'vse' || f.kind !== 'vse' || fold(f.query) !== '';

export function filterGames<T extends ListGame>(games: T[], f: ListFilter): T[] {
  const words = fold(f.query).split(/\s+/).filter(Boolean);
  return games.filter((g) => {
    if (f.result !== 'vse' && g.outcome !== f.result) return false;
    if (f.kind !== 'vse' && kindOf(g) !== f.kind) return false;
    if (!words.length) return true;
    const hay = fold(`${g.opening ?? ''} ${g.opponent} ${g.site ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

/**
 * Pořadí v seznamu: od naposledy hrané. Rozhoduje den partie (importovaná nebo ručně zadaná starší partie
 * se zařadí mezi partie své doby), ve stejný den čas partie, případně čas uložení.
 */
export function byPlayed<T extends ListGame>(games: T[]): T[] {
  const t = (g: ListGame) => g.playedAt ?? g.at ?? 0;
  return games
    .map((g, i) => ({ g, i }))
    .sort((a, b) => (a.g.date < b.g.date ? 1 : a.g.date > b.g.date ? -1 : t(b.g) - t(a.g) || a.i - b.i))
    .map((x) => x.g);
}

/** kolik partií se ukáže najednou (a kolik přidá „Zobrazit další“) */
export const PAGE_SIZE = 20;

/** „1 partie“, „3 partie“, „12 partií“ */
export function gamesWord(n: number): string {
  return `${n} ${n === 1 ? 'partie' : n >= 2 && n <= 4 ? 'partie' : 'partií'}`;
}
