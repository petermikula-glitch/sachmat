// Světlý / tmavý vzhled: podle systému, nebo podle volby v Nastavení.
import { settings } from './store.svelte';

const mq = window.matchMedia('(prefers-color-scheme: light)');

export function applyTheme() {
  const eff = settings.appTheme === 'auto' ? (mq.matches ? 'light' : 'dark') : settings.appTheme;
  document.documentElement.dataset.theme = eff;
  // barva stavového řádku a lišty prohlížeče
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    m.content = eff === 'light' ? '#f5f1ea' : '#1c1a17';
    m.removeAttribute('media');
  }
}

export function initTheme() {
  applyTheme();
  mq.addEventListener('change', applyTheme);
}
