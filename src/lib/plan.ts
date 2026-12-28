// Denní trenér: osobní denní plán na míru. Čistá logika (bez úložiště), vstupy sbírá ./todayPlan.svelte.ts.
//  1) Kolik minut dnes: nastavení „Délka denního plánu“, nebo automaticky podle toho, kolik hráč
//     v posledních dvou týdnech opravdu trénuje (`planBudget`).
//  2) Co hráč potřebuje: profil potřeb – váhy pilířů pozornost / taktika / propočet / strategie podle cílů
//     hráče a dat z jeho partií (`needsProfile`).
//  3) Sestavení plánu do rozpočtu: rozcvička → hlavní pilíř → druhý pilíř (podle toho, co za posledních
//     7 dní chybělo) → partie → teorie (`dailyPlan`).
import { clearlyWorse, MIN_THEME_TRIES } from './significance';
import type { MistakeKind } from './coach';
import { FILTERS } from '../content/themes';
import { DIAG_MINUTES } from './courseutil';

// ---------- pilíře ----------

export type Pillar = 'pozornost' | 'taktika' | 'propocet' | 'strategie' | 'partie' | 'teorie';
export type TrainPillar = 'pozornost' | 'taktika' | 'propocet' | 'strategie';
/** pořadí zároveň rozhoduje shody (pozornost je hlavní cíl hráče, propočet a strategie chce rozvíjet) */
export const TRAIN_PILLARS: TrainPillar[] = ['pozornost', 'propocet', 'taktika', 'strategie'];

export const PILLAR_LABEL: Record<Pillar, string> = {
  pozornost: 'pozornost',
  taktika: 'taktika',
  propocet: 'propočet',
  strategie: 'strategie',
  partie: 'partie',
  teorie: 'teorie',
};

/** Pilíř cvičení (id z ./exercises a záznamu použití); 'partie' a 'cteni' jsou dny s partií / čtením. */
export const EXERCISE_PILLAR: Record<string, Pillar> = {
  chyby: 'pozornost',
  strazce: 'pozornost',
  jetu: 'pozornost',
  zmena: 'pozornost',
  sken: 'pozornost',
  kontrola: 'pozornost',
  ulohy: 'taktika',
  bourka: 'taktika',
  datel: 'taktika',
  zapis: 'propocet',
  varianta: 'propocet',
  konec: 'propocet',
  propocet: 'propocet',
  obrana: 'propocet',
  plany: 'strategie',
  'najdi-plan': 'strategie',
  hodnoceni: 'strategie',
  typicke: 'strategie',
  hadej: 'strategie',
  kurz: 'teorie',
  cteni: 'teorie',
  partie: 'partie',
};

// ---------- minuty ----------

/**
 * Odhad minut na jednu zapsanou jednotku použití (kolo, úloha, pozice – podle cvičení, viz ./usage.svelte).
 * Hrubé odhady, proto se v aplikaci píšou vždy s „≈“.
 */
export const UNIT_MINUTES: Record<string, number> = {
  chyby: 0.8, // pozice z vlastních chyb
  ulohy: 0.75, // úloha
  zapis: 0.75, // zápis varianty navíc k úloze
  datel: 1, // úloha
  bourka: 3, // kolo (3 minuty)
  kurz: 1, // úloha / test v lekci
  strazce: 3, // kolo (10 rozhodnutí)
  jetu: 4, // kolo (10 pozic)
  zmena: 3, // kolo (8 pozic)
  sken: 2, // kolo
  kontrola: 0, // během partie – čas je v partii
  varianta: 5, // kolo (6 variant)
  konec: 4, // kolo
  propocet: 4, // kolo (kandidáti, šachy a braní, bilance…)
  obrana: 4, // pokus
  plany: 1.5, // úloha
  'najdi-plan': 2, // pozice
  hodnoceni: 1, // pozice
  typicke: 0, // spustí partii – čas je v partii
  hadej: 12, // partie
  repertoar: 1, // varianta
  koncovky: 3, // pokus
  technika: 3, // pokus
};
/** kapitola knížky */
export const READING_MIN = 5;
/** pomalá partie s trenérem včetně krátkého rozboru, když o hráči nic nevíme */
export const DEFAULT_GAME_MIN = 15;

/**
 * Kolik minut trvá hráčova partie s trenérem: medián posledních (nejvýš 10) partií se změřeným časem –
 * vlastní čas × 1,25 (tahy trenéra, přemýšlení nad jeho tahy) + 2 minuty rozbor. Bez dat 15 minut.
 */
export function gameMinutes(recs: { source?: string; avgMs?: number; moves: number }[]): number {
  const xs = recs
    .filter((r) => r.source === 'hra' && typeof r.avgMs === 'number' && r.avgMs > 0 && r.moves > 0)
    .slice(-10)
    .map((r) => ((r.avgMs! * r.moves) / 60_000) * 1.25 + 2)
    .sort((a, b) => a - b);
  if (xs.length < 3) return DEFAULT_GAME_MIN;
  const m = xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2;
  return Math.round(Math.min(40, Math.max(8, m)));
}

/**
 * Odhad minut tréninku za den: ze záznamu použití cvičení (`usageDay`), u starších dnů bez záznamu
 * ze statistik dne. Partie a čtení vždy ze statistik dne.
 */
export function dayMinutes(
  usageDay: Record<string, number> | undefined,
  day: { puzzles?: number; games?: number; drills?: number; reading?: number; mistakes?: number } | undefined,
  gameMin = DEFAULT_GAME_MIN,
): number {
  let m = 0;
  const ids = usageDay ? Object.keys(usageDay) : [];
  if (ids.length) {
    for (const id of ids) m += (UNIT_MINUTES[id] ?? 2) * (Number(usageDay![id]) || 0);
  } else if (day) {
    m += (day.puzzles ?? 0) * 0.75 + (day.drills ?? 0) * 3 + (day.mistakes ?? 0) * 0.8;
  }
  if (day) {
    m += (day.games ?? 0) * gameMin;
    // „Hádej tah“ se počítá i do čtení – už je v záznamu použití
    m += Math.max(0, (day.reading ?? 0) - (usageDay?.hadej ?? 0)) * READING_MIN;
  }
  return m;
}

// ---------- rozpočet ----------

export type PlanLength = 'auto' | 10 | 20 | 30 | 45;
export const PLAN_LENGTHS: PlanLength[] = ['auto', 10, 20, 30, 45];
/** na co se automatický rozpočet zaokrouhlí */
export const AUTO_STEPS = [10, 15, 20, 25, 30, 40];
/** od kolika minut se den počítá jako tréninkový */
const ACTIVE_MIN = 3;

export interface Budget {
  minutes: number;
  auto: boolean;
  /** návrat po aspoň třech dnech bez tréninku – lehčí den */
  comeback: boolean;
  /** tréninkové dny za posledních 14 dní */
  activeDays: number;
  /** obvyklá délka tréninku (medián aktivních dnů), pokud je dost dat */
  typical?: number;
}

export function shiftDay(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function daysBetween(from: string, to: string): number {
  return Math.round((new Date(to + 'T12:00:00').getTime() - new Date(from + 'T12:00:00').getTime()) / 86_400_000);
}

/**
 * Dnešní rozpočet minut. Pevná volba platí, jak je. Automaticky: medián minut v tréninkových dnech za
 * posledních 14 dní (dnešek se nepočítá – plán se během dne nemění) × 1,1 (mírně natáhnout), zaokrouhlený
 * na 10/15/20/25/30/40. Méně než 4 tréninkové dny → 20 minut. Po aspoň třech dnech bez tréninku lehčí
 * „návrat“: nejvýš 15 minut.
 */
export function planBudget(setting: PlanLength | undefined, minutesByDay: Record<string, number>, today: string): Budget {
  const from = shiftDay(today, -14);
  const active = Object.entries(minutesByDay)
    .filter(([d, m]) => d >= from && d < today && m >= ACTIVE_MIN)
    .map(([, m]) => m)
    .sort((a, b) => a - b);
  const typical = active.length >= 4 ? (active.length % 2 ? active[(active.length - 1) / 2] : (active[active.length / 2 - 1] + active[active.length / 2]) / 2) : undefined;
  if (typeof setting === 'number') return { minutes: setting, auto: false, comeback: false, activeDays: active.length, typical };
  const last = Object.entries(minutesByDay)
    .filter(([d, m]) => d < today && m >= ACTIVE_MIN)
    .map(([d]) => d)
    .sort()
    .pop();
  const comeback = !!last && daysBetween(last, today) >= 4;
  let minutes = 20;
  if (typical !== undefined) {
    const want = typical * 1.1;
    minutes = AUTO_STEPS.reduce((best, s) => (Math.abs(s - want) < Math.abs(best - want) || (Math.abs(s - want) === Math.abs(best - want) && s > best) ? s : best), AUTO_STEPS[0]);
  }
  minutes = Math.min(40, Math.max(10, minutes));
  if (comeback) minutes = Math.min(minutes, 15);
  return { minutes, auto: true, comeback, activeDays: active.length, typical: typical === undefined ? undefined : Math.round(typical) };
}

// ---------- profil potřeb ----------

const ATTENTION_KINDS: MistakeKind[] = ['visici', 'vidlicka', 'sach', 'mat', 'zakladni-rada'];
const TACTIC_KINDS: MistakeKind[] = ['prilezitost', 'prehlednuty-mat'];

/** Výchozí váhy podle cílů hráče: chyby z nepozornosti hlavně, pak taktika a propočet, pak strategie. */
export const BASE_WEIGHTS: Record<TrainPillar, number> = { pozornost: 0.34, taktika: 0.24, propocet: 0.24, strategie: 0.18 };

/**
 * Tři šablony plánu podle síly hráče (odhad na stupnici Lichess rapid). Dřív měl plán jedny váhy pro všechny
 * a začátečník dostával „Variantu naráz“ nebo „Plány mistrů“ stejně jako hráč s 1800 (algorithms.md F7.2).
 *  - základ (pod 1000): hlavně pozornost a jednoduchá taktika; bez cvičení na dlouhý propočet a strategii,
 *  - střed (1000–1500, i když síla není známá): dosavadní váhy,
 *  - pokročilý (od 1500): víc propočtu a strategie,
 *  - mistrovský (od 1900, 0.98): hlavně propočet a strategie; bez rozcviček pozornosti pro začínající.
 */
export type PlanTemplate = 'zaklad' | 'stred' | 'pokrocily' | 'mistr';
/** od jaké síly platí mistrovská šablona */
export const MASTER_FROM = 1900;
export function planTemplate(strength: number | null | undefined): PlanTemplate {
  if (typeof strength !== 'number') return 'stred';
  return strength < 1000 ? 'zaklad' : strength >= MASTER_FROM ? 'mistr' : strength >= 1500 ? 'pokrocily' : 'stred';
}
export const TEMPLATE_WEIGHTS: Record<PlanTemplate, Record<TrainPillar, number>> = {
  zaklad: { pozornost: 0.46, taktika: 0.32, propocet: 0.14, strategie: 0.08 },
  stred: BASE_WEIGHTS,
  pokrocily: { pozornost: 0.22, taktika: 0.24, propocet: 0.3, strategie: 0.24 },
  mistr: { pozornost: 0.14, taktika: 0.24, propocet: 0.34, strategie: 0.28 },
};
/** cvičení, která šablona do plánu nezařazuje (v Tréninku jsou dostupná dál) */
export const TEMPLATE_SKIP: Record<PlanTemplate, string[]> = {
  zaklad: ['varianta', 'konec', 'zapis', 'obrana', 'najdi-plan', 'hodnoceni'],
  stred: [],
  pokrocily: [],
  // rychlé rozcvičky očí jsou pro hráče, kteří figury ještě nechávají viset; Strážce a „Taktika, nebo klid?“ zůstávají
  mistr: ['sken', 'zmena'],
};
export const TEMPLATE_LABEL: Record<PlanTemplate, string> = { zaklad: 'základy', stred: 'střední', pokrocily: 'pokročilý', mistr: 'mistrovský' };

/** typ přehlédnutí jako podstatné jméno do krátkých vět („6× nekrytá figura“) */
const KIND_NOUN: Record<MistakeKind, string> = {
  visici: 'nekrytá figura',
  vidlicka: 'přehlédnutá vidlička',
  sach: 'přehlédnutý šach',
  mat: 'mat od soupeře',
  'zakladni-rada': 'mat na základní řadě',
  'prehlednuty-mat': 'přehlédnutý vlastní mat',
  prilezitost: 'nevyužitá taktika',
  pozicni: 'strategická chyba',
};

export interface NeedsInput {
  /** typy přehlédnutí za poslední 3 měsíce */
  kinds: { kind: MistakeKind; n: number }[];
  /** podíl chyb zahraných do pěti vteřin */
  haste?: { pct: number; errors: number };
  /** nejslabší téma úloh */
  /** `note` = slabina změřená na hodnocených úlohách proti průměru (lib/themePerf): „o 110 ± 70 bodů pod tvým průměrem“ */
  weak?: { id: string; label: string; rate: number; note?: string } | null;
  /** propočet ve cvičeních: celá varianta správně (Zapiš variantu, Celá varianta zpaměti) */
  calc?: { rate: number; n: number };
  /** šablona plánu podle síly hráče (výchozí střední) */
  template?: PlanTemplate;
}

export interface NeedsProfile {
  /** váhy pilířů, součet 1 */
  weights: Record<TrainPillar, number>;
  /** pilíře od největší potřeby */
  order: TrainPillar[];
  /** krátké zdůvodnění z dat (bez dat undefined) */
  reason: Partial<Record<TrainPillar, string>>;
}

const topOf = (kinds: NeedsInput['kinds'], of: MistakeKind[]) => kinds.filter((k) => of.includes(k.kind)).sort((a, b) => b.n - a.n)[0];

/**
 * Profil potřeb. Polovina váhy jsou cíle hráče (`BASE_WEIGHTS`), polovina data z partií – podle toho,
 * kolik chyb je (do 10 chyb data váží méně):
 *  - pozornost: nekryté figury, vidličky, šachy, maty soupeře – tím víc, čím víc chyb padá do 5 s
 *    (polovina vždy, zbytek podle podílu spěchu); z přehlédnuté vlastní taktiky ta část, která je ve spěchu,
 *  - taktika: polovina nevyužité vlastní taktiky a přehlédnutého vlastního matu,
 *  - propočet: chyby zahrané po rozmyslu – polovina taktických chyb × podíl chyb po rozmyslu
 *    (bez měření času se počítá půl na půl),
 *  - strategie: strategické chyby × 0,7 (do „strategických“ padá i všechno ostatní, často drobnější).
 * Malé příplatky: spěch ≥ 50 % → pozornost, slabé téma úloh → taktika, slabý propočet ve cvičeních → propočet.
 */
export function needsProfile(n: NeedsInput): NeedsProfile {
  const sum = (of: MistakeKind[]) => n.kinds.filter((k) => of.includes(k.kind)).reduce((a, k) => a + k.n, 0);
  const A = sum(ATTENTION_KINDS);
  const T = sum(TACTIC_KINDS);
  const S = sum(['pozicni']) * 0.7;
  const h = n.haste ? n.haste.pct / 100 : 0.5;
  const data: Record<TrainPillar, number> = {
    pozornost: A * (0.5 + 0.5 * h) + T * h * 0.5,
    taktika: T * 0.5,
    propocet: (A + T) * (1 - h) * 0.5,
    strategie: S,
  };
  const total = Object.values(data).reduce((a, b) => a + b, 0);
  const errors = A + T + sum(['pozicni']);
  const dw = total > 0 ? 0.5 * Math.min(1, errors / 10) : 0;
  const w = {} as Record<TrainPillar, number>;
  const base = TEMPLATE_WEIGHTS[n.template ?? 'stred'];
  for (const p of TRAIN_PILLARS) w[p] = (1 - dw) * base[p] + (total > 0 ? dw * (data[p] / total) : 0);
  if (n.haste && n.haste.pct >= 50) w.pozornost += 0.04;
  if (n.weak && (n.weak.note || n.weak.rate < 0.6)) w.taktika += 0.04;
  if (n.calc && n.calc.n >= 10 && n.calc.rate < 0.6) w.propocet += 0.05;
  const s = Object.values(w).reduce((a, b) => a + b, 0);
  for (const p of TRAIN_PILLARS) w[p] = Math.round((w[p] / s) * 1000) / 1000;

  const reason: NeedsProfile['reason'] = {};
  const ta = topOf(n.kinds, ATTENTION_KINDS);
  if (ta && ta.n >= 2) reason.pozornost = `${ta.n}× ${KIND_NOUN[ta.kind]} za 3 měsíce`;
  else if (n.haste && n.haste.pct >= 50) reason.pozornost = `${n.haste.pct} % chyb do 5 s`;
  const tt = topOf(n.kinds, TACTIC_KINDS);
  if (tt && tt.n >= 2) reason.taktika = `${tt.n}× ${KIND_NOUN[tt.kind]} za 3 měsíce`;
  else if (n.weak?.note) reason.taktika = `${n.weak.label.split(':')[0].toLowerCase()} – ${n.weak.note}`;
  else if (n.weak && n.weak.rate < 0.7) reason.taktika = `${n.weak.label.split(':')[0].toLowerCase()} – úspěšnost ${Math.round(n.weak.rate * 100)} %`;
  if (n.haste && n.haste.pct < 25) reason.propocet = `${100 - n.haste.pct} % chyb až po rozmyslu`;
  else if (n.calc && n.calc.n >= 10 && n.calc.rate < 0.6) reason.propocet = `celá varianta správně jen v ${Math.round(n.calc.rate * 100)} %`;
  const tp = n.kinds.find((k) => k.kind === 'pozicni');
  if (tp && tp.n >= 2) reason.strategie = `${tp.n}× ${KIND_NOUN.pozicni} za 3 měsíce`;

  const order = [...TRAIN_PILLARS].sort((a, b) => w[b] - w[a] || TRAIN_PILLARS.indexOf(a) - TRAIN_PILLARS.indexOf(b));
  return { weights: w, order, reason };
}

// ---------- záznam posledních dnů ----------

/** den → id cvičení (a 'partie', 'cteni') → počet */
export type RecentLog = Record<string, Record<string, number>>;

/** Před kolika dny naposledy (1 = včera); dnešek se nepočítá. Nikdy → Infinity. */
export function daysAgo(log: RecentLog, id: string, today: string): number {
  let best = Infinity;
  for (const [d, ids] of Object.entries(log)) {
    if (d >= today || !((ids?.[id] ?? 0) > 0)) continue;
    best = Math.min(best, daysBetween(d, today));
  }
  return best;
}

/** Ve kolika z posledních `n` dnů (bez dneška) cvičení proběhlo. */
export function daysUsed(log: RecentLog, id: string, today: string, n = 7): number {
  const from = shiftDay(today, -n);
  return Object.entries(log).filter(([d, ids]) => d >= from && d < today && (ids?.[id] ?? 0) > 0).length;
}

/** Minuty po pilířích za posledních `n` dnů (bez dneška). */
export function pillarMinutes(log: RecentLog, today: string, gameMin = DEFAULT_GAME_MIN, n = 7): Record<Pillar, number> {
  const out: Record<Pillar, number> = { pozornost: 0, taktika: 0, propocet: 0, strategie: 0, partie: 0, teorie: 0 };
  const from = shiftDay(today, -n);
  for (const [d, ids] of Object.entries(log)) {
    if (d < from || d >= today || !ids) continue;
    for (const [id, c] of Object.entries(ids)) {
      const p = EXERCISE_PILLAR[id];
      if (!p) continue;
      const unit = id === 'partie' ? gameMin : id === 'cteni' ? READING_MIN : (UNIT_MINUTES[id] ?? 2);
      out[p] += unit * (Number(c) || 0);
    }
  }
  return out;
}

/**
 * Co za posledních 7 dní chybělo: váha pilíře − jeho podíl na minutách tréninkových pilířů.
 * Kladné číslo = pilíř dostal méně, než by měl.
 */
export function deficits(weights: Record<TrainPillar, number>, minutes: Record<Pillar, number>): Record<TrainPillar, number> {
  const total = TRAIN_PILLARS.reduce((a, p) => a + minutes[p], 0);
  const out = {} as Record<TrainPillar, number>;
  for (const p of TRAIN_PILLARS) out[p] = weights[p] - (total > 0 ? minutes[p] / total : 0);
  return out;
}

// ---------- plán ----------

export interface PlanInput {
  dueMistakes: number;
  themeStats: Record<string, { ok: number; fail: number }>;
  /** typy přehlédnutí za poslední měsíce, od nejčastějšího */
  kinds: { kind: MistakeKind; n: number }[];
  today: { puzzles: number; games: number; drills: number; reading: number; guard: number; mistakesDone: number };
  nextChapter?: { id: string; title: string; minutes: number };
  puzzleRating: number;
  /** kurz: lekce, na které hráč je (nebo vstupní test, pokud ho ještě neudělal) */
  lesson?: { id: string; title: string; doneToday: boolean; diagnostic?: boolean };
  /** podíl chyb zahraných ve spěchu (z posledních partií se změřeným časem), pokud je dost dat */
  haste?: { pct: number; errors: number };
  /** pořadové číslo dne – jen na střídání při úplné shodě */
  dayIndex?: number;
  /** splněná lekce, kterou je čas zopakovat (nebo dnes už zopakovaná) */
  lessonReview?: { id: string; title: string; done: boolean };
  /** lekce s jedním úspěšným testem, kterou jde dnes potvrdit druhým (nebo už dnes potvrzená) */
  lessonConfirm?: { id: string; title: string; done: boolean };
  /** slabina, na kterou úlohy nezabírají (hodně úloh na téma, v partiích bez zlepšení) */
  stuck?: { kind: MistakeKind; trained: number };
  /** měsíční plán: zaměření (filtr úloh) a týden */
  cycle?: { focus: string; label: string; week: number };
  /**
   * Cvičení, které míří na nejčastější chybu z partií a podle partií vypadá, že pomáhá („Co ti pomáhá“,
   * ./effect). Dostane místo cvičení na zlozvyk.
   */
  helpful?: { id: string; label: string; href: string; numbers: string; done: boolean };
  /** rozpočet minut (bez něj 20) */
  budget?: number;
  /** návrat po pauze (lehčí den) */
  comeback?: boolean;
  /** délka hráčovy partie s trenérem (minuty) */
  gameMin?: number;
  /** dnešní použití cvičení: id → počet (./usage) */
  used?: Record<string, number>;
  /** posledních ~30 dní (bez dneška): den → id cvičení / 'partie' / 'cteni' → počet */
  recent?: RecentLog;
  /** dnešní datum YYYY-MM-DD (k `recent`) */
  date?: string;
  /** propočet ve cvičeních (Zapiš variantu, Celá varianta zpaměti) */
  calc?: { rate: number; n: number };
  /** téma úloh prokazatelně pod průměrem hráče (lib/themePerf) a věta k němu */
  provenWeak?: { id: string; label: string; note: string };
  /** úplný začátečník s nedokončenými Prvními kroky: další úloha a název okruhu */
  firstSteps?: { id: string; unit: string };
  /** kolik minut hráči trvá jedna úloha (z jeho hodnocených úloh; bez údaje 0,75) – podle toho se počítá čas kroku s úlohami */
  puzzleMin?: number;
  /** odhad síly hráče na stupnici Lichess rapid (null = zatím neznámá) – podle něj se volí šablona plánu */
  strength?: number | null;
  /** hodnocené úlohy (mix naslepo): dní od poslední (null = žádná v záznamu) */
  ratedPuzzles?: { daysSince: number | null };
  /** měřené partie: dní od poslední (null = žádná v záznamu) a kolik partií hráč celkem odehrál */
  rated?: { daysSince: number | null; games: number };
}

/** po kolika dnech bez hodnocené úlohy plán zařadí mix místo úloh na téma (během měsíčního plánu o den později) */
export const MIX_EVERY_DAYS = 2;
/**
 * Je čas na hodnocené úlohy naslepo? Bez údaje (starší volání) ne. Během měsíčního plánu má přednost jeho
 * zaměření: mix přijde až po třech dnech bez hodnocené úlohy a nikdy jako úplně první.
 */
export function ratedMixDue(r: PlanInput['ratedPuzzles'], cycleOn = false): boolean {
  if (!r) return false;
  if (cycleOn) return r.daysSince !== null && r.daysSince >= MIX_EVERY_DAYS + 1;
  return r.daysSince === null || r.daysSince >= MIX_EVERY_DAYS;
}

/** po kolika dnech bez měřené partie ji plán zařadí místo partie s trenérem */
export const MEASURED_EVERY_DAYS = 3;
/** Je čas na měřenou partii? Nováček si nejdřív zahraje aspoň dvě partie s trenérem. */
export function measuredDue(r: PlanInput['rated']): boolean {
  if (!r) return false;
  return r.daysSince === null ? r.games >= 2 : r.daysSince >= MEASURED_EVERY_DAYS;
}

/**
 * Čím se krok plní. Plán se sestaví jednou za den a pak se u každého kroku jen přepočítává, kolik z něj je hotovo –
 * podle toho, co do kroku opravdu patří (úlohy v daném výběru, konkrétní cvičení, konkrétní lekce nebo kapitola),
 * ne podle obecného „dnes jsem něco dělal“.
 */
export type Track =
  /** jmenovitý počet dne (./planDay): úlohy ve výběru `ulohy:<filtr>`, cvičení propočtu `propocet:<typ>`, test lekce `lekce:<id>` */
  | { by: 'count'; key: string }
  /** dokončená kola / úlohy cvičení podle záznamu použití (./usage) */
  | { by: 'use'; ex: string }
  /** rozhodnutí ve Strážci */
  | { by: 'guard' }
  /** zopakované vlastní chyby */
  | { by: 'mistakes' }
  /** dokončený vstupní test kurzu */
  | { by: 'diag' }
  /** opakování splněné lekce / potvrzení lekce druhým testem */
  | { by: 'review'; id: string }
  | { by: 'confirm'; id: string }
  /** přečtená kapitola knížky */
  | { by: 'chapter'; id: string }
  /** dohraná partie; `rated` = musí být měřená (naostro) */
  | { by: 'game'; rated?: boolean }
  /** splněná úloha Prvních kroků */
  | { by: 'first'; id: string };

/** Dnešní stav, ze kterého se počítá splnění kroků (viz `stepProgress`). */
export interface DayCounters {
  /** jmenovité počty dne (úlohy podle výběru, typy cvičení propočtu, testy lekcí) */
  counts: Record<string, number>;
  /** dnešní použití cvičení (./usage) */
  used: Record<string, number>;
  guard: number;
  mistakes: number;
  /** kolik vlastních chyb ještě čeká na zopakování (0 = není co opakovat; krok je tím splněný) */
  mistakesLeft?: number;
  games: number;
  ratedGames: number;
  diagToday: boolean;
  /** lekce dnes zopakované (úspěšně i neúspěšně) a dnes potvrzené druhým testem */
  reviewed: string[];
  confirmed: string[];
  chaptersRead: string[];
  /** splněné úlohy Prvních kroků (id → počet) */
  firstSteps: Record<string, number>;
}

/** Kolik je z kroku hotovo (nejvýš `goal`). Krok bez údaje `track` (starší uložený plán) si nechá, co měl. */
export function stepProgress(step: PlanStep, c: DayCounters): number {
  const t = step.track;
  if (!t) return Math.min(step.goal, step.done);
  const n = (() => {
    switch (t.by) {
      case 'count':
        return c.counts[t.key] ?? 0;
      case 'use':
        return c.used[t.ex] ?? 0;
      case 'guard':
        return c.guard;
      case 'mistakes':
        // nic už nečeká (chyby zopakované na jiném zařízení nebo smazané) → krok nejde dokončit jinak, je hotový
        return c.mistakesLeft === 0 ? step.goal : c.mistakes;
      case 'diag':
        return c.diagToday ? 1 : 0;
      case 'review':
        return c.reviewed.includes(t.id) ? 1 : 0;
      case 'confirm':
        return c.confirmed.includes(t.id) ? 1 : 0;
      case 'chapter':
        return c.chaptersRead.includes(t.id) ? 1 : 0;
      case 'game':
        return t.rated ? c.ratedGames : c.games;
      case 'first':
        return (c.firstSteps[t.id] ?? 0) > 0 ? 1 : 0;
    }
  })();
  return Math.max(0, Math.min(step.goal, n));
}

export interface PlanStep {
  id: string;
  label: string;
  /** proč je krok v plánu */
  why: string;
  minutes: number;
  href: string;
  done: number;
  goal: number;
  pillar?: Pillar;
  /** id cvičení v záznamu použití (./usage), podle kterého se krok plní ('partie', 'cteni' – dny s partií, čtením) */
  ex?: string;
  /** čím se krok plní (viz `Track`) */
  track?: Track;
}

export interface DailyPlan {
  steps: PlanStep[];
  /** jednořádkové shrnutí do záhlaví karty */
  summary: string;
  /** rozpočet minut, podle kterého se plán sestavil */
  budget: number;
  /** součet odhadů kroků */
  total: number;
  main: TrainPillar;
  second?: TrainPillar;
  needs: NeedsProfile;
  /** krok navíc pro „Ještě chvilku?“ po splněném plánu (z další největší potřeby) */
  extra?: PlanStep;
}

/** Úloha, kterou doporučit podle typu přehlédnutí. */
export const KIND_FILTER: Partial<Record<MistakeKind, string>> = {
  visici: 'pozornost',
  vidlicka: 'vidlicka',
  sach: 'odtazeni',
  mat: 'mat2',
  'zakladni-rada': 'mat1',
  'prehlednuty-mat': 'mat2',
  prilezitost: 'kombinace',
};

const KIND_TEXT: Record<MistakeKind, string> = {
  visici: 'necháváš figury bez ochrany',
  vidlicka: 'přehlížíš soupeřovy vidličky',
  sach: 'přehlížíš soupeřovy šachy',
  mat: 'dovoluješ soupeři mat',
  'zakladni-rada': 'dostáváš mat na základní řadě',
  'prehlednuty-mat': 'přehlížíš vlastní mat',
  prilezitost: 'nevyužiješ vlastní taktiku',
  pozicni: 'děláš strategické chyby',
};

export const PUZZLES_GOAL = 8;
export const GUARD_GOAL = 10;
/** o kolik smí plán přetáhnout rozpočet */
export const OVER = 3;

/** Nejslabší téma úloh (úspěšnost) – jen témata s aspoň `min` pokusy. */
export function weakestTheme(themeStats: PlanInput['themeStats'], min = MIN_THEME_TRIES): { id: string; label: string; rate: number } | null {
  const groups: { id: string; label: string; ok: number; n: number }[] = [];
  for (const f of FILTERS) {
    if (!f.themes.length) continue;
    let ok = 0;
    let fail = 0;
    for (const t of f.themes) {
      ok += themeStats[t]?.ok ?? 0;
      fail += themeStats[t]?.fail ?? 0;
    }
    if (ok + fail >= min) groups.push({ id: f.id, label: f.label, ok, n: ok + fail });
  }
  // slabina = téma s úspěšností prokazatelně nižší než ve zbylých tématech dohromady (./significance);
  // nejnižší procento z pár pokusů slabinou není – jedno téma je vždycky „nejhorší“
  const all = groups.reduce((a, g) => ({ ok: a.ok + g.ok, n: a.n + g.n }), { ok: 0, n: 0 });
  let worst: { id: string; label: string; rate: number } | null = null;
  for (const g of groups) {
    if (!clearlyWorse(g, { ok: all.ok - g.ok, n: all.n - g.n }, min)) continue;
    const rate = g.ok / g.n;
    if (!worst || rate < worst.rate) worst = { id: g.id, label: g.label, rate };
  }
  return worst;
}

/** Cvičení, která plán umí nabídnout: id kroku, id v záznamu použití, minuty, cíl. */
interface Drill {
  /** id v záznamu použití (./usage) */
  ex: string;
  label: string;
  href: string;
  minutes: number;
  goal: number;
  why: string;
}

const DRILLS: Record<string, Drill> = {
  sken: { ex: 'sken', label: 'Rychlý sken – jedno kolo', href: '#/trenink/sken', minutes: 2, goal: 1, why: 'Rozcvička očí: rychle najdi nekryté figury obou stran.' },
  zmena: {
    ex: 'zmena',
    label: 'Co se změnilo? – jedno kolo',
    href: '#/trenink/zmena',
    minutes: 3,
    goal: 1,
    why: 'Po každém tahu soupeře: co je nově napadené a co přestal krýt? Základ proti přehlédnutím.',
  },
  strazce: { ex: 'strazce', label: `Strážce: ${GUARD_GOAL} rozhodnutí`, href: '#/trenink/strazce', minutes: 3, goal: GUARD_GOAL, why: 'Je tah bezpečný? Co hrozí? Krátký dril proti nepozornosti.' },
  jetu: {
    ex: 'jetu',
    label: 'Taktika, nebo klid? – jedno kolo',
    href: '#/trenink/jetu',
    minutes: 4,
    goal: 1,
    why: 'Zastav se a rozhodni: je v pozici kombinace, nebo ne? Proti tahům bez rozmyslu.',
  },
  sachy: { ex: 'propocet', label: 'Šachy a braní', href: '#/trenink/propocet/sachy', minutes: 3, goal: 1, why: 'Spočítej všechny šachy a braní – soupeřův šach pak nepřehlédneš.' },
  kandidati: {
    ex: 'propocet',
    label: 'Kandidátní tahy',
    href: '#/trenink/propocet/kandidati',
    minutes: 4,
    goal: 1,
    why: 'Než táhneš, najdi všechny šachy, braní a hrozby – ať ti neuteče vlastní kombinace.',
  },
  bilance: { ex: 'propocet', label: 'Spočítej a ohodnoť', href: '#/trenink/propocet/bilance', minutes: 4, goal: 1, why: 'Dopočítej výměny až do konce a řekni, kdo je na tom lépe.' },
  varianta: {
    ex: 'varianta',
    label: 'Celá varianta zpaměti – jedno kolo',
    href: '#/trenink/propocet/varianta',
    minutes: 5,
    goal: 1,
    why: 'Celou variantu spočítej v hlavě a zahraj naráz – trénink počítání bez posouvání figur.',
  },
  konec: { ex: 'konec', label: 'Jak to skončí? – jedno kolo', href: '#/trenink/propocet/konec', minutes: 4, goal: 1, why: 'Dopočítej variantu do konce a řekni, jak pozice dopadne.' },
  zapis: {
    ex: 'zapis',
    label: 'Zapiš variantu: 3 úlohy',
    href: '#/ulohy?filtr=kombinace&serie=3&zapis=1',
    minutes: 4,
    goal: 3,
    why: 'Nejdřív zapiš celé řešení i s odpověďmi soupeře, pak teprve táhni.',
  },
  obrana: { ex: 'obrana', label: 'Ubraň horší pozici', href: '#/trenink/obrana', minutes: 4, goal: 1, why: 'Bránit se je hlavně počítat: najdi soupeřovy hrozby a nejhouževnatější obranu.' },
  'najdi-plan': {
    ex: 'najdi-plan',
    label: 'Plány mistrů: 3 pozice',
    href: '#/trenink/najdi-plan',
    minutes: 6,
    goal: 3,
    why: 'Z pěšcové struktury odvoď plán – jak hrají mistři.',
  },
  plany: { ex: 'plany', label: 'Vyber plán: 3 úlohy', href: '#/trenink/plany', minutes: 5, goal: 3, why: 'Vyber ze tří plánů ten nejlepší a zjisti proč.' },
  hodnoceni: {
    ex: 'hodnoceni',
    label: 'Hodnocení pozice: 5 pozic',
    href: '#/trenink/hodnoceni',
    minutes: 5,
    goal: 5,
    why: 'Kdo stojí lépe a proč: materiál, král, aktivita, pěšci.',
  },
  bourka: { ex: 'bourka', label: 'Bouřka úloh – 3 minuty', href: '#/trenink/bourka', minutes: 3, goal: 1, why: 'Rychlé vzory: co nejvíc lehkých úloh za 3 minuty.' },
  datel: { ex: 'datel', label: 'Woodpecker: 5 úloh', href: '#/trenink/datel', minutes: 5, goal: 5, why: 'Stejné úlohy dokola, dokud vzory nesedí napoprvé.' },
};

/** zásobníky cvičení pilířů (v pořadí, které se nabízí, když hráč ještě nic nedělal) */
const POOLS: Record<TrainPillar, string[]> = {
  pozornost: ['strazce', 'zmena', 'sken', 'jetu'],
  taktika: ['bourka', 'datel'],
  propocet: ['varianta', 'konec', 'bilance', 'zapis', 'kandidati', 'obrana'],
  strategie: ['najdi-plan', 'plany', 'hodnoceni'],
};

/** cvičení, která mají v plánu id 'strazce' (dřívější krok „návyk“) */
const STRAZCE_IDS = new Set(['strazce', 'zmena', 'jetu']);

/** Sestavení plánu do rozpočtu. */
export function dailyPlan(p: PlanInput): DailyPlan {
  const B = p.budget ?? 20;
  const date = p.date ?? '';
  const recent = p.recent ?? {};
  const G = p.gameMin ?? DEFAULT_GAME_MIN;
  const count = (ex: string) => p.used?.[ex] ?? 0;
  const ago = (id: string) => (date ? daysAgo(recent, id, date) : Infinity);
  /** pořadové číslo dne – na střídání tam, kde záznam použití nerozliší (z `dayIndex`, jinak z data) */
  const dayNo = Math.abs(p.dayIndex ?? (date ? Math.floor(new Date(date + 'T12:00:00').getTime() / 86_400_000) : 0));
  const usedDays = (id: string) => (date ? daysUsed(recent, id, date) : 0);
  // slabina změřená proti průměru má přednost před nejnižší úspěšností
  const weak: NonNullable<NeedsInput['weak']> | null = p.provenWeak ? { ...p.provenWeak, rate: 0 } : weakestTheme(p.themeStats);
  const template = planTemplate(p.strength);
  const skip = new Set(TEMPLATE_SKIP[template]);
  const needs = needsProfile({ kinds: p.kinds, haste: p.haste, weak, calc: p.calc, template });
  const def = deficits(needs.weights, pillarMinutes(date ? recent : {}, date, G));
  const main = needs.order[0];
  /** ostatní pilíře od toho, co za týden nejvíc chybělo */
  const others = TRAIN_PILLARS.filter((x) => x !== main).sort((a, b) => def[b] - def[a] || TRAIN_PILLARS.indexOf(a) - TRAIN_PILLARS.indexOf(b));
  const topKind = p.kinds.find((k) => k.kind !== 'pozicni') ?? p.kinds[0];
  const tacticTop = !!topKind && TACTIC_KINDS.includes(topKind.kind);
  const cycleOn = !!p.cycle && p.cycle.week <= 4 && FILTERS.some((x) => x.id === p.cycle!.focus);
  /** hráč ještě nemá vstupní test */
  const needsDiag = !!p.lesson?.diagnostic;
  // test zabere čtvrt hodiny: do lehkého dne po pauze nepatří, přijde na řadu hned další den
  const diag = needsDiag && !p.comeback;

  type Cand = { step: PlanStep; ex?: string };
  const plan: Cand[] = [];
  const exIn = new Set<string>();
  let total = 0;
  const add = (c: Cand | undefined): boolean => {
    if (!c || (c.ex && exIn.has(c.ex)) || plan.some((x) => x.step.id === c.step.id)) return false;
    if (c.ex && !c.step.ex) c.step.ex = c.ex;
    plan.push(c);
    total += c.step.minutes;
    if (c.ex) exIn.add(c.ex);
    return true;
  };
  // přetáhnout rozpočet (nejvýš o OVER minut) smějí jen hlavní kroky; doplňky se musí vejít; návrat po pauze nepřetahuje
  const over = p.comeback ? 0 : OVER;
  const fits = (m: number, reserve = 0, strict = false) => total + m + reserve <= B + (strict ? 0 : over);
  const room = () => B - total;

  const drillStep = (key: string, id: string, pillar: Pillar, why?: string): Cand => {
    const d = DRILLS[key];
    const done = key === 'strazce' ? p.today.guard : p.used ? count(d.ex) : Math.min(1, p.today.drills);
    // cvičení propočtu sdílejí jeden záznam použití – krok se plní jen svým typem (Šachy a braní ≠ Spočítej a ohodnoť)
    const track = drillTrack(key);
    return { ex: d.ex, step: { id, label: d.label, why: why ?? d.why, minutes: d.minutes, href: d.href, done: Math.min(d.goal, done), goal: d.goal, pillar, track } };
  };
  /** cvičení, které hráč za týden dělal nejméně (pak nejdávněji); při shodě v pořadí seznamu */
  const pickFrom = (keys: string[], prefer: string[] = []): string | undefined => {
    const pool = [...prefer, ...keys.filter((k) => !prefer.includes(k))].filter((k) => keys.includes(k) && !exIn.has(DRILLS[k].ex));
    // Cvičení se střídají podle záznamu použití. Některá ho ale sdílejí (všechny typy propočtu se zapisují jako
    // „propocet“) a vycházela by vždy nastejno – první v seznamu by pak bylo v plánu každý den (začátečník měl
    // „Spočítej a ohodnoť“ 53 dní v řadě). Mezi takovými rozhoduje den: každý den je na řadě další.
    const twins = (k: string) => pool.filter((x) => DRILLS[x].ex === DRILLS[k].ex);
    const turn = (k: string) => {
      const t = twins(k);
      return t.length > 1 ? (t.indexOf(k) - (dayNo % t.length) + t.length) % t.length : 0;
    };
    const rank = (k: string) => [prefer.includes(k) && ago(DRILLS[k].ex) > 1 ? 0 : 1, usedDays(DRILLS[k].ex), -Math.min(99, ago(DRILLS[k].ex)), turn(k), pool.indexOf(k)];
    return pool.sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
      return 0;
    })[0];
  };
  const pick = (pillar: TrainPillar, maxMin = Infinity, prefer: string[] = []) => pickFrom(POOLS[pillar].filter((k) => DRILLS[k].minutes <= maxMin && !skip.has(k)), prefer);

  // ---- úlohy (pozornost / taktika) ----
  const kindIn = (of: MistakeKind[]) => p.kinds.filter((k) => of.includes(k.kind) && k.n >= 2).sort((a, b) => b.n - a.n)[0];
  const puzzleStep = (pillar: TrainPillar, maxMin: number, id = 'ulohy'): Cand => {
    const want = B >= 30 ? 12 : B >= 20 ? PUZZLES_GOAL : 5;
    // čas na úlohu podle hráče: kdo řeší pomalu, dostane méně úloh do stejného času (a krok nehlásí 4 minuty, když trvá 12)
    const perPuzzle = Math.max(0.4, Math.min(2.5, p.puzzleMin ?? UNIT_MINUTES.ulohy));
    const goal = [12, 8, 5].find((g) => g <= want && Math.round(g * perPuzzle) <= maxMin) ?? 5;
    const k = pillar === 'taktika' ? kindIn(TACTIC_KINDS) : kindIn(ATTENTION_KINDS);
    let filterId = 'pozornost';
    let why = 'Základ proti přehlédnutím: všímej si nekrytých figur a soupeřových hrozeb.';
    if (k && KIND_FILTER[k.kind]) {
      filterId = KIND_FILTER[k.kind]!;
      why = `V partiích nejčastěji ${KIND_TEXT[k.kind]} (${k.n}× za poslední 3 měsíce).`;
    } else if (weak?.note) {
      filterId = weak.id;
      why = `Tvoje změřená slabina v úlohách – ${weak.note}.`;
    } else if (weak && weak.rate < 0.7) {
      filterId = weak.id;
      why = `Tvoje nejslabší téma úloh – úspěšnost ${Math.round(weak.rate * 100)} %.`;
    } else if (pillar === 'taktika') {
      filterId = 'kombinace';
      why = 'Vlastní kombinace: odlákání, vlákání, oběti – ať je v partii vidíš.';
    }
    // měsíční plán má přednost: celý měsíc jedno zaměření
    if (cycleOn) {
      filterId = p.cycle!.focus;
      why = `Měsíční plán, týden ${p.cycle!.week} ze 4: zaměření ${p.cycle!.label.toLowerCase()}.`;
    }
    // úlohy na téma jsou trénink bez hodnocení; aby se rating úloh (a s ním úroveň) hýbal, přijde jednou za pár dní mix
    const mix = ratedMixDue(p.ratedPuzzles, cycleOn);
    if (mix) {
      filterId = 'vse';
      why = 'Úlohy naslepo podle tvého ratingu – z nich se počítá tvoje úroveň. Nápověda a přeskočení se počítají jako nevyřešená.';
    }
    const f = FILTERS.find((x) => x.id === filterId)!;
    return {
      ex: 'ulohy',
      step: {
        id,
        label: mix ? `${goal} hodnocených úloh: mix` : `${goal} úloh: ${f.label}`,
        why,
        minutes: Math.max(1, Math.round(goal * perPuzzle)),
        href: `#/ulohy?filtr=${filterId}`,
        done: Math.min(goal, p.today.puzzles),
        goal,
        pillar,
        // jen úlohy z tohoto výběru – Bouřka, Woodpecker, úlohy v kurzu ani jiná témata se sem nepočítají
        track: { by: 'count', key: `ulohy:${filterId}` },
      },
    };
  };

  // ---- návykové cvičení pozornosti ----
  /** slabina, na kterou úlohy nezabírají → cvičení, které pomáhá → typ chyby → spěch → nejméně dělané */
  const habitStep = (): Cand | undefined => {
    if (p.stuck) {
      // úlohy na tohle téma už jdou, v partiích se ale chyba neztrácí: je potřeba ji hlídat během hry
      const k = pickFrom(['zmena', 'jetu'], (p.dayIndex ?? 0) % 2 ? ['zmena'] : ['jetu']);
      if (k)
        return drillStep(k, 'strazce', 'pozornost', `Úloh na tohle téma máš za měsíc ${p.stuck.trained}, a v partiích pořád ${KIND_TEXT[p.stuck.kind]}. Teď je potřeba to hlídat během hry, ne v úlohách.`);
    }
    if (p.helpful && !exIn.has(p.helpful.id))
      return {
        ex: p.helpful.id,
        step: {
          id: 'cviceni',
          label: `${p.helpful.label} – jedno kolo`,
          why: `Míří na to, co ti v partiích utíká nejčastěji, a vypadá to, že pomáhá (${p.helpful.numbers}).`,
          minutes: 4,
          href: p.helpful.href,
          done: p.helpful.done ? 1 : 0,
          goal: 1,
          pillar: EXERCISE_PILLAR[p.helpful.id] ?? 'pozornost',
          track: { by: 'use', ex: p.helpful.id },
        },
      };
    if (topKind?.kind === 'sach' && !exIn.has('propocet')) return drillStep('sachy', 'cviceni', 'pozornost');
    if (p.haste && p.haste.pct >= 50 && !exIn.has('jetu') && ago('jetu') > 1)
      return drillStep('jetu', 'strazce', 'pozornost', `${p.haste.pct} % chyb v partiích hraješ do pěti vteřin. Tady se učíš zastavit: je v pozici kombinace, nebo ne?`);
    const k = pick('pozornost');
    return k ? drillStep(k, STRAZCE_IDS.has(k) ? 'strazce' : 'cviceni', 'pozornost') : undefined;
  };

  const calcWhy = p.haste && p.haste.pct < 25 ? 'Chybuješ i po rozmyslu – nejde o spěch, ale o propočet. Dopočítej variantu až do konce, než sáhneš na figuru.' : undefined;
  const strat = p.kinds.find((k) => k.kind === 'pozicni');
  const stratWhy = strat && strat.n >= 2 ? `Strategické chyby: ${strat.n}× za 3 měsíce. Plán a hodnocení pozice ti pomůžou je nedělat.` : undefined;

  /** krok pilíře z jeho cvičení (u pozornosti návykové cvičení) */
  const pillarStep = (pillar: TrainPillar, id: string, maxMin: number): Cand | undefined => {
    if (pillar === 'pozornost') {
      const h = habitStep();
      return h && h.step.minutes <= maxMin ? h : undefined;
    }
    const prefer = pillar === 'propocet' && tacticTop ? ['kandidati'] : [];
    const k = pick(pillar, maxMin, prefer);
    if (!k) return undefined;
    const why = pillar === 'propocet' && !(k === 'kandidati' && prefer.length) ? (calcWhy ?? DRILLS[k].why) : pillar === 'strategie' ? (stratWhy ?? DRILLS[k].why) : DRILLS[k].why;
    return drillStep(k, id, pillar, why);
  };

  // ---- 1) začátek: vstupní test kurzu, nebo rozcvička ----
  if (diag) {
    add({
      step: {
        id: 'lekce',
        ex: 'kurz',
        label: 'Vstupní test kurzu',
        why: `Test na asi ${DIAG_MINUTES} minut ukáže, co už umíš, a zařadí tě do kurzu na správnou úroveň. Dá se přerušit a dokončit později.`,
        minutes: DIAG_MINUTES,
        href: '#/kurz/test',
        done: p.lesson!.doneToday ? 1 : 0,
        goal: 1,
        pillar: 'teorie',
        track: { by: 'diag' },
      },
    });
  } else if (p.dueMistakes > 0 || p.today.mistakesDone > 0) {
    // moje chyby – nejcennější trénink, protože jsou to moje slepá místa; počet podle rozpočtu
    const goal = Math.min(B >= 30 ? 8 : B >= 20 ? 5 : 3, p.dueMistakes + p.today.mistakesDone);
    add({
      ex: 'chyby',
      step: {
        id: 'chyby',
        label: `Zopakuj své chyby (${goal})`,
        why: 'Pozice z tvých partií, kde jsi chyboval – vracejí se, dokud je nevyřešíš jistě.',
        minutes: Math.max(2, Math.round(goal * UNIT_MINUTES.chyby)),
        href: '#/trenink/chyby',
        done: Math.min(goal, p.today.mistakesDone),
        goal,
        pillar: 'pozornost',
        track: { by: 'mistakes' },
      },
    });
  } else {
    // bez chyb na řadě: krátká rozcvička pozornosti (ne to, co je dnes cvičením, které pomáhá)
    // Strážce patří mezi rozcvičky: je to hlavní cvičení proti nepozornosti, a přesto se hráči v kurzu skoro
    // neobjevoval (lekce měla přednost před druhým krokem pozornosti) – za 60 dní jednou až dvakrát.
    // (mistrovská šablona rychlé rozcvičky očí vynechává – střídá Strážce a „Taktika, nebo klid?“)
    const warm = (template === 'mistr' ? ['strazce', 'jetu'] : ['sken', 'zmena', 'strazce']).filter((x) => !skip.has(x));
    const k = pickFrom(warm.filter((x) => x !== p.helpful?.id)) ?? warm[0];
    add(drillStep(k, 'rozcvicka', 'pozornost', k === 'sken' ? 'Rozcvička: rychle najdi nekryté figury obou stran.' : undefined));
  }

  // úplný začátečník: nejdřív První kroky (tahy figur a pravidla), teprve potom zbytek plánu
  if (p.firstSteps && fits(5))
    add({
      step: {
        id: 'prvni-kroky',
        ex: 'prvni-kroky',
        label: `První kroky: ${p.firstSteps.unit}`,
        why: 'Nejdřív jak chodí figury a základní pravidla – jeden okruh denně stačí.',
        minutes: 5,
        href: `#/prvni-kroky/${p.firstSteps.id}`,
        done: Math.min(1, p.today.drills),
        goal: 1,
        pillar: 'teorie',
        track: { by: 'first', id: p.firstSteps.id },
      },
    });
  // opakování splněné lekce (3, 10 a 30 dní po splnění) – krátké a má svůj den
  if (p.lessonReview && fits(3, 4))
    add({
      step: {
        id: 'opakovani',
        ex: 'kurz',
        label: `Zopakuj lekci: ${p.lessonReview.title}`,
        why: 'Tři krátké úlohy na lekci, kterou už máš za sebou – ať probrané nezapadne.',
        minutes: 3,
        href: `#/kurz/${p.lessonReview.id}/opakovani`,
        done: p.lessonReview.done ? 1 : 0,
        goal: 1,
        pillar: 'teorie',
        track: { by: 'review', id: p.lessonReview.id },
      },
    });
  // potvrzení lekce druhým úspěšným testem (první byl jiný den) – když dnes není opakování jiné lekce
  else if (p.lessonConfirm && fits(8))
    add({
      step: {
        id: 'potvrzeni',
        ex: 'kurz',
        label: `Potvrď lekci: ${p.lessonConfirm.title}`,
        why: 'Jeden test této lekce už máš úspěšně za sebou. Druhým úspěchem v jiný den ji dokončíš – ať je jisté, že to umíš.',
        minutes: 8,
        href: `#/kurz/${p.lessonConfirm.id}`,
        done: p.lessonConfirm.done ? 1 : 0,
        goal: 1,
        pillar: 'teorie',
        track: { by: 'confirm', id: p.lessonConfirm.id },
      },
    });
  const start = plan.length;

  // ---- partie: dnes den na partii? (místo se drží stranou, než se naplní zbytek) ----
  const sinceGame = ago('partie');
  const gameDay = !p.comeback && (B >= 30 || (B >= 20 ? sinceGame >= 2 : sinceGame >= 3));
  const gameFits = gameDay && total + 4 + G <= B + over;
  const reserve = gameFits ? G : 0;

  // ---- 2) hlavní pilíř ----
  /** místo, které hlavní pilíř nechá druhému pilíři (na partii místa vždy dost; jinak menší úlohy) */
  const secondRoom = reserve ? 5 : 0;
  let mainSteps: (Cand | undefined)[];
  if (main === 'pozornost') {
    const h = habitStep();
    if ((p.stuck || p.helpful) && h) {
      // slabina, na kterou úlohy nezabírají, nebo cvičení, které prokazatelně pomáhá: to první, úlohy po něm
      exIn.add(h.ex!);
      const pz = puzzleStep('pozornost', Math.max(4, room() - reserve - secondRoom - h.step.minutes));
      exIn.delete(h.ex!);
      mainSteps = [h, pz];
    } else mainSteps = [puzzleStep('pozornost', Math.max(4, room() - reserve - secondRoom)), h];
  } else if (main === 'taktika') {
    const pz = puzzleStep('taktika', Math.max(4, room() - reserve - secondRoom));
    const second = tacticTop && !exIn.has('propocet') ? drillStep('kandidati', 'cviceni', 'taktika') : pillarStep('taktika', 'taktika', 5);
    mainSteps = [pz, second];
  } else {
    const a = pillarStep(main, main, 8);
    if (a) exIn.add(a.ex!);
    const b = pillarStep(main, `${main}-2`, 6);
    if (a) exIn.delete(a.ex!);
    mainSteps = [a, b];
  }
  // den vstupního testu: test zabere většinu času, hlavní krok jen když se k němu vejde
  if (!diag || (mainSteps[0] && fits(mainSteps[0].step.minutes))) add(mainSteps[0]);
  const mainSecondary = mainSteps[1];

  // ---- 3) druhý pilíř: co za posledních 7 dní nejvíc chybělo ----
  let second: TrainPillar | undefined;
  if (cycleOn && !exIn.has('ulohy') && !(mainSecondary?.ex === 'ulohy')) {
    // měsíční plán: úlohy na zaměření měsíce jsou v plánu vždy
    if (add(puzzleStep('taktika', Math.max(4, room() - reserve)))) second = 'taktika';
  } else {
    for (const x of others) {
      const c =
        x === 'taktika' && !exIn.has('ulohy') && mainSecondary?.ex !== 'ulohy'
          ? puzzleStep('taktika', Math.max(4, Math.min(6, room() - reserve)))
          : pillarStep(x, x === 'pozornost' ? 'strazce' : x, Math.max(2, room() - reserve + over));
      if (!c || c.ex === mainSecondary?.ex || !fits(c.step.minutes, reserve)) continue;
      if (add(c)) {
        second = x;
        break;
      }
    }
  }

  // ---- teorie: lekce kurzu (střídá se se čtením), nebo čtení ----
  const inCourse = !!p.lesson && !needsDiag;
  let theory: PlanStep | undefined;
  if (inCourse) {
    const readDay = !p.lesson!.doneToday && !!p.nextChapter && ago('kurz') === 1 && ago('cteni') > 1;
    theory = readDay
      ? readingStep(p)
      : {
          id: 'lekce',
          ex: 'kurz',
          label: `Lekce: ${p.lesson!.title}`,
          why: 'Výklad, procvičení a test – splněný test otevře další lekci.',
          minutes: 7,
          href: `#/kurz/${p.lesson!.id}`,
          done: p.lesson!.doneToday ? 1 : 0,
          goal: 1,
          pillar: 'teorie',
          // test této lekce (ne opakování jiné lekce ani jedna úloha z procvičování)
          track: { by: 'count', key: `lekce:${p.lesson!.id}` },
        };
  } else if (p.nextChapter && !diag) theory = readingStep(p);
  // den na teorii: v kurzu vždy, jinak když se tři dny nečetlo (nebo je času dost)
  const theoryDay = !!theory && (inCourse || ago('cteni') >= 3 || B >= 30);
  const tryAdd = (c: Cand | undefined, strict = false) => !!c && fits(c.step.minutes, reserve, strict) && add(c);
  // na den teorie má teorie přednost před druhým krokem hlavního pilíře; jindy jen, když se vejde celá
  if (theoryDay) {
    tryAdd(theory && { step: theory });
    tryAdd(mainSecondary);
  } else {
    tryAdd(mainSecondary);
    tryAdd(theory && { step: theory }, true);
  }

  // ---- partie ----
  if (gameFits) {
    // Partie z typické pozice patří ke dni strategie – ale ne každý den a ne místo měřené partie. Dřív měla přednost
    // vždy: hráč, kterému plán denně dává strategii (pokročilá a mistrovská šablona), nedostal měřenou partii nikdy
    // a jeho úroveň se z plánu neměřila; „typická pozice“ mu vyšla 60 dní v řadě.
    const strategic = (main === 'strategie' || second === 'strategie') && !measuredDue(p.rated) && ago('typicke') >= 2;
    add({
      step: strategic
        ? {
            id: 'partie',
            ex: 'partie',
            label: 'Partie z typické pozice',
            why: 'Vyber si typickou pozici, přečti si plán a zkus ho v partii s trenérem provést.',
            minutes: G,
            href: '#/trenink/typicke',
            done: Math.min(1, p.today.games),
            goal: 1,
            pillar: 'partie',
            track: { by: 'game' },
          }
        : measuredDue(p.rated)
          ? {
              id: 'partie',
              ex: 'partie',
              label: 'Měřená partie naostro',
              why: 'Jednou až dvakrát týdně bez pomoci – podle měřených partií se počítá tvoje úroveň.',
              minutes: G,
              href: '#/hra?rezim=naostro',
              done: Math.min(1, p.today.games),
              goal: 1,
              pillar: 'partie',
              // měřená partie: partie s trenérem ji nesplní
              track: { by: 'game', rated: true },
            }
          : {
            id: 'partie',
            ex: 'partie',
            label: 'Partie s trenérem',
            why: 'Hraj pomalu: před každým tahem „Co hrozí? Je můj tah bezpečný?“',
            minutes: G,
            // krok jmenuje režim → okno nové partie ho předvolí, ať je výchozí režim jakýkoli
            href: '#/hra?rezim=trener',
            done: Math.min(1, p.today.games),
            goal: 1,
            pillar: 'partie',
            track: { by: 'game' },
          },
    });
  } else if (gameDay && B <= 15 && !exIn.has('strazce') && fits(3)) {
    // na partii dnes čas není: aspoň kontrola před tahem nanečisto
    add(drillStep('strazce', 'strazce', 'pozornost', 'Na partii dnes není čas – tak aspoň kontrola před tahem nanečisto: je tah bezpečný? Co hrozí?'));
  }

  // ---- zbylé místo: další pilíř podle toho, co chybělo ----
  for (const x of others) {
    if (room() < 3) break;
    if (plan.some((c) => c.step.pillar === x)) continue;
    const c = pillarStep(x, plan.some((c) => c.step.id === x) ? `${x}-2` : x, room());
    if (c && fits(c.step.minutes, 0, true)) add(c);
  }

  // pořadí: začátek → hlavní pilíř → druhý pilíř → partie → teorie
  const head = plan.slice(0, start).map((c) => c.step);
  const body = plan.slice(start);
  const mainIds = new Set(mainSteps.filter(Boolean).map((c) => c!.step.id));
  const rank = (c: Cand) => (mainIds.has(c.step.id) ? 0 : c.step.pillar === 'partie' ? 2 : c.step.pillar === 'teorie' ? 3 : 1);
  const steps = [...head, ...body.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c.step)];
  const sum = steps.reduce((a, s) => a + s.minutes, 0);

  // ---- krok navíc: další největší potřeba, která v plánu není (jinak hlavní) ----
  let extra: PlanStep | undefined;
  for (const x of [...others.filter((o) => !steps.some((s) => s.pillar === o)), main, ...others]) {
    const k = pick(x, 6);
    if (k) {
      extra = drillStep(k, 'navic', x, x === 'propocet' ? calcWhy : x === 'strategie' ? stratWhy : undefined).step;
      break;
    }
  }

  // ---- shrnutí do záhlaví ----
  const reason = needs.reason[main] ?? (main === 'pozornost' ? 'proti přehlédnutím' : undefined);
  const lead = p.comeback ? `Návrat po pauze · ≈ ${sum} min zlehka` : `Dnes ≈ ${sum} min`;
  const focus = diag
    ? steps.length > 1
      ? `nejdřív vstupní test, pak ${PILLAR_LABEL[main]}`
      : 'vstupní test kurzu'
    : `hlavně ${PILLAR_LABEL[main]}${reason ? ` (${reason})` : ''}${second ? `, k tomu ${PILLAR_LABEL[second]}` : steps.some((s) => s.id === 'partie') ? ', k tomu partie' : ''}`;

  return { steps, summary: `${lead} · ${focus}`, budget: B, total: sum, main, second, needs, extra };
}

function readingStep(p: PlanInput): PlanStep {
  return {
    id: 'cteni',
    ex: 'cteni',
    label: `Číst: ${p.nextChapter!.title}`,
    why: 'Kousek teorie denně – plány a zásady, které v úlohách nenajdeš.',
    minutes: Math.min(6, p.nextChapter!.minutes),
    href: `#/knizka/${p.nextChapter!.id}`,
    done: Math.min(1, p.today.reading),
    goal: 1,
    pillar: 'teorie',
    // právě tahle kapitola (slavná partie ani jiná kapitola krok nesplní)
    track: { by: 'chapter', id: p.nextChapter!.id },
  };
}

/** Kroky dnešního plánu (bez shrnutí). */
export function buildPlan(p: PlanInput): PlanStep[] {
  return dailyPlan(p).steps;
}

/** Čím se plní krok daného cvičení (klíč z DRILLS). */
function drillTrack(key: string): Track {
  const d = DRILLS[key];
  return key === 'strazce' ? { by: 'guard' } : d.ex === 'propocet' ? { by: 'count', key: `propocet:${key}` } : { by: 'use', ex: d.ex };
}

/**
 * Jedna věta, čím se krok splní – aby hráč nemusel hádat, proč se krok neodškrtl. Dřív to nebylo vidět nikde:
 * opakování lekce se splní jen třemi úlohami opakování, ne procvičováním; lekce až testem; čtení dočtením.
 */
export function stepHint(s: PlanStep): string {
  const t = s.track;
  const n = (one: string, few: string, many: string) => `${s.goal} ${s.goal === 1 ? one : s.goal < 5 ? few : many}`;
  if (!t) return '';
  switch (t.by) {
    case 'count':
      if (t.key.startsWith('ulohy:')) return `Splní se po ${n('úloze', 'úlohách', 'úlohách')} z tohoto výběru. Počítá se úloha, ve které zahraješ tah – vyřešená i nevyřešená.`;
      if (t.key.startsWith('lekce:')) return 'Splní se dokončeným testem lekce, ať dopadne jakkoli. Čtení výkladu ani procvičování nestačí.';
      return 'Splní se jedním dohraným kolem tohoto cvičení.';
    case 'use':
      return s.goal > 1 ? `Splní se po ${n('úloze', 'úlohách', 'úlohách')} tohoto cvičení.` : 'Splní se jedním dohraným kolem tohoto cvičení.';
    case 'guard':
      return `Splní se po ${n('rozhodnutí', 'rozhodnutích', 'rozhodnutích')} ve Strážci.`;
    case 'mistakes':
      return `Splní se po zopakování ${n('chyby', 'chyb', 'chyb')} – počítá se i ta, která se nepovede.`;
    case 'diag':
      return 'Splní se dokončeným vstupním testem. Dá se přerušit a dokončit později.';
    case 'review':
      return 'Splní se třemi krátkými úlohami opakování, ať dopadnou jakkoli. Procvičování ani test lekce se nepočítají.';
    case 'confirm':
      return 'Splní se úspěšným testem lekce.';
    case 'chapter':
      return 'Splní se dočtením kapitoly do konce (nebo tlačítkem „Označit jako přečtené“).';
    case 'game':
      return t.rated ? 'Splní se dohranou měřenou partií naostro. Partie s trenérem se nepočítá.' : 'Splní se dohranou partií – s trenérem i naostro.';
    case 'first':
      return 'Splní se dokončenou úlohou Prvních kroků.';
  }
}

/** Kolik z kroku zbývá, slovy do lišty a seznamu: „3/12 · zbývá 9“; u kroku na jedno kolo nic (ukazuje se průběh kola). */
export function stepLeft(s: PlanStep): string {
  if (s.goal <= 1) return s.done >= s.goal ? 'hotovo' : '';
  return s.done >= s.goal ? `${s.goal}/${s.goal}` : `${s.done}/${s.goal} · zbývá ${s.goal - s.done}`;
}

/**
 * Náhrada kroku, do kterého se hráči dnes nechce: jiné cvičení ze stejné oblasti, které v plánu ještě není.
 * Vyměnit jdou cvičení a partie; chyby, lekce, čtení a hodnocené úlohy ne (ty jsou v plánu z konkrétního důvodu).
 * `turn` = kolikátá výměna toho kroku dnes – další ťuknutí nabídne další možnost.
 */
export function swapStep(plan: DailyPlan, stepId: string, strength: number | null | undefined, turn = 0): PlanStep | null {
  const s = plan.steps.find((x) => x.id === stepId);
  if (!s || s.done > 0) return null;
  const inPlan = new Set(plan.steps.map((x) => x.href.split('?')[0]));
  if (s.id === 'partie') {
    if (s.track?.by === 'game' && s.track.rated) return null;
    const typical = s.href === '#/trenink/typicke';
    return {
      ...s,
      label: typical ? 'Partie s trenérem' : 'Partie z typické pozice',
      why: typical ? 'Hraj pomalu: před každým tahem „Co hrozí? Je můj tah bezpečný?“' : 'Vyber si typickou pozici, přečti si plán a zkus ho v partii s trenérem provést.',
      href: typical ? '#/hra?rezim=trener' : '#/trenink/typicke',
    };
  }
  const key = Object.keys(DRILLS).find((k) => DRILLS[k].href === s.href);
  const pillar = s.pillar as TrainPillar | undefined;
  if (!key || !pillar || !POOLS[pillar]) return null;
  const skip = new Set(TEMPLATE_SKIP[planTemplate(strength)]);
  // zásobník pilíře; u pozornosti i rozcvičky
  const pool = [...new Set([...POOLS[pillar], ...(pillar === 'pozornost' ? ['sken', 'zmena'] : [])])].filter((k) => k !== key && !skip.has(k) && !inPlan.has(DRILLS[k].href.split('?')[0]));
  if (!pool.length) return null;
  const d = DRILLS[pool[turn % pool.length]];
  const k2 = pool[turn % pool.length];
  return { ...s, label: d.label, why: d.why, minutes: d.minutes, href: d.href, goal: d.goal, done: 0, ex: d.ex, track: drillTrack(k2) };
}

/**
 * Kolik minut hráči trvá jedna úloha: medián odstupů mezi po sobě jdoucími hodnocenými úlohami (jen odstupy do
 * pěti minut – delší znamená přestávku). Bez dvaceti odstupů undefined → plán počítá s 0,75 minuty.
 */
export function puzzleMinutes(times: number[]): number | undefined {
  const gaps: number[] = [];
  const t = [...times].sort((a, b) => a - b).slice(-200);
  for (let i = 1; i < t.length; i++) {
    const g = (t[i] - t[i - 1]) / 60_000;
    if (g > 0.05 && g <= 5) gaps.push(g);
  }
  if (gaps.length < 20) return undefined;
  gaps.sort((a, b) => a - b);
  return Math.round(gaps[Math.floor(gaps.length / 2)] * 100) / 100;
}

/** Splnění plánu 0–1. */
export function planProgress(steps: PlanStep[]): number {
  if (!steps.length) return 0;
  return steps.reduce((a, s) => a + Math.min(1, s.done / s.goal), 0) / steps.length;
}
