// Měřená partie (0.27): partie naostro s pevnými pravidly, jediná, která se počítá do úrovně.
// Barvu losuje aplikace, hraje se na čas a soupeře aplikace navrhuje podle síly hráče (o úroveň níž nebo
// výš si hráč vybrat může). Jinak by si hráč do ratingu vybíral podmínky: vždy bílé, soupeře, kterého umí
// porážet, a neomezený čas. Tréninková partie naostro (cokoli jiného) se do úrovně nepočítá.
import { LEVELS } from './engine';
import { CLOCKS } from './game';
import { opponentStrength, styleMaxLevel, type RatedStyle } from './ratedLog';

/** o kolik úrovní se smí hráč odchýlit od navrženého soupeře */
export const MEASURED_SPREAD = 1;
/** výchozí hodiny měřené partie */
export const MEASURED_CLOCK = '15+10';

/** do kolika měřených partií se soupeř navrhuje opatrně (rating z partií ještě nic neříká) */
export const SETTLED_GAMES = 3;
/**
 * O kolik níž se míří, dokud hráč nemá `SETTLED_GAMES` měřených partií. Odhad z úloh a testu je na lidské stupnici,
 * soupeři jsou změření jen mezi sebou, a komu jdou úlohy líp než partie, tomu vyjde vysoko. Začít o něco níž nic
 * nestojí: první partie hýbou ratingem rychle (K = 60), po výhrách se soupeř sám zvedne. Začít vysoko znamená
 * sérii proher hned na úvod.
 */
export const NEW_PLAYER_MARGIN = 150;

/**
 * Síla hráče na stupnici soupeřů v aplikaci: rating z partií naostro, jakmile za ním jsou aspoň tři partie.
 * Do té doby opatrný odhad: z úloh a testu (bez dat z úrovně, kterou si hráč vybral) snížený o `NEW_PLAYER_MARGIN`,
 * a po první měřené partii nejvýš tolik, kolik ukazuje rating z partií – prohra se tak projeví hned.
 */
export function playerBotRating(p: { gameRating: number; ratedGames: number; estimate: number | null; level: number }): number {
  if (p.ratedGames >= SETTLED_GAMES) return p.gameRating;
  const careful = (p.estimate ?? LEVELS[p.level]?.rating ?? LEVELS[0].rating) - NEW_PLAYER_MARGIN;
  return p.ratedGames > 0 ? Math.min(careful, p.gameRating) : careful;
}

/**
 * Styl, jehož nejslabší soupeř je hráči blíž, když je i nejslabší soupeř zvoleného stylu znatelně nad jeho silou
 * (začátečník a styl „Jako člověk“ začínající na 950). Jinak null.
 */
export function weakerStyle(rating: number, style: RatedStyle): RatedStyle | null {
  const floor = (st: RatedStyle) => opponentStrength(0, st);
  if (floor(style) - rating < 100) return null;
  const best = (['maia', 'engine', 'human'] as RatedStyle[]).reduce((a, b) => (floor(b) < floor(a) ? b : a));
  return floor(best) < floor(style) ? best : null;
}

/** Navržený soupeř: úroveň daného stylu, jejíž síla je hráči nejblíž. */
export function proposeLevel(rating: number, style: RatedStyle): number {
  let best = 0;
  for (let i = 1; i <= styleMaxLevel(style); i++) if (Math.abs(opponentStrength(i, style) - rating) < Math.abs(opponentStrength(best, style) - rating)) best = i;
  return best;
}

/** rozmezí úrovní, které měřená partie dovolí (indexy do LEVELS) */
export function measuredRange(proposal: number, style?: RatedStyle): [number, number] {
  return [Math.max(0, proposal - MEASURED_SPREAD), Math.min(styleMaxLevel(style), proposal + MEASURED_SPREAD)];
}

export function clampLevel(level: number, proposal: number, style?: RatedStyle): number {
  const [lo, hi] = measuredRange(proposal, style);
  return Math.max(lo, Math.min(hi, level));
}

/** hodiny, které měřená partie dovolí (bez „Bez hodin“) */
export const MEASURED_CLOCKS = CLOCKS.filter((c) => c.min > 0);
export function measuredClock(id: string): string {
  return MEASURED_CLOCKS.some((c) => c.id === id) ? id : MEASURED_CLOCK;
}
