// „Jak častá je tahle chyba u hráčů tvé úrovně?“ – stav společný všem místům, kde se věta ukazuje
// (src/components/HumanShare.svelte): je síť Maia v zařízení, nabídka stažení, průběh a neúspěch.
//
// Nic se nestahuje samo. Když zařízení Maiu už má (hráč proti ní hrál, nebo stažení dřív přijal), jen se
// načte z mezipaměti. Jinak se ukáže nabídka a stahuje se až po ťuknutí; odmítnutí platí do zavření
// aplikace (sessionStorage), aby nabídka neotravovala u každé chyby.
import { maiaFailKind, type MaiaFailKind } from './maiaFail';
import type { MaiaState } from './maia';

/**
 * 'checking' = zjišťuji, co zařízení má (nic se neukazuje); 'offer' = nabídka stažení;
 * 'declined' = hráč odmítl (nic se neukazuje); 'loading' = stahuje se nebo načítá z mezipaměti;
 * 'ready' = síť počítá; 'failed' = nepodařilo se; 'unsupported' = prohlížeč síť nespustí.
 */
export type SharePhase = 'checking' | 'offer' | 'declined' | 'loading' | 'ready' | 'failed' | 'unsupported';

export const share = $state<{ phase: SharePhase; progress: number; failKind?: MaiaFailKind }>({ phase: 'checking', progress: 0 });

const DECLINED_KEY = 'sachmat.maiaOffer';
// kód Maii (a s ním i síť) se načítá, až když je potřeba – stejně jako u soupeře Maia v partii
const maia = () => import('./maia');

let started = false;
let declined = readDeclined();

function readDeclined(): boolean {
  try {
    return sessionStorage.getItem(DECLINED_KEY) === 'ne';
  } catch {
    return false;
  }
}

function setDeclined(value: boolean) {
  declined = value;
  try {
    if (value) sessionStorage.setItem(DECLINED_KEY, 'ne');
    else sessionStorage.removeItem(DECLINED_KEY);
  } catch {
    /* bez sessionStorage platí odmítnutí jen do obnovení stránky */
  }
}

/** Síť není načtená: mám ji v zařízení (pak ji načtu z mezipaměti), nebo ji musím nabídnout ke stažení? */
async function settle() {
  share.phase = 'checking';
  const m = await maia();
  if (m.maiaState().status !== 'idle') return; // mezitím ji začal načítat někdo jiný – stav přijde přes odběr
  if (await m.maiaLocal()) {
    if (m.maiaState().status === 'idle') m.loadMaia().catch(() => {});
  } else if (m.maiaState().status === 'idle') share.phase = declined ? 'declined' : 'offer';
}

function follow(s: Readonly<MaiaState>) {
  if (s.status === 'ready') share.phase = 'ready';
  else if (s.status === 'loading') {
    share.phase = 'loading';
    share.progress = s.progress;
  } else if (s.status === 'unsupported') {
    // tenhle prohlížeč síť nespustí – po obnovení stránky už stažení nenabízet
    setDeclined(true);
    share.phase = 'unsupported';
  } else if (s.status === 'failed') {
    share.failKind = maiaFailKind(s.error);
    share.phase = declined ? 'declined' : 'failed';
  }
  // 'idle': síť ještě nikdo nenačetl, nebo se worker zasekl a byl ukončen → zjistit, co zařízení má
  else void settle().catch(() => (share.phase = 'failed'));
}

/**
 * Zavolá se, když je co ukázat (rozbor chyby). Poprvé zjistí stav sítě a dál ho sleduje;
 * síť uloženou v zařízení rovnou načte. Sama nic nestahuje.
 */
export function prepareShare() {
  if (started) return;
  started = true;
  void maia()
    .then((m) => {
      m.onMaiaState(follow);
      follow(m.maiaState());
    })
    .catch(() => {
      // kód Maii se nepodařilo načíst (bez připojení a bez mezipaměti) – nabídka nemá smysl, příště se zkusí znovu
      started = false;
      share.phase = 'declined';
    });
}

/** Hráč chce síť stáhnout (nabídka), nebo zkusit načtení znovu (po neúspěchu). */
export function acceptShare() {
  setDeclined(false);
  share.phase = 'loading';
  share.progress = 0;
  void maia()
    .then((m) => m.loadMaia(true))
    .catch(() => {
      // stav 'failed' / 'unsupported' přišel přes odběr; když se nenačetl ani kód Maii, ohlásit neúspěch tady
      if (share.phase === 'loading') share.phase = 'failed';
    });
}

/** Hráč nabídku odmítl – do zavření aplikace se už neukáže. */
export function declineShare() {
  setDeclined(true);
  share.phase = 'declined';
}

const cache = new Map<string, Promise<Record<string, number>>>();
const CACHE_MAX = 300;

/**
 * Pravděpodobnosti tahů v pozici po `moves` (UCI) z `startFen` pro hráče s ratingem `elo` – viz maiaMoveProbs.
 * Výsledek si pamatuje (procházení partie tam a zpět se nepočítá znovu). Když síť není načtená, odmítne se.
 */
export function shareProbs(startFen: string, moves: string[], elo: number): Promise<Record<string, number>> {
  const key = `${elo}|${startFen}|${moves.join(' ')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const probs = maia().then((m) => m.maiaMoveProbs(startFen, moves, elo));
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, probs);
  // neúspěch se nepamatuje – příště se zkusí znovu
  probs.catch(() => {
    if (cache.get(key) === probs) cache.delete(key);
  });
  return probs;
}
