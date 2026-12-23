// Které nové partie rozebrat automaticky (0.65). Čistá logika – stahování a rozbor dělá autoImport.svelte.ts.

/** nejvíc partií rozebraných automaticky za jeden den (rozbor zatěžuje telefon i baterii) */
export const AUTO_MAX_PER_DAY = 2;
/** kratší partie nemá smysl rozebírat (zrušené, vzdané po pár tazích) */
export const AUTO_MIN_PLIES = 16;

export interface AutoCandidate {
  key: string;
  /** čas partie (ms) */
  ts: number;
  moves: string[];
  /** tempo podle platformy: bullet, blitz, rapid, classical, daily… */
  speed: string;
}

/**
 * Vybere partie k automatickému rozboru: jen nové (od `since`, ještě nerozebrané), dost dlouhé, ne bullet
 * (z partií na minutu se pozornost učit nedá – tam rozhoduje čas), nejnovější napřed, nejvýš `left` kusů.
 */
export function pickAuto<T extends AutoCandidate>(games: T[], done: Set<string>, since: number, left: number): T[] {
  if (left <= 0) return [];
  return games
    .filter((g) => !done.has(g.key) && g.ts >= since && g.moves.length >= AUTO_MIN_PLIES && g.speed !== 'bullet' && g.speed !== 'ultraBullet')
    .sort((a, b) => b.ts - a.ts)
    .slice(0, left);
}

/** Kolik partií ještě dnes smí automatický rozbor udělat. */
export function autoLeft(state: { day?: string; count?: number } | undefined, today: string): number {
  return AUTO_MAX_PER_DAY - (state?.day === today ? (state.count ?? 0) : 0);
}
