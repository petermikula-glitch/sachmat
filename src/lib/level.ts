// Profil hráče: odhad úrovně, šest dovedností (0–100) a vývoj v čase.
// Čistá logika bez přístupu k úložišti – data dodá obrazovka Profil.
import type { IllustrationName } from '../content/illustrations';
import { hasPlayedDate } from './played';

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
  history: LevelGame[];
  themeStats: Record<string, { ok: number; fail: number }>;
  /** cvičení pozornosti (Strážce, Rychlý sken, Je tu vůbec něco?, Co se změnilo?): součet za posledních 14 dní */
  guard: { ok: number; fail: number };
  thinking: { threatAsked: number; threatOk: number; whyAsked: number; whyOk: number };
  evalQuiz: { total: number; points: number };
  /** strategické úlohy „Nejlepší plán“: správně napoprvé / celkem zkoušených */
  plans: { ok: number; total: number };
  /** repertoár zahájení: průměrná krabička (0–6) a počet naučených variant */
  repertoire: { cards: number; avgBox: number; total: number };
  openingMistakes: number;
  endgames: { mastered: number; total: number };
  technique: { ok: number; tries: number };
  course: { passed: number; total: number };
}

export type SkillId = 'pozornost' | 'taktika' | 'propocet' | 'strategie' | 'zahajeni' | 'koncovky';

export interface Skill {
  id: SkillId;
  label: string;
  /** 0–100, nebo null když je málo dat */
  score: number | null;
  /** z čeho číslo vychází */
  detail: string;
  /** kde dovednost trénovat */
  href: string;
}

export const TIERS: { from: number; name: string; desc: string }[] = [
  { from: 0, name: 'Začátečník', desc: 'Znáš pravidla a učíš se nenechávat figury zadarmo.' },
  { from: 800, name: 'Hráč pro radost', desc: 'Vidíš jednoduché hrozby, ale v partii ještě často něco přehlédneš.' },
  { from: 1100, name: 'Mírně pokročilý', desc: 'Základní taktika ti jde; rozhoduje, kolik hrubých chyb v partii uděláš.' },
  { from: 1400, name: 'Pokročilý', desc: 'Počítáš krátké varianty a hraješ podle plánu.' },
  { from: 1700, name: 'Klubový hráč', desc: 'Jistá taktika, znalost typických plánů a koncovek.' },
  { from: 2000, name: 'Silný klubový hráč', desc: 'Hluboký propočet a poziční cit.' },
];

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (ok: number, n: number) => (n ? (ok / n) * 100 : 0);
const cz1 = (v: number) => v.toFixed(1).replace('.', ',');

/** Odhad síly: spojí rating z partií, rating úloh a vstupní test podle toho, kolik dat za nimi je. */
export function estimateRating(p: Pick<LevelInput, 'puzzleRating' | 'puzzlesDone' | 'gameRating' | 'ratedGames' | 'diagnosisRating'>): {
  rating: number;
  /** 0 = jen výchozí hodnota, 1 = málo dat, 2 = spolehlivější */
  confidence: 0 | 1 | 2;
} {
  const parts: { v: number; w: number }[] = [];
  // rating z partií je nejblíž skutečné hře; váha roste s počtem partií
  if (p.ratedGames > 0) parts.push({ v: p.gameRating, w: Math.min(1, p.ratedGames / 10) * 3 });
  // úlohy řeší hráč bez soupeře a bez času – rating úloh bývá vyšší než síla v partii
  if (p.puzzlesDone >= 10) parts.push({ v: p.puzzleRating - 120, w: Math.min(1, p.puzzlesDone / 60) * 2 });
  if (p.diagnosisRating) parts.push({ v: p.diagnosisRating, w: 1 });
  if (!parts.length) return { rating: Math.round((p.gameRating + p.puzzleRating) / 2 / 10) * 10, confidence: 0 };
  const w = parts.reduce((a, x) => a + x.w, 0);
  const rating = Math.round(parts.reduce((a, x) => a + x.v * x.w, 0) / w / 10) * 10;
  return { rating: Math.max(400, rating), confidence: w >= 3.5 ? 2 : 1 };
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

const themePct = (ts: LevelInput['themeStats'], ids: string[]) => {
  let ok = 0;
  let n = 0;
  for (const id of ids) {
    const s = ts[id];
    if (s) {
      ok += s.ok;
      n += s.ok + s.fail;
    }
  }
  return { n, pct: pct(ok, n) };
};

/** Vážený průměr dílčích skóre; null, když žádné není. */
function blend(parts: ({ v: number; w: number } | null)[]): number | null {
  const xs = parts.filter((x): x is { v: number; w: number } => !!x);
  if (!xs.length) return null;
  const w = xs.reduce((a, x) => a + x.w, 0);
  return Math.round(clamp(xs.reduce((a, x) => a + x.v * x.w, 0) / w));
}

export function skillScores(p: LevelInput): Skill[] {
  const recent = p.history.slice(-10);
  const blund = recent.length ? avg(recent.map((g) => g.blunders)) : null;

  // Pozornost: hrubé chyby v partiích + cvičení pozornosti (Strážce, Rychlý sken, Je tu vůbec něco?, Co se změnilo? –
  // všechna zapisují do stejného počítadla) + nalezené hrozby
  const gN = p.guard.ok + p.guard.fail;
  const attention = blend([
    blund !== null && recent.length >= 2 ? { v: 100 - blund * 28 - avg(recent.map((g) => g.mistakes)) * 6, w: 3 } : null,
    gN >= 10 ? { v: pct(p.guard.ok, gN), w: 1.5 } : null,
    p.thinking.threatAsked >= 5 ? { v: pct(p.thinking.threatOk, p.thinking.threatAsked), w: 1 } : null,
  ]);
  const attDetail =
    blund !== null && recent.length >= 2
      ? `${cz1(blund)} hrubé chyby na partii${gN >= 10 ? `, cvičení pozornosti ${Math.round(pct(p.guard.ok, gN))} %` : ''}`
      : gN >= 10
        ? `Cvičení pozornosti ${Math.round(pct(p.guard.ok, gN))} %`
        : 'Zahraj pár partií nebo kolo Strážce.';

  // Taktika: rating úloh (600 = 0, 2000 = 100)
  const tactics = p.puzzlesDone >= 10 ? Math.round(clamp((p.puzzleRating - 600) / 14)) : null;

  // Propočet: vícetahové úlohy a zdůvodnění tahu
  const multi = themePct(p.themeStats, ['mateIn2', 'mateIn3', 'long', 'veryLong', 'quietMove', 'intermezzo', 'sacrifice']);
  const calc = blend([
    multi.n >= 10 ? { v: multi.pct, w: 2 } : null,
    p.thinking.whyAsked >= 5 ? { v: pct(p.thinking.whyOk, p.thinking.whyAsked), w: 1 } : null,
  ]);

  // Strategie: hodnocení pozice (0–3 body), plány, přesnost v partiích bez hrubých chyb
  const strategy = blend([
    p.evalQuiz.total >= 5 ? { v: (p.evalQuiz.points / p.evalQuiz.total / 3) * 100, w: 2 } : null,
    p.plans.total >= 5 ? { v: pct(p.plans.ok, p.plans.total), w: 2 } : null,
    recent.length >= 3 ? { v: clamp((avg(recent.map((g) => g.accuracy)) - 50) * 2.2), w: 1 } : null,
  ]);

  // Zahájení: naučené varianty repertoáru a chyby v zahájení
  // (chyby v zahájení se počítají jen jako doplněk – samy o sobě o znalosti zahájení nic neříkají)
  const openings =
    p.repertoire.cards >= 3
      ? blend([
          { v: (p.repertoire.cards / Math.max(1, p.repertoire.total)) * 50 + (p.repertoire.avgBox / 6) * 50, w: 2 },
          recent.length >= 3 ? { v: clamp(100 - (p.openingMistakes / Math.max(1, p.history.length)) * 120), w: 1 } : null,
        ])
      : null;

  // Koncovky: zvládnuté základní koncovky a technika
  const endg = blend([
    p.endgames.mastered > 0 || p.technique.tries >= 3 ? { v: pct(p.endgames.mastered, p.endgames.total), w: 2 } : null,
    p.technique.tries >= 3 ? { v: pct(p.technique.ok, p.technique.tries), w: 1 } : null,
  ]);

  return [
    { id: 'pozornost', label: 'Pozornost', score: attention, detail: attDetail, href: '#/trenink/strazce' },
    {
      id: 'taktika',
      label: 'Taktika',
      score: tactics,
      detail: tactics !== null ? `rating úloh ${p.puzzleRating}` : 'Vyřeš aspoň 10 úloh.',
      href: '#/ulohy',
    },
    {
      id: 'propocet',
      label: 'Propočet',
      score: calc,
      detail: multi.n >= 10 ? `vícetahové úlohy ${Math.round(multi.pct)} % (${multi.n})` : 'Vyřeš pár úloh na mat 2–3 tahy nebo cvičení Propočet.',
      href: '#/trenink/propocet',
    },
    {
      id: 'strategie',
      label: 'Strategie',
      score: strategy,
      detail:
        p.plans.total >= 5 || p.evalQuiz.total >= 5
          ? [p.plans.total >= 5 ? `plány ${p.plans.ok}/${p.plans.total}` : '', p.evalQuiz.total >= 5 ? `hodnocení pozice ${cz1(p.evalQuiz.points / p.evalQuiz.total)} b. ze 3` : '']
              .filter(Boolean)
              .join(', ')
          : 'Zkus Nejlepší plán nebo Hodnocení pozice.',
      href: '#/trenink/plany',
    },
    {
      id: 'zahajeni',
      label: 'Zahájení',
      score: openings,
      detail: p.repertoire.cards >= 3 ? `repertoár ${p.repertoire.cards}/${p.repertoire.total} variant` : 'Nauč se pár variant v Zahájení.',
      href: '#/trenink/repertoar',
    },
    {
      id: 'koncovky',
      label: 'Koncovky',
      score: endg,
      detail: p.endgames.mastered || p.technique.tries ? `zvládnuto ${p.endgames.mastered}/${p.endgames.total}` : 'Začni trenažérem koncovek.',
      href: '#/trenink/koncovky',
    },
  ];
}

// ---------- vývoj v čase ----------

export interface Snapshot {
  r: number;
  pr: number;
  /** rating z partií; u záznamů z doby, kdy se do něj počítaly i partie s trenérem, chybí (lib/gameRatingFix) */
  gr?: number;
  sk: Partial<Record<SkillId, number>>;
  /** 1 = záznam už počítá rating z partií jen naostro */
  b?: 1;
  /** kolik úloh a započítaných partií za ratingy tehdy stálo (bez nich jsou to jen výchozí hodnoty) */
  pn?: number;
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
}

/** Posledních 30 dní proti předchozím 30 dnům (partie) a proti záznamu z doby před měsícem (ratingy). */
export function trends(p: LevelInput, log: Record<string, Snapshot>): Trend[] {
  const out: Trend[] = [];
  const d30 = addDays(p.today, -30);
  const d60 = addDays(p.today, -60);
  // jen partie se známým dnem, kdy se hrály (starší importy mají den rozboru a období by zkreslily)
  const played = p.history.filter(hasPlayedDate);
  const cur = played.filter((g) => g.date > d30);
  const prev = played.filter((g) => g.date > d60 && g.date <= d30);
  const sign = (delta: number, eps: number): 1 | 0 | -1 => (delta > eps ? 1 : delta < -eps ? -1 : 0);
  if (cur.length >= 2 && prev.length >= 2) {
    const b0 = avg(prev.map((g) => g.blunders));
    const b1 = avg(cur.map((g) => g.blunders));
    out.push({ label: 'Hrubé chyby na partii', before: cz1(b0), now: cz1(b1), dir: sign(b0 - b1, 0.15) });
    const a0 = avg(prev.map((g) => g.accuracy));
    const a1 = avg(cur.map((g) => g.accuracy));
    out.push({ label: 'Přesnost v partiích', before: `${Math.round(a0)} %`, now: `${Math.round(a1)} %`, dir: sign(a1 - a0, 1.5) });
  }
  const old = snapshotBefore(log, p.today);
  if (old) {
    // ratingy srovnáváme jen se záznamem, který už stál na skutečných datech (ne na výchozí hodnotě)
    if (p.puzzlesDone >= 10 && (old.snap.pn ?? 0) >= 10) out.push({ label: 'Rating úloh', before: String(old.snap.pr), now: String(p.puzzleRating), dir: sign(p.puzzleRating - old.snap.pr, 12) });
    if (p.ratedGames > 0 && (old.snap.gn ?? 0) > 0 && typeof old.snap.gr === 'number') out.push({ label: 'Rating z partií', before: String(old.snap.gr), now: String(p.gameRating), dir: sign(p.gameRating - old.snap.gr, 12) });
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
  return 'Držíš stabilní výkon. Posun přinese pravidelný trénink slabší dovednosti.';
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
