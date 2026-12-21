// Účet: přihlášení jménem a heslem z jakéhokoli zařízení. Nepovinné – bez účtu aplikace funguje jako dřív.
// Účet je jen jméno a heslo připojené k online identitě hráče (sachmat.online); data se přenášejí
// stejnou synchronizací jako u propojení zařízení kódem (sync.ts).
import { kv, kvFlush, wipeAll } from './kv';
import { ApiError, identity, register, disablePush } from './online';
import { adoptAccount, enableSync, pushOnly, settleSync, syncNow, unsyncedKeys } from './sync';
import { noteResponse, onSignedOut, clearSignedOut, isSignedOut } from './signedOut';
import type { DeviceInfo } from './devices';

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
  /** přihlášení dočasným heslem od správce – hráč si má zvolit vlastní */
  mustChangePassword?: boolean;
}

/**
 * Stav účtu na tomto zařízení (pro kartu v Nastavení). `expired` = zařízení bylo odhlášené odjinud
 * („Odhlásit všechna ostatní zařízení“, změna nebo obnova hesla) – data tu zůstala; po novém přihlášení
 * ke stejnému účtu se sloučí, k jinému účtu se smažou. `otherDevices` = kolik dalších zařízení je
 * připojeno ke stejným datům (propojení kódem nebo přihlášení).
 */
// Úvodní synchronizace běží dřív, než se tento modul načte – odhlášení mohla zjistit už ona.
export const account = $state<{ login: string | null; expired: boolean; otherDevices: number; mustChangePassword: boolean }>({
  login: isSignedOut() ? null : (identity()?.login ?? null),
  expired: isSignedOut(),
  otherDevices: 0,
  mustChangePassword: !!identity()?.mustChangePassword,
});

// Server odpověděl 401 (úvodní synchronizace, Online, upozornění…) → zařízení je odhlášené odjinud.
onSignedOut((on) => {
  if (!on) return;
  account.login = null;
  account.expired = true;
});

/** „ještě 1 další zařízení“, „ještě 2 další zařízení“, „ještě 5 dalších zařízení“ (s tvarem slovesa). */
export function otherDevicesText(n: number): string {
  if (n === 1) return 'je připojené ještě 1 další zařízení';
  if (n >= 2 && n <= 4) return `jsou připojená ještě ${n} další zařízení`;
  return `je připojeno ještě ${n} dalších zařízení`;
}

/** Varování: k datům jsou připojená i jiná zařízení (třeba propojená kódem) – mohl by je používat někdo jiný. */
export function otherDevicesWarning(n: number): string {
  return `K těmto datům ${otherDevicesText(n)}. Pokud je nepoužíváš ty, odhlas je tlačítkem Odhlásit všechna ostatní zařízení.`;
}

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
  noteResponse(res.status, token, identity());
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  return data as T;
}

/** Uloží (nebo smaže) příznak „zvol si vlastní heslo“ v identitě zařízení. */
function saveMustChange(on: boolean) {
  account.mustChangePassword = on;
  const me = identity();
  if (!me || !!me.mustChangePassword === on) return;
  const next = { ...me };
  if (on) next.mustChangePassword = true;
  else delete next.mustChangePassword;
  kv.setItem('sachmat.online', JSON.stringify(next));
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
    const r = await request<{ login: string | null; otherDevices?: number; mustChangePassword?: boolean }>('account');
    if (r.login !== (identity()?.login ?? null)) saveLogin(r.login);
    account.otherDevices = r.otherDevices ?? 0;
    account.expired = false;
    saveMustChange(!!r.mustChangePassword);
  } catch {
    // token zařízení už neplatí (401) → account.expired nastaví onSignedOut; bez připojení zůstává, co víme
  }
}

/**
 * Založí účet pro hráče tohoto zařízení. Když tu ještě žádný hráč není, vznikne pod obvyklou přezdívkou
 * „Hráč“ – jméno účtu je jen pro přihlášení a soupeři online ho nevidí.
 * Data zůstávají – účet se jen připojí k hráči a zapne se synchronizace (data se nahrají do účtu).
 * Vrací záchranný kód (ukáže se jednou), jestli ze serveru přišla novější data (aplikaci pak načíst znovu)
 * a kolik dalších zařízení je k datům připojeno (na ně se upozorní).
 */
export async function createAccount(login: string, password: string): Promise<{ code: string; reload: boolean; otherDevices: number }> {
  if (!identity()) await register('Hráč');
  const r = await request<{ login: string; recoveryCode: string; otherDevices?: number }>('account/register', { login, password });
  const me = identity();
  if (me) kv.setItem('sachmat.online', JSON.stringify({ ...me, login: r.login }));
  let reload = false;
  try {
    reload = await enableSync();
  } catch {
    // bez připojení se data nahrají při příští synchronizaci (přihlášené zařízení ji má zapnutou vždy)
  }
  account.login = r.login;
  account.otherDevices = r.otherDevices ?? 0;
  return { code: r.recoveryCode, reload, otherDevices: r.otherDevices ?? 0 };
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
 * Co se stane s daty tohoto zařízení po přihlášení k účtu `s`:
 * - `same`: stejný hráč (zařízení odhlášené odjinud, propojené kódem) → jen se sloučí, bez otázky,
 * - `empty`: žádný hráč ani postup → vezmou se data z účtu, bez otázky,
 * - `local`: postup bez online hráče → zeptat se: přidat do účtu, nebo nahradit,
 * - `anon`: online hráč bez účtu (jiný než v účtu) → upozornit, že jeho online partie, rating a přátelé
 *   se do účtu nepřenesou; tréninková data jde přidat nebo nahradit,
 * - `other-login`: data jiného účtu (třeba odhlášeného odjinud) → jen nahradit, nikdy nesloučit
 *   (data předchozího uživatele nesmí skončit v cizím účtu).
 */
export type DataChoice = 'same' | 'empty' | 'local' | 'anon' | 'other-login';

export function dataChoice(s: Session): DataChoice {
  const me = identity();
  if (me?.id === s.id) return 'same';
  if (me?.login) return 'other-login';
  if (me) return 'anon';
  return hasLocalProgress() ? 'local' : 'empty';
}

/** Dokončí přihlášení: uloží identitu, zapne synchronizaci, stáhne data účtu a načte aplikaci znovu. */
export async function finishLogin(s: Session, mode: 'merge' | 'replace'): Promise<void> {
  // data jiného účtu se do tohoto nikdy nepřidávají
  if (dataChoice(s) === 'other-login') mode = 'replace';
  await adoptAccount(s, mode);
  account.login = s.login;
  account.expired = false;
  saveMustChange(!!s.mustChangePassword);
  await kvFlush();
  // zpátky na úvod (data jsou jiná – rozdělaná obrazovka by nedávala smysl)
  location.replace(location.pathname + '#/');
  location.reload();
}

/**
 * Změna hesla; `logoutOthers` = odhlásit ostatní zařízení (toto zůstane přihlášené i s upozorněními).
 * Vrací nový záchranný kód, když ho server vyměnil (změna dočasného hesla od správce), jinak null.
 */
export async function changePassword(currentPassword: string, newPassword: string, logoutOthers: boolean): Promise<string | null> {
  const r = await request<{ recoveryCode?: string }>('account/password', { currentPassword, newPassword, logoutOthers, endpoint: await pushEndpoint() });
  saveMustChange(false);
  // po dočasném heslu od správce server vymění i záchranný kód (starý znal správce) → ukázat nový
  return r?.recoveryCode ?? null;
}

/**
 * Přihlášená zařízení účtu (toto je první). `legacy`: k účtu je ještě starší přihlášení z doby před seznamem
 * zařízení (v seznamu není; zruší ho „Odhlásit všechna ostatní zařízení“).
 */
export async function listDevices(): Promise<{ devices: DeviceInfo[]; legacy: boolean }> {
  const r = await request<{ devices: DeviceInfo[]; legacy?: boolean }>('account/devices');
  return { devices: r.devices, legacy: !!r.legacy };
}

/** Odhlásí jedno jiné zařízení (s heslem, stejně jako „Odhlásit všechna ostatní“). */
export async function logoutDevice(id: string, password: string): Promise<void> {
  await request(`account/devices/${encodeURIComponent(id)}/logout`, { password });
}

/**
 * Smaže účet i všechna data na serveru (jméno účtu jako potvrzení, heslo) a pak všechna data z tohoto zařízení.
 * Nejde to vrátit.
 */
export async function deleteAccount(login: string, password: string): Promise<void> {
  await request('account/delete', { login, password });
  await wipeHere();
}

/**
 * „Smazat všechna data“ v Nastavení – nejdřív na serveru: zařízení s účtem se jen odhlásí (účet zůstává),
 * hráč bez účtu se smaže celý (když nemá další propojená zařízení, jinak se odhlásí jen toto).
 * Vrací false, když server nebyl k zastižení (data na serveru pak zůstanou).
 */
export async function forgetOnServer(): Promise<boolean> {
  if (!identity()) return true;
  try {
    if (await pushEndpoint()) await disablePush().catch(() => {});
    await request('player/forget', {});
    return true;
  } catch (e) {
    // token už neplatí (odhlášeno, smazáno) → na serveru nic nezbývá
    return e instanceof ApiError && e.status === 401;
  } finally {
    await settleSync();
  }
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
  await wipeDevice();
}

/** Smaže z tohoto zařízení všechna data aplikace (rozběhnutou synchronizaci nejdřív zastaví) a načte ji načisto. */
async function wipeDevice(): Promise<void> {
  await settleSync();
  await wipeAll();
  clearSignedOut();
  account.login = null;
  account.expired = false;
  location.replace(location.pathname + '#/');
  location.reload();
}

/**
 * Zařízení odhlášené odjinud: smaže data předchozího uživatele z tohoto zařízení (v účtu zůstává,
 * co se stihlo synchronizovat). Hodí se na cizím počítači, kde se někdo zapomněl odhlásit.
 */
export async function wipeHere(): Promise<void> {
  if (await pushEndpoint()) await disablePush().catch(() => {});
  await wipeDevice();
}
