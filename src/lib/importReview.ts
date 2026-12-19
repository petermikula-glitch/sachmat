// Rozbor partie hrané jinde (import z Lichess / Chess.com i vlastní zápis) – jeden společný postup:
// trenér projde tahy, chyby uloží do Mých chyb, partii zapíše do historie, zahájení do přehledu
// repertoáru a (když se to chce) celou partii do archivu Moje partie.
import { reviewGameFull } from './review';
import type { MoveReview } from './coach';
import { addMistakes, addGameRecord } from './training.svelte';
import { logOpening } from './openingLog.svelte';
import { archiveGame } from './archive.svelte';

export interface OutsideGame {
  /** jednoznačný klíč partie – do historie se započítá jen jednou */
  key: string;
  startFen: string;
  moves: string[];
  myColor: 'w' | 'b';
  outcome: 'win' | 'loss' | 'draw';
  /** popisek v historii („proti Petrovi“) */
  label: string;
  /** odkud chyba je – popisek v Mých chybách („Lichess proti Petrovi“) */
  from: string;
  /** den partie YYYY-MM-DD (výchozí dnes) */
  date?: string;
  /** uložit i do archivu Moje partie */
  archive?: { id: string; opponent: string; opening?: string };
}

export interface OutsideReview {
  reviews: (MoveReview | null)[];
  evals: (number | null)[];
  /** kolik pozic přibylo do Mých chyb */
  saved: number;
}

const RESULT_TEXT = { win: 'Vyhrál jsi.', loss: 'Prohrál jsi.', draw: 'Remíza.' } as const;

/** Vyhodí chybu se zprávou „zrušeno“, když se rozbor přeruší (engine.cancelAll nebo signal). */
export async function reviewOutsideGame(
  g: OutsideGame,
  onProgress: (done: number, total: number) => void,
  signal?: { cancelled: boolean },
): Promise<OutsideReview> {
  const { reviews, evals } = await reviewGameFull(g.startFen, g.moves, g.myColor, onProgress, signal);
  const saved = addMistakes(reviews, 'import', g.from);
  addGameRecord(reviews, { source: 'import', outcome: g.outcome, label: g.label, key: g.key });
  logOpening(g.startFen, g.moves, g.myColor, g.date);
  if (g.archive) {
    archiveGame({
      id: g.archive.id,
      source: 'vlastni',
      date: g.date,
      startFen: g.startFen,
      moves: [...g.moves],
      myColor: g.myColor,
      result: RESULT_TEXT[g.outcome],
      outcome: g.outcome,
      opponent: g.archive.opponent,
      opening: g.archive.opening,
      reviews,
      evals,
    });
  }
  return { reviews, evals, saved };
}
