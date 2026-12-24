// Milníky (medaile): co hráč už dokázal. Počítá se zpětně z dat, která aplikace už má (a synchronizuje),
// takže medaile dostane i ten, kdo milník splnil před jejich zavedením. Čistá logika – stav je v ./milestonesState.svelte.
import { testImproved } from './significance';
import type { IllustrationName } from '../content/illustrations';

export type MilestoneId = 'serie-7' | 'serie-30' | 'serie-100' | 'ulohy-100' | 'ulohy-1000' | 'vyhra-naostro' | 'mesicni-plan' | 'test-zlepseni';

export interface MilestoneDef {
  id: MilestoneId;
  /** krátký název medaile */
  title: string;
  /** jak ji získat (u nezískané) */
  howTo: string;
  /** význam pro výběr „té hlavní“ při ohlášení (vyšší = významnější) */
  rank: number;
}

/** pořadí = pořadí v profilu */
export const MILESTONES: MilestoneDef[] = [
  { id: 'serie-7', title: '7 dní v řadě', howTo: 'Trénuj sedm dní po sobě – stačí jedna úloha, partie nebo cvičení denně.', rank: 1 },
  { id: 'serie-30', title: '30 dní v řadě', howTo: 'Trénuj třicet dní po sobě, každý den aspoň chvilku.', rank: 6 },
  { id: 'serie-100', title: '100 dní v řadě', howTo: 'Sto dní tréninku bez přerušení.', rank: 8 },
  { id: 'ulohy-100', title: '100 vyřešených úloh', howTo: 'Vyřeš sto úloh v sekci Úlohy (počítají se i opakované a procvičovací).', rank: 2 },
  { id: 'ulohy-1000', title: '1000 vyřešených úloh', howTo: 'Vyřeš tisíc úloh v sekci Úlohy (počítají se i opakované a procvičovací).', rank: 7 },
  { id: 'vyhra-naostro', title: 'První výhra naostro', howTo: 'Vyhraj partii bez pomoci trenéra – naostro proti počítači nebo online.', rank: 3 },
  { id: 'mesicni-plan', title: 'Splněný měsíční plán', howTo: 'Projdi čtyři týdny měsíčního plánu (Profil) a zakonči je kontrolním testem.', rank: 4 },
  { id: 'test-zlepseni', title: 'Zlepšení v kontrolním testu', howTo: 'Udělej kontrolní test s výsledkem lepším o víc, než kolik dělá nejistota testu – dolní mez nového rozsahu musí být nad minulým odhadem.', rank: 5 },
];

export const milestoneImage = (id: MilestoneId): IllustrationName => `milnik-${id}`;

export interface MilestoneInput {
  /** dny s tréninkem (YYYY-MM-DD, v libovolném pořadí) */
  activeDays: string[];
  /** vyřešené úlohy včetně opakovaných a procvičovacích (stats.puzzlesSolved) */
  puzzlesSolved: number;
  /** historie partií */
  history: { date: string; source: string; mode?: string; outcome?: string }[];
  /** měsíční plány: minulé i běžící */
  cycles: { start: string; closed?: string; cancelled?: boolean; result?: unknown }[];
  /** výsledky vstupních a kontrolních testů */
  /** `lo` = dolní mez rozsahu přizpůsobivého testu (od 0.31); starší testy ji nemají */
  tests: { date: string; rating: number; lo?: number; se?: number }[];
  today: string;
}

export interface Milestone extends MilestoneDef {
  achieved: boolean;
  /** den získání, když jde z dat zjistit */
  date?: string;
  /** postup u nezískané: „12 / 30 dní“ */
  progress?: string;
  /** jak daleko k medaili (0–1), když to jde vyjádřit číslem – kolečko kolem zamčené medaile */
  ratio?: number;
}

const DAY = 86_400_000;
const addDay = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);

/**
 * Série dní po sobě s tréninkem: nejdelší kdy, dnešní (dnešek se počítá, i když ještě neproběhl)
 * a pro zadané délky první den, kdy jich série poprvé dosáhla.
 */
export function streakRecord(activeDays: string[], today: string, goals: number[] = []): { best: number; current: number; reached: Record<number, string> } {
  const days = [...new Set(activeDays)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const set = new Set(days);
  let best = 0;
  const reached: Record<number, string> = {};
  let run = 0;
  let prev = '';
  for (const d of days) {
    run = prev && addDay(prev, 1) === d ? run + 1 : 1;
    prev = d;
    if (run > best) best = run;
    for (const g of goals) if (run === g && !reached[g]) reached[g] = d;
  }
  let current = 0;
  let d = set.has(today) ? today : addDay(today, -1);
  while (set.has(d)) {
    current++;
    d = addDay(d, -1);
  }
  return { best, current, reached };
}

/**
 * Stav všech milníků. `seen` = medaile, o kterých už hráč ví: ty zůstanou získané, i když data, ze kterých vzešly,
 * mezitím zmizela (historie partií drží jen posledních 300 partií, testů 12, plánů 12).
 */
export function computeMilestones(input: MilestoneInput, seen: readonly string[] = []): Milestone[] {
  const streak = streakRecord(input.activeDays, input.today, [7, 30, 100]);
  const solved = Math.max(0, Math.floor(input.puzzlesSolved || 0));
  const win = [...input.history]
    .filter((h) => h.outcome === 'win' && (h.source === 'online' || (h.source === 'hra' && h.mode === 'real')))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  // splněný plán = uzavřený kontrolním testem (má výsledek); zrušený nebo nahrazený novým plánem se nepočítá
  const plan = input.cycles
    .filter((c) => c.closed && c.result && !c.cancelled)
    .sort((a, b) => a.closed!.localeCompare(b.closed!))[0];
  const running = input.cycles.find((c) => !c.closed);
  const tests = [...input.tests].filter((t) => t?.date && typeof t.rating === 'number').sort((a, b) => a.date.localeCompare(b.date));
  // zlepšení = výsledek lepší o víc, než kolik dělá nejistota jednoho testu (./significance); pár bodů navíc je náhoda
  const better = tests.find((t, i) => i > 0 && testImproved(tests[i - 1], t));

  const state = (def: MilestoneDef): Omit<Milestone, keyof MilestoneDef> => {
    switch (def.id) {
      case 'serie-7':
      case 'serie-30':
      case 'serie-100': {
        const goal = Number(def.id.slice(6));
        if (streak.best >= goal) return { achieved: true, date: streak.reached[goal] };
        return {
          achieved: false,
          progress: streak.current && streak.current < streak.best ? `${streak.current} / ${goal} dní (rekord ${streak.best})` : `${streak.best} / ${goal} dní`,
          // počítá se rozběhnutá série; rekord je jen pro informaci
          ratio: Math.min(1, (streak.current && streak.current < streak.best ? streak.current : streak.best) / goal),
        };
      }
      case 'ulohy-100':
      case 'ulohy-1000': {
        const goal = Number(def.id.slice(6));
        return solved >= goal ? { achieved: true } : { achieved: false, progress: `${solved} / ${goal}`, ratio: Math.min(1, solved / goal) };
      }
      case 'vyhra-naostro':
        return win ? { achieved: true, date: win.date } : { achieved: false, progress: 'Zatím bez výhry' };
      case 'mesicni-plan': {
        if (plan) return { achieved: true, date: plan.closed };
        if (!running) return { achieved: false, progress: 'Plán neběží' };
        const days = Math.max(0, Math.round((Date.parse(input.today) - Date.parse(running.start)) / DAY));
        return { achieved: false, progress: days >= 28 ? 'Čeká kontrolní test' : `Týden ${Math.floor(days / 7) + 1} ze 4`, ratio: Math.min(1, days / 28) };
      }
      case 'test-zlepseni':
        if (better) return { achieved: true, date: better.date };
        return { achieved: false, progress: tests.length ? `Testů: ${tests.length}` : 'Zatím bez testu' };
    }
  };

  return MILESTONES.map((def) => {
    const s = state(def);
    if (!s.achieved && seen.includes(def.id)) return { ...def, achieved: true };
    return { ...def, ...s };
  });
}

/** Nejvýznamnější z medailí (podle `rank`). */
export function topMilestone<T extends Pick<Milestone, 'rank'>>(list: T[]): T | null {
  return list.reduce<T | null>((a, m) => (!a || m.rank > a.rank ? m : a), null);
}

/** Získané medaile, o kterých hráč ještě neví; nejvýznamnější první. */
export function unseenMilestones(list: Milestone[], seen: readonly string[]): Milestone[] {
  return list.filter((m) => m.achieved && !seen.includes(m.id)).sort((a, b) => b.rank - a.rank);
}

/** Kolik dní zpátky se při prvním spuštění medaile ještě ohlásí. */
export const FIRST_RUN_RECENT_DAYS = 7;

/**
 * Při prvním spuštění (žádný záznam `sachmat.milestonesSeen`) se medaile získané dřív neohlašují jedna po druhé:
 * všechny se rovnou označí jako známé. Ohlásí se nejvýš jedna – nejvýznamnější z těch, které mají den získání
 * v posledních 7 dnech. Medaile bez známého dne (úlohy) se při prvním spuštění neohlašují; v profilu jsou vidět všechny.
 * Vrátí seznam id, která se mají uložit jako viděná.
 */
export function firstRunSeen(list: Milestone[], today: string): MilestoneId[] {
  const achieved = list.filter((m) => m.achieved);
  const from = addDay(today, -FIRST_RUN_RECENT_DAYS);
  const announce = topMilestone(achieved.filter((m) => m.date && m.date >= from));
  return achieved.filter((m) => m !== announce).map((m) => m.id);
}

/**
 * Sjednocení dvou seznamů viděných medailí (synchronizace mezi zařízeními). Neznámá id se nezahazují –
 * může je mít novější verze aplikace na jiném zařízení.
 */
export function mergeSeen(a: unknown, b: unknown): string[] | undefined {
  if (!Array.isArray(a) || !Array.isArray(b)) return undefined;
  return [...new Set([...a, ...b])].filter((x): x is string => typeof x === 'string').sort();
}

/** „12. 12. 2026“ */
export function milestoneDate(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  return `${day}. ${m}. ${y}`;
}
