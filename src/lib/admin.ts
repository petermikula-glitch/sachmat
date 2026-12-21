// Správa hráčů (#/sprava) – jen pro správce aplikace. Klíč správce se drží jen v sessionStorage (zmizí se zavřením
// záložky) a posílá se v hlavičce x-admin-key. Server bez nastaveného ADMIN_KEY odpovídá 404.
import { ApiError } from './online';

const KEY = 'sachmat.adminKey';

export interface AdminStats {
  players: number;
  accounts: number;
  active7: number;
  active30: number;
  devices: number;
  deleted: number;
}

export interface AdminAccount {
  id: string;
  login: string;
  name: string;
  createdAt: string;
  lastSeen: string;
  devices: number;
  mustChangePassword: boolean;
}

export interface AdminLogEntry {
  at: string;
  who: string;
  action: string;
  login: string | null;
}

export function adminKey(): string {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function setAdminKey(key: string) {
  try {
    if (key) sessionStorage.setItem(KEY, key);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* bez sessionStorage se klíč nezapamatuje */
  }
}

/** Srozumitelná zpráva k chybě (špatný klíč, správa vypnutá, limit pokusů). */
export function adminError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 404 && /^Nenalezeno/.test(e.message)) return 'Správa hráčů není na serveru zapnutá (chybí ADMIN_KEY).';
    if (e.status === 401) return 'Špatný klíč správce.';
  }
  return (e as Error).message;
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': adminKey() },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  return data as T;
}

export const admin = {
  stats: () => call<AdminStats>('stats'),
  accounts: (q: string, page: number) =>
    call<{ accounts: AdminAccount[]; total: number; page: number; pageSize: number }>(
      `accounts?q=${encodeURIComponent(q)}&page=${page}`,
    ),
  log: () => call<{ log: AdminLogEntry[] }>('log').then((r) => r.log),
  resetPassword: (id: string) =>
    call<{ login: string; tempPassword: string; recoveryCode: string }>(`accounts/${encodeURIComponent(id)}/reset-password`, {}),
  logoutAll: (id: string) => call<{ ok: true }>(`accounts/${encodeURIComponent(id)}/logout-all`, {}),
  remove: (id: string, login: string) =>
    call<{ ok: true; deleted: string }>(`accounts/${encodeURIComponent(id)}/delete`, { login }),
};

export const ACTION_TEXT: Record<string, string> = {
  'reset-password': 'obnova hesla',
  'logout-all': 'odhlášení všech zařízení',
  delete: 'smazání účtu',
};
