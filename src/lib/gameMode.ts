// Režim nové partie s počítačem: výchozí je ten z Nastavení („Jak hrát novou partii“); jednu partii
// jde v okně nové partie zahrát jinak, aniž by se výchozí režim přepsal. Odkaz, který režim jmenuje
// (krok plánu „Partie s trenérem“, „Hrát naostro“), ho v okně předvolí: #/hra?rezim=trener | naostro.
import type { GameMode } from './game';

const PARAM: Record<string, GameMode> = { trener: 'coach', naostro: 'real' };

/** Režim z adresy (`/hra?rezim=naostro`); null = adresa žádný režim nejmenuje. */
export function modeFromRoute(path: string): GameMode | null {
  const q = path.split('?')[1];
  if (!q) return null;
  return PARAM[new URLSearchParams(q).get('rezim') ?? ''] ?? null;
}

/** Odkaz na novou partii v daném režimu. */
export function gameHref(mode: GameMode): string {
  return `#/hra?rezim=${mode === 'real' ? 'naostro' : 'trener'}`;
}

/** S čím se otevře okno nové partie: režim z adresy, jinak výchozí z Nastavení. */
export function dialogMode(path: string, fallback: GameMode | undefined): GameMode {
  return modeFromRoute(path) ?? fallback ?? 'coach';
}
