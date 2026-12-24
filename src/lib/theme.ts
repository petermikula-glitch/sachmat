// Světlý / tmavý vzhled: podle systému, nebo podle volby v Nastavení.
import { settings } from './store.svelte';
import { setFigurines } from './chessutil';

const mq = window.matchMedia('(prefers-color-scheme: light)');

export function applyTheme() {
  const eff = settings.appTheme === 'auto' ? (mq.matches ? 'light' : 'dark') : settings.appTheme;
  document.documentElement.dataset.theme = eff;
  // barva stavového řádku a lišty prohlížeče
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    m.content = eff === 'light' ? '#f5f1ea' : '#17150f';
    m.removeAttribute('media');
  }
}

/** velikost písma: všechny rozměry v rem se zvětší/zmenší spolu s textem */
export const FONT_SCALES: [number, string][] = [
  [0.9, 'Menší'],
  [1, 'Normální'],
  [1.12, 'Větší'],
  [1.25, 'Největší'],
];

export function applyFont() {
  const f = settings.fontScale || 1;
  document.documentElement.style.fontSize = f === 1 ? '' : `${Math.round(f * 100)}%`;
}

/** zápis tahů: písmena, nebo figurky (lib/chessutil čte volbu odsud – sám na nastavení nesahá) */
export function applyNotation() {
  setFigurines(!!settings.figurines);
}

export function initTheme() {
  applyTheme();
  applyFont();
  applyNotation();
  mq.addEventListener('change', applyTheme);
}
