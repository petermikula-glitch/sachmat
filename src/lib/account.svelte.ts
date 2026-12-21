// Účet: přihlášení jménem a heslem z jakéhokoli zařízení. Nepovinné – bez účtu aplikace funguje jako dřív.
// Účet je jen jméno a heslo připojené k online identitě hráče (sachmat.online); data se přenášejí
// stejnou synchronizací jako u propojení zařízení kódem (sync.ts).
import { kv, kvFlush, wipeAll } from './kv';
import { ApiError, identity, register, disablePush } from './online';
import { adoptAccount, enableSync, pushOnly, syncNow, unsyncedKeys } from './sync';

import { hasProgress } from './accountRules';
export { formatRecoveryCode, normalizeLogin, loginProblem, passwordProblem, normalizePassword, recoveryFileText } from './accountRules';

/** Výsledek přihlášení (nebo obnovy hesla) – identita pro toto zařízení, ještě neuložená. */
export interface Session {
  id: string;
  name: string;
  login: string;
  token: string;
  /** jen po obnově hesla: nový záchranný kód */
  recoveryCode?: string;
}

/**
 * Stav účtu na tomto zařízení (pro kartu v Nastavení). `expired` = zařízení bylo odhlášené odjinud
 * („Odhlásit všechna ostatní zařízení“) – data tu zůstala, po novém přihlášení se sloučí s účtem.
 */
export const account = $state<{ login: string | null; expired: boolean }>({ login: identity()?.login ?? null, expired: false });

/** Volání /api/account…; `token: null` = bez přihlášení (přihlášení na novém zařízení). */
async function request<T>(path: string, body?: unknown, token: string | null | undefined = identity()?.token): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  return data as T;
}

function saveLogin(login: string | null) {
  const me = identity();
  if (!me) return;
  const next = { ...me };
  if (login) next.login = login;
  else delete next.login;
  kv.setItem('sachmat.online', JSON.stringify(next));
  account.login = login;
}

/** Zjistí ze serveru, jestli je toto zařízení přihlášené (např. po propojení kódem s hráčem, který má účet). */
export async function refreshAccount(): Promise<void> {
  if (!identity()) {
    account.login = null;
    return;
  }
  try {
    const r = await request<{ login: string | null }>('account');
    if (r.login !== (identity()?.login ?? null)) saveLogin(r.login);
    account.expired = false;
  } catch (e) {
    // token zařízení už neplatí (odhlášeno z jiného zařízení) → nabídnout nové přihlášení
    if (e instanceof ApiError && e.status === 401 && identity()?.login) {
      account.login = null;
      account.expired = true;
    }
    /* bez připojení zůstává, co víme */
  }
}

/**
 * Založí účet pro hráče tohoto zařízení (když ještě žádný hráč není, vznikne pod jménem účtu).
 * Data zůstávají – účet se jen připojí k hráči a zapne se synchronizace (data se nahrají do účtu).
 * Vrací záchranný kód (ukáže se jednou) a jestli ze serveru přišla novější data (aplikaci pak načíst znovu).
 */
export async function createAccount(login: string, password: string): Promise<{ code: string; reload: boolean }> {
  if (!identity()) await register(login.trim().slice(0, 24) || 'Hráč');
  const r = await request<{ login: string; recoveryCode: string }>('account/register', { login, password });
  const me = identity();
  if (me) kv.setItem('sachmat.online', JSON.stringify({ ...me, login: r.login }));
  let reload = false;
  try {
    reload = await enableSync();
  } catch {
    // bez připojení se data nahrají při příští synchronizaci (přihlášené zařízení ji má zapnutou vždy)
  }
  account.login = r.login;
  return { code: r.recoveryCode, reload };
}

/** Přihlášení na tomto zařízení – zatím jen ověří jméno a heslo; identitu uloží až `finishLogin`. */
export function login(name: string, password: string): Promise<Session> {
  return request<Session>('account/login', { login: name, password }, null);
}

/** Nové heslo pomocí záchranného kódu (vrací i nový kód). */
export function recover(name: string, recoveryCode: string, newPassword: string): Promise<Session> {
  return request<Session>('account/recover', { login: name, recoveryCode, newPassword }, null);
}

/** Když přihlášení nedokončíme (hráč si to rozmyslel), token na serveru zase zrušíme. */
export async function abandonSession(s: Session): Promise<void> {
  await request('account/logout', {}, s.token).catch(() => {});
}

/** Hrálo se nebo trénovalo už na tomto zařízení? */
export const hasLocalProgress = (): boolean => hasProgress((k) => kv.getItem(k));

/**
 * Je potřeba se ptát „přidat, nebo nahradit“? Jen když tu už jsou data jiného hráče
 * (stejný hráč – třeba zařízení propojené kódem – se jen sloučí).
 */
export function needsDataChoice(s: Session): boolean {
  return identity()?.id !== s.id && hasLocalProgress();
}

/** Dokončí přihlášení: uloží identitu, zapne synchronizaci, stáhne data účtu a načte aplikaci znovu. */
export async function finishLogin(s: Session, mode: 'merge' | 'replace'): Promise<void> {
  await adoptAccount(s, mode);
  account.login = s.login;
  account.expired = false;
  await kvFlush();
  // zpátky na úvod (data jsou jiná – rozdělaná obrazovka by nedávala smysl)
  location.replace(location.pathname + '#/');
  location.reload();
}

export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return request('account/password', { currentPassword, newPassword });
}

export async function newRecoveryCode(password: string): Promise<string> {
  return (await request<{ recoveryCode: string }>('account/recovery-code', { password })).recoveryCode;
}

async function pushEndpoint(): Promise<string | undefined> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    return (await reg?.pushManager.getSubscription())?.endpoint;
  } catch {
    return undefined;
  }
}

export async function logoutOthers(password: string): Promise<void> {
  await request('account/logout-others', { password, endpoint: await pushEndpoint() });
}

/**
 * Pokusí se odeslat všechny změny na server. Vrací klíče, které se odeslat nepodařilo
 * (prázdné = nic se neztratí), nebo null, když server vůbec neodpověděl.
 */
export async function flushChanges(): Promise<string[] | null> {
  try {
    // úplná synchronizace (sloučí změny z jiných zařízení), pak odeslání toho, co zbylo
    await syncNow();
    await pushOnly();
    return unsyncedKeys();
  } catch {
    return null;
  }
}

/**
 * Odhlášení z tohoto zařízení: zruší token na serveru a smaže z tohoto zařízení všechna data aplikace
 * (počítá s tím, že změny už jsou odeslané – viz flushChanges). Pak aplikaci načte načisto.
 */
export async function logoutHere(): Promise<void> {
  // upozornění pro tento účet na tomto zařízení už chodit nemají
  if (await pushEndpoint()) await disablePush().catch(() => {});
  // bez připojení zůstane token na serveru platný; v zařízení ale zmizí (a dá se zrušit „Odhlásit ostatní“)
  await request('account/logout', {}).catch(() => {});
  await wipeAll();
  account.login = null;
  location.replace(location.pathname + '#/');
  location.reload();
}
