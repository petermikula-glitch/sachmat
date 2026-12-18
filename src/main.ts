import { mount } from 'svelte';
import '@fontsource-variable/fraunces/wght.css';
import './app.css';
import { initPwa } from './lib/pwa.svelte';
import { initPush } from './lib/online';
import { initialSync, startAutoSync } from './lib/sync';

initPwa();
initPush();
// ať prohlížeč (hlavně Safari) data aplikace nemaže
navigator.storage?.persist?.().catch(() => {});

// Data z jiného zařízení se musí stáhnout dřív, než se načte stav aplikace (store se čte při importu).
const reload = () => location.reload();
await initialSync(reload);
const { default: App } = await import('./App.svelte');
mount(App, { target: document.getElementById('app')! });
startAutoSync(reload);
