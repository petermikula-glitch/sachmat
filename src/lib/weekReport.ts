// Týdenní zpráva AI trenéra: podklady z uplynulého týdne (čísla, typy chyb, nejhorší momenty z partií).
// Čistá logika bez úložiště – skládá text, který dostane AI jako kontext.
import { weekStats, gamesPlayed, type WeekGame, type WeekStats } from './week';
import { dny, partie, ulohy, vyhry, remizy, prohry } from './plural';
import { provenHaste } from './tempo';

type Day = { puzzles?: number; games?: number; drills?: number; reading?: number; mistakes?: number };

export interface WeekMoment {
  date: string;
  opponent: string;
  moveNo: number;
  fen: string;
  played: string;
  best: string;
  cls: string;
  kind?: string;
  /** o kolik procent klesla šance */
  drop: number;
}

export interface WeekReportInput {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  history: (WeekGame & { outcome?: string; fastErr?: number; timedErr?: number })[];
  days: Record<string, Day>;
  /** den → typ přehlédnutí → počet */
  kindDays: Record<string, Record<string, number | undefined>>;
  kindLabels: Record<string, string>;
  moments: WeekMoment[];
  /** splněný / nesplněný cíl týdne slovy, pokud byl */
  goal?: string;
  /** rozdělaná lekce kurzu */
  lesson?: string;
}

const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

function statLine(label: string, s: WeekStats): string {
  const parts = [`${s.days} ${dny(s.days)} tréninku`, `${s.games} ${partie(s.games)} (${s.real} naostro)`, `${s.puzzles} ${ulohy(s.puzzles)}`];
  if (s.blunders !== null) parts.push(`${s.blunders.toFixed(1)} hrubé chyby na partii`);
  if (s.accuracy !== null) parts.push(`přesnost ${Math.round(s.accuracy)} %`);
  return `${label}: ${parts.join(', ')}.`;
}

/** Je o čem psát? Bez aktivity zpráva nedává smysl. */
export function weekHasActivity(i: Pick<WeekReportInput, 'history' | 'days' | 'from' | 'to'>): boolean {
  const s = weekStats(i.history, i.days, i.from, i.to);
  return s.days >= 2 || s.games >= 1;
}

/** Nejhorší momenty týdne: hrubé chyby s největší ztrátou, nejvýš jeden z partie a tři celkem. */
export function pickMoments(all: WeekMoment[], max = 3): WeekMoment[] {
  const sorted = [...all].filter((m) => m.cls === 'blunder' || m.cls === 'mistake').sort((a, b) => b.drop - a.drop);
  const out: WeekMoment[] = [];
  const seen = new Set<string>();
  for (const m of sorted) {
    const key = `${m.date}|${m.opponent}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(m);
    if (out.length >= max) break;
  }
  return out;
}

/** Text podkladů pro AI (česky, do ~4000 znaků). */
export function buildWeekContext(i: WeekReportInput): string {
  const cur = weekStats(i.history, i.days, i.from, i.to);
  const prev = weekStats(i.history, i.days, i.prevFrom, i.prevTo);
  const lines: string[] = [`Týden ${i.from} až ${i.to}.`, statLine('Tento týden', cur), statLine('Týden předtím', prev)];

  const games = gamesPlayed(i.history, i.from, i.to);
  const res = { win: 0, loss: 0, draw: 0 } as Record<string, number>;
  for (const g of games) if (g.outcome) res[g.outcome] = (res[g.outcome] ?? 0) + 1;
  if (games.length) lines.push(`Výsledky partií: ${res.win} ${vyhry(res.win)}, ${res.draw} ${remizy(res.draw)}, ${res.loss} ${prohry(res.loss)}.`);

  const haste = provenHaste(games);
  if (haste) lines.push(`Čas na tah: ${haste.fast} z ${haste.errors} chyb zahráno do 5 vteřin (${haste.pct} %).`);
  else {
    const fast = games.reduce((n, g) => n + (g.fastErr ?? 0), 0);
    const err = games.reduce((n, g) => n + (g.timedErr ?? 0), 0);
    if (err) lines.push(`Čas na tah: ${fast} z ${err} chyb zahráno do 5 vteřin.`);
  }

  const kinds: Record<string, number> = {};
  for (const [d, ks] of Object.entries(i.kindDays)) {
    if (!inRange(d, i.from, i.to)) continue;
    for (const [k, n] of Object.entries(ks)) kinds[k] = (kinds[k] ?? 0) + (n ?? 0);
  }
  const top = Object.entries(kinds)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  if (top.length) lines.push(`Typy chyb v partiích: ${top.map(([k, n]) => `${i.kindLabels[k] ?? k} ${n}×`).join(', ')}.`);

  if (i.goal) lines.push(`Cíl týdne: ${i.goal}`);
  if (i.lesson) lines.push(`Kurz: ${i.lesson}`);

  const moments = pickMoments(i.moments);
  if (moments.length) {
    lines.push('', 'Nejhorší momenty týdne (pozice před tahem, tah hráče a lepší tah podle enginu):');
    moments.forEach((m, n) =>
      lines.push(
        `${n + 1}. ${m.date}, ${m.opponent}, ${m.moveNo}. tah: FEN ${m.fen} – zahráno ${m.played}, lepší bylo ${m.best} (ztráta ${Math.round(m.drop)} %${m.kind ? `, typ: ${i.kindLabels[m.kind] ?? m.kind}` : ''}).`,
      ),
    );
  }
  return lines.join('\n').slice(0, 5500);
}

export const WEEK_QUESTION =
  'Napiš mi týdenní zprávu trenéra. Nejdřív dvě věty, co se povedlo a co ne (opři se o čísla a srovnání s týdnem předtím). ' +
  'Pak jedno hlavní zjištění o mých chybách – ke každému momentu nejvýš jedna věta, bez vlastních variant. ' +
  'Nakonec plán na příští týden: přesně tři konkrétní úkoly v odrážkách (co, kolikrát, kde v aplikaci). Celkem nejvýš 200 slov.';
