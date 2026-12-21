// Medaile za milníky: výpočet ze stavu aplikace a seznam medailí, o kterých hráč už ví (`sachmat.milestonesSeen`,
// synchronizuje se jako sjednocení). Logika je v ./milestones.
import { kv } from './kv';
import { persist, stats, today, activeDay } from './store.svelte';
import { history } from './training.svelte';
import { cycle } from './teacher.svelte';
import { course } from './course.svelte';
import { diagHistoryOf } from './courseutil';
import { computeMilestones, firstRunSeen, unseenMilestones, type Milestone } from './milestones';

export const MILESTONES_SEEN_KEY = 'sachmat.milestonesSeen';

function loadSeen(): string[] | null {
  try {
    const raw = kv.getItem(MILESTONES_SEEN_KEY);
    if (raw === null) return null;
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const loaded = loadSeen();
export const milestonesSeen = $state<{ ids: string[] }>({ ids: loaded ?? [] });
/** úplně první spuštění s medailemi (po aktualizaci nebo na novém zařízení) */
let firstRun = loaded === null;

/** Stav všech medailí podle aktuálních dat. */
export function milestonesNow(t = today()): Milestone[] {
  return computeMilestones(
    {
      activeDays: Object.keys(stats.days).filter((d) => activeDay(stats.days[d])),
      puzzlesSolved: stats.puzzlesSolved,
      history,
      cycles: [...cycle.past, ...(cycle.current ? [cycle.current] : [])],
      tests: diagHistoryOf(course),
      today: t,
    },
    milestonesSeen.ids,
  );
}

/**
 * Při prvním spuštění označí dřív získané medaile jako známé (neohlašují se zpětně jedna po druhé), viz firstRunSeen.
 * Volá se před prvním zobrazením upozornění.
 */
export function initMilestones(t = today()) {
  if (!firstRun) return;
  firstRun = false;
  milestonesSeen.ids = firstRunSeen(milestonesNow(t), t);
  persist(MILESTONES_SEEN_KEY, milestonesSeen.ids);
}

/** Nově získané medaile, o kterých hráč ještě neví (nejvýznamnější první). */
export function newMilestones(t = today()): Milestone[] {
  return unseenMilestones(milestonesNow(t), milestonesSeen.ids);
}

/** Hráč medaile viděl (zavřel upozornění, otevřel profil): všechny získané jsou známé. */
export function markMilestonesSeen(t = today()) {
  const got = milestonesNow(t)
    .filter((m) => m.achieved)
    .map((m) => m.id);
  const ids = [...new Set([...milestonesSeen.ids, ...got])].sort();
  if (ids.length === milestonesSeen.ids.length) return;
  milestonesSeen.ids = ids;
  persist(MILESTONES_SEEN_KEY, ids);
}
