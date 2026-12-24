import { mount } from 'svelte';
import '@fontsource-variable/fraunces/wght.css';
import './app.css';
import { initPwa } from './lib/pwa.svelte';
import { initPush, warmUp } from './lib/online';
import { initialSync, startAutoSync, mergeValue, ensureAccountSync } from './lib/sync';
import { kvInit, kvFlush, autoSnapshot } from './lib/kv';
import { watchErrors } from './lib/report';

watchErrors();
initPwa();
initPush();
// server a databáze se po pauze probouzejí dlouho – šťouchneme do nich hned, na pozadí
warmUp();
// ať prohlížeč (hlavně Safari) data aplikace nemaže
navigator.storage?.persist?.().catch(() => {});

// Data z jiného zařízení se musí stáhnout dřív, než se načte stav aplikace (store se čte při importu).
// Velké seznamy (archiv, historie, chyby) bydlí v IndexedDB – musí být v paměti dřív, než je kdokoli čte.
await kvInit(mergeValue);
// před obnovením stránky musí doběhnout zápisy na pozadí
const reload = () => void kvFlush().then(() => location.reload());
// přihlášené zařízení se synchronizuje vždy (data účtu mají být aktuální na každém zařízení)
ensureAccountSync();
await initialSync(reload);
// rating z partií jen z partií naostro – jednorázový přepočet starších dat (až po stažení dat z účtu)
(await import('./lib/gameRatingFix.svelte')).migrateGameRating();
// záznam měřených výkonů: založí se ze starších dat, nebo podle něj srovná ratingy (sloučené řádky z jiného zařízení)
(await import('./lib/ratedLog.svelte')).initRatedLog();
const { default: App } = await import('./App.svelte');
mount(App, { target: document.getElementById('app')! });
// spouštěcí obrazovka (index.html) se plynule rozplyne; kliknutí propouští hned
const splash = document.getElementById('splash');
if (splash) {
  splash.classList.add('hide');
  setTimeout(() => splash.remove(), 400);
}
startAutoSync(reload);
// automatická záloha všech dat v zařízení (jednou týdně, poslední tři) – až po startu, ať nezdržuje
setTimeout(() => void autoSnapshot(), 8000);
