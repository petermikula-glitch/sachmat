// Týdenní shrnutí a cíl: co jsem tento týden odtrénoval, jak to vypadá proti minulému týdnu
// a jeden malý cíl na tento týden. Čistá logika (data dodá karta).
import { hasPlayedDate } from './played';
import { dny, partie } from './plural';

export interface WeekGame {
  /** den, kdy se partie hrála */
  date: string;
  blunders: number;
  accuracy: number;
  /** 'import' = partie hraná jinde (Lichess, Chess.com, vlastní zápis) */
  source: 'hra' | 'online' | 'import';
  mode?: 'coach' | 'real';
  /** u partie hrané jinde: den partie je známý (jinak je v `date` den rozboru a partie se nepočítá) */
  dated?: boolean;
}

/**
 * Partie, které se v daném týdnu opravdu hrály: z aplikace i odjinud (Lichess, Chess.com, vlastní zápis).
 * Rozhoduje den partie, ne den rozboru – hromadně importované staré partie tak patří do svých týdnů.
 */
export function gamesPlayed<T extends WeekGame>(history: T[], from: string, to: string): T[] {
  return history.filter((g) => g.date >= from && g.date <= to && hasPlayedDate(g));
}

export interface WeekStats {
  /** dny, kdy hráč něco odtrénoval */
  days: number;
  games: number;
  /** partie bez pomoci: naostro, online a partie hrané jinde */
  real: number;
  /** průměr hrubých chyb na partii (null bez partií) */
  blunders: number | null;
  accuracy: number | null;
  puzzles: number;
}

export interface WeekGoal {
  /** pondělí týdne, pro který cíl platí */
  week: string;
  days: number;
  real: number;
  /** nejvýš tolik hrubých chyb na partii (null = bez tohoto cíle) */
  blunders: number | null;
}

const add = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Pondělí až neděle týdne, do kterého datum patří. */
export function weekRange(date: string): { from: string; to: string } {
  const d = new Date(date + 'T12:00:00');
  const from = add(date, -((d.getDay() + 6) % 7));
  return { from, to: add(from, 6) };
}

export const prevWeek = (date: string) => weekRange(add(weekRange(date).from, -1));

type Day = { puzzles?: number; games?: number; drills?: number; reading?: number; mistakes?: number };

export function weekStats(history: WeekGame[], days: Record<string, Day>, from: string, to: string): WeekStats {
  const games = gamesPlayed(history, from, to);
  let active = 0;
  let puzzles = 0;
  for (const [d, v] of Object.entries(days)) {
    if (d < from || d > to) continue;
    if ((v.puzzles ?? 0) + (v.games ?? 0) + (v.drills ?? 0) + (v.reading ?? 0) + (v.mistakes ?? 0) > 0) active++;
    puzzles += v.puzzles ?? 0;
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  // hrubé chyby a přesnost jen z partií bez pomoci: v partii s trenérem Strážce chyby zastaví, takže by cíl
  // „nejvýš X hrubých chyb na partii“ šel nejsnáz splnit hraním s trenérem
  const real = games.filter((g) => g.mode === 'real' || g.source === 'online' || g.source === 'import');
  const b = avg(real.map((g) => g.blunders));
  const a = avg(real.map((g) => g.accuracy));
  return {
    days: active,
    games: games.length,
    real: real.length,
    blunders: b === null ? null : Math.round(b * 10) / 10,
    accuracy: a === null ? null : Math.round(a),
    puzzles,
  };
}

/** Cíl o kousek nad minulým týdnem – dosažitelný, ne maximální. */
export function suggestGoal(week: string, prev: WeekStats): WeekGoal {
  return {
    week,
    days: Math.max(3, Math.min(6, prev.days + 1)),
    real: Math.max(1, Math.min(4, prev.real + 1)),
    // o něco méně hrubých chyb než minule; pod půl chyby na partii už cíl nezpřísňujeme
    blunders: prev.blunders === null ? null : Math.max(0.5, Math.round((prev.blunders - 0.3) * 10) / 10),
  };
}

export interface GoalLine {
  label: string;
  /** 0–1 */
  progress: number;
  done: boolean;
  text: string;
}

const cz1 = (v: number) => v.toFixed(1).replace('.', ',');

export function goalLines(goal: WeekGoal, cur: WeekStats): GoalLine[] {
  const out: GoalLine[] = [
    {
      label: `Trénovat ${goal.days} ${dny(goal.days)}`,
      progress: Math.min(1, cur.days / goal.days),
      done: cur.days >= goal.days,
      text: `${cur.days} z ${goal.days}`,
    },
    {
      label: `${goal.real} ${partie(goal.real)} naostro nebo online`,
      progress: Math.min(1, cur.real / goal.real),
      done: cur.real >= goal.real,
      text: `${cur.real} z ${goal.real}`,
    },
  ];
  if (goal.blunders !== null)
    out.push({
      label: `Nejvýš ${cz1(goal.blunders)} hrubé chyby na partii`,
      // plní se, až když je odehraná aspoň jedna partie
      progress: cur.blunders === null ? 0 : cur.blunders <= goal.blunders ? 1 : Math.max(0, Math.min(0.95, goal.blunders / cur.blunders)),
      done: cur.blunders !== null && cur.blunders <= goal.blunders,
      text: cur.blunders === null ? 'zatím žádná partie' : `teď ${cz1(cur.blunders)}`,
    });
  return out;
}

/** Jedna věta srovnání s minulým týdnem. */
export function weekSentence(cur: WeekStats, prev: WeekStats): string {
  if (!prev.days && !prev.games) return cur.days ? 'První týden v číslech – příští týden už bude s čím srovnávat.' : 'Tento týden jsi ještě netrénoval. Stačí čtvrt hodiny denně.';
  const parts: string[] = [];
  if (cur.blunders !== null && prev.blunders !== null) {
    if (cur.blunders < prev.blunders - 0.15) parts.push(`méně hrubých chyb (${cz1(prev.blunders)} → ${cz1(cur.blunders)} na partii)`);
    else if (cur.blunders > prev.blunders + 0.15) parts.push(`víc hrubých chyb (${cz1(prev.blunders)} → ${cz1(cur.blunders)} na partii)`);
  }
  if (cur.days > prev.days) parts.push(`víc dní tréninku (${prev.days} → ${cur.days})`);
  return parts.length ? `Proti minulému týdnu: ${parts.join(', ')}.` : `Minulý týden: ${prev.days} ${dny(prev.days)} tréninku, ${prev.games} ${partie(prev.games)}.`;
}
