// „Toto zařízení bylo odhlášeno“: zařízení přihlášené k účtu dostalo od serveru odpověď 401 – jeho token už
// neplatí (odhlášení z jiného zařízení, změna nebo obnova hesla, správce). Pozná se to z požadavků, které aplikace
// posílá tak jako tak (úvodní synchronizace, upozornění, Online) – žádný požadavek navíc.
// Bez závislostí (sdílí ho sync.ts, online.ts i účet), stav drží jen v paměti: po spuštění se zjistí znovu.

interface Me {
  token: string;
  login?: string;
}

let signedOut = false;
const listeners = new Set<(on: boolean) => void>();

/**
 * Je odpověď skutečné odhlášení? Jen 401 ze serveru (ne výpadek sítě = status 0, ne jiné chyby), jen na zařízení
 * přihlášeném k účtu (anonymní hráč se odhlásit nedá) a jen pro token, který zařízení pořád používá
 * (požadavek poslaný ještě pod předchozí identitou se nepočítá).
 */
export function isSignedOutResponse(status: number, sentToken: string | null | undefined, me: Me | null): boolean {
  return status === 401 && !!me?.login && !!sentToken && sentToken === me.token;
}

export function isSignedOut(): boolean {
  return signedOut;
}

function set(on: boolean) {
  if (signedOut === on) return;
  signedOut = on;
  for (const cb of listeners) cb(on);
}

/** Zapamatuje si odhlášení, když odpověď na požadavek s `sentToken` znamená odhlášení. Vrací, jestli ano. */
export function noteResponse(status: number, sentToken: string | null | undefined, me: Me | null): boolean {
  if (!isSignedOutResponse(status, sentToken, me)) return false;
  set(true);
  return true;
}

/** Po novém přihlášení (nebo smazání dat) už zařízení odhlášené není. */
export function clearSignedOut() {
  set(false);
}

/** Odběr změn (vrací funkci pro odhlášení odběru). */
export function onSignedOut(cb: (on: boolean) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
