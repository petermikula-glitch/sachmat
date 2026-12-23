// Profil hráče: odhad úrovně a vývoj v čase. Šest dovedností počítá lib/skills.
// Čistá logika bez přístupu k úložišti – data dodá obrazovka Profil.
import { outsideEstimate, outsideLabel, type OutsideRating } from './outsideRating';
import type { IllustrationName } from '../content/illustrations';
import { hasPlayedDate } from './played';
import { meanChange, rateChange, ratingChange, NO_REAL_CHANGE, MIN_RATED_GAMES, MIN_RATED_PUZZLES, MIN_GAMES, PUZZLE_RATING_NOISE, GAME_RATING_NOISE, type Direction } from './significance';

export interface LevelGame {
  date: string;
  accuracy: number;
  blunders: number;
  mistakes: number;
  moves: number;
  source: 'hra' | 'online' | 'import';
  mode?: 'coach' | 'real';
  /** u partie hrané jinde: `date` je den partie (jinak den rozboru – do vývoje v čase se nepočítá) */
  dated?: boolean;
}

export interface LevelInput {
  today: string;
  puzzleRating: number;
  puzzlesDone: number;
  gameRating: number;
  /** počet partií započítaných do odhadu ratingu z partií */
  ratedGames: number;
  diagnosisRating?: number;
  /** směrodatná chyba přizpůsobivého testu (od 0.31); s ní je `diagnosisRating` na stupnici ratingu úloh */
  diagnosisSe?: number;
  /** den testu (YYYY-MM-DD) – starší test váží míň */
  diagnosisDate?: string;
  /** rating z Lichess / Chess.com (lib/outsideRating) – skutečné partie proti lidem */
  outside?: OutsideRating | null;
  history: LevelGame[];
  themeStats: Record<string, { ok: number; fail: number }>;
  /** cvičení pozornosti (Strážce, Rychlý sken, Taktika, nebo klid?, Co se změnilo?): součet za posledních 14 dní */
  guard: { ok: number; fail: number };
  thinking: { threatAsked: number; threatOk: number; whyAsked: number; whyOk: number };
  evalQuiz: { total: number; points: number };
  /** strategické úlohy „Vyber plán“: správně napoprvé / celkem zkoušených */
  plans: { ok: number; total: number };
  /** repertoár zahájení: průměrná krabička (0–6) a počet naučených variant */
  repertoire: { cards: number; avgBox: number; total: number };
  openingMistakes: number;
  endgames: { mastered: number; total: number };
  technique: { ok: number; tries: number };
  course: { passed: number; total: number };
}

export type SkillId = 'pozornost' | 'taktika' | 'propocet' | 'strategie' | 'zahajeni' | 'koncovky';

export const TIERS: { from: number; name: string; desc: string }[] = [
  { from: 0, name: 'Začátečník', desc: 'Znáš pravidla a učíš se nenechávat figury zadarmo.' },
  { from: 800, name: 'Hráč pro radost', desc: 'Vidíš jednoduché hrozby, ale v partii ještě často něco přehlédneš.' },
  { from: 1100, name: 'Mírně pokročilý', desc: 'Základní taktika ti jde; rozhoduje, kolik hrubých chyb v partii uděláš.' },
  { from: 1400, name: 'Pokročilý', desc: 'Počítáš krátké varianty a hraješ podle plánu.' },
  { from: 1700, name: 'Zkušený hráč', desc: 'Jistá taktika, znalost typických plánů a koncovek.' },
  { from: 2000, name: 'Silný hráč', desc: 'Hluboký propočet a poziční cit.' },
];

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (ok: number, n: number) => (n ? (ok / n) * 100 : 0);
const cz1 = (v: number) => v.toFixed(1).replace('.', ',');

// ---------- odhad síly (0.26): jedna stupnice, vždy rozsah ----------
// Stupnice je Lichess rapid. Každý zdroj (partie naostro, úlohy naslepo, test) dává vlastní odhad a k němu
// dvě nejistoty: statistickou (málo výkonů) a nejistotu převodu na společnou stupnici (ta se s dalšími
// výkony nezmenšuje). Zdroje se spojí váženým průměrem podle přesnosti – špatně ukotvený zdroj váží málo sám
// od sebe, žádné ručně nastavené váhy.

/**
 * O kolik bývá rating úloh vyšší než síla v partii (úlohy jsou bez času a ví se, že v pozici něco je).
 * Změřeno 23. 12. 2026 na 2 773 hráčích Lichess s ustáleným ratingem rapid i úloh (docs/kalibrace/ulohy-partie.md):
 * rozdíl není stálý – roste s ratingem úloh. Dřív tu byl odhad 300 ± 150 pro všechny.
 * Dvojice [rating úloh, rozdíl]; mezi body se interpoluje, mimo rozsah platí krajní hodnota.
 */
export const PUZZLE_OFFSET_CURVE: readonly (readonly [number, number])[] = [
  [1000, 190],
  [1350, 200],
  [1650, 245],
  [1950, 275],
  [2250, 355],
  [2550, 470],
];
export function puzzleOffset(puzzleRating: number): number {
  const c = PUZZLE_OFFSET_CURVE;
  if (!(puzzleRating > c[0][0])) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (puzzleRating <= c[i][0]) {
      const [x0, y0] = c[i - 1];
      const [x1, y1] = c[i];
      return Math.round(y0 + ((y1 - y0) * (puzzleRating - x0)) / (x1 - x0));
    }
  }
  return c[c.length - 1][1];
}
/** rozdíl pro hráče kolem 1900 – jen jako orientační číslo do textů */
export const PUZZLE_OFFSET = 275;
/**
 * Nejistota toho rozdílu – mezi hráči se liší. Změřená odchylka při daném ratingu úloh je 232; z ní asi 100 dělá
 * nepřesnost obou ratingů ve vzorku (odchylka do 110 u každého), na rozdíl mezi hráči zbývá kolem 210.
 */
export const PUZZLE_OFFSET_SD = 210;
/** nejistota převodu ratingu proti soupeřům v aplikaci na lidskou stupnici (soupeři nejsou změření proti lidem) */
export const BOT_SCALE_SD = 250;
/** nejistota výsledku vstupního / kontrolního testu včetně převodu */
export const TEST_SD = 200;

export type StrengthSourceId = 'games' | 'puzzles' | 'test' | 'outside';

export interface StrengthSource {
  id: StrengthSourceId;
  label: string;
  /** počet výkonů za zdrojem (u testu 1) */
  n: number;
  /** odhad síly z tohoto zdroje na společné stupnici */
  mid: number;
  /** celková nejistota (směrodatná odchylka) */
  sd: number;
  /** jen statistická část nejistoty – ta rozhoduje, jestli je změna v čase skutečná */
  sdStat: number;
}

export interface Strength {
  /** střed odhadu (zaokrouhlený na desítky) */
  rating: number;
  /** 0 = žádná data (jen výchozí hodnota), 1 = hrubý odhad, 2 = užší rozsah */
  confidence: 0 | 1 | 2;
  /** rozsah, ve kterém síla nejspíš leží (90 %), zaokrouhlený na desítky */
  lo: number;
  hi: number;
  sd: number;
  /** nejistota změny v čase (bez nejistoty převodu, ta se v čase nemění) */
  sdChange: number;
  sources: StrengthSource[];
  /** zdroje se rozcházejí víc, než dovoluje jejich nejistota: věta pro hráče, jinak null */
  conflict: string | null;
}

const round10 = (v: number) => Math.round(v / 10) * 10;
/** statistická nejistota Elo ratingu po `n` výkonech: kolísání ustáleného ratingu + málo dat na začátku */
const statSd = (n: number, steady: number) => Math.hypot(steady, 400 / Math.sqrt(Math.max(1, n)));

/** Odhad síly na stupnici Lichess rapid z partií naostro, úloh naslepo a testu – vždy s rozsahem. */
export function estimateRating(p: Pick<LevelInput, 'puzzleRating' | 'puzzlesDone' | 'gameRating' | 'ratedGames' | 'diagnosisRating' | 'diagnosisSe' | 'outside'> & Partial<Pick<LevelInput, 'diagnosisDate' | 'today'>>, now = Date.now()): Strength {
  const sources: StrengthSource[] = [];
  // rating z Lichess / Chess.com: jediný zdroj ze skutečných partií proti lidem, proto jde první
  const out = outsideEstimate(p.outside, now);
  if (out && p.outside) sources.push({ id: 'outside', label: outsideLabel(p.outside), n: p.outside.games, ...out });
  if (p.ratedGames >= 3) {
    const sdStat = statSd(p.ratedGames, 70);
    sources.push({ id: 'games', label: 'Měřené partie', n: p.ratedGames, mid: p.gameRating, sd: Math.hypot(sdStat, BOT_SCALE_SD), sdStat });
  }
  if (p.puzzlesDone >= 10) {
    const sdStat = statSd(p.puzzlesDone, 45);
    sources.push({ id: 'puzzles', label: 'Úlohy', n: p.puzzlesDone, mid: p.puzzleRating - puzzleOffset(p.puzzleRating), sd: Math.hypot(sdStat, PUZZLE_OFFSET_SD), sdStat });
  }
  // přizpůsobivý test měří na stupnici ratingu úloh a nese vlastní nejistotu; starší test dával hrubé skóre
  const adaptive = !!p.diagnosisRating && p.diagnosisSe !== undefined;
  if (p.diagnosisRating && adaptive) {
    // Test je jednorázový snímek: hráč se od něj mohl zlepšit i zhoršit. Za každý měsíc stáří přibude nejistota
    // 30 bodů (nejvýš 150), jinak by rok starý test držel čtvrtinovou váhu navždy (druhá kontrola, S4).
    const months = p.diagnosisDate && p.today ? Math.max(0, (Date.parse(p.today) - Date.parse(p.diagnosisDate)) / (30 * 86_400_000)) : 0;
    const sdStat = Math.hypot(p.diagnosisSe!, Math.min(TEST_AGE_MAX, TEST_AGE_PER_MONTH * months));
    sources.push({ id: 'test', label: 'Test', n: 1, mid: p.diagnosisRating - puzzleOffset(p.diagnosisRating), sd: Math.hypot(sdStat, PUZZLE_OFFSET_SD), sdStat });
  } else if (p.diagnosisRating) sources.push({ id: 'test', label: 'Test', n: 1, mid: p.diagnosisRating, sd: TEST_SD, sdStat: 120 });
  if (!sources.length) {
    const rating = Math.max(400, round10((p.gameRating + p.puzzleRating) / 2));
    return { rating, confidence: 0, lo: rating, hi: rating, sd: 0, sdChange: 0, sources, conflict: null };
  }
  // Úlohy a přizpůsobivý test sdílejí stejnou nejistotu převodu (rozdíl úlohy − partie je u hráče jeden):
  // nejdřív se spojí na stupnici úloh a převod se započte jen jednou, jinak by rozsah vyšel užší, než je.
  const shared = sources.filter((s) => s.id === 'puzzles' || (s.id === 'test' && adaptive));
  let parts = sources;
  if (shared.length === 2) {
    const ws = shared.reduce((a, s) => a + 1 / s.sdStat ** 2, 0);
    const sdStat = 1 / Math.sqrt(ws);
    const merged: StrengthSource = { id: 'puzzles', label: '', n: 0, mid: shared.reduce((a, s) => a + s.mid / s.sdStat ** 2, 0) / ws, sd: Math.hypot(sdStat, PUZZLE_OFFSET_SD), sdStat };
    parts = [...sources.filter((s) => !shared.includes(s)), merged];
  }
  const w = parts.reduce((a, s) => a + 1 / s.sd ** 2, 0);
  const mu = Math.max(400, parts.reduce((a, s) => a + s.mid / s.sd ** 2, 0) / w);
  const sd = 1 / Math.sqrt(w);
  // nejistota změny: stejné váhy, jen statistické části
  const sdChange = Math.sqrt(parts.reduce((a, s) => a + (s.sdStat / s.sd ** 2) ** 2, 0)) / w;
  const g = sources.find((s) => s.id === 'games');
  const z = sources.find((s) => s.id === 'puzzles');
  let conflict: string | null = null;
  if (g && z && Math.abs(z.mid - g.mid) > 2 * Math.hypot(z.sd, g.sd)) {
    const d = round10(Math.abs(z.mid - g.mid));
    conflict =
      z.mid > g.mid
        ? `Úlohy ti jdou výrazně líp než partie (asi o ${d} bodů). To bývá u hráčů, kteří v partii přehlížejí hrozby – trénuj pozornost v partiích naostro.`
        : `V partiích ti to jde výrazně líp než v úlohách (asi o ${d} bodů). Přidej úlohy naslepo – taktika je místo, kde můžeš nejrychleji získat.`;
  }
  return {
    rating: round10(mu),
    confidence: sd <= 150 ? 2 : 1,
    lo: Math.max(400, round10(mu - 1.64 * sd)),
    hi: round10(mu + 1.64 * sd),
    sd,
    sdChange,
    sources,
    conflict,
  };
}

/**
 * Je změna odhadu od minula skutečná? Aspoň dvojnásobek nejistoty změny – dnešní i tehdejší. Bez tehdejší
 * (starší záznam) se bere dnešní dvakrát, jako dřív.
 */
export function realChange(delta: number, sdChange: number, sdChangeOld = sdChange): boolean {
  return Math.abs(delta) >= 2 * Math.hypot(sdChange, sdChangeOld);
}

/** Ze kterých zdrojů odhad stojí („games+puzzles“) – změna se smí hlásit jen mezi odhady ze stejných zdrojů. */
export const sourceSet = (e: { sources: { id: string }[] }): string => e.sources.map((s) => s.id).sort().join('+');

export const TEST_AGE_PER_MONTH = 30;
export const TEST_AGE_MAX = 150;

/**
 * Název úrovně k rozsahu: jedna úroveň, když se do ní (a nejvýš půlky sousední) rozsah vejde; jinak „mezi A a B“.
 * Bez dat null.
 */
export function tierLabel(e: Pick<Strength, 'rating' | 'lo' | 'hi' | 'confidence'>): { name: string; between: boolean } | null {
  if (e.confidence === 0) return null;
  const a = tierOf(e.lo);
  const b = tierOf(e.hi);
  if (a.index === b.index || e.hi - e.lo <= 450) return { name: tierOf(e.rating).name, between: false };
  return { name: `${a.name} až ${b.name}`, between: true };
}

/** odznak úrovně (design/ilustrace/uroven-1..6.png) podle pořadí v TIERS */
export const tierBadge = (index: number): IllustrationName => `uroven-${Math.min(TIERS.length, Math.max(1, index + 1))}` as IllustrationName;

export function tierOf(rating: number) {
  let i = 0;
  for (let k = 0; k < TIERS.length; k++) if (rating >= TIERS[k].from) i = k;
  const next = TIERS[i + 1];
  return {
    index: i,
    ...TIERS[i],
    next: next?.name,
    toNext: next ? next.from - rating : 0,
    /** jak daleko v pásmu úrovně (0–100) */
    progress: next ? clamp(((rating - TIERS[i].from) / (next.from - TIERS[i].from)) * 100) : 100,
  };
}


// ---------- vývoj v čase ----------

export interface Snapshot {
  r: number;
  pr: number;
  /** rating z partií; u záznamů z doby, kdy se do něj počítaly i partie s trenérem, chybí (lib/gameRatingFix) */
  gr?: number;
  /** stará skóre dovedností 0–100 (do 0.51); od 0.52 se neukládají – dovednosti jsou z klouzavého okna (lib/skills) */
  sk: Partial<Record<SkillId, number>>;
  /** 1 = záznam už počítá rating z partií jen naostro; 2 = odhad `r` je navíc na stupnici Lichess rapid (0.26) */
  b?: 1 | 2;
  /** kolik úloh a započítaných partií za ratingy tehdy stálo (bez nich jsou to jen výchozí hodnoty) */
  pn?: number;
  /** ze kterých zdrojů odhad `r` stál a jeho nejistota změny (od 0.78) – bez nich se změna odhadu nehlásí */
  src?: string;
  sc?: number;
  /** celková nejistota odhadu `r` (směrodatná odchylka, od 0.80) – pro pásmo v grafu úrovně */
  u?: number;
  gn?: number;
}

const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Pondělí týdne, do kterého datum patří (klíč týdenního záznamu). */
export function weekKey(date: string): string {
  const d = new Date(date + 'T12:00:00');
  return addDays(date, -((d.getDay() + 6) % 7));
}

/** Záznam zhruba `days` dní zpět: nejnovější, který je aspoň tak starý (jinak nejstarší, pokud je starý aspoň týden). */
export function snapshotBefore(log: Record<string, Snapshot>, today: string, days = 28): { date: string; snap: Snapshot } | null {
  const keys = Object.keys(log).sort();
  const limit = addDays(today, -days);
  const older = keys.filter((k) => k <= limit);
  const key = older.at(-1) ?? (keys[0] && keys[0] <= addDays(today, -7) ? keys[0] : undefined);
  return key ? { date: key, snap: log[key] } : null;
}

export interface Trend {
  label: string;
  before: string;
  now: string;
  /** 1 = zlepšení, -1 = zhoršení, 0 = beze změny */
  dir: 1 | 0 | -1;
  /** v některém období je partií míň, než kolik test potřebuje – směr se neurčuje */
  unsure?: boolean;
}

/** partie bez pomoci (naostro, online, hrané jinde) – jen ty se mezi obdobími srovnávají */
const unassisted = (g: LevelGame) => g.mode === 'real' || g.source === 'online' || g.source === 'import';

/**
 * Posledních 30 dní proti předchozím 30 dnům (partie bez pomoci) a proti záznamu z doby před měsícem (ratingy).
 * Šipku dostane jen změna, kterou jde odlišit od běžného kolísání (./significance); řádek se ukáže, i když
 * šipku nemá, aby bylo vidět, že se srovnávalo.
 */
export function trends(p: LevelInput, log: Record<string, Snapshot>): Trend[] {
  const out: Trend[] = [];
  const d30 = addDays(p.today, -30);
  const d60 = addDays(p.today, -60);
  // jen partie se známým dnem, kdy se hrály (starší importy mají den rozboru a období by zkreslily),
  // a jen bez pomoci: partie s trenérem a Strážcem mají hrubých chyb míň z principu
  const played = p.history.filter(hasPlayedDate).filter(unassisted);
  const cur = played.filter((g) => g.date > d30);
  const prev = played.filter((g) => g.date > d60 && g.date <= d30);
  const flip = (d: Direction): Direction => (d === 0 ? 0 : d === 1 ? -1 : 1);
  if (cur.length >= 2 && prev.length >= 2) {
    const sum = (gs: LevelGame[]) => gs.reduce((a, g) => a + g.blunders, 0);
    const b0 = avg(prev.map((g) => g.blunders));
    const b1 = avg(cur.map((g) => g.blunders));
    // míň hrubých chyb = zlepšení
    // pod MIN_GAMES v některém období se nic netestuje – řádek to řekne („málo partií“), ne „stejné“
    const few = cur.length < MIN_GAMES || prev.length < MIN_GAMES;
    out.push({ label: 'Hrubé chyby na partii', before: cz1(b0), now: cz1(b1), dir: flip(rateChange({ events: sum(prev), n: prev.length }, { events: sum(cur), n: cur.length })), ...(few ? { unsure: true } : {}) });
    const a0 = avg(prev.map((g) => g.accuracy));
    const a1 = avg(cur.map((g) => g.accuracy));
    out.push({ label: 'Přesnost v partiích', before: `${Math.round(a0)} %`, now: `${Math.round(a1)} %`, dir: meanChange(prev.map((g) => g.accuracy), cur.map((g) => g.accuracy)), ...(few ? { unsure: true } : {}) });
  }
  const old = snapshotBefore(log, p.today);
  if (old) {
    // ratingy srovnáváme jen se záznamem, který už stál na skutečných datech (ne na výchozí hodnotě)
    if (p.puzzlesDone >= 10 && (old.snap.pn ?? 0) >= 10)
      out.push({ label: 'Rating úloh', before: String(old.snap.pr), now: String(p.puzzleRating), dir: ratingChange(p.puzzleRating - old.snap.pr, p.puzzlesDone - (old.snap.pn ?? 0), MIN_RATED_PUZZLES, PUZZLE_RATING_NOISE) });
    if (p.ratedGames > 0 && (old.snap.gn ?? 0) > 0 && typeof old.snap.gr === 'number')
      out.push({ label: 'Rating z partií', before: String(old.snap.gr), now: String(p.gameRating), dir: ratingChange(p.gameRating - old.snap.gr, p.ratedGames - (old.snap.gn ?? 0), MIN_RATED_GAMES, GAME_RATING_NOISE) });
  }
  return out;
}

/** Jedna věta: zlepšuješ se, stojíš, nebo je zatím málo dat. */
export function verdict(ts: Trend[]): string {
  if (!ts.length) return 'Zatím sbírám data. Po pár týdnech tréninku tu uvidíš, jak se zlepšuješ.';
  const up = ts.filter((t) => t.dir === 1);
  const down = ts.filter((t) => t.dir === -1);
  if (up.length && !down.length) return `Zlepšuješ se: ${up.map((t) => t.label.toLowerCase()).join(', ')}.`;
  if (down.length && !up.length) return `Poslední měsíc se nedařilo (${down.map((t) => t.label.toLowerCase()).join(', ')}). Zvolni tempo partií a přidej Strážce.`;
  if (up.length && down.length) return `Něco jde nahoru (${up.map((t) => t.label.toLowerCase()).join(', ')}), něco dolů (${down.map((t) => t.label.toLowerCase()).join(', ')}).`;
  return `${NO_REAL_CHANGE} Čísla kolísají i u hráče, který se nemění – posun ukáže až víc partií a úloh.`;
}

/** Srovnání partií naostro (a online) s partiemi s trenérem – přenáší se trénink do hry bez pomoci? */
export function modeCompare(history: LevelGame[]) {
  const of = (list: LevelGame[]) =>
    list.length ? { n: list.length, accuracy: Math.round(avg(list.map((g) => g.accuracy))), blunders: avg(list.map((g) => g.blunders)) } : null;
  const last = history.slice(-30);
  return {
    real: of(last.filter((g) => g.mode === 'real' || g.source === 'online')),
    coach: of(last.filter((g) => g.source === 'hra' && g.mode !== 'real')),
  };
}

/** nad kolik hrubých chyb na partii bez pomoci je pozornost to hlavní, na čem pracovat */
export const FOCUS_BLUNDERS = 1;
/** kolik partií bez pomoci je k tomu potřeba */
export const FOCUS_MIN_GAMES = 5;

/**
 * Na čem teď pracovat – jen z toho, co je změřené bez pomoci. Dřív profil radil „trénuj dovednost s nejnižším
 * skóre“, jenže skóre dovedností nejsou mezi sebou srovnatelná (algorithms.md F1.4). Pořadí: hrubé chyby
 * v partiích bez pomoci (ty rozhodují partie nejčastěji), pak téma úloh prokazatelně pod průměrem. Jinak null –
 * nic se netvrdí.
 */
export function recommendFocus(
  history: LevelGame[],
  provenWeak?: { id: string; label: string; note: string },
  /** dovednost s největším prokazatelným propadem na společné stupnici (lib/skills weakestSkill) */
  weakSkill?: { label: string; note: string; href: string },
  /** typ přehlédnutí, který u hráče převažuje (lib/attention oversightText) – určí, které cvičení pozornosti doporučit */
  oversight?: { text: string; drill: { href: string; label: string } } | null,
): { text: string; href: string } | null {
  const recent = history.filter(unassisted).slice(-10);
  if (recent.length >= FOCUS_MIN_GAMES) {
    const b = avg(recent.map((g) => g.blunders));
    if (b >= FOCUS_BLUNDERS)
      return {
        text: `Pozornost: v posledních ${recent.length} partiích bez pomoci děláš ${cz1(b)} hrubé chyby na partii. Ty rozhodují partie víc než cokoli jiného.${oversight ? ` ${oversight.text}` : ''}`,
        // cvičení podle toho, co hráč přehlíží; bez vyčnívajícího typu Strážce (základ proti přehlédnutí)
        href: oversight?.drill.href ?? '#/trenink/strazce',
      };
  }
  if (weakSkill) return { text: `${weakSkill.label}: ${weakSkill.note}.`, href: weakSkill.href };
  if (provenWeak) return { text: `Úlohy na téma „${provenWeak.label.split(':')[0]}“: ${provenWeak.note}.`, href: `#/ulohy?filtr=${provenWeak.id}` };
  return null;
}

// ---------- graf úrovně za celou dobu (0.80) ----------

export interface LevelPoint {
  /** den záznamu (pondělí týdne), u posledního bodu dnešek */
  date: string;
  rating: number;
  /** rozsah 90 % (jen kde je známá nejistota; starší záznamy ji nemají) */
  lo?: number;
  hi?: number;
  /** odhad od tohoto bodu stojí na jiných zdrojích než předchozí – skok tu není změna hráče */
  changed?: boolean;
  /** dnešní stav (ne uložený týdenní záznam) */
  now?: boolean;
}

/**
 * Body grafu úrovně: týdenní záznamy na dnešní stupnici (`b: 2`) a nakonec dnešní odhad. Záznam z právě běžícího
 * týdne nahradí dnešní stav. Pásmo jen tam, kde je uložená nejistota. `changed` značí místo, kde se změnila sada
 * zdrojů (připojený Lichess, nový test, první partie) – tam graf skočí, i když hráč hraje stejně.
 */
export function levelSeries(log: Record<string, Snapshot>, today: string, est: Strength): LevelPoint[] {
  const out: LevelPoint[] = [];
  let prevSrc: string | undefined;
  const half = (sd: number) => 1.64 * sd;
  const r10 = (v: number) => Math.round(v / 10) * 10;
  for (const date of Object.keys(log).sort()) {
    const s = log[date];
    if (s.b !== 2 || date >= weekKey(today)) continue;
    const p: LevelPoint = { date, rating: s.r };
    if (typeof s.u === 'number' && s.u > 0) {
      p.lo = Math.max(400, r10(s.r - half(s.u)));
      p.hi = r10(s.r + half(s.u));
    }
    if (s.src !== undefined && prevSrc !== undefined && s.src !== prevSrc) p.changed = true;
    if (s.src !== undefined) prevSrc = s.src;
    out.push(p);
  }
  if (est.confidence > 0) {
    const src = sourceSet(est);
    out.push({ date: today, rating: est.rating, lo: est.lo, hi: est.hi, now: true, ...(prevSrc !== undefined && src !== prevSrc ? { changed: true } : {}) });
  }
  return out;
}

