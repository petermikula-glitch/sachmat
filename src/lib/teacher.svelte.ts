// Úložiště učitele: moje zásady, míra pomoci a měsíční plán (logika je v ./teacher).
import { advancedDefault, ADVANCED_HELP } from './teacher';
import { persist, settings, saveSettings, today } from './store.svelte';
import { history, kindTotals, kindDays, themeDays } from './training.svelte';
import { hasPlayedDate } from './played';
import { course } from './course.svelte';
import { AREAS, weakestAreas } from './courseutil';
import { FILTERS } from '../content/themes';
import { KIND_FILTER } from './plan';
import { provenHaste } from './tempo';
import {
  HELP_LEVELS,
  MAX_HELP,
  helpDecision,
  helpLevelOf,
  readyForReal,
  suggestRules,
  transferRows,
  suggestCycle,
  areaPct,
  blundersPerGame,
  cycleVerdict,
  type Cycle,
  type TransferRow,
  type RuleId,
} from './teacher';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

// ---------- moje zásady (stav je v ./rules.svelte, aby ho mohla číst historie partií) ----------

/** Návrh zásad z posledních tří měsíců partií. */
export function suggestedRules(): RuleId[] {
  const haste = provenHaste(history.filter((h) => typeof h.timedErr === 'number').slice(-20));
  return suggestRules(kindTotals(3), haste?.pct ?? null, 6);
}

// ---------- projevuje se trénink v partiích? ----------

/** Srovnání posledních 30 dní s předchozími 30 (jen partie se známým dnem hraní). */
export function transferNow(t = today()): TransferRow[] {
  return transferRows(kindDays, history.filter(hasPlayedDate).map((g) => g.date), themeDays, t);
}

// ---------- míra pomoci ----------

export interface HelpState {
  /** automaticky ubírat pomoc podle výsledků */
  auto: boolean;
  /** den poslední změny úrovně */
  since: string | null;
  /** čas poslední změny (ms): počítají se jen partie dohrané po něm */
  sinceAt?: number;
  /** poslední změna, kterou hráč ještě neviděl */
  /** `why: 'strength'` = pomoc ubraná podle odhadu síly (ne podle posledních partií) */
  notice: { date: string; from: number; to: number; kind: 'down' | 'up' | 'real'; why?: 'strength' } | null;
  /** výchozí pomoc už se jednou nastavila podle síly hráče – podruhé se to nedělá (hráč si ji mohl vrátit) */
  byStrength?: boolean;
  /** čas poslední změny (ISO) – synchronizace bere novější */
  at?: string;
}
export const help = $state<HelpState>(load('sachmat.help', { auto: true, since: null, notice: null }));
function saveHelp() {
  help.at = new Date().toISOString();
  persist('sachmat.help', help);
}

export function currentHelpLevel(): number {
  return helpLevelOf({ guard: settings.guard, evalBar: settings.evalBar, threatPrompt: settings.threatPrompt });
}

/** Nastaví úroveň pomoci (mění nastavení partie s trenérem). */
export function setHelpLevel(level: number, by: 'auto' | 'manual' = 'manual') {
  const l = HELP_LEVELS[Math.max(0, Math.min(MAX_HELP, level))];
  settings.guard = l.settings.guard;
  settings.evalBar = l.settings.evalBar;
  settings.threatPrompt = l.settings.threatPrompt;
  saveSettings();
  resetHelpWindow();
  if (by === 'manual') help.notice = null;
  saveHelp();
}

/** Partie pro další rozhodnutí se začnou počítat od teď. */
function resetHelpWindow() {
  help.since = today();
  help.sinceAt = Date.now();
}

/** Od kdy se počítají partie (starší uložený stav má jen den – pak od konce toho dne). */
function helpSinceAt(): number | null {
  return help.sinceAt ?? (help.since ? Date.parse(help.since + 'T23:59:59') : null);
}

export function setHelpAuto(on: boolean) {
  help.auto = on;
  saveHelp();
}

/**
 * Učitel se podívá na posledních pět partií s trenérem: když šly bez hrubých chyb, ubere pomoc
 * (a dá vědět, s možností vrátit); když se hrubé chyby hromadí, navrhne pomoc vrátit (nemění sám).
 * Volá se při otevření úvodní obrazovky.
 */
export function evaluateHelp(strength: number | null = null): void {
  if (!help.auto) return;
  // pokročilý hráč (odhad síly od 1500) nepotřebuje, aby se ho trenér ptal na každou hrozbu: jednou mu pomoc
  // snížíme na „menší“ a dáme vědět, s možností vrátit. Dál už rozhodují jen výsledky partií.
  if (!help.byStrength && advancedDefault(strength, currentHelpLevel()) !== null) {
    const from = currentHelpLevel();
    setHelpLevel(ADVANCED_HELP, 'auto');
    help.byStrength = true;
    help.notice = { date: today(), from, to: ADVANCED_HELP, kind: 'down', why: 'strength' };
    saveHelp();
    return;
  }
  // poprvé (po aktualizaci): počítají se až partie odehrané od teď, nastavení se hned nemění
  if (!help.since && !help.sinceAt) {
    resetHelpWindow();
    saveHelp();
    return;
  }
  const level = currentHelpLevel();
  const since = helpSinceAt();
  const decision = helpDecision(history, since, level);
  if (decision === 'down') {
    setHelpLevel(level + 1, 'auto');
    help.notice = { date: today(), from: level, to: level + 1, kind: 'down' };
    saveHelp();
  } else if (decision === 'up' && help.notice?.kind !== 'up') {
    help.notice = { date: today(), from: level, to: level - 1, kind: 'up' };
    saveHelp();
  } else if (readyForReal(history, since, level) && help.notice?.kind !== 'real') {
    help.notice = { date: today(), from: level, to: level, kind: 'real' };
    saveHelp();
  }
}

export function dismissHelpNotice() {
  // „Teď ne“ u návrhu: znovu se ozve až podle dalších pěti partií
  if (help.notice && help.notice.kind !== 'down') resetHelpWindow();
  help.notice = null;
  saveHelp();
}

/** Vrátí změnu z upozornění (o úroveň zpět). */
export function undoHelpNotice() {
  const n = help.notice;
  if (!n) return;
  if (n.kind === 'down') setHelpLevel(n.from, 'manual');
  else if (n.kind === 'up') setHelpLevel(n.to, 'manual');
  help.notice = null;
  saveHelp();
}

// ---------- měsíční plán ----------

export interface CycleState {
  current: Cycle | null;
  past: Cycle[];
  /** čas poslední změny (ISO) – synchronizace bere běžící plán z novější strany */
  at?: string;
}
export const cycle = $state<CycleState>(load('sachmat.cycle', { current: null, past: [] }));
export function saveCycle() {
  cycle.at = new Date().toISOString();
  persist('sachmat.cycle', cycle);
}
export function startCycle(c: Omit<Cycle, 'start'>) {
  if (cycle.current && !cycle.current.closed) cycle.past = [...cycle.past, { ...cycle.current, closed: today() }].slice(-12);
  cycle.current = { ...c, start: today() };
  saveCycle();
}
export function closeCycle(result: Cycle['result']) {
  if (!cycle.current) return;
  const done: Cycle = { ...cycle.current, closed: today(), result };
  cycle.past = [...cycle.past, done].slice(-12);
  cycle.current = null;
  saveCycle();
  return done;
}
export function cancelCycle() {
  // zrušený plán jde do minulých (s příznakem), ať ho synchronizace nevzkřísí a nezruší jiný plán
  if (cycle.current) cycle.past = [...cycle.past, { ...cycle.current, closed: today(), cancelled: true }].slice(-12);
  cycle.current = null;
  saveCycle();
}

/** Návrh zaměření na další měsíc (z posledního testu, jinak z partií). */
export function proposeCycle() {
  const d = course.diagnosis;
  return suggestCycle(
    d,
    d ? weakestAreas(d) : [],
    kindTotals(3).find((k) => k.kind !== 'pozicni'),
    KIND_FILTER,
    FILTERS,
    (a) => (AREAS.find((x) => x.id === a)?.label ?? a).split(' (')[0],
  );
}

/** Začne měsíční plán podle návrhu; výchozí stav = výsledek oblasti v posledním testu a hrubé chyby v partiích. */
export function beginProposedCycle(): boolean {
  const p = proposeCycle();
  if (!p) return false;
  startCycle({ ...p, base: { testPct: p.area ? areaPct(course.diagnosis, p.area) : null, perGame: blundersPerGame(history.filter(hasPlayedDate)) } });
  return true;
}

/**
 * Po dokončeném testu: když běží měsíční plán aspoň tři týdny, uzavře ho výsledkem testu a vrátí shrnutí.
 * Volá se z obrazovky testu.
 */
export function closeCycleWithTest(): { verdict: string; cycle: Cycle } | null {
  const c = cycle.current;
  if (!c || c.closed) return null;
  if (Math.round((Date.parse(today()) - Date.parse(c.start)) / 86_400_000) < 21) return null;
  const done = closeCycle({ testPct: c.area ? areaPct(course.diagnosis, c.area) : null, perGame: blundersPerGame(history.filter(hasPlayedDate)) });
  return done ? { verdict: cycleVerdict(done), cycle: done } : null;
}
