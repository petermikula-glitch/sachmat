// Rozbor partie hrané jinde (import z Lichess / Chess.com i vlastní zápis) – jeden společný postup:
// trenér projde tahy, chyby uloží do Mých chyb, partii zapíše do historie, zahájení do přehledu
// repertoáru a (když se to chce) celou partii do archivu Moje partie.
import { reviewGameFull } from './review';
import type { MoveReview } from './coach';
import { addMistakes, addGameRecord } from './training.svelte';
import { logOpening } from './openingLog.svelte';
import { archiveGame } from './archive.svelte';
import { today } from './store.svelte';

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
  /** den, kdy se partie hrála, YYYY-MM-DD (výchozí dnes) – podle něj se počítá do týdenních čísel */
  date?: string;
  /** čas dohrání (ms), když je známý (Lichess, Chess.com) */
  playedAt?: number;
  /** čas nad vlastními tahy (ms podle půltahu, soupeřovy tahy null) – z hodin partie, když je server posílá */
  times?: (number | null)[];
  /** stav hodin před vlastními tahy a základní čas (pro časovou tíseň) */
  clock?: { before: (number | null)[]; initialMs: number };
  /** uložit i do archivu Moje partie */
  archive?: {
    id: string;
    opponent: string;
    opening?: string;
    /** výchozí 'vlastni' (zadaná ručně); 'import' = stažená z Lichess / Chess.com */
    source?: 'vlastni' | 'import';
    site?: string;
    url?: string;
    oppRating?: number;
  };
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
  const date = g.date ?? today();
  const saved = addMistakes(reviews, 'import', g.from, date);
  // do historie se zapíše den, kdy se partie hrála (ne den rozboru); čas dohrání jen když je známý
  addGameRecord(reviews, { source: 'import', outcome: g.outcome, label: g.label, key: g.key, date, dated: true, at: g.playedAt }, g.times, g.clock);
  logOpening(g.startFen, g.moves, g.myColor, g.date);
  if (g.archive) {
    archiveGame({
      id: g.archive.id,
      source: g.archive.source ?? 'vlastni',
      site: g.archive.site,
      url: g.archive.url,
      oppRating: g.archive.oppRating,
      playedAt: g.playedAt,
      times: g.times,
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
