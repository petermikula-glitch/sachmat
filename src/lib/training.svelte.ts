// Tréninková data uložená v zařízení: moje chyby (opakování), historie partií,
// úspěšnost témat úloh, výsledky cvičení Strážce a koncovek.
import { kv } from './kv';
import type { MoveReview, MistakeKind } from './coach';
import { tempoStats, troubleStats } from './tempo';
import { critRecord, critStats } from './critical';
import { INTERVALS, schedule, srsReady, type SrsState } from './srs';
import { persist, today, bumpDay } from './store.svelte';
import { dropRemoved, markRemoved, type Removed } from './mistakeutil';
import { applyPlayedDates, insertByDate } from './played';
import { archive } from './archive.svelte';
import { rules } from './rules.svelte';
import { brokenRules } from './teacher';
import { recordUse } from './usage.svelte';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = kv.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// ---------- Moje chyby ----------

export type MistakeSource = 'hra' | 'online' | 'import';

export interface Mistake {
  id: string;
  fen: string;
  played: string;
  playedSan: string;
  best: string;
  bestSan: string;
  bestLine: string[];
  cls: 'mistake' | 'blunder';
  title: string;
  lines: string[];
  source: MistakeSource;
  /** popis původu, např. „proti Petrovi“ */
  from?: string;
  added: string;
  /** krabička Leitnerova systému 0–5 */
  box: number;
  due: string;
  ok: number;
  fail: number;
  /** typ přehlédnutí (Proč jsem to přehlédl?) */
  kind?: MistakeKind;
  /** stav plánovače opakování (FSRS); starší chyby ho nemají a dopočítá se z krabičky */
  srs?: SrsState;
}

/** rozestupy přihrádek (pro zobrazení); skutečný termín počítá plánovač v ./srs */
export { INTERVALS };
// plánovač opakování se načte na pozadí hned při startu
void srsReady();
const MAX_MISTAKES = 400;

/** pozice, které hráč z Mých chyb odstranil (aby se při synchronizaci nevracely z jiného zařízení) */
let removed: Removed = load('sachmat.mistakesRemoved', {});
const stored = load<Mistake[]>('sachmat.mistakes', []);
const kept = dropRemoved(stored, removed);
export const mistakes = $state<Mistake[]>(kept);
// po synchronizaci se mohla odstraněná pozice vrátit z druhého zařízení – uklidíme ji hned při načtení
if (kept.length !== stored.length) persist('sachmat.mistakes', kept);

function saveMistakes() {
  persist('sachmat.mistakes', mistakes);
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Uloží chybu z rozboru tahu jako budoucí úlohu. Vrátí true, když je nová.
 * `played` = den partie u partie rozebrané dodatečně (typ přehlédnutí se započítá do toho dne, ne do dneška).
 */
export function addMistake(r: MoveReview, source: MistakeSource, from?: string, played?: string): boolean {
  if ((r.cls !== 'mistake' && r.cls !== 'blunder') || !r.bestUci || !r.bestSan) return false;
  // pozice bez ohledu na čísla tahů
  const key = r.fenBefore.split(' ').slice(0, 4).join(' ');
  // pozici, kterou hráč dnes sám odstranil, hned znovu nepřidáváme
  if (removed[key] === today()) return false;
  if (mistakes.some((m) => m.fen.split(' ').slice(0, 4).join(' ') === key)) return false;
  mistakes.unshift({
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    fen: r.fenBefore,
    played: r.uci,
    playedSan: r.san,
    best: r.bestUci,
    bestSan: r.bestSan,
    bestLine: r.bestLine.slice(0, 6),
    cls: r.cls,
    title: r.title,
    lines: r.lines,
    source,
    from,
    added: today(),
    box: 0,
    // první opakování až zítra – dnes by si ji ještě pamatoval
    due: addDays(today(), 1),
    ok: 0,
    fail: 0,
    kind: r.kind,
  });
  if (r.kind) logKind(r.kind, played);
  if (mistakes.length > MAX_MISTAKES) mistakes.splice(MAX_MISTAKES);
  saveMistakes();
  return true;
}

export function addMistakes(reviews: (MoveReview | null)[], source: MistakeSource, from?: string, played?: string): number {
  let n = 0;
  for (const r of reviews) if (r && addMistake(r, source, from, played)) n++;
  return n;
}

export function dueMistakes(): Mistake[] {
  const t = today();
  return mistakes.filter((m) => m.due <= t);
}

export function gradeMistake(id: string, success: boolean) {
  const m = mistakes.find((x) => x.id === id);
  if (!m) return;
  if (success) m.ok++;
  else m.fail++;
  schedule(m, success, today());
  saveMistakes();
  bumpDay('mistakes');
  recordUse('chyby');
}

export function removeMistake(id: string) {
  const i = mistakes.findIndex((x) => x.id === id);
  if (i >= 0) {
    removed = markRemoved(removed, mistakes[i].fen, today());
    persist('sachmat.mistakesRemoved', removed);
    mistakes.splice(i, 1);
  }
  saveMistakes();
}

// ---------- Typy přehlédnutí po měsících ----------

/** měsíc (YYYY-MM) → typ → počet */
export const kindLog = $state<Record<string, Partial<Record<MistakeKind, number>>>>(load('sachmat.kinds', {}));

/** den (YYYY-MM-DD) → typ → počet; drží se posledních ~60 dní kvůli týdennímu přehledu */
export const kindDays = $state<Record<string, Partial<Record<MistakeKind, number>>>>(load('sachmat.kindDays', {}));

export function logKind(kind: MistakeKind, date = today()) {
  const month = date.slice(0, 7);
  kindLog[month] ??= {};
  const m = kindLog[month];
  m[kind] = (m[kind] ?? 0) + 1;
  persist('sachmat.kinds', kindLog);
  // přehled po dnech sahá 60 dní zpět od dneška; chyba ze starší (dodatečně rozebrané) partie do něj nepatří
  const old = addDays(today(), -60);
  if (date >= old) {
    kindDays[date] ??= {};
    const d = kindDays[date];
    d[kind] = (d[kind] ?? 0) + 1;
  }
  for (const k of Object.keys(kindDays)) if (k < old) delete kindDays[k];
  persist('sachmat.kindDays', kindDays);
}

/** Co ti tento týden (posledních 7 dní) nejčastěji utíkalo. Null, když se nic neopakovalo aspoň 2×. */
export function weeklyBlindSpot(now = today()): { kind: MistakeKind; n: number; total: number } | null {
  const from = addDays(now, -6);
  const sum: Partial<Record<MistakeKind, number>> = {};
  for (const [day, kinds] of Object.entries(kindDays)) {
    if (day < from || day > now) continue;
    for (const [k, n] of Object.entries(kinds)) sum[k as MistakeKind] = (sum[k as MistakeKind] ?? 0) + (n ?? 0);
  }
  const list = Object.entries(sum)
    .map(([kind, n]) => ({ kind: kind as MistakeKind, n: n ?? 0 }))
    .sort((a, b) => b.n - a.n);
  const total = list.reduce((a, x) => a + x.n, 0);
  return list[0] && list[0].n >= 2 ? { ...list[0], total } : null;
}

/** Součty typů za posledních `months` měsíců (včetně aktuálního), seřazené od nejčastějšího. */
export function kindTotals(months = 3, now = today()): { kind: MistakeKind; n: number }[] {
  const keys: string[] = [];
  const d = new Date(now.slice(0, 7) + '-15T12:00:00');
  for (let i = 0; i < months; i++) {
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    d.setMonth(d.getMonth() - 1);
  }
  const sum: Partial<Record<MistakeKind, number>> = {};
  for (const k of keys) for (const [kind, n] of Object.entries(kindLog[k] ?? {})) sum[kind as MistakeKind] = (sum[kind as MistakeKind] ?? 0) + (n ?? 0);
  return Object.entries(sum)
    .map(([kind, n]) => ({ kind: kind as MistakeKind, n: n ?? 0 }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
}

// ---------- Historie partií ----------

export interface GameRecord {
  /** den, kdy se partie hrála (u importů ze starších verzí den rozboru – ty nemají `dated`) */
  date: string;
  /** 'import' = partie hraná jinde: Lichess, Chess.com i vlastní zápis */
  source: 'hra' | 'online' | 'import';
  /** u partie hrané jinde: `date` je opravdu den partie, takže se počítá do týdenních čísel a vývoje */
  dated?: boolean;
  accuracy: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  moves: number;
  outcome?: 'win' | 'loss' | 'draw';
  label?: string;
  /** aby se stejná partie nezapočítala dvakrát */
  key?: string;
  /** partie proti počítači: s trenérem, nebo naostro (online a import jsou vždy bez pomoci) */
  mode?: 'coach' | 'real';
  /** čas dohrání (ms) – hlídání únavy; u partie hrané jinde jen když je známý (Lichess, Chess.com) */
  at?: number;
  /** chyby a hrubé chyby se změřeným časem na tah a kolik z nich bylo zahraných ve spěchu */
  timedErr?: number;
  fastErr?: number;
  /** vlastní tahy se změřeným časem a z nich zahrané do 5 s (od 0.32) – základ pro porovnání rychlých a pomalých tahů */
  timedMoves?: number;
  fastMoves?: number;
  /** průměrný čas na tah (ms) */
  avgMs?: number;
  /**
   * časová tíseň (od 0.70, jen partie se známým stavem hodin – Lichess, Chess.com): tahy se známým stavem hodin,
   * z nich v tísni a chyby v tísni, rychlé tahy mimo tíseň a chyby v nich, chyby celkem (lib/tempo troubleStats)
   */
  tKnown?: number;
  tLow?: number;
  tLowErr?: number;
  tCalmFast?: number;
  tCalmFastErr?: number;
  tErr?: number;
  /** Moje zásady platné během partie a které z nich partie porušila */
  rules?: string[];
  rulesBroken?: string[];
  /** partie s trenérem: kolikrát Strážce zastavil chybný tah */
  guarded?: number;
  /** rozhodující chvíle (critical.ts): počet, chyby v nich, čas nad nimi a nad klidnými tahy */
  critN?: number;
  critErr?: number;
  critT?: number;
  critMs?: number;
  quietT?: number;
  quietMs?: number;
}

export const history = $state<GameRecord[]>(load('sachmat.history', []));

/**
 * Zapíše partii do historie. Partie z aplikace má dnešní den; partie hraná jinde předá v `rec.date` den,
 * kdy se hrála (a `dated: true`), a zařadí se mezi partie své doby.
 */
export function addGameRecord(
  reviews: (MoveReview | null)[],
  rec: Omit<GameRecord, 'date' | 'accuracy' | 'blunders' | 'mistakes' | 'inaccuracies' | 'moves'> & { date?: string },
  times?: (number | null)[],
  /** stav hodin před vlastními tahy (partie z Lichess / Chess.com) – pro časovou tíseň */
  clock?: { before: (number | null)[]; initialMs: number },
) {
  const mine = reviews.filter((r): r is MoveReview => !!r);
  if (mine.length < 5) return;
  if (rec.key && history.some((h) => h.key === rec.key)) return;
  const tempo = tempoStats(reviews, times);
  const trouble = troubleStats(reviews, times, clock);
  // zásady se hodnotí jen u partií hraných v aplikaci (ne u partií hraných jinde)
  // partie s počítačem předá zásady platné při jejím začátku (prázdný seznam = žádné)
  const given = rec.rules ?? (rec.source !== 'import' ? rules.active : []);
  const active = given.length ? [...given] : null;
  insertByDate(history, {
    ...(active ? { rules: active, rulesBroken: brokenRules(active, reviews, times) } : {}),
    date: today(),
    at: Date.now(),
    ...(tempo ? { timedErr: tempo.errors, fastErr: tempo.fastErrors, avgMs: tempo.avgMs, timedMoves: tempo.timed, fastMoves: tempo.fast } : {}),
    ...(trouble ? { tKnown: trouble.known, tLow: trouble.low, tLowErr: trouble.lowErr, tCalmFast: trouble.calmFast, tCalmFastErr: trouble.calmFastErr, tErr: trouble.errors } : {}),
    ...critRecord(critStats(reviews, times)),
    accuracy: Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length),
    blunders: mine.filter((r) => r.cls === 'blunder').length,
    mistakes: mine.filter((r) => r.cls === 'mistake').length,
    inaccuracies: mine.filter((r) => r.cls === 'inaccuracy').length,
    moves: mine.length,
    ...rec,
    ...(active ? {} : { rules: undefined }),
    // jednoznačný klíč: bez něj by synchronizace sloučila dvě různé partie se stejným dnem, přesností a délkou
    key: rec.key ?? `${today()}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
  });
  if (history.length > 300) history.splice(0, history.length - 300);
  persist('sachmat.history', history);
}

/**
 * Doplní den partie záznamům ze starších verzí (ty mají u partií hraných jinde den rozboru), když ho teď
 * známe: klíč partie → den a případně čas dohrání. Volá se se seznamem partií z Lichess / Chess.com.
 */
export function setPlayedDates(known: ReadonlyMap<string, { date: string; at?: number }>) {
  if (applyPlayedDates(history, known)) persist('sachmat.history', history);
}
// vlastní partie zadané ve starší verzi: den partie je u nich v archivu Moje partie
setPlayedDates(new Map(archive.filter((g) => g.source === 'vlastni').map((g) => [`vlastni-${g.id}`, { date: g.date }])));

// ---------- Témata úloh ----------

export const themeStats = $state<Record<string, { ok: number; fail: number }>>(load('sachmat.themeStats', {}));

/** den → téma → počet úloh (posledních 60 dní) – podle toho se měří, jestli se trénink projevuje v partiích */
export const themeDays = $state<Record<string, Record<string, number>>>(load('sachmat.themeDays', {}));

export function recordThemes(tags: string[], win: boolean) {
  for (const t of tags) {
    themeStats[t] ??= { ok: 0, fail: 0 };
    const s = themeStats[t];
    if (win) s.ok++;
    else s.fail++;
  }
  persist('sachmat.themeStats', themeStats);
  const d = today();
  const day = (themeDays[d] ??= {});
  for (const t of tags) day[t] = (day[t] ?? 0) + 1;
  const old = addDays(d, -60);
  for (const k of Object.keys(themeDays)) if (k < old) delete themeDays[k];
  persist('sachmat.themeDays', themeDays);
}

// ---------- Cvičení Strážce a koncovky ----------

export interface DrillDay {
  ok: number;
  fail: number;
  /** součet časů rozhodnutí v ms */
  ms: number;
}

export const drill = $state<{ days: Record<string, DrillDay>; best: number }>(load('sachmat.drill', { days: {}, best: 0 }));

export function recordDrill(ok: boolean, ms: number) {
  drill.days[today()] ??= { ok: 0, fail: 0, ms: 0 };
  const d = drill.days[today()];
  if (ok) d.ok++;
  else d.fail++;
  d.ms += Math.min(ms, 120_000);
  persist('sachmat.drill', drill);
}

export function saveDrill() {
  persist('sachmat.drill', drill);
}

export const endgameProgress = $state<Record<string, { solved: number; tries: number; bestMoves?: number }>>(
  load('sachmat.endgames', {}),
);

export function recordEndgame(id: string, solved: boolean, moves: number) {
  endgameProgress[id] ??= { solved: 0, tries: 0 };
  const e = endgameProgress[id];
  e.tries++;
  if (solved) {
    e.solved++;
    e.bestMoves = e.bestMoves ? Math.min(e.bestMoves, moves) : moves;
  }
  persist('sachmat.endgames', endgameProgress);
}
