// Jak dlouho trvá start aplikace na tomhle zařízení: main.ts si při startu zapíše časy jednotlivých kroků,
// posledních 20 startů zůstává v zařízení (klíč `sachmat.startTimes`, nesynchronizuje se) a Zkouška zařízení
// je ukáže. Do té doby byla rychlost startu známá jen ze simulace pomalého telefonu.
// Bez závislostí na stavu aplikace – načítá se dřív než cokoli jiného.

export const START_TIMES_KEY = 'sachmat.startTimes';
const KEEP = 20;

export interface StartTime {
  /** kdy start proběhl (ms od epochy) */
  at: number;
  /** ms od začátku načítání stránky: data z úložiště v paměti / hotová synchronizace s účtem / aplikace vykreslená */
  kv: number;
  sync: number;
  app: number;
  /** první vykreslení čehokoli (spouštěcí obrazovka), když ho prohlížeč hlásí */
  fcp?: number;
  /** spuštěno z plochy */
  standalone?: boolean;
  /** verze aplikace */
  v?: string;
}

const marks: Record<string, number> = {};

/** Zapíše čas kroku startu (ms od začátku načítání stránky). */
export function markStart(step: 'kv' | 'sync' | 'app') {
  marks[step] = Math.round(performance.now());
}

export function readStartTimes(): StartTime[] {
  try {
    const v = JSON.parse(localStorage.getItem(START_TIMES_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.app === 'number' && typeof x.at === 'number') : [];
  } catch {
    return [];
  }
}

/** Uloží právě dokončený start (volá se po vykreslení aplikace). */
export function saveStartTime(version: string, standalone: boolean) {
  try {
    if (!marks.app) return;
    const fcp = performance.getEntriesByName?.('first-contentful-paint')[0]?.startTime;
    const row: StartTime = { at: Date.now(), kv: marks.kv ?? 0, sync: marks.sync ?? marks.kv ?? 0, app: marks.app, standalone, v: version };
    if (typeof fcp === 'number') row.fcp = Math.round(fcp);
    localStorage.setItem(START_TIMES_KEY, JSON.stringify([...readStartTimes(), row].slice(-KEEP)));
  } catch {
    /* měření je navíc – nesmí start rozbít */
  }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2)) : 0;
};

export interface StartSummary {
  n: number;
  /** poslední start: celkem a po krocích (ms) */
  last: { total: number; data: number; account: number; render: number };
  /** obvyklý (medián) a nejpomalejší start */
  usual: number;
  slowest: number;
}

/** Shrnutí uložených startů; null, když ještě žádný není. */
export function startSummary(list: StartTime[]): StartSummary | null {
  if (!list.length) return null;
  const l = list[list.length - 1];
  const totals = list.map((x) => x.app);
  return {
    n: list.length,
    last: { total: l.app, data: l.kv, account: Math.max(0, l.sync - l.kv), render: Math.max(0, l.app - l.sync) },
    usual: median(totals),
    slowest: Math.max(...totals),
  };
}

const sec = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

/** Věta pro Zkoušku zařízení. */
export function startText(s: StartSummary): string {
  const parts = `načtení dat ${sec(s.last.data)}, účet ${sec(s.last.account)}, vykreslení ${sec(s.last.render)}`;
  const more = s.n > 1 ? ` Obvykle ${sec(s.usual)}, nejpomaleji ${sec(s.slowest)} (z ${s.n} startů).` : '';
  return `Poslední start trval ${sec(s.last.total)}: ${parts}.${more}`;
}

/** od kdy je start pomalý (ms) */
export const START_SLOW_MS = 2500;
