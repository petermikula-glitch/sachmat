// Koncovky z vlastních partií – uložený stav a prohledávání archivu (logika je v ownEndgames.ts).
// Databáze koncovek je bezplatná veřejná služba: ptáme se jen na partie, které ještě prohledané nejsou,
// po jednom dotazu s pauzou a s omezeným počtem dotazů na jeden běh.
import { kv } from './kv';
import { persist } from './store.svelte';
import { archive } from './archive.svelte';
import { tbLookup } from './tablebase';
import { cleanState, isScanned, scanGames, sortOwn, type OwnEndgame, type OwnEndgameState, type ScanResult } from './ownEndgames';

const KEY = 'sachmat.ownEndgames';

/** tiché prohledání při otevření seznamu koncovek */
const AUTO = { maxRequests: 40, delayMs: 500 };
/** prohledání tlačítkem „Prohledat mé partie“ */
const MANUAL = { maxRequests: 200, delayMs: 300 };
/** tiché prohledání nejvýš jednou za tuto dobu */
const AUTO_EVERY = 5 * 60_000;
/** po odpovědi „moc dotazů“ se databáze nechá minutu být */
const LIMIT_PAUSE = 60_000;
const WAIT_KEY = 'sachmat.tbWait';

function loadState(): OwnEndgameState {
  try {
    return cleanState(JSON.parse(kv.getItem(KEY) ?? '{}'));
  } catch {
    return cleanState(null);
  }
}

export const own = $state<OwnEndgameState>(loadState());

function save() {
  // záznamy o partiích, které už v archivu nejsou, nemá cenu držet donekonečna
  const ids = Object.keys(own.scanned);
  if (ids.length > 400) {
    const live = new Set(archive.map((g) => g.id));
    for (const id of ids) if (!live.has(id)) delete own.scanned[id];
  }
  persist(KEY, own);
}

/** Zapíše pokus o cvičení z vlastní partie. */
export function recordOwnEndgame(id: string, solved: boolean) {
  const e = own.items.find((x) => x.id === id);
  if (!e) return;
  e.tries++;
  if (solved) e.solved++;
  save();
}

export interface ScanNote {
  end: ScanResult['end'];
  /** kolik nových cvičení běh našel */
  found: number;
  /** kolik partií zbývá prohledat */
  left: number;
}

export const scan = $state<{
  running: boolean;
  /** hráč o prohledání požádal → ukazuje se průběh a výsledek */
  manual: boolean;
  done: number;
  total: number;
  note: ScanNote | null;
}>({ running: false, manual: false, done: 0, total: 0, note: null });

let lastAuto = 0;
let again = false;

function waitUntil(): number {
  try {
    return Number(sessionStorage.getItem(WAIT_KEY)) || 0;
  } catch {
    return 0;
  }
}
function setWait(until: number) {
  try {
    sessionStorage.setItem(WAIT_KEY, String(until));
  } catch {
    /* bez úložiště relace se pauza drží jen do obnovení stránky */
  }
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Kolik partií z archivu ještě není prohledaných. */
export function unscanned(): number {
  return archive.filter((g) => !isScanned(own.scanned, g.id)).length;
}

/**
 * Prohledá dosud neprohledané partie z archivu. `manual` = na žádost hráče (víc dotazů, ukazuje průběh);
 * jinak potichu, jen s připojením a ne častěji než jednou za pár minut. `carry` = nálezy z běhu, na který se navazuje.
 */
export async function scanArchive(manual: boolean, carry = 0): Promise<void> {
  if (scan.running) {
    // tiché prohledání už běží: po něm se naváže plným během a průběh je vidět hned
    if (manual) {
      scan.manual = true;
      again = true;
    }
    return;
  }
  const games = archive
    .filter((g) => !isScanned(own.scanned, g.id))
    .map((g) => ({ id: g.id, date: g.date, opponent: g.opponent, startFen: g.startFen, moves: [...g.moves], myColor: g.myColor }));
  const blocked = Date.now() < waitUntil();
  if (!manual) {
    if (!games.length || offline() || blocked || Date.now() - lastAuto < AUTO_EVERY) return;
    lastAuto = Date.now();
    scan.manual = false;
  } else {
    scan.manual = true;
    if (!games.length || offline() || blocked) {
      scan.note = { end: !games.length ? 'done' : offline() ? 'offline' : 'limit', found: carry, left: games.length };
      return;
    }
  }
  scan.running = true;
  scan.note = null;
  scan.done = 0;
  scan.total = games.length;
  let stored = 0;
  const known = own.items.map((e) => e.fen.split(' ').slice(0, 4).join(' '));
  const apply = (scanned: Record<string, number>, found: OwnEndgame[]) => {
    Object.assign(own.scanned, scanned);
    if (found.length > stored) {
      own.items = sortOwn([...own.items, ...found.slice(stored)]);
      stored = found.length;
    }
    save();
  };
  try {
    const r = await scanGames(games, $state.snapshot(own.scanned), {
      probe: tbLookup,
      ...(manual ? MANUAL : AUTO),
      known,
      onStep: (s) => {
        scan.done = s.gamesDone;
        apply(s.scanned, s.found);
      },
    });
    apply(r.scanned, r.found);
    if (r.end === 'limit') setWait(Date.now() + LIMIT_PAUSE);
    scan.note = { end: r.end, found: r.found.length + carry, left: r.gamesLeft };
  } catch (e) {
    console.error(e);
    scan.note = { end: 'error', found: carry, left: unscanned() };
  } finally {
    scan.running = false;
  }
  if (again) {
    again = false;
    if (scan.note?.end === 'cap') await scanArchive(true, scan.note.found);
  }
}
