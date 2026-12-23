// Automatický rozbor nových partií z Lichess / Chess.com (0.65). Když má hráč zapamatovaný účet, aplikace si po
// otevření úvodní obrazovky sama stáhne jeho nové partie, rozebere nejvýš dvě denně a chyby uloží do Mých chyb –
// odtud se vracejí jako úlohy v denním plánu. Hráčova hlavní slabina (přehlédnutí) se tak trénuje na jeho
// vlastních partiích proti lidem, bez ručního importu.
import { today, settings } from './store.svelte';
import { history, setPlayedDates } from './training.svelte';
import { importState, saveImportState } from './importCheck.svelte';
import { loadLichess, loadChessCom, reviewImported } from './importGames';
import { autoLeft, pickAuto } from './autoImport';
import { localDay } from './played';

export const autoImport = $state<{
  /** právě běží rozbor */
  running: boolean;
  /** kolikátá partie z kolika */
  at: number;
  total: number;
  /** průběh rozboru aktuální partie (0–1) */
  progress: number;
  /** výsledek posledního běhu v této relaci: kolik partií a kolik chyb přibylo do Mých chyb */
  games: number;
  saved: number;
}>({ running: false, at: 0, total: 0, progress: 0, games: 0, saved: 0 });

let signal: { cancelled: boolean } | null = null;

/** Přeruší běžící rozbor (odchod z úvodní obrazovky – motor je potřeba jinde). Rozebrané partie zůstávají. */
export function stopAutoImport() {
  if (signal) signal.cancelled = true;
}

/** Spustí automatický rozbor, pokud je co a hráč ho nevypnul. Chyby sítě i přerušení tiše končí. */
export async function runAutoImport(): Promise<void> {
  if (autoImport.running || settings.autoImport === false) return;
  if (!importState.user || !importState.platform || !navigator.onLine) return;
  const day = today();
  let left = autoLeft(importState.auto, day);
  if (left <= 0) return;
  const mine = { cancelled: false };
  signal = mine;
  autoImport.running = true;
  try {
    const name = importState.user.trim();
    const games = importState.platform === 'lichess' ? await loadLichess(name) : await loadChessCom(name);
    setPlayedDates(new Map(games.filter((g) => g.ts > 0).map((g) => [g.key, { date: localDay(g.ts), at: g.end ?? g.ts }])));
    const list = pickAuto(games, new Set(history.map((h) => h.key).filter((k): k is string => !!k)), importState.since ?? 0, left);
    autoImport.total = list.length;
    for (const [i, g] of list.entries()) {
      if (mine.cancelled) break;
      autoImport.at = i + 1;
      autoImport.progress = 0;
      const res = await reviewImported(g, (d, t) => (autoImport.progress = t ? d / t : 0), mine);
      autoImport.games++;
      autoImport.saved += res.saved;
      left--;
      const prev = importState.auto?.day === day ? (importState.auto.count ?? 0) : 0;
      saveImportState({ auto: { day, count: prev + 1 }, fresh: Math.max(0, (importState.fresh ?? 0) - 1) });
    }
  } catch {
    /* síť, přerušení nebo chyba motoru – zkusí se při příštím otevření */
  } finally {
    autoImport.running = false;
    if (signal === mine) signal = null;
  }
}
