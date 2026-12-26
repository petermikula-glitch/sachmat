// Synchronizace dat mezi zařízeními (např. iPhone a iPad) přes server.
// Na iOS má každá aplikace na ploše vlastní úložiště, proto se data posílají na server pod identitou hráče
// a druhé zařízení se připojí jednorázovým kódem. Když se data změní na obou zařízeních, sloučí se.
import { kv } from './kv';
import { ApiError, identity, register } from './online';
import { safeRoute } from './saferoute';
import { mergeSyncedArchive } from './archivesync';
import { mergeReplays } from './replay';
import { mergeLogs, parseLog } from './ratedLog';
import { mergeGate, type GateState } from './tilt';
import { mergeResults as mergeMasterPlans } from './masterPlanResults';
import { mergeDefend } from './defend';
import { mergeSeen as mergeMilestonesSeen } from './milestones';
import { mergePlanDay } from './planDay';
import { isSignedOut, noteResponse, clearSignedOut } from './signedOut';

const META = 'sachmat.sync';
/** klíče, které se nesynchronizují (identita zařízení, technické údaje, volby platné jen pro toto zařízení) */
const EXCLUDED = new Set([
  'sachmat.online',
  'sachmat.sync',
  'sachmat.build',
  'sachmat.installHint',
  'sachmat.pushOff',
  // poslední verze počítadel, kterou toto zařízení vidělo na serveru (základ pro sčítání)
  'sachmat.syncBase',
  // jen pro toto zařízení: mezipaměť přehledu Online, rozepsané hlášení, rozdělaný souboj, časy tahů online partií
  'sachmat.onlineCache',
  'sachmat.reportDraft',
  'sachmat.duelRun',
  'sachmat.weekReportTried',
  'sachmat.onlineTimes',
  'sachmat.seenVersion',
  // časy startu aplikace na tomto zařízení (Zkouška zařízení)
  'sachmat.startTimes',
  // celý archiv partií (jen v zařízení); synchronizuje se jeho nejnovější část `sachmat.archive`
  'sachmat.archiveAll',
]);
/** větší hodnotu server nepřijme – neposíláme ji, ať nezablokuje ostatní klíče */
const MAX_VALUE = 1_500_000;
/** kolik klíčů se posílá v jednom požadavku */
const BATCH = 25;

interface SyncMeta {
  enabled: boolean;
  /** čas serveru posledního stažení */
  lastPull: string | null;
  /** otisk hodnoty každého klíče při poslední synchronizaci */
  hashes: Record<string, string>;
  /** čas serveru verze klíče, kterou toto zařízení naposledy vidělo nebo samo zapsalo (základ pro další zápis) */
  bases: Record<string, string>;
  /** klíče, které se nepodařilo odeslat, protože jsou příliš velké */
  skipped: string[];
  lastOk: string | null;
}

const EMPTY: SyncMeta = { enabled: false, lastPull: null, hashes: {}, bases: {}, skipped: [], lastOk: null };

function meta(): SyncMeta {
  try {
    const m = { ...EMPTY, ...JSON.parse(kv.getItem(META) ?? '{}') } as SyncMeta;
    if (!isObj(m.hashes)) m.hashes = {};
    if (!isObj(m.bases)) m.bases = {};
    if (!Array.isArray(m.skipped)) m.skipped = [];
    return m;
  } catch {
    return { ...EMPTY, hashes: {}, bases: {}, skipped: [] };
  }
}
function saveMeta(m: SyncMeta) {
  kv.setItem(META, JSON.stringify(m));
}

export function syncEnabled(): boolean {
  return meta().enabled && !!identity();
}
export function lastSync(): string | null {
  return meta().lastOk;
}
/** Klíče, které se při poslední synchronizaci nepodařilo odeslat (příliš velká data). */
export function syncSkipped(): string[] {
  return meta().skipped;
}

/** Rychlý otisk textu (FNV-1a) – stačí na poznání změny. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + ':' + s.length;
}

function syncKeys(): string[] {
  return kv.keys().filter((k) => k.startsWith('sachmat.') && !EXCLUDED.has(k));
}

/** `token`: identita, pod kterou synchronizace začala (ne ta, která je v zařízení zrovna teď). */
async function call<T>(path: string, init: RequestInit = {}, token = identity()?.token): Promise<T> {
  if (!token) throw new ApiError(401, 'Chybí identita zařízení.');
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  const data = await res.json().catch(() => ({}));
  // 401 na přihlášeném zařízení: odhlášeno odjinud → upozornění na úvodu a konec dalších pokusů o synchronizaci
  noteResponse(res.status, token, identity());
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  return data as T;
}

// ---------- slučování dat změněných na obou zařízeních ----------

type Json = unknown;
type Obj = Record<string, Json>;
const isObj = (v: Json): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: Json, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: Json): string => (typeof v === 'string' ? v : '');

/** Obecné sloučení: čísla – větší hodnota (počty jen rostou), objekty – po klíčích, pole – sjednocení. */
export function deepMerge(a: Json, b: Json): Json {
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.every((x) => typeof x !== 'object') && b.every((x) => typeof x !== 'object')) return [...new Set([...a, ...b])];
    return b;
  }
  if (isObj(a) && isObj(b)) {
    const out: Obj = { ...a };
    for (const k of Object.keys(b)) out[k] = k in a ? deepMerge(a[k], b[k]) : b[k];
    return out;
  }
  return b ?? a;
}

/** Sloučení objektu po klíčích: u klíče na obou stranách rozhodne `pick`. */
/** klíče, jejichž čísla jsou počítadla (kolik úloh, partií, odpovědí…) – ze dvou zařízení se sčítají */
export const COUNTER_KEYS = new Set([
  'sachmat.stats',
  'sachmat.themeStats',
  'sachmat.drill',
  'sachmat.kinds',
  'sachmat.kindDays',
  'sachmat.jetu',
  'sachmat.fullline',
  'sachmat.lineCalc',
  'sachmat.defend',
  'sachmat.changed',
  'sachmat.scan',
  'sachmat.lineend',
  'sachmat.themeDays',
  'sachmat.precheck',
  'sachmat.tiltStats',
  // použití cvičení (den → cvičení → počet)
  'sachmat.usage',
]);
/** pole, která nejsou počítadla: rekordy, ratingy, série – platí vyšší hodnota */
const NOT_COUNTER = /best|rating|streak|record|max/i;

/**
 * Sloučení se společným základem (`base` = verze, kterou zařízení naposledy vidělo na serveru).
 * Počítadlo se sečte: hodnota z jiného zařízení + to, co přibylo tady od základu. Bez základu, u rekordů
 * a u čísel, která mezitím klesla, platí vyšší hodnota (jako dřív).
 */
export function sumMerge(a: Json, b: Json, base: Json, path = ''): Json {
  if (typeof a === 'number' && typeof b === 'number') {
    if (typeof base !== 'number' || NOT_COUNTER.test(path) || a < base || b < base) return Math.max(a, b);
    return a + b - base;
  }
  if (Array.isArray(a) && Array.isArray(b)) return deepMerge(a, b);
  if (isObj(a) && isObj(b)) {
    const bs = isObj(base) ? base : {};
    const out: Obj = { ...a };
    // klíč, který v základu ještě nebyl (třeba nový den), přibyl na obou zařízeních → základ je nula a sečte se
    const baseOf = (k: string) => (k in bs ? bs[k] : isObj(base) ? zeroBase(a[k]) : undefined);
    for (const k of Object.keys(b)) out[k] = k in a ? sumMerge(a[k], b[k], baseOf(k), `${path}.${k}`) : b[k];
    return out;
  }
  // text a jiné hodnoty, které nejsou počítadla (např. naposledy zvolený režim): platí strana, která se od
  // základu změnila – přednost má změna tady; když se tady nic nezměnilo, platí verze z jiného zařízení
  if (base !== undefined && isScalar(a) && isScalar(base) && a !== undefined && a !== base) return a;
  return b ?? a;
}
const isScalar = (x: Json): boolean => x === null || typeof x !== 'object';

/** Stejná struktura jako `x`, ale všechna čísla 0 (pole prázdná) – základ pro sečtení celých hodnot. */
export function zeroBase(x: Json): Json {
  if (typeof x === 'number') return 0;
  if (Array.isArray(x)) return [];
  if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, zeroBase(v)]));
  return undefined;
}

/** Historie dokončených kol ze dvou zařízení: sjednocení podle času dokončení `at`, od nejstaršího, posledních `max`. */
export function mergeRoundLog(a: Json, b: Json, max = 60): Json[] {
  const byAt = new Map<string, Json>();
  for (const r of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) if (isObj(r) && typeof r.at === 'string') byAt.set(r.at, r);
  return [...byAt.values()].sort((x, y) => str((x as Obj).at).localeCompare(str((y as Obj).at))).slice(-max);
}

function mergeByKey(a: Json, b: Json, pick: (x: Json, y: Json) => Json): Json {
  if (!isObj(a) || !isObj(b)) return undefined;
  const out: Obj = { ...a };
  for (const k of Object.keys(b)) out[k] = k in a ? pick(a[k], b[k]) : b[k];
  return out;
}

interface MistakeLike {
  id: string;
  fen?: string;
  added?: string;
  ok?: number;
  fail?: number;
  due?: string;
}
interface RecordLike {
  key?: string;
  date: string;
  accuracy?: number;
  moves?: number;
}

const MAX_MISTAKES = 400;

/** Moje chyby: sjednocení podle id i pozice; vyhrává záznam, který byl víckrát procvičen. Seznam je od nejnovějších. */
function mergeMistakes(a: Json, b: Json): Json {
  if (!Array.isArray(a) || !Array.isArray(b)) return undefined;
  const tries = (x: MistakeLike) => num(x.ok) + num(x.fail);
  const better = (x: MistakeLike, y: MistakeLike) => tries(y) > tries(x) || (tries(y) === tries(x) && str(y.due) > str(x.due));
  const posKey = (x: MistakeLike) => str(x.fen).split(' ').slice(0, 4).join(' ');
  const out: MistakeLike[] = [];
  const byId = new Map<string, number>();
  const byPos = new Map<string, number>();
  for (const m of [...a, ...b] as MistakeLike[]) {
    if (!isObj(m)) continue;
    const pk = posKey(m);
    const i = byId.get(str(m.id)) ?? (pk ? byPos.get(pk) : undefined);
    if (i === undefined) {
      byId.set(str(m.id), out.length);
      if (pk) byPos.set(pk, out.length);
      out.push(m);
    } else if (better(out[i], m)) {
      byId.set(str(m.id), i);
      out[i] = m;
    }
  }
  // od nejnovějších (stejně jako v aplikaci); při stejném datu zůstává pořadí: nejdřív místní
  const sorted = out
    .map((m, i) => ({ m, i }))
    .sort((x, y) => (str(x.m.added) === str(y.m.added) ? x.i - y.i : str(x.m.added) > str(y.m.added) ? -1 : 1))
    .map((x) => x.m);
  return sorted.slice(0, MAX_MISTAKES);
}

/** Kurz: splněná lekce se nikdy nevrátí na rozpracovanou, počty jsou maxima. */
function mergeCourse(a: Json, b: Json): Json {
  if (!isObj(a) || !isObj(b)) return undefined;
  const lessons = mergeByKey(isObj(a.lessons) ? a.lessons : {}, isObj(b.lessons) ? b.lessons : {}, (x, y) => {
    if (!isObj(x)) return y;
    if (!isObj(y)) return x;
    const passed = x.status === 'passed' || y.status === 'passed';
    const out: Obj = { ...y, ...x, status: passed ? 'passed' : 'started' };
    out.practice = Math.max(num(x.practice), num(y.practice));
    out.tries = Math.max(num(x.tries), num(y.tries));
    if (typeof x.best === 'number' || typeof y.best === 'number') out.best = Math.max(num(x.best), num(y.best));
    // opakování lekce: sjednocení dnů; neúspěch platí ten pozdější
    const reviews = [...new Set([...(Array.isArray(x.reviews) ? x.reviews : []), ...(Array.isArray(y.reviews) ? y.reviews : [])].filter((d) => typeof d === 'string'))].sort();
    if (reviews.length) out.reviews = reviews;
    const fails = [str(x.reviewFail), str(y.reviewFail)].filter(Boolean).sort();
    if (fails.length) out.reviewFail = fails.at(-1);
    // první úspěšný test (lekce čeká na potvrzení jindy): ten dřívější
    const firsts = [str(x.firstOk), str(y.firstOk)].filter(Boolean).sort();
    if (firsts.length) out.firstOk = firsts[0];
    // datum splnění: to dřívější
    const dates = [str(x.passedAt), str(y.passedAt)].filter(Boolean).sort();
    if (passed && dates.length) out.passedAt = dates[0];
    else delete out.passedAt;
    return out;
  });
  const out: Obj = { ...b, ...a, lessons };
  const da = isObj(a.diagnosis) ? a.diagnosis : null;
  const db = isObj(b.diagnosis) ? b.diagnosis : null;
  const diagnosis = da && db ? (str(db.date) > str(da.date) ? db : da) : (da ?? db);
  if (diagnosis) out.diagnosis = diagnosis;
  // historie testů: sjednocení podle data (jeden test na den), nejvýš 12 posledních
  const hist = new Map<string, Json>();
  for (const src of [b, a])
    for (const d of [...(Array.isArray(src.diagHistory) ? src.diagHistory : []), src.diagnosis]) if (isObj(d) && str(d.date)) hist.set(str(d.date), d);
  if (hist.size) out.diagHistory = [...hist.entries()].sort(([x], [y]) => x.localeCompare(y)).map(([, d]) => d).slice(-12);
  const active = [str(a.active), str(b.active)].sort()[1];
  if (active) out.active = active;
  // každý test jiný: počet dokončených testů je maximum, použité úlohy a pozice sjednocení (viz courseutil.ts)
  if (typeof a.diagCount === 'number' || typeof b.diagCount === 'number') out.diagCount = Math.max(num(a.diagCount), num(b.diagCount));
  const ua = isObj(a.diagUsed) ? a.diagUsed : null;
  const ub = isObj(b.diagUsed) ? b.diagUsed : null;
  if (ua || ub) {
    const union = (k: string, ok: (x: Json) => boolean, max: number) =>
      [...new Set([...(Array.isArray(ub?.[k]) ? (ub![k] as Json[]) : []), ...(Array.isArray(ua?.[k]) ? (ua![k] as Json[]) : [])].filter(ok))].slice(-max);
    out.diagUsed = { puzzles: union('puzzles', (x) => typeof x === 'string', 400), evals: union('evals', (x) => typeof x === 'number', 240) };
  }
  return out;
}

/** Repertoár zahájení: karta ve vyšší krabičce; při shodě ta s pozdějším termínem. */
function mergeRep(a: Json, b: Json): Json {
  return mergeByKey(a, b, (x, y) => {
    if (!isObj(x)) return y;
    if (!isObj(y)) return x;
    if (num(y.box) !== num(x.box)) return num(y.box) > num(x.box) ? y : x;
    return str(y.due) > str(x.due) ? y : x;
  });
}

/** Vlastní varianty zahájení: sjednocení podle id (platí později upravená); smazané se nevracejí. */
function mergeRepCustom(a: Json, b: Json): Json {
  if (!isObj(a) || !isObj(b)) return undefined;
  // id smazané varianty → den smazání; u stejného id pozdější den
  const removed = mergeByKey(isObj(a.removed) ? a.removed : {}, isObj(b.removed) ? b.removed : {}, (x, y) => (str(y) > str(x) ? y : x)) as Obj;
  const byId = new Map<string, Obj>();
  for (const l of [...(Array.isArray(a.lines) ? a.lines : []), ...(Array.isArray(b.lines) ? b.lines : [])] as Json[]) {
    if (!isObj(l) || typeof l.id !== 'string' || l.id in removed) continue;
    const prev = byId.get(l.id);
    if (!prev || num(l.at) > num(prev.at)) byId.set(l.id, l);
  }
  // pořadí podle přidání – na všech zařízeních stejné
  const key = (l: Obj) => `${str(l.created)}|${str(l.id)}`;
  return { lines: [...byId.values()].sort((x, y) => (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0)), removed };
}

/** Hádej tah: lepší výsledek partie (podíl bodů); při shodě novější. */
function mergeGuess(a: Json, b: Json): Json {
  const ratio = (r: Obj) => num(r.points) / Math.max(1, num(r.max));
  return mergeByKey(a, b, (x, y) => {
    if (!isObj(x)) return y;
    if (!isObj(y)) return x;
    if (ratio(y) !== ratio(x)) return ratio(y) > ratio(x) ? y : x;
    return str(y.date) > str(x.date) ? y : x;
  });
}

/** Woodpecker: stejná sada → z každého cyklu ten dál rozpracovaný; různé sady → zůstává místní. */
function mergeWoodpecker(a: Json, b: Json): Json {
  if (!isObj(a) || !isObj(b)) return undefined;
  const sa = a.set;
  const sb = b.set;
  if (!isObj(sa)) return isObj(sb) ? { ...a, ...b } : a;
  if (!isObj(sb)) return a;
  const ids = (s: Obj) => (Array.isArray(s.ids) ? s.ids.join(',') : '');
  if (!ids(sa) || ids(sa) !== ids(sb)) return a;
  const ca = Array.isArray(sa.cycles) ? (sa.cycles as Json[]) : [];
  const cb = Array.isArray(sb.cycles) ? (sb.cycles as Json[]) : [];
  const score = (c: Json) => (isObj(c) ? (c.finished ? 1e9 : 0) + num(c.pos) : -1);
  const cycles: Json[] = [];
  for (let i = 0; i < Math.max(ca.length, cb.length); i++) cycles.push(score(cb[i]) > score(ca[i]) ? cb[i] : ca[i]);
  return { ...b, ...a, set: { ...sb, ...sa, cycles } };
}

/** Deník: sjednocení podle data a textu; odpověď na připomenutí se neztratí. */
function mergeJournal(a: Json, b: Json): Json {
  if (!Array.isArray(a) || !Array.isArray(b)) return undefined;
  const out: Obj[] = [];
  const seen = new Map<string, number>();
  for (const j of [...a, ...b]) {
    if (!isObj(j)) continue;
    const k = `${str(j.date)}|${str(j.text)}`;
    const i = seen.get(k);
    if (i === undefined) {
      seen.set(k, out.length);
      out.push(j);
    } else if (!out[i].recall && j.recall) out[i] = { ...out[i], recall: j.recall };
  }
  return out
    .map((j, i) => ({ j, i }))
    .sort((x, y) => (str(x.j.date) === str(y.j.date) ? x.i - y.i : str(x.j.date) < str(y.j.date) ? -1 : 1))
    .map((x) => x.j)
    .slice(-400);
}

/** Chyby podle zahájení: u každého zahájení sjednocení, posledních 6. */
function mergeOpeningMemory(a: Json, b: Json): Json {
  return mergeByKey(a, b, (x, y) => {
    if (!Array.isArray(x)) return y;
    if (!Array.isArray(y)) return x;
    const seen = new Set<string>();
    const out: Obj[] = [];
    for (const m of [...x, ...y]) {
      if (!isObj(m)) continue;
      const k = `${str(m.date)}|${num(m.moveNo)}|${str(m.san)}|${str(m.kind)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(m);
    }
    return out
      .map((m, i) => ({ m, i }))
      .sort((p, q) => (str(p.m.date) === str(q.m.date) ? p.i - q.i : str(p.m.date) < str(q.m.date) ? -1 : 1))
      .map((p) => p.m)
      .slice(-6);
  });
}

/** Rozehraná partie: když je jedna verze pokračováním druhé, platí ta delší; jinak verze z jiného zařízení. */
function mergeGame(a: Json, b: Json): Json {
  if (!isObj(a) || !isObj(b)) return undefined;
  const ma = a.moves;
  const mb = b.moves;
  if (!Array.isArray(ma) || !Array.isArray(mb) || a.startFen !== b.startFen || a.myColor !== b.myColor) return undefined;
  const [short, long] = ma.length <= mb.length ? [ma, mb] : [mb, ma];
  if (!short.every((u, i) => u === long[i])) {
    // dvě různé partie: platí ta, se kterou se pracovalo později (když to obě verze vědí)
    return typeof a.at === 'number' && typeof b.at === 'number' ? (a.at >= b.at ? a : b) : undefined;
  }
  if (ma.length !== mb.length) return ma.length > mb.length ? a : b;
  // stejné tahy: dál je ta verze, která už má výsledek / rozbor
  const done = (g: Obj) => (g.result ? 1 : 0) + (g.reviewed ? 1 : 0) + (g.recorded ? 1 : 0);
  return done(a) > done(b) ? a : b;
}

/** Sloučí hodnotu klíče změněnou lokálně (local) i na jiném zařízení (remote). Nikdy nevyhodí chybu. */
export function mergeValue(key: string, local: string, remote: string, base?: string | null): string {
  // datum poslední zálohy je prostý text (ne JSON): platí pozdější
  if (key === 'sachmat.lastBackup') return local > remote ? local : remote;
  let a: Json, b: Json;
  try {
    a = JSON.parse(local);
    b = JSON.parse(remote);
  } catch {
    return remote;
  }
  let c: Json;
  try {
    c = base ? JSON.parse(base) : undefined;
  } catch {
    c = undefined;
  }
  // prázdný základ `{}` = „všechno přibylo od nuly“ (data jiného hráče přidaná do účtu): počítadla se sečtou celá
  if (COUNTER_KEYS.has(key) && isObj(c) && !Object.keys(c).length) c = zeroBase(a);
  try {
    const merged = mergeParsed(key, a, b, c);
    return merged === undefined ? remote : JSON.stringify(merged);
  } catch {
    // nečekaný tvar dat – platí verze z jiného zařízení
    return remote;
  }
}

/** Vrací sloučenou hodnotu, nebo undefined = „platí verze z jiného zařízení“. */
function mergeParsed(key: string, a: Json, b: Json, base?: Json): Json {
  // počítadla se společným základem se sčítají; bez něj se bere vyšší hodnota (deepMerge)
  const counters = (x: Json, y: Json): Json => (base !== undefined && COUNTER_KEYS.has(key) ? sumMerge(x, y, base) : deepMerge(x, y));
  switch (key) {
    case 'sachmat.mistakes':
      return mergeMistakes(a, b);
    case 'sachmat.history': {
      if (!Array.isArray(a) || !Array.isArray(b)) return undefined;
      const map = new Map<string, RecordLike>();
      for (const r of [...(a as RecordLike[]), ...(b as RecordLike[])])
        if (isObj(r)) map.set(r.key ?? `${r.date}|${r.accuracy}|${r.moves}`, r);
      return [...map.values()].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)).slice(-300);
    }
    case 'sachmat.stats': {
      if (!isObj(a) || !isObj(b)) return undefined;
      const merged = counters(a, b) as Obj;
      // rating úloh není součet – vezmeme ho ze zařízení, kde bylo vyřešeno víc úloh
      const n = (x: Obj) => Number(x.puzzlesSolved ?? 0) + Number(x.puzzlesFailed ?? 0);
      const src = n(a) >= n(b) ? a : b;
      merged.puzzleRating = src.puzzleRating;
      merged.puzzleStreak = src.puzzleStreak;
      // odhad ratingu z partií taky ne. Přepočtený jen z partií naostro (0.21.1) má přednost před starým;
      // jinak platí ze zařízení, kde se do něj započítalo víc partií
      const naostro = (x: Obj) => x.gameRatingBasis === 'naostro';
      const rated = (x: Obj) => num(x.ratedGames);
      const src2 = naostro(a) !== naostro(b) ? (naostro(a) ? a : b) : rated(a) >= rated(b) ? a : b;
      if (typeof src2.gameRating === 'number') merged.gameRating = src2.gameRating;
      if (naostro(src2)) {
        merged.ratedGames = src2.ratedGames;
        merged.gameRatingBasis = 'naostro';
      }
      return merged;
    }
    case 'sachmat.ratedLog': {
      // záznam měřených výkonů: sjednocení řádků; rating se z něj přepočítá při startu (ratedLog.svelte)
      const la = parseLog(a);
      const lb = parseLog(b);
      return la && lb ? (mergeLogs(la, lb) as unknown as Json) : ((lb ?? la ?? undefined) as unknown as Json);
    }
    case 'sachmat.course':
      return mergeCourse(a, b);
    case 'sachmat.rep':
      return mergeRep(a, b);
    case 'sachmat.repCustom':
      return mergeRepCustom(a, b);
    case 'sachmat.ownGameDraft':
      // rozpracovaná vlastní partie: platí později upravený koncept (hotový je prázdný)
      return isObj(a) && isObj(b) ? (num(b.at) > num(a.at) ? b : a) : undefined;
    case 'sachmat.whyLog':
      // deník přehlédnutí: id chyby → {c, at}; platí později zapsaná odpověď
      return mergeByKey(a, b, (x, y) => (isObj(x) && isObj(y) ? (str(y.at) > str(x.at) ? y : x) : (x ?? y)));
    case 'sachmat.plans':
      // id → správně napoprvé; jednou vyřešená úloha zůstává vyřešená
      return mergeByKey(a, b, (x, y) => x === true || y === true);
    case 'sachmat.plansFirst':
      // id → první pokus {ok, at}; platí ten dřívější
      return mergeByKey(a, b, (x, y) => (isObj(x) && isObj(y) ? (num(y.at) < num(x.at) ? y : x) : (x ?? y)));
    case 'sachmat.masterPlans':
      // Plány mistrů: id → pokusy a vyřešení; víc pokusů a „vyřešeno“ z kteréhokoli zařízení
      return isObj(a) && isObj(b) ? (mergeMasterPlans(a, b) as Json) : undefined;
    case 'sachmat.guess':
      return mergeGuess(a, b);
    case 'sachmat.woodpecker':
      return mergeWoodpecker(a, b);
    case 'sachmat.journal':
      return mergeJournal(a, b);
    case 'sachmat.openingMemory':
      return mergeOpeningMemory(a, b);
    case 'sachmat.evalStats': {
      if (!isObj(a) || !isObj(b)) return undefined;
      const merged = deepMerge(a, b) as Obj;
      if (Array.isArray(merged.seen)) merged.seen = merged.seen.slice(-380);
      return merged;
    }
    case 'sachmat.resume':
      // místo, kde hráč skončil: u každého klíče novější záznam podle času `t`
      return mergeByKey(a, b, (x, y) => {
        if (!isObj(x)) return y;
        if (!isObj(y)) return x;
        const tx = x.t as string | number | undefined;
        const ty = y.t as string | number | undefined;
        if (ty === undefined || ty === null) return x;
        if (tx === undefined || tx === null) return y;
        return ty > tx ? y : x;
      });
    case 'sachmat.settings': {
      // nastavení: platí novější hodnoty z jiného zařízení, ale co tam chybí (např. právě zadané
      // jméno nebo přístupový kód), si toto zařízení nechá
      if (!isObj(a) || !isObj(b)) return undefined;
      const out: Obj = { ...a, ...b };
      for (const k of ['aiCode', 'playerName']) if (!b[k] && a[k]) out[k] = a[k];
      return out;
    }
    case 'sachmat.profileLog':
      // den → záznam: zůstanou oba, u stejného dne místní
      return isObj(a) && isObj(b) ? { ...b, ...a } : undefined;
    case 'sachmat.onlineCounted':
      return Array.isArray(a) && Array.isArray(b) ? [...new Set([...a, ...b])].slice(-300) : undefined;
    case 'sachmat.game':
      return mergeGame(a, b);
    case 'sachmat.puzzleCounter':
      return typeof a === 'number' && typeof b === 'number' ? Math.max(a, b) : undefined;
    case 'sachmat.openingLog': {
      // zahájení z partií: sjednocení bez duplicit, posledních 150
      if (!Array.isArray(a) || !Array.isArray(b)) return undefined;
      const seen = new Map<string, Json>();
      for (const g of [...b, ...a] as Json[]) if (isObj(g) && Array.isArray(g.m)) seen.set(`${g.c}|${(g.m as Json[]).join(' ')}|${g.d}`, g);
      return [...seen.values()].sort((x, y) => (str((x as Obj).d) < str((y as Obj).d) ? -1 : 1)).slice(-150);
    }
    case 'sachmat.archive':
      // archiv partií: sjednocení podle id (u stejné partie verze s rozborem / novější), od nejnovějších tolik,
      // kolik se vejde do limitu jedné položky – celý archiv má každé zařízení u sebe (viz archivesync.ts)
      return mergeSyncedArchive(a, b);
    case 'sachmat.archiveRemoved':
      // odstraněné partie (id → čas): sjednocení, u stejné partie pozdější čas
      return isObj(a) && isObj(b) ? deepMerge(a, b) : undefined;
    case 'sachmat.typicalDone':
      return Array.isArray(a) && Array.isArray(b) ? deepMerge(a, b) : undefined;
    case 'sachmat.mistakesRemoved': {
      // odstraněné pozice z Mých chyb: sjednocení, u stejné pozice pozdější den
      if (!isObj(a) || !isObj(b)) return undefined;
      const out: Obj = { ...a };
      for (const [k, v] of Object.entries(b)) if (typeof v === 'string' && !(typeof out[k] === 'string' && (out[k] as string) >= v)) out[k] = v;
      return out;
    }
    case 'sachmat.ownEndgames': {
      // koncovky z vlastních partií: prohledané partie a nálezy z obou zařízení; u stejného nálezu vyšší počty pokusů
      if (!isObj(a) || !isObj(b)) return undefined;
      const scanned = mergeByKey(isObj(a.scanned) ? a.scanned : {}, isObj(b.scanned) ? b.scanned : {}, (x, y) => Math.max(num(x), num(y)));
      const byId = new Map<string, Obj>();
      for (const e of [...(Array.isArray(a.items) ? a.items : []), ...(Array.isArray(b.items) ? b.items : [])] as Json[]) {
        if (!isObj(e) || typeof e.id !== 'string') continue;
        const prev = byId.get(e.id);
        byId.set(e.id, prev ? { ...e, ...prev, tries: Math.max(num(prev.tries), num(e.tries)), solved: Math.max(num(prev.solved), num(e.solved)) } : e);
      }
      // od nejnovější partie, nejvýš 60 (stejně jako v aplikaci)
      const key = (e: Obj) => str(e.date);
      const items = [...byId.values()].sort((x, y) => (key(x) !== key(y) ? (key(x) > key(y) ? -1 : 1) : str(x.id) < str(y.id) ? -1 : 1)).slice(0, 60);
      return { scanned, items };
    }
    case 'sachmat.firstSteps':
    case 'sachmat.themeStats':
    case 'sachmat.drill':
    case 'sachmat.endgames':
    case 'sachmat.kinds':
    case 'sachmat.kindDays':
    case 'sachmat.puzzles':
    case 'sachmat.technique':
    case 'sachmat.thinking':
    case 'sachmat.bookPos':
    case 'sachmat.changed':
    case 'sachmat.jetu':
    case 'sachmat.fullline':
    case 'sachmat.lineCalc':
    case 'sachmat.themeDays':
    case 'sachmat.precheck':
    case 'sachmat.tiltStats':
    case 'sachmat.usage':
      return isObj(a) && isObj(b) ? counters(a, b) : undefined;
    case 'sachmat.milestonesSeen':
      // medaile, o kterých hráč už ví: sjednocení (ohlášená medaile se na druhém zařízení znovu neohlásí)
      return mergeMilestonesSeen(a, b);
    case 'sachmat.monthSeen':
      // měsíční zpráva, kterou hráč už viděl („YYYY-MM“): platí pozdější měsíc
      return typeof a === 'string' && typeof b === 'string' ? (a > b ? a : b) : undefined;
    case 'sachmat.scan':
    case 'sachmat.lineend': {
      // „Rychlý sken“ a „Jak to skončí?“: součty se sečtou, rekordy platí vyšší, historie kol se sjednotí
      if (!isObj(a) || !isObj(b)) return undefined;
      const merged = counters(a, b) as Obj;
      merged.log = mergeRoundLog(a.log, b.log);
      if (Array.isArray(merged.seen)) merged.seen = merged.seen.slice(-300);
      return merged;
    }
    case 'sachmat.tiltGate':
      // brána po prohře: platí pozdější vyřešení; rozdělaná brána zůstane, jen když patří k novější partii
      return isObj(a) && isObj(b) ? mergeGate(a as unknown as GateState, b as unknown as GateState) : undefined;
    case 'sachmat.rules':
      // moje zásady: platí později upravený výběr
      return isObj(a) && isObj(b) ? (str(b.at) > str(a.at) ? b : a) : undefined;
    case 'sachmat.help':
      // míra pomoci: platí pozdější změna
      return isObj(a) && isObj(b) ? ((str(b.at) || str(b.since)) > (str(a.at) || str(a.since)) ? b : a) : undefined;
    case 'sachmat.cycle': {
      // měsíční plán: běžící cyklus s pozdějším začátkem; uzavřené i zrušené cykly se sjednotí podle začátku
      if (!isObj(a) || !isObj(b)) return undefined;
      const ca = isObj(a.current) ? a.current : null;
      const cb = isObj(b.current) ? b.current : null;
      // běžící plán s pozdějším začátkem; zrušený nebo uzavřený plán je v minulých (viz níže)
      const current = ca && cb ? (str(cb.start) > str(ca.start) ? cb : ca) : (ca ?? cb);
      const past = new Map<string, Json>();
      for (const c of [...(Array.isArray(b.past) ? b.past : []), ...(Array.isArray(a.past) ? a.past : [])]) if (isObj(c)) past.set(str(c.start), c);
      // cyklus uzavřený na jednom zařízení nesmí na druhém dál běžet
      const cur = current && past.has(str(current.start)) ? null : current;
      return { current: cur, at: [str(a.at), str(b.at)].sort().at(-1) ?? '', past: [...past.values()].sort((x, y) => str((x as Obj).start).localeCompare(str((y as Obj).start))).slice(-12) };
    }
    case 'sachmat.defend':
      // „Ubraň horší pozici“: počty pokusů se sečtou, pokusy a viděné pozice se sjednotí (viz defend.ts)
      return mergeDefend(a, b, base);
    case 'sachmat.replays':
      // „Přehraj si zlom znovu“: pokusy u každého momentu se sečtou (viz replay.ts)
      return mergeReplays(a, b, base);
    case 'sachmat.planDay':
      // plán dne: pozdější den; ve stejný den plán sestavený dřív a vyšší počty (viz planDay.ts)
      return mergePlanDay(a, b) as unknown as Json;
    default:
      // nastavení apod.: platí novější změna z jiného zařízení
      return undefined;
  }
}

// ---------- vlastní synchronizace ----------

let running: Promise<boolean> | null = null;
let runningFull = false;
/**
 * Číslo „identity“ synchronizace: zvýší se při každé změně identity zařízení (přihlášení, odhlášení,
 * propojení kódem). Synchronizace, která začala pod starou identitou, po návratu z každého požadavku
 * skončí – nezapíše stažená data po smazání, nepřepíše nová metadata a neodešle data minulého hráče.
 */
let generation = 0;

/**
 * Před změnou identity zařízení: počká na běžící synchronizaci (nejdéle `maxMs`) a zneplatní ji.
 * Co by po té době ještě doběhlo, už nic nezapíše (viz `generation`).
 */
export async function settleSync(maxMs = 10_000): Promise<void> {
  const until = Date.now() + maxMs;
  while (running && Date.now() < until) {
    const left = until - Date.now();
    await Promise.race([running.catch(() => false), new Promise((r) => setTimeout(r, left))]);
  }
  generation++;
}

/**
 * Úplná synchronizace: stáhne změny, sloučí je a odešle vlastní.
 * Vrací true, když se změnila data v tomto zařízení (aplikace je pak musí znovu načíst).
 */
export function syncNow(): Promise<boolean> {
  // běží-li zrovna jen odesílání, úplná synchronizace (se stažením) naváže hned po něm –
  // jinak by se vrátil slib odesílání a stažení by se tiše přeskočilo
  if (running && !runningFull) return running.catch(() => false).then(() => syncNow());
  if (!running) {
    runningFull = true;
    running = doSync(true).finally(() => {
      running = null;
      runningFull = false;
    });
  }
  return running;
}

/** Jen odeslání vlastních změn (bez stahování) – bezpečné kdykoli za běhu aplikace. */
export function pushOnly(): Promise<boolean> {
  running ??= doSync(false).finally(() => (running = null));
  return running;
}

interface PulledItem {
  key: string;
  value: string;
  updatedAt?: string;
}

type PushResult = { saved: string[]; conflicts: string[]; times?: Record<string, string>; rejected?: string[] };

const BASES = 'sachmat.syncBase';
function readBases(): Record<string, string> {
  try {
    const v = JSON.parse(kv.getItem(BASES) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

async function doSync(pull: boolean): Promise<boolean> {
  const m = meta();
  const token = identity()?.token;
  // zařízení odhlášené odjinud: token neplatí, další pokusy nemají smysl (do nového přihlášení)
  if (!m.enabled || !token || isSignedOut()) return false;
  const gen = generation;
  /** identita se mezitím nezměnila (jinak skončit a nic nezapisovat) */
  const alive = () => gen === generation;
  let changedLocal = false;
  // základy počítadel: verze, kterou server naposledy potvrdil nebo poslal
  const bases = readBases();
  let basesDirty = false;
  const setBase = (key: string, value: string) => {
    if (!COUNTER_KEYS.has(key) || bases[key] === value) return;
    bases[key] = value;
    basesDirty = true;
  };
  const saveBases = () => {
    if (!basesDirty) return;
    try {
      kv.setItem(BASES, JSON.stringify(bases));
    } catch {
      /* bez základu se příště vezme vyšší hodnota */
    }
    basesDirty = false;
  };

  // co se tady od poslední synchronizace změnilo
  const items: { key: string; value: string; base?: string }[] = [];
  const skipped: string[] = [];
  for (const k of syncKeys()) {
    const v = kv.getItem(k);
    if (v === null || hash(v) === m.hashes[k]) continue;
    if (v.length > MAX_VALUE) skipped.push(k);
    else items.push({ key: k, value: v, base: m.bases[k] });
  }
  const applySaved = (batch: typeof items, r: PushResult) => {
    // konflikty (změněné mezitím jinde) se sloučí při úplné synchronizaci
    for (const it of batch) {
      if (!r.saved.includes(it.key)) continue;
      m.hashes[it.key] = hash(it.value);
      setBase(it.key, it.value);
      // čas zápisu ze serveru = základ pro příští zápis
      if (r.times?.[it.key]) m.bases[it.key] = r.times[it.key];
    }
    for (const k of r.rejected ?? []) skipped.push(k);
  };

  // Úplná synchronizace: první dávka vlastních změn a stažení cizích jedním požadavkem.
  // Server nejdřív přečte změny z ostatních zařízení a teprve pak zapíše naše; klíč změněný na obou
  // stranách odmítne (konflikt) a pošle svou hodnotu – tady se sloučí a odešle příště.
  const applyPulled = (list: PulledItem[]) => {
    for (const it of list) {
      if (EXCLUDED.has(it.key)) continue;
      const remoteHash = hash(it.value);
      // tuhle verzi ze serveru teď známe – další zápis klíče staví na ní
      if (it.updatedAt) m.bases[it.key] = it.updatedAt;
      // Ozvěna: server vrací hodnotu, kterou toto zařízení samo naposledy odeslalo (nebo už jednou převzalo).
      // Místní hodnota je stejná nebo novější – nesmí se přepsat starší verzí.
      if (remoteHash === m.hashes[it.key]) continue;
      const local = kv.getItem(it.key);
      if (local === null || hash(local) === m.hashes[it.key]) {
        // tady se od poslední synchronizace nic nezměnilo → převezmeme verzi z jiného zařízení
        if (local !== it.value) {
          kv.setItem(it.key, it.value);
          changedLocal = true;
        }
      } else if (hash(local) !== remoteHash) {
        // změněno na obou stranách → sloučit; sloučená verze se níže odešle
        const merged = mergeValue(it.key, local, it.value, bases[it.key]);
        if (merged !== local) {
          kv.setItem(it.key, merged);
          changedLocal = true;
        }
      }
      m.hashes[it.key] = remoteHash;
      // od teď je společným základem verze ze serveru
      setBase(it.key, it.value);
    }
  };

  let rest = items;
  if (pull) {
    const first = items.slice(0, BATCH);
    rest = items.slice(BATCH);
    const since = m.lastPull ?? '';
    const r = await call<PushResult & { serverTime?: string; pulled?: PulledItem[] }>(
      'sync',
      {
        method: 'POST',
        // `since` = společný požadavek (stažení + odeslání); `base` pro starší server, který ho nezná
        body: JSON.stringify({ items: first, since, base: m.lastPull }),
      },
      token,
    );
    if (!alive()) return false;
    let serverTime: string;
    if (typeof r.serverTime === 'string') {
      // Stažené hodnoty server četl před naším zápisem → posuzují se proti stavu před odesláním
      // (jinak by vlastní starší odeslaná verze vypadala jako cizí změna a přepsala novější místní data).
      applyPulled(r.pulled ?? []);
      applySaved(first, r);
      serverTime = r.serverTime;
    } else {
      // starší server společný požadavek nezná (jen uloží, co nekoliduje) → stáhneme zvlášť a zbytek odešleme znovu
      applySaved(first, r);
      const p = await call<{ serverTime: string; items: PulledItem[] }>(`sync?since=${encodeURIComponent(since)}`, {}, token);
      if (!alive()) return false;
      applyPulled(p.items);
      serverTime = p.serverTime;
      rest = [...first.filter((it) => !r.saved.includes(it.key)), ...rest];
    }
    m.lastPull = serverTime;
    // Stažená data se zapsala do úložiště, ale běžící aplikace má v paměti starý stav a prvním uložením
    // by je přepsala. Proto hned skončíme: volající stránku obnoví a zbylé změny se odešlou potom.
    if (changedLocal) {
      saveBases();
      saveMeta(m);
      return true;
    }
  }

  for (let i = 0; i < rest.length; i += BATCH) {
    const batch = rest.slice(i, i + BATCH);
    if (!alive()) return false;
    const r = await call<PushResult>(
      'sync',
      {
        method: 'POST',
        // `base` u položky: verze klíče, kterou zařízení zná; `base` celkově: pro starší server
        body: JSON.stringify({ items: batch, base: m.lastPull }),
      },
      token,
    );
    if (!alive()) return false;
    applySaved(batch, r);
  }
  m.skipped = skipped;
  m.lastOk = new Date().toISOString();
  saveBases();
  saveMeta(m);
  return changedLocal;
}

/**
 * Klíče, jejichž změny ještě nejsou na serveru (porovnání s otisky z poslední synchronizace).
 * Prázdné pole = všechno je odeslané. Při vypnuté synchronizaci jsou neodeslaná všechna data.
 */
export function unsyncedKeys(): string[] {
  const m = meta();
  return syncKeys().filter((k) => {
    const v = kv.getItem(k);
    return v !== null && (!m.enabled || hash(v) !== m.hashes[k]);
  });
}

/** Přihlášené zařízení má synchronizaci vždy zapnutou (data účtu mají být všude aktuální). */
export function ensureAccountSync() {
  if (!identity()?.login) return;
  const m = meta();
  if (m.enabled) return;
  saveMeta({ ...m, enabled: true });
}

/** Volby jen pro toto zařízení, které se při „nahradit daty z účtu“ nemažou. */
const DEVICE_ONLY = new Set(['sachmat.build', 'sachmat.installHint', 'sachmat.pushOff', 'sachmat.seenVersion']);

/**
 * Přihlásí toto zařízení k účtu: převezme identitu, zapne synchronizaci a stáhne data účtu.
 * `replace` = místní data se nejdřív smažou (kromě voleb tohoto zařízení), `merge` = sloučí se s účtem.
 * - Stejný hráč (zařízení odhlášené odjinud, propojené kódem): otisky i základy počítadel platí dál,
 *   takže se sloučí jen to, co se tady od poslední synchronizace změnilo.
 * - Data jiného hráče (`merge`): počítadla se k účtu přičtou celá (základ `{}`), ostatní se sloučí.
 * Vrací, jestli se stažení povedlo (jinak se dotáhne při dalším spuštění).
 */
export async function adoptAccount(
  session: { id: string; name: string; login: string; token: string },
  mode: 'merge' | 'replace',
): Promise<boolean> {
  // rozběhnutá synchronizace patří ke staré identitě: doběhnout (nebo ji zneplatnit) dřív, než se cokoli změní
  await settleSync();
  // nový token: zařízení už není odhlášené
  clearSignedOut();
  const same = identity()?.id === session.id;
  if (mode === 'replace') for (const k of kv.keys()) if (k.startsWith('sachmat.') && !DEVICE_ONLY.has(k)) kv.removeItem(k);
  kv.setItem('sachmat.online', JSON.stringify({ id: session.id, name: session.name, token: session.token, login: session.login }));
  if (mode === 'merge' && same) {
    saveMeta({ ...meta(), enabled: true });
  } else {
    // základy počítadel patřily jinému hráči; přidávaná data se k účtu přičtou od nuly
    if (mode === 'merge') {
      const zero: Record<string, string> = {};
      for (const k of syncKeys()) if (COUNTER_KEYS.has(k)) zero[k] = '{}';
      kv.setItem(BASES, JSON.stringify(zero));
    } else kv.removeItem(BASES);
    // prázdné otisky = místní data se berou jako změněná a sloučí se s daty účtu
    saveMeta({ ...EMPTY, enabled: true, hashes: {}, bases: {}, skipped: [] });
  }
  let ok = true;
  try {
    await syncNow();
  } catch {
    ok = false;
  }
  // nastavení přišlo s účtem; úvodní průvodce se na přihlášeném zařízení už neukazuje
  try {
    const st = JSON.parse(kv.getItem('sachmat.settings') ?? '{}');
    if (!st.onboarded) kv.setItem('sachmat.settings', JSON.stringify({ ...st, onboarded: true }));
  } catch {
    kv.setItem('sachmat.settings', JSON.stringify({ onboarded: true }));
  }
  return ok;
}

/** Zapne synchronizaci na tomto zařízení (případně založí identitu) a odešle data. */
export async function enableSync(): Promise<boolean> {
  if (!identity()) await register('Hráč');
  const m = meta();
  m.enabled = true;
  saveMeta(m);
  const changed = await syncNow();
  if (autoSyncCallback) startAutoSync(autoSyncCallback);
  return changed;
}

export function disableSync() {
  kv.removeItem(BASES);
  saveMeta({ ...EMPTY, hashes: {}, bases: {}, skipped: [] });
}

/** Kód pro propojení dalšího zařízení; hráč s účtem musí zadat heslo. */
export async function createLinkCode(password?: string): Promise<{ code: string; expiresAt: string }> {
  await enableSync();
  return call('link', { method: 'POST', body: JSON.stringify(password ? { password } : {}) });
}

/**
 * Připojí toto zařízení kódem k hráči z jiného zařízení. Identita se převezme,
 * místní data se sloučí s daty z druhého zařízení.
 */
export async function claimLinkCode(code: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/link/claim', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
  } catch {
    throw new ApiError(0, 'Nejsi připojený k internetu.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Chyba ${res.status}`);
  await settleSync();
  clearSignedOut();
  kv.setItem('sachmat.online', JSON.stringify({ id: data.id, name: data.name, token: data.token }));
  // prázdné otisky = všechna místní data se berou jako změněná a sloučí se s daty z druhého zařízení
  saveMeta({ ...EMPTY, enabled: true, hashes: {}, bases: {}, skipped: [] });
  await syncNow();
}

let started = false;
let hiddenAt = 0;

/**
 * Automatická synchronizace: změny se průběžně odesílají. Stahují se při návratu do aplikace –
 * když přijdou data z jiného zařízení, aplikace se znovu načte (onRemoteChange).
 */
export { safeRoute };

let autoSyncCallback: (() => void) | null = null;

export function startAutoSync(onRemoteChange: () => void) {
  // zapamatujeme si, co dělat při změně z jiného zařízení: když hráč zapne synchronizaci až
  // za běhu aplikace (Nastavení), automatika se spustí hned a nečeká na příští spuštění
  autoSyncCallback = onRemoteChange;
  if (started || !syncEnabled()) return;
  started = true;
  const full = () =>
    syncNow()
      .then((changed) => changed && onRemoteChange())
      .catch(() => {});
  const push = () => pushOnly().catch(() => {});
  // Stažení dat z jiného zařízení končí obnovením stránky. Uprostřed partie, úlohy nebo cvičení by hráč
  // přišel o rozdělanou práci, proto se tam jen odešlou vlastní změny a stažení počká na přechod jinam.
  let pullPending = false;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      push();
    } else if (Date.now() - hiddenAt > 15_000) {
      if (safeRoute(location.hash)) full();
      else {
        pullPending = true;
        push();
      }
    }
  });
  window.addEventListener('hashchange', () => {
    // až když hráč dojde na přehledovou obrazovku (ne při přechodu z úlohy rovnou do partie)
    if (!pullPending || !safeRoute(location.hash)) return;
    pullPending = false;
    full();
  });
  setInterval(() => document.visibilityState === 'visible' && push(), 2 * 60_000);
}

/**
 * Jak dlouho od otevření stránky smí start čekat na data z účtu. Podle provozu (prosinec 2026, 620 synchronizací za týden)
 * trvá polovina synchronizací do 0,5 s, tři čtvrtiny do 1,05 s a desetina přes 3 s (první dotaz po pauze budí server i databázi).
 * Vteřina od otevření stačí většině probuzených odpovědí; na spící server se dřív čekalo až 1,8 s s prázdnou obrazovkou.
 * Limit se počítá od otevření stránky, takže čas, který zabralo načtení aplikace, se nečeká podruhé.
 * Kratší limit by start dál zrychlil, ale častěji by data z jiného zařízení dorazila pozdě a stránka by se po zobrazení obnovila.
 */
export const START_SYNC_BUDGET_MS = 1000;

/** kolik z limitu ještě zbývá, když už od otevření stránky uběhlo `elapsedMs` */
export function startSyncWait(elapsedMs: number, budgetMs = START_SYNC_BUDGET_MS): number {
  return Math.max(0, Math.round(budgetMs - elapsedMs));
}

/**
 * Úvodní synchronizace před načtením aplikace. Když nestihne doběhnout do limitu, aplikace se spustí s daty ze zařízení
 * a po jejím dokončení se případně znovu načte (aby nepřepsala novější data starými).
 */
export async function initialSync(onLateChange: () => void, timeoutMs = startSyncWait(typeof performance === 'undefined' ? 0 : performance.now())): Promise<void> {
  if (!syncEnabled()) return;
  let done = false;
  const p = syncNow()
    .catch(() => false)
    .then((changed) => {
      if (done && changed) onLateChange();
      return changed;
    });
  await Promise.race([p, new Promise((r) => setTimeout(r, timeoutMs))]);
  done = true;
}
