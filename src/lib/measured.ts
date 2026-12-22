// Měřená partie (0.27): partie naostro s pevnými pravidly, jediná, která se počítá do úrovně.
// Barvu losuje aplikace, hraje se na čas a soupeře aplikace navrhuje podle síly hráče (o úroveň níž nebo
// výš si hráč vybrat může). Jinak by si hráč do ratingu vybíral podmínky: vždy bílé, soupeře, kterého umí
// porážet, a neomezený čas. Tréninková partie naostro (cokoli jiného) se do úrovně nepočítá.
import { LEVELS } from './engine';
import { CLOCKS } from './game';
import { opponentStrength, type RatedStyle } from './ratedLog';

/** o kolik úrovní se smí hráč odchýlit od navrženého soupeře */
export const MEASURED_SPREAD = 1;
/** výchozí hodiny měřené partie */
export const MEASURED_CLOCK = '15+10';

/**
 * Síla hráče na stupnici soupeřů v aplikaci: rating z partií naostro, jakmile za ním jsou aspoň tři partie;
 * jinak odhad z úloh a testu; bez dat úroveň, kterou si hráč naposledy vybral.
 */
export function playerBotRating(p: { gameRating: number; ratedGames: number; estimate: number | null; level: number }): number {
  if (p.ratedGames >= 3) return p.gameRating;
  if (p.estimate !== null) return p.estimate;
  return LEVELS[p.level]?.rating ?? LEVELS[0].rating;
}

/** Navržený soupeř: úroveň daného stylu, jejíž síla je hráči nejblíž. */
export function proposeLevel(rating: number, style: RatedStyle): number {
  let best = 0;
  for (let i = 1; i < LEVELS.length; i++) if (Math.abs(opponentStrength(i, style) - rating) < Math.abs(opponentStrength(best, style) - rating)) best = i;
  return best;
}

/** rozmezí úrovní, které měřená partie dovolí (indexy do LEVELS) */
export function measuredRange(proposal: number): [number, number] {
  return [Math.max(0, proposal - MEASURED_SPREAD), Math.min(LEVELS.length - 1, proposal + MEASURED_SPREAD)];
}

export function clampLevel(level: number, proposal: number): number {
  const [lo, hi] = measuredRange(proposal);
  return Math.max(lo, Math.min(hi, level));
}

/** hodiny, které měřená partie dovolí (bez „Bez hodin“) */
export const MEASURED_CLOCKS = CLOCKS.filter((c) => c.min > 0);
export function measuredClock(id: string): string {
  return MEASURED_CLOCKS.some((c) => c.id === id) ? id : MEASURED_CLOCK;
}
