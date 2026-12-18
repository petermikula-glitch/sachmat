// Registrace service workeru a automatické aktualizace.
import { registerSW } from 'virtual:pwa-register';

export const updateState = $state({ checking: false, message: '', justUpdated: '' });

let registration: ServiceWorkerRegistration | undefined;

export function initPwa() {
  // Ukázat „aktualizováno“, pokud se od posledního spuštění změnilo sestavení.
  const lastBuild = localStorage.getItem('sachmat.build');
  if (lastBuild && lastBuild !== __BUILD_TIME__) {
    updateState.justUpdated = `Aplikace byla aktualizována (verze ${__APP_VERSION__}).`;
  }
  localStorage.setItem('sachmat.build', __BUILD_TIME__);

  if (!('serviceWorker' in navigator)) return;
  registerSW({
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
    onOfflineReady() {
      updateState.message = 'Aplikace je připravená i pro offline použití.';
    },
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
    updateState.message = registration.installing || registration.waiting
      ? 'Nová verze se stahuje, aplikace se za chvíli obnoví.'
      : 'Máš nejnovější verzi.';
  } catch {
    updateState.message = 'Nepodařilo se spojit se serverem. Zkus to později.';
  }
  updateState.checking = false;
}
