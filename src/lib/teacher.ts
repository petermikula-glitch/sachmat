// Učitel mezi lekcemi: opakování probraných lekcí, osobní zásady, postupné ubírání pomoci,
// měření, jestli se trénink projevuje v partiích, a měsíční cyklus. Čistá logika bez úložiště.
import { rateChange, MIN_GAMES } from './significance';
import type { MistakeKind } from './coach';

// ---------- dny ----------

export function addDaysTo(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86_400_000);
}

// ---------- 1) opakování lekcí ----------

/** po kolika dnech od splnění (a od předchozího opakování) se lekce vrací: 3, 10 a 30 dní od splnění */
export const REVIEW_GAPS = [3, 7, 20];
/** po neúspěšném opakování se lekce vrátí za tolik dní (bez posunu na další krok) */
export const REVIEW_RETRY = 3;
/** opakování = tolik úloh, splněno při aspoň `REVIEW_PASS` správných */
export const REVIEW_COUNT = 3;
export const REVIEW_PASS = 2;

export interface ReviewState {
  status: 'started' | 'passed';
  passedAt?: string;
  /** dny úspěšných opakování */
  reviews?: string[];
  /** den posledního neúspěšného opakování */
  reviewFail?: string;
}

/** Kdy je lekce na řadě k opakování (null = nesplněná, nebo už má všechna opakování za sebou). */
export function reviewDueDate(s: ReviewState | undefined): string | null {
  if (!s || s.status !== 'passed' || !s.passedAt) return null;
  const done = [...new Set(s.reviews ?? [])].sort();
  if (done.length >= REVIEW_GAPS.length) return null;
  const last = done.at(-1) ?? s.passedAt;
  let due = addDaysTo(last, REVIEW_GAPS[done.length]);
  // neúspěch posouvá opakování o pár dní (lekci je potřeba zopakovat dřív, než se zapomene úplně)
  if (s.reviewFail && s.reviewFail > last) due = addDaysTo(s.reviewFail, REVIEW_RETRY);
  return due;
}

/** Lekce na řadě k opakování (nejstarší termín první). */
export function dueReviews(lessons: Record<string, ReviewState>, today: string): { id: string; due: string }[] {
  return Object.entries(lessons)
    .map(([id, s]) => ({ id, due: reviewDueDate(s) }))
    .filter((x): x is { id: string; due: string } => !!x.due && x.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due));
}

/** Zapíše výsledek opakování (mění stav lekce). Vrací true, když bylo úspěšné. */
export function applyReview(s: ReviewState, solved: number, today: string, count = REVIEW_COUNT): boolean {
  const ok = solved >= Math.min(REVIEW_PASS, count);
  if (ok) s.reviews = [...new Set([...(s.reviews ?? []), today])].sort();
  else s.reviewFail = today;
  return ok;
}

// ---------- 2) moje zásady ----------

export type RuleId = 'zpet' | 'krytí' | 'vidlicky' | 'sachy' | 'okenko' | 'mat-soupere' | 'muj-sach' | 'plan' | 'pet-vterin' | 'rozhodnuti';

export interface Rule {
  id: RuleId;
  /** zásada, jak ji hráč čte před partií */
  text: string;
  /** krátce, do věty „porušil jsi zásadu …“ */
  short: string;
  /** typy přehlédnutí, které zásadu porušují */
  kinds: MistakeKind[];
}

export const RULES: Rule[] = [
  { id: 'krytí', text: 'Po každém tahu: která moje figura teď stojí bez ochrany?', short: 'kontrola nekrytých figur', kinds: ['visici'] },
  { id: 'zpet', text: 'Než něco vezmu nebo postoupím figurou: co mi soupeř vezme zpátky?', short: 'co mi soupeř vezme zpátky', kinds: ['visici'] },
  { id: 'vidlicky', text: 'Kam může skočit soupeřův jezdec a dáma – nenapadnou dvě moje figury naráz?', short: 'pozor na vidličky', kinds: ['vidlicka'] },
  { id: 'sachy', text: 'Jaké šachy má soupeř po mém tahu?', short: 'soupeřovy šachy', kinds: ['sach'] },
  { id: 'okenko', text: 'Má můj král okénko? Když ne, hlídám základní řadu.', short: 'okénko pro krále', kinds: ['zakladni-rada'] },
  { id: 'mat-soupere', text: 'Co soupeř hrozí? Nejdřív jeho šachy a braní, pak teprve můj plán.', short: 'co hrozí soupeř', kinds: ['mat'] },
  { id: 'muj-sach', text: 'Než zahraju klidný tah: nemám já šach, braní nebo mat?', short: 'vlastní šachy a braní', kinds: ['prehlednuty-mat', 'prilezitost'] },
  { id: 'plan', text: 'Než táhnu: která moje figura stojí nejhůř a jak ji zlepším?', short: 'plán a nejhorší figura', kinds: ['pozicni'] },
  { id: 'pet-vterin', text: 'Když nejde o vynucený tah, nikdy netáhnu do pěti vteřin.', short: 'netáhnout do pěti vteřin', kinds: [] },
  { id: 'rozhodnuti', text: 'Když je v pozici napětí, dám si čas – tady se partie rozhoduje.', short: 'čas v ostrých pozicích', kinds: [] },
];
export const MAX_RULES = 3;
export const ruleById = (id: string) => RULES.find((r) => r.id === id);

/**
 * Návrh zásad z nejčastějších přehlédnutí (za poslední měsíce) a ze spěchu.
 * Vrací nejvýš `max` id, od nejdůležitější.
 */
export function suggestRules(kinds: { kind: MistakeKind; n: number }[], hastePct: number | null, max = MAX_RULES): RuleId[] {
  const out: RuleId[] = [];
  const add = (id: RuleId) => {
    if (!out.includes(id) && out.length < max) out.push(id);
  };
  if (hastePct !== null && hastePct >= 50) add('pet-vterin');
  for (const { kind, n } of kinds) {
    if (n < 1) continue;
    const r = RULES.find((x) => x.kinds.includes(kind));
    if (r) add(r.id);
  }
  // bez dat: základ proti nepozornosti
  for (const id of ['zpet', 'sachy', 'krytí'] as RuleId[]) add(id);
  return out;
}

interface ReviewLike {
  cls: string;
  kind?: string;
}
/**
 * Které z aktivních zásad partie porušila: chyba nebo hrubá chyba typu, na který zásada míří,
 * a u „pěti vteřin“ chyba zahraná do pěti vteřin.
 */
export function brokenRules(active: string[], reviews: (ReviewLike | null | undefined)[], times?: (number | null | undefined)[]): RuleId[] {
  const out = new Set<RuleId>();
  reviews.forEach((r, i) => {
    if (!r || (r.cls !== 'mistake' && r.cls !== 'blunder')) return;
    for (const id of active) {
      const rule = ruleById(id);
      if (!rule) continue;
      if (rule.kinds.includes(r.kind as MistakeKind)) out.add(rule.id);
      if (rule.id === 'pet-vterin' && typeof times?.[i] === 'number' && (times[i] as number) < 5000) out.add(rule.id);
    }
  });
  return [...out];
}

/** Jak se zásada drží: z posledních partií (se záznamem zásad) kolik ji porušilo. */
export function ruleRecord(history: { rules?: string[]; rulesBroken?: string[] }[], id: string, last = 10): { games: number; broken: number } {
  const games = history.filter((h) => h.rules?.includes(id)).slice(-last);
  return { games: games.length, broken: games.filter((h) => h.rulesBroken?.includes(id)).length };
}

// ---------- 3) míra pomoci ----------

export interface HelpSettings {
  guard: 'off' | 'blunder' | 'mistake';
  evalBar: boolean;
  threatPrompt: boolean;
}

export interface HelpLevel {
  level: number;
  name: string;
  text: string;
  settings: HelpSettings;
}

export const HELP_LEVELS: HelpLevel[] = [
  { level: 0, name: 'Plná pomoc', text: 'Strážce zastaví i obyčejnou chybu, ukazatel hodnocení je vidět a trenér se ptá „Co hrozí?“.', settings: { guard: 'mistake', evalBar: true, threatPrompt: true } },
  { level: 1, name: 'Běžná pomoc', text: 'Strážce zastaví hrubou chybu a trenér se ptá „Co hrozí?“.', settings: { guard: 'blunder', evalBar: false, threatPrompt: true } },
  { level: 2, name: 'Menší pomoc', text: 'Strážce hlídá jen hrubé chyby; na hrozby se díváš sám. Trenér nevyskakuje s pochvalami ani se zásadami zahájení.', settings: { guard: 'blunder', evalBar: false, threatPrompt: false } },
  { level: 3, name: 'Bez Strážce', text: 'Trenér komentuje až zahrané tahy – nic tě nezastaví. Další krok jsou partie naostro.', settings: { guard: 'off', evalBar: false, threatPrompt: false } },
];
export const MAX_HELP = HELP_LEVELS.length - 1;

/** od jakého odhadu síly (Lichess rapid) je výchozí „menší pomoc“ */
export const ADVANCED_STRENGTH = 1500;
export const ADVANCED_HELP = 2;
/** Úroveň pomoci, na kterou se má pokročilému hráči výchozí pomoc snížit; null = nic neměnit. */
export function advancedDefault(strength: number | null, level: number): number | null {
  return strength !== null && strength >= ADVANCED_STRENGTH && level < ADVANCED_HELP ? ADVANCED_HELP : null;
}

/** Úroveň pomoci podle nastavení (nejbližší). */
export function helpLevelOf(s: HelpSettings): number {
  let best = 1;
  let bestScore = -1;
  for (const l of HELP_LEVELS) {
    const score = (l.settings.guard === s.guard ? 2 : 0) + (l.settings.evalBar === s.evalBar ? 1 : 0) + (l.settings.threatPrompt === s.threatPrompt ? 1 : 0);
    if (score > bestScore) {
      best = l.level;
      bestScore = score;
    }
  }
  return best;
}

export interface CoachGame {
  date: string;
  /** čas dohrání (ms) */
  at?: number;
  mode?: string;
  source: string;
  blunders: number;
  /** kolikrát Strážce v partii zastavil hrubou chybu (a hráč tah vzal zpět) */
  guarded?: number;
}

/** kolik partií s trenérem od poslední změny je potřeba k rozhodnutí */
export const HELP_WINDOW = 5;

/** Čas dohrání partie; starší záznamy bez času berou konec dne. */
const playedAt = (g: CoachGame) => g.at ?? Date.parse(g.date + 'T23:59:59');

/**
 * Má učitel pomoc ubrat ('down'), nebo navrhnout vrátit ('up')? Bere jen partie s trenérem dohrané
 * po poslední změně (`sinceAt`, ms) – stejná partie se tak nikdy nepočítá dvakrát.
 * Ubrat: v pěti partiích nejvýš jedna hrubá chyba (i zastavená Strážcem).
 * Vrátit: v pěti partiích na nové úrovni průměrně aspoň 1,5 hrubé chyby.
 */
export function helpDecision(games: CoachGame[], sinceAt: number | null, level: number): 'down' | 'up' | null {
  const recent = games.filter((g) => g.source === 'hra' && (g.mode ?? 'coach') === 'coach' && (sinceAt === null || playedAt(g) > sinceAt)).slice(-HELP_WINDOW);
  if (recent.length < HELP_WINDOW) return null;
  const errors = recent.reduce((n, g) => n + g.blunders + (g.guarded ?? 0), 0);
  if (errors <= 1 && level < MAX_HELP) return 'down';
  if (errors / recent.length >= 1.5 && level > 0) return 'up';
  return null;
}

/** Je hráč připravený na partie naostro? Nejnižší pomoc a dobrá řada. */
export function readyForReal(games: CoachGame[], sinceAt: number | null, level: number): boolean {
  return level >= MAX_HELP && helpDecision(games, sinceAt, level - 1) === 'down';
}

// ---------- 4) projevuje se trénink v partiích? ----------

/** typ přehlédnutí → témata úloh, která ho trénují */
export const KIND_THEMES: Partial<Record<MistakeKind, string[]>> = {
  visici: ['hangingPiece', 'defensiveMove', 'trappedPiece'],
  vidlicka: ['fork'],
  sach: ['discoveredAttack', 'doubleCheck', 'discoveredCheck'],
  mat: ['mateIn1', 'mateIn2', 'backRankMate'],
  'zakladni-rada': ['backRankMate', 'mateIn1'],
  'prehlednuty-mat': ['mateIn1', 'mateIn2', 'mateIn3'],
  prilezitost: ['fork', 'pin', 'skewer', 'discoveredAttack', 'deflection', 'attraction', 'sacrifice'],
};

export interface TransferRow {
  kind: MistakeKind;
  /** přehlédnutí na partii v předchozích 30 dnech a v posledních 30 dnech */
  before: number;
  now: number;
  gamesBefore: number;
  gamesNow: number;
  /** úlohy na téma za posledních 30 dní */
  trained: number;
  /** -1 lepší, 0 stejně, 1 horší */
  trend: -1 | 0 | 1;
}

/**
 * Pro každý typ přehlédnutí: kolik ho bylo na partii za posledních 30 dní proti předchozím 30
 * a kolik úloh na odpovídající témata hráč za posledních 30 dní vyřešil.
 */
export function transferRows(
  kindDays: Record<string, Partial<Record<string, number>>>,
  gameDays: string[],
  themeDays: Record<string, Record<string, number>>,
  today: string,
): TransferRow[] {
  const mid = addDaysTo(today, -29);
  const start = addDaysTo(today, -59);
  const inNow = (d: string) => d >= mid && d <= today;
  const inBefore = (d: string) => d >= start && d < mid;
  const gamesNow = gameDays.filter(inNow).length;
  const gamesBefore = gameDays.filter(inBefore).length;
  const rows: TransferRow[] = [];
  for (const kind of Object.keys(KIND_THEMES) as MistakeKind[]) {
    let a = 0;
    let b = 0;
    for (const [d, ks] of Object.entries(kindDays)) {
      const n = ks[kind] ?? 0;
      if (inNow(d)) b += n;
      else if (inBefore(d)) a += n;
    }
    let trained = 0;
    for (const [d, ts] of Object.entries(themeDays)) if (inNow(d)) for (const t of KIND_THEMES[kind]!) trained += ts[t] ?? 0;
    if (a + b === 0) continue;
    const before = gamesBefore ? a / gamesBefore : 0;
    const now = gamesNow ? b / gamesNow : 0;
    // šipku dostane jen změna větší než běžné kolísání (./significance)
    rows.push({ kind, before, now, gamesBefore, gamesNow, trained, trend: rateChange({ events: a, n: gamesBefore }, { events: b, n: gamesNow }) });
  }
  return rows.sort((x, y) => y.now - x.now || y.before - x.before);
}

/** Dost dat na srovnání: aspoň 8 partií v obou obdobích (se třemi dělá jedna chyba třetinu na partii). */
export const transferReliable = (r: TransferRow) => r.gamesBefore >= MIN_GAMES && r.gamesNow >= MIN_GAMES;

/** Slabina, na kterou trénink nezabírá: hodně úloh na téma, a v partiích se nezlepšuje. */
export function stuckKind(rows: TransferRow[], minTrained = 40): TransferRow | null {
  return rows.find((r) => transferReliable(r) && r.trained >= minTrained && r.trend >= 0 && r.now >= 0.3) ?? null;
}

// ---------- 5) měsíční cyklus ----------

export const CYCLE_DAYS = 28;

export interface Cycle {
  /** den začátku */
  start: string;
  /** zaměření: filtr úloh (id z FILTERS) a jeho název */
  focus: string;
  /** oblast testu, ze které zaměření vzešlo (pro srovnání v kontrolním testu) */
  area?: string;
  label: string;
  /** proč zrovna tohle */
  why: string;
  /** výchozí stav zaměření: úspěšnost v oblasti testu (%) a přehlédnutí na partii */
  base?: { testPct?: number | null; perGame?: number | null };
  /** cyklus uzavřený kontrolním testem (nebo zrušený) */
  closed?: string;
  /** hráč plán ukončil předčasně */
  cancelled?: boolean;
  result?: { testPct?: number | null; perGame?: number | null };
}

/** Týden cyklu (1–4), nebo 5 = čas na kontrolní test. */
export function cycleWeek(c: Cycle, today: string): number {
  return Math.min(5, Math.floor(daysBetween(c.start, today) / 7) + 1);
}

export function cycleDue(c: Cycle | null | undefined, today: string): boolean {
  return !!c && !c.closed && daysBetween(c.start, today) >= CYCLE_DAYS;
}

/** Co dělat v daném týdnu cyklu (krátká věta pro hráče). */
export function cycleWeekText(c: Cycle, week: number): string {
  switch (week) {
    case 1:
      return `Týden 1: poznej slabinu – každý den úlohy na téma ${c.label.toLowerCase()} a jedna partie s trenérem.`;
    case 2:
      return `Týden 2: opakuj – Moje chyby a úlohy na téma ${c.label.toLowerCase()}, v partiích se na tohle vědomě dívej.`;
    case 3:
      return 'Týden 3: přenes to do partií – hraj s menší pomocí nebo naostro a po partii zkontroluj, jestli se chyba neopakuje.';
    case 4:
      return 'Týden 4: upevni – kratší opakování a partie; na konci týdne kontrolní test.';
    default:
      return 'Měsíc je za tebou: udělej kontrolní test a podívej se, co se zlepšilo.';
  }
}

/** oblast testu → filtr úloh, kterým ji měsíc trénovat */
export const AREA_FILTER: Record<string, string> = {
  pozornost: 'pozornost',
  dvojity: 'vidlicka',
  mat: 'mat2',
  kombinace: 'kombinace',
  propocet: 'mezitah',
  koncovka: 'koncovka',
};

/** Úspěšnost v oblasti testu (%), nebo null, když oblast v testu nebyla. */
export function areaPct(d: { areas: Partial<Record<string, { ok: number; n: number }>> } | undefined, area: string): number | null {
  const a = d?.areas[area];
  return a && a.n ? Math.round((a.ok / a.n) * 100) : null;
}

/** Hrubé chyby na partii z posledních (nejvýš deseti) partií. */
export function blundersPerGame(games: { blunders: number }[]): number | null {
  const last = games.slice(-10);
  return last.length >= 3 ? last.reduce((n, g) => n + g.blunders, 0) / last.length : null;
}

/**
 * Návrh zaměření na měsíc: nejslabší oblast posledního testu; bez testu (nebo když je všechno nad 50 %)
 * nejčastější typ přehlédnutí z partií. `filters` jsou názvy filtrů úloh (id → label).
 */
export function suggestCycle(
  diagnosis: { areas: Partial<Record<string, { ok: number; n: number }>> } | undefined,
  weakest: string[],
  topKind: { kind: MistakeKind; n: number } | undefined,
  kindFilter: Partial<Record<MistakeKind, string>>,
  filters: { id: string; label: string }[],
  areaLabel: (a: string) => string,
): Omit<Cycle, 'start' | 'base'> & { area?: string } | null {
  const name = (id: string) => filters.find((f) => f.id === id)?.label.split(':')[0] ?? id;
  const area = weakest.find((a) => AREA_FILTER[a] && filters.some((f) => f.id === AREA_FILTER[a]));
  if (area) {
    const pct = areaPct(diagnosis, area);
    return { focus: AREA_FILTER[area], label: name(AREA_FILTER[area]), why: `V testu ti nejvíc chybí ${areaLabel(area).toLowerCase()}${pct !== null ? ` (${pct} %)` : ''}.`, area };
  }
  const f = topKind ? kindFilter[topKind.kind] : undefined;
  if (topKind && f && filters.some((x) => x.id === f)) return { focus: f, label: name(f), why: `V partiích se ti tohle opakuje nejčastěji (${topKind.n}× za 3 měsíce).` };
  return null;
}

/** Shrnutí cyklu po kontrolním testu. */
export function cycleVerdict(c: Cycle): string {
  const b = c.base ?? {};
  const r = c.result ?? {};
  const parts: string[] = [];
  if (typeof b.testPct === 'number' && typeof r.testPct === 'number')
    parts.push(`v testu ${b.testPct} % → ${r.testPct} %`);
  if (typeof b.perGame === 'number' && typeof r.perGame === 'number')
    parts.push(`hrubé chyby v partiích ${b.perGame.toFixed(1).replace('.', ',')} → ${r.perGame.toFixed(1).replace('.', ',')} na partii`);
  if (!parts.length) return `Zaměření „${c.label}“ je za tebou.`;
  const better = (typeof r.testPct === 'number' && typeof b.testPct === 'number' && r.testPct > b.testPct) || (typeof r.perGame === 'number' && typeof b.perGame === 'number' && r.perGame < b.perGame);
  return `${c.label}: ${parts.join(', ')}. ${better ? 'Zlepšení je vidět.' : 'Zatím bez zlepšení – stojí za to pokračovat i další měsíc.'}`;
}
