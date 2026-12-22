// Měsíční zpráva o pokroku: čísla za měsíc proti předchozímu, nejčastější chyby, nejpoužívanější cvičení
// a co z nich vypadá, že pomáhá, nejslabší místo a 2–3 doporučení na další měsíc. Počítá se v zařízení
// (bez AI, funguje offline). Čistá logika – data dodá obrazovka.
import { rateChange } from './significance';
import type { MistakeKind } from './coach';
import { EXERCISES, exerciseById, KIND_SHORT } from './exercises';
import { effectRows, kindCountByMonth, type EffectGame, type EffectRow } from './effect';
import { usageRanking, type UsageLog } from './usage';

/** nejméně partií v obou měsících, aby srovnání chyb na partii dávalo smysl */
export const MONTH_MIN_GAMES = 5;
/** upozornění na úvodní obrazovce se ukazuje jen v prvních dnech nového měsíce */
export const NOTICE_DAYS = 10;

export interface MonthGame extends EffectGame {
  source: string;
  dated?: boolean;
  accuracy: number;
  mode?: string;
}

type Day = { puzzles?: number; games?: number; drills?: number; reading?: number; mistakes?: number };

export interface MonthInput {
  /** YYYY-MM */
  month: string;
  today: string;
  /** partie se známým dnem hraní */
  games: MonthGame[];
  days: Record<string, Day>;
  /** YYYY-MM → typ přehlédnutí → počet */
  kindLog: Record<string, Partial<Record<MistakeKind, number>>>;
  usage: UsageLog;
  /** týden (pondělí) → rating úloh (pr) a partií (gr) na začátku týdne */
  profileLog: Record<string, { pr?: number; gr?: number }>;
  current: { puzzleRating: number; gameRating: number };
}

export interface MonthSide {
  month: string;
  games: number;
  /** hrubé chyby na partii, přesnost (null = bez partií) */
  blunders: number | null;
  accuracy: number | null;
  puzzles: number;
  /** dny, kdy hráč něco odtrénoval */
  days: number;
  /** typy přehlédnutí, od nejčastějšího */
  kinds: { kind: MistakeKind; n: number }[];
}

export interface KindChange {
  kind: MistakeKind;
  n: number;
  nBefore: number;
  /** na partii (null bez partií) */
  perGame: number | null;
  perGameBefore: number | null;
  /** -1 ubylo, 0 stejně, 1 přibylo (jen když je dost partií v obou měsících; jinak null) */
  trend: -1 | 0 | 1 | null;
}

export interface Recommendation {
  text: string;
  href: string;
  link: string;
}

export interface MonthReport {
  month: string;
  prev: string;
  cur: MonthSide;
  before: MonthSide;
  /** dost partií v obou měsících na srovnání */
  enough: boolean;
  ratings: { puzzle: { from: number; to: number } | null; game: { from: number; to: number } | null };
  kindChanges: KindChange[];
  /** nejpoužívanější cvičení v měsíci */
  topUsed: { id: string; label: string; days: number; count: number }[];
  /** účinek cvičení: měsíc proti předchozímu */
  effects: EffectRow[];
  /** co zůstává nejslabší (nejčastější typ přehlédnutí v měsíci) */
  weakest: { kind: MistakeKind; perGame: number | null; n: number } | null;
  recommendations: Recommendation[];
}

// ---------- měsíce ----------

export const monthOf = (date: string) => date.slice(0, 7);

/** Měsíc posunutý o `n` (i přes přelom roku). */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}
export const prevMonth = (month: string) => shiftMonth(month, -1);

/** První a poslední den měsíce. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const MONTHS_2 = ['lednu', 'únoru', 'březnu', 'dubnu', 'květnu', 'červnu', 'červenci', 'srpnu', 'září', 'říjnu', 'listopadu', 'prosinci'];
/** „prosinec 2026“ */
export const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
/** „v prosinci“ */
export const monthIn = (month: string) => `v ${MONTHS_2[Number(month.slice(5, 7)) - 1]}`;

const isActive = (d: Day | undefined) => !!d && (d.puzzles ?? 0) + (d.games ?? 0) + (d.drills ?? 0) + (d.reading ?? 0) + (d.mistakes ?? 0) > 0;

/** Měsíce, ve kterých je nějaká aktivita (trénink, partie, cvičení), od nejnovějšího. */
export function monthsWithData(i: Pick<MonthInput, 'games' | 'days' | 'usage'>): string[] {
  const set = new Set<string>();
  for (const [d, v] of Object.entries(i.days)) if (isActive(v)) set.add(monthOf(d));
  for (const g of i.games) set.add(monthOf(g.date));
  for (const [d, v] of Object.entries(i.usage)) if (v && Object.values(v).some((n) => n > 0)) set.add(monthOf(d));
  return [...set].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
}

/**
 * Má se na úvodní obrazovce ukázat upozornění na zprávu za minulý měsíc? Jen v prvních `NOTICE_DAYS` dnech
 * měsíce, když v minulém měsíci byla aktivita a hráč zprávu za něj ještě neotevřel. Vrací měsíc zprávy.
 */
export function monthNotice(today: string, seen: string, active: (month: string) => boolean): string | null {
  const prev = prevMonth(monthOf(today));
  if (Number(today.slice(8, 10)) > NOTICE_DAYS) return null;
  if (seen >= prev) return null;
  return active(prev) ? prev : null;
}

// ---------- součty ----------

function side(i: MonthInput, month: string): MonthSide {
  const { from, to } = monthRange(month);
  const games = i.games.filter((g) => g.date >= from && g.date <= to);
  let days = 0;
  let puzzles = 0;
  for (const [d, v] of Object.entries(i.days)) {
    if (d < from || d > to) continue;
    if (isActive(v)) days++;
    puzzles += v?.puzzles ?? 0;
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const kinds = Object.entries(i.kindLog[month] ?? {})
    .map(([kind, n]) => ({ kind: kind as MistakeKind, n: n ?? 0 }))
    .filter((k) => k.n > 0)
    .sort((a, b) => b.n - a.n || a.kind.localeCompare(b.kind));
  return {
    month,
    games: games.length,
    blunders: avg(games.map((g) => g.blunders)),
    accuracy: avg(games.map((g) => g.accuracy)),
    puzzles,
    days,
    kinds,
  };
}

/**
 * Rating na začátku a na konci měsíce z týdenních záznamů profilu: začátek = poslední záznam z týdne,
 * který začal nejpozději prvního, jinak první záznam v měsíci; konec = totéž pro první den dalšího měsíce
 * (u běžícího měsíce aktuální hodnota; u právě skončeného bez takového záznamu taky). Null, když není z čeho počítat.
 */
function ratingChange(i: MonthInput, month: string, field: 'pr' | 'gr', current: number): { from: number; to: number } | null {
  const snaps = Object.entries(i.profileLog)
    .filter(([, s]) => typeof s?.[field] === 'number')
    .sort(([a], [b]) => a.localeCompare(b));
  if (!snaps.length) return null;
  const start = monthRange(month).from;
  const next = monthRange(shiftMonth(month, 1)).from;
  const fromSnap = [...snaps].reverse().find(([k]) => k <= start) ?? snaps.find(([k]) => k >= start && k < next);
  if (!fromSnap) return null;
  const toSnap = [...snaps].reverse().find(([k]) => k <= next && k > fromSnap[0]);
  // u běžícího měsíce platí aktuální stav; u minulého záznam z přelomu měsíců (bez něj, u právě skončeného měsíce,
  // aspoň aktuální stav)
  const recent = monthOf(i.today) <= shiftMonth(month, 1);
  const to = month === monthOf(i.today) ? current : toSnap ? toSnap[1][field]! : recent ? current : null;
  if (to === null) return null;
  return { from: fromSnap[1][field]!, to };
}

const per = (n: number, games: number) => (games ? n / games : null);

// ---------- doporučení ----------

const KIND_ADVICE: Partial<Record<MistakeKind, { ex: string; why: string }>> = {
  visici: { ex: 'sken', why: 'pár sekund na pozici a najdi všechny nekryté figury' },
  vidlicka: { ex: 'zmena', why: 'po každém tahu soupeře: co je nově napadené' },
  sach: { ex: 'zmena', why: 'všímej si, kam se soupeř dostal a jaké má šachy' },
  mat: { ex: 'strazce', why: 'před tahem se zeptej, co hrozí tvému králi' },
  'zakladni-rada': { ex: 'strazce', why: 'hlídej okénko pro krále a soupeřovy šachy' },
  'prehlednuty-mat': { ex: 'jetu', why: 'nauč se poznat, kdy v pozici je kombinace' },
  prilezitost: { ex: 'jetu', why: 'nauč se poznat, kdy v pozici je kombinace' },
  pozicni: { ex: 'najdi-plan', why: 'plány z mistrovských partií' },
};


function recommend(r: Omit<MonthReport, 'recommendations'>): Recommendation[] {
  const out: Recommendation[] = [];
  const blocked = new Set(r.effects.filter((e) => e.verdict === 'no-effect').map((e) => e.id));
  // 1) nejslabší místo → cvičení, které na něj míří (co pomáhá má přednost, co nezabírá se nenabízí)
  if (r.weakest) {
    const k = r.weakest.kind;
    const helping = r.effects.find((e) => e.verdict === 'helps' && exerciseById(e.id)?.targets.includes(k));
    const advice = KIND_ADVICE[k];
    const pick = helping ? exerciseById(helping.id) : advice && !blocked.has(advice.ex) ? exerciseById(advice.ex) : EXERCISES.find((e) => e.targets.includes(k) && !blocked.has(e.id) && e.id !== 'kontrola' && e.id !== 'zapis');
    if (pick)
      out.push({
        text: helping
          ? `Nejčastěji ti utíká: ${KIND_SHORT[k]}. Pokračuj v cvičení „${pick.label}“ – vypadá to, že pomáhá.`
          : `Nejčastěji ti utíká: ${KIND_SHORT[k]}. Zařaď 2–3× týdně cvičení „${pick.label}“${advice && pick.id === advice.ex ? ` (${advice.why})` : ''}.`,
        href: pick.href,
        link: pick.label,
      });
  }
  // 2) málo partií → bez nich nejde poznat, jestli trénink zabírá
  if (r.cur.games < MONTH_MIN_GAMES)
    out.push({ text: 'Odehraj aspoň dvě partie týdně – bez partií nejde poznat, jestli se trénink projevuje.', href: '#/hra', link: 'Hrát partii' });
  // 3) přibylo hrubých chyb, nebo jich je hodně → zpomalit
  else if (r.cur.blunders !== null && (r.cur.blunders >= 1.5 || (r.enough && r.before.blunders !== null && r.cur.blunders > r.before.blunders + 0.15)))
    out.push({
      text: 'Hrubých chyb je pořád hodně. Před každým tahem: šachy, braní, hrozby – a nikdy netáhni do pěti vteřin.',
      href: '#/trenink/zasady',
      link: 'Moje zásady',
    });
  // 4) málo dní tréninku
  if (r.cur.days < 8) out.push({ text: 'Trénuj pravidelně: kratší trénink 3–4 dny v týdnu udělá víc než jeden dlouhý.', href: '#/', link: 'Dnešní plán' });
  // 5) cvičení, které nezabírá
  const stuck = r.effects.find((e) => e.verdict === 'no-effect');
  if (stuck && out.length < 3) out.push({ text: `„${stuck.label}“ zatím v partiích nezabírá – zkus ho vystřídat jiným cvičením na stejnou slabinu.`, href: '#/trenink', link: 'Trénink' });
  // 6) jinak: pokračovat a zkusit partie s menší pomocí
  if (out.length < 2) out.push({ text: 'Drž tempo a zkus víc partií naostro – tam se ukáže, co si opravdu pamatuješ.', href: '#/hra?rezim=naostro', link: 'Hrát naostro' });
  return out.slice(0, 3);
}

// ---------- celá zpráva ----------

export function buildMonthReport(i: MonthInput): MonthReport {
  const month = i.month;
  const prev = prevMonth(month);
  const cur = side(i, month);
  const before = side(i, prev);
  const enough = cur.games >= MONTH_MIN_GAMES && before.games >= MONTH_MIN_GAMES;

  const kindsAll = new Set<MistakeKind>([...cur.kinds.map((k) => k.kind), ...before.kinds.map((k) => k.kind)]);
  const kindChanges: KindChange[] = [...kindsAll]
    .map((kind) => {
      const n = cur.kinds.find((k) => k.kind === kind)?.n ?? 0;
      const nBefore = before.kinds.find((k) => k.kind === kind)?.n ?? 0;
      const perGame = per(n, cur.games);
      const perGameBefore = per(nBefore, before.games);
      let trend: KindChange['trend'] = null;
      if (enough && perGame !== null && perGameBefore !== null) {
        // „ubylo / přibylo“ jen u změny větší než běžné kolísání (./significance)
        trend = rateChange({ events: nBefore, n: before.games }, { events: n, n: cur.games });
      }
      return { kind, n, nBefore, perGame, perGameBefore, trend };
    })
    .sort((a, b) => b.n - a.n || b.nBefore - a.nBefore);

  const { from, to } = monthRange(month);
  const topUsed = usageRanking(i.usage, from, to)
    .slice(0, 5)
    .map((u) => ({ ...u, label: exerciseById(u.id)?.label ?? u.id }));

  const effects = effectRows(
    { games: i.games, kindCount: kindCountByMonth(i.kindLog), usage: i.usage },
    monthRange(prev),
    monthRange(month),
  ).filter((e) => topUsed.some((u) => u.id === e.id) || e.verdict === 'helps');

  const w = kindChanges.find((k) => k.kind !== 'pozicni' && k.n > 0) ?? kindChanges.find((k) => k.n > 0);
  const weakest = w ? { kind: w.kind, perGame: w.perGame, n: w.n } : null;

  const base = {
    month,
    prev,
    cur,
    before,
    enough,
    ratings: {
      puzzle: ratingChange(i, month, 'pr', i.current.puzzleRating),
      game: ratingChange(i, month, 'gr', i.current.gameRating),
    },
    kindChanges,
    topUsed,
    effects,
    weakest,
  };
  return { ...base, recommendations: recommend(base) };
}
