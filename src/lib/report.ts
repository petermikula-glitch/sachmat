// „Nahlásit problém“: hráč popíše, co se stalo, a aplikace přibalí to, co je potřeba k zopakování chyby
// (obrazovka, verze, zařízení, rozehraná pozice, poslední chyby aplikace). Nic se neposílá samo od sebe.
import { kv } from './kv';

interface ErrEntry {
  t: number;
  msg: string;
  src?: string;
}

const errors: ErrEntry[] = [];
const MAX_ERRORS = 8;

function push(msg: string, src?: string) {
  errors.push({ t: Date.now(), msg: msg.slice(0, 500), src: src?.slice(0, 300) });
  if (errors.length > MAX_ERRORS) errors.shift();
}

/** naposledy navštívené obrazovky (nejnovější na konci) – problém bývá na té, odkud hráč přišel */
const trail: string[] = [];
function noteRoute() {
  const r = location.hash.replace(/^#\/?/, '') || 'domů';
  if (r === 'problem' || trail.at(-1) === r) return;
  trail.push(r);
  if (trail.length > 6) trail.shift();
}
export function lastScreens(): string[] {
  return [...trail];
}

/** Začne si pamatovat poslední chyby aplikace a navštívené obrazovky (jen v paměti, do zavření). */
export function watchErrors() {
  if (typeof window === 'undefined') return;
  noteRoute();
  window.addEventListener('hashchange', noteRoute);
  window.addEventListener('error', (e) => push(String(e.message ?? e.error ?? 'chyba'), e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : undefined));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: string; stack?: string } | undefined;
    push(String(r?.message ?? r ?? 'nezachycená chyba'), r?.stack?.split('\n').slice(0, 3).join(' | '));
  });
}

function json<T>(key: string): T | null {
  try {
    return JSON.parse(kv.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/** Co se k hlášení přibalí. Bez jména, bez přístupových kódů, bez klíče k online přezdívce. */
export function reportDetail(): Record<string, unknown> {
  const g = json<{ startFen?: string; moves?: string[]; myColor?: string; level?: number; mode?: string; style?: string; result?: string | null }>('sachmat.game');
  const st = json<Record<string, unknown>>('sachmat.settings') ?? {};
  const safeSettings = Object.fromEntries(
    Object.entries(st).filter(([k]) => !['aiCode', 'playerName', 'name'].includes(k)),
  );
  return {
    ua: navigator.userAgent,
    screen: `${innerWidth}×${innerHeight} @${devicePixelRatio}`,
    standalone: matchMedia?.('(display-mode: standalone)').matches ?? false,
    online: navigator.onLine,
    lang: navigator.language,
    built: __BUILD_TIME__,
    game: g
      ? { startFen: g.startFen, moves: (g.moves ?? []).join(' '), myColor: g.myColor, level: g.level, mode: g.mode, style: g.style, result: g.result }
      : null,
    settings: safeSettings,
    sync: !!json<{ enabled?: boolean }>('sachmat.sync')?.enabled,
    keys: kv.keys().filter((k) => k.startsWith('sachmat.')).length,
    screens: lastScreens(),
    errors: errors.map((e) => ({ ...e, t: new Date(e.t).toISOString() })),
  };
}

/** Odešle hlášení. Vrací text pro hráče; při neúspěchu vyhodí chybu s českou zprávou. */
export async function sendReport(message: string, route: string, extra?: Record<string, unknown>): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message, route, version: __APP_VERSION__, detail: { ...reportDetail(), ...(extra ?? {}) } }),
    });
  } catch {
    throw new Error('Bez připojení se hlášení neodešle. Text ti tu zůstane – zkus to, až budeš online.');
  }
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error ?? 'Hlášení se nepodařilo odeslat. Zkus to prosím později.');
  }
}
