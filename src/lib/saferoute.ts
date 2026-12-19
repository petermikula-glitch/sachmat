// Přehledové obrazovky, kde hráč nemá nic rozdělaného – tam se smí stránka obnovit
// (nová verze aplikace, data z jiného zařízení), aniž by o něco přišel.
const SAFE_ROUTES = new Set(['', '/trenink', '/knizka', '/nastaveni', '/pokrok', '/profil', '/kurz', '/online', '/partie']);

export function safeRoute(hash: string): boolean {
  return SAFE_ROUTES.has(hash.replace(/^#/, '').split('?')[0].replace(/\/$/, ''));
}
