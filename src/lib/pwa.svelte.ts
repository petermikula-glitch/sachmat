// Registrace service workeru a automatické aktualizace.
//
// Nová verze se stáhne sama na pozadí, ale stránka se kvůli ní neobnoví uprostřed práce
// (rozehraná bouřka úloh, série, otevřený dialog…). Stažená verze čeká a použije se ve vhodnou chvíli:
//   • hned po spuštění aplikace (čekala už z minula),
//   • když hráč přejde na domovskou obrazovku,
//   • když aplikaci schová (přepne jinam, zamkne displej),
//   • nebo když o aktualizaci sám požádá v Nastavení.
// Dokud nová verze čeká, obsluhuje stránku starý service worker se starými soubory – nic se nerozbije.
import { registerSW } from 'virtual:pwa-register';
import { safeRoute } from './saferoute';

export const updateState = $state({
  checking: false,
  message: '',
  justUpdated: '',
  /** nová verze je stažená a čeká na vhodnou chvíli */
  ready: false,
});

let registration: ServiceWorkerRegistration | undefined;
/** aktivuje čekající verzi; stránka se pak obnoví */
let activate: ((reloadPage?: boolean) => Promise<void>) | undefined;
/** hráč o aktualizaci požádal sám → použít ji hned, jak bude stažená */
let wanted = false;
let applying = false;
const startedAt = Date.now();
/** jak dlouho po spuštění se čekající verze použije bez čekání na vhodnou chvíli */
const STARTUP_MS = 5000;

function isHome(): boolean {
  const path = location.hash.slice(1).split('?')[0];
  return path === '' || path === '/';
}

/** Je teď vhodná chvíle na obnovení stránky? (Hráč nic rozdělaného neztratí.) */
function safeMoment(): boolean {
  // schovaná aplikace se obnoví jen na přehledové obrazovce – jinak by hráč po návratu přišel o rozdělanou úlohu
  return wanted || isHome() || (document.visibilityState === 'hidden' && safeRoute(location.hash)) || Date.now() - startedAt < STARTUP_MS;
}

/**
 * Použije staženou novou verzi (stránka se obnoví). Vrací true, když nějaká čekala.
 * Volá se sama ve vhodných chvílích; router ji může zavolat i sám tam, kde ví, že hráč nic nerozdělal.
 */
export function applyUpdateIfReady(): boolean {
  if (!updateState.ready || !activate || applying) return false;
  applying = true;
  // kdyby se aktivace nepovedla (worker mezitím zmizel), zkusí se to při další příležitosti
  setTimeout(() => (applying = false), 10_000);
  void activate(true).catch(() => (applying = false));
  return true;
}

export function initPwa() {
  // stará mezipaměť knihy zahájení (bez výsledků partií) – nahrazena „kniha-zahajeni-v2“
  if (typeof caches !== 'undefined') void caches.delete('kniha-zahajeni').catch(() => {});
  // Ukázat „aktualizováno“, pokud se od posledního spuštění změnilo sestavení.
  const lastBuild = localStorage.getItem('sachmat.build');
  if (lastBuild && lastBuild !== __BUILD_TIME__) {
    updateState.justUpdated = `Aplikace byla aktualizována (verze ${__APP_VERSION__}).`;
  }
  localStorage.setItem('sachmat.build', __BUILD_TIME__);

  if (!('serviceWorker' in navigator)) return;
  activate = registerSW({
    immediate: true,
    onRegisteredSW(_url, r) {
      registration = r;
      if (!r) return;
      // kontrola nové verze: každou hodinu a při každém návratu do aplikace
      setInterval(() => r.update().catch(() => {}), 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') r.update().catch(() => {});
      });
    },
    onNeedRefresh() {
      // nová verze je stažená a čeká
      updateState.ready = true;
      if (safeMoment()) applyUpdateIfReady();
    },
    onOfflineReady() {
      updateState.message = 'Aplikace je připravená i pro offline použití.';
    },
  });
  // vhodné chvíle: přechod na domovskou obrazovku, schování aplikace
  window.addEventListener('hashchange', () => {
    if (isHome() || safeRoute(location.hash)) applyUpdateIfReady();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && safeRoute(location.hash)) applyUpdateIfReady();
  });
}

export async function checkForUpdate() {
  if (!registration) {
    updateState.message = 'Automatické aktualizace fungují v nainstalované aplikaci.';
    return;
  }
  updateState.checking = true;
  try {
    await registration.update();
    if (registration.installing || registration.waiting || updateState.ready) {
      // hráč o to požádal → novou verzi použijeme hned, jak bude stažená
      wanted = true;
      updateState.message = 'Nová verze se stahuje, aplikace se za chvíli obnoví.';
      applyUpdateIfReady();
    } else updateState.message = 'Máš nejnovější verzi.';
  } catch {
    updateState.message = 'Nepodařilo se spojit se serverem. Zkus to později.';
  }
  updateState.checking = false;
}
