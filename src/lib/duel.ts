// Souboj v úlohách: výběr deseti úloh ze základní sady (je v každém zařízení, i offline) a vyhodnocení.

export interface DuelPuzzle {
  id: string;
  rating: number;
  source?: string;
  set?: string;
}

export const DUEL_SIZE = 10;

/**
 * Vybere deset úloh kolem ratingu: tři lehčí, čtyři „akorát“, tři těžší – seřazené od nejlehčí.
 * Bere jen úlohy ze základní sady (bez `set`), aby je mělo i zařízení soupeře.
 */
export function pickDuelPuzzles<T extends DuelPuzzle>(all: T[], rating: number, rnd: () => number = Math.random): T[] {
  const pool = all.filter((p) => p.source === 'lichess' && !p.set);
  const r = Math.max(700, Math.min(2300, Math.round(rating) || 1200));
  const used = new Set<string>();
  const take = (lo: number, hi: number, n: number): T[] => {
    let band = pool.filter((p) => p.rating >= lo && p.rating <= hi && !used.has(p.id));
    // řídké pásmo (velmi nízký nebo vysoký rating) se rozšíří
    for (let w = 100; band.length < n && w <= 800; w += 100) band = pool.filter((p) => p.rating >= lo - w && p.rating <= hi + w && !used.has(p.id));
    const out: T[] = [];
    const copy = [...band];
    while (out.length < n && copy.length) {
      const [p] = copy.splice(Math.floor(rnd() * copy.length), 1);
      out.push(p);
      used.add(p.id);
    }
    return out;
  };
  const picked = [...take(r - 300, r - 120, 3), ...take(r - 100, r + 100, 4), ...take(r + 120, r + 320, 3)];
  return picked.sort((a, b) => a.rating - b.rating);
}

/** „2:35“ */
export function clock(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface DuelSide {
  solved: number;
  ms: number;
  answers: boolean[];
}

/** Věta o výsledku z pohledu hráče. */
export function duelVerdict(mine: DuelSide, theirs: DuelSide, name: string): string {
  if (mine.solved !== theirs.solved)
    return mine.solved > theirs.solved ? `Vyhrál jsi ${mine.solved} : ${theirs.solved}!` : `${name} vyhrává ${theirs.solved} : ${mine.solved}.`;
  if (mine.ms === theirs.ms) return `Nerozhodně ${mine.solved} : ${theirs.solved}, i čas je stejný.`;
  return mine.ms < theirs.ms
    ? `Stejně úloh (${mine.solved} : ${theirs.solved}), ale byl jsi rychlejší – vyhráváš!`
    : `Stejně úloh (${mine.solved} : ${theirs.solved}), ${name} byl(a) rychlejší.`;
}
