// Sběr dat pro profil hráče z úložišť aplikace + týdenní záznamy vývoje.
import { ratedPuzzleCount } from './ratedLog.svelte';
import { stats, today, persist, settings } from './store.svelte';
import { history, themeStats, drill, endgameProgress, addDays } from './training.svelte';
import { evalStats, techniqueStats } from './drills.svelte';
import { thinking, openingMemory } from './memory.svelte';
import { course, courseProgress } from './course.svelte';
import { LESSON_INDEX, PLAN_PUZZLE_LEVELS } from '../content/contentIndex';
import { ENDGAMES } from '../content/endgames';
import { REPERTOIRES } from '../content/repertoire';
import { readStore } from './repcustom';
import { estimateRating, weekKey, type LevelInput, type Snapshot, sourceSet } from './level';
import { skillEstimates, weakestSkill, planDifficulty, PLAN_LEVEL_RATING, type SkillEst } from './skills';
import { readPlanStats } from './planStats';
import { readPlanFirst } from './planFirst';
import { rated } from './ratedLog.svelte';
import { importState } from './importCheck.svelte';

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function levelInput(now = today()): LevelInput {
  const from = addDays(now, -13);
  const guard = { ok: 0, fail: 0 };
  for (const [d, v] of Object.entries(drill.days)) {
    if (d >= from && d <= now) {
      guard.ok += v.ok;
      guard.fail += v.fail;
    }
  }
  const plans = readJson<Record<string, boolean>>('sachmat.plans', {});
  const cards = Object.values(readJson<Record<string, { box: number }>>('sachmat.rep', {}));
  // vestavěné varianty + vlastní („Moje varianty“)
  const total = REPERTOIRES.reduce((a, r) => a + r.lines.length, 0) + readStore(readJson<unknown>('sachmat.repCustom', null)).lines.length;
  return {
    today: now,
    puzzleRating: stats.puzzleRating,
    puzzlesDone: ratedPuzzleCount(),
    gameRating: stats.gameRating,
    ratedGames: stats.ratedGames ?? 0,
    diagnosisRating: course.diagnosis?.rating,
    diagnosisSe: course.diagnosis?.se,
    diagnosisDate: course.diagnosis?.date,
    outside: importState.rating ?? null,
    history,
    themeStats,
    guard,
    thinking,
    evalQuiz: { total: evalStats.total, points: evalStats.points },
    plans: { ok: Object.values(plans).filter(Boolean).length, total: Object.keys(plans).length },
    repertoire: { cards: cards.length, avgBox: cards.length ? cards.reduce((a, c) => a + (c.box ?? 0), 0) / cards.length : 0, total },
    openingMistakes: Object.values(openingMemory).reduce((a, l) => a + l.length, 0),
    endgames: { mastered: ENDGAMES.filter((e) => (endgameProgress[e.id]?.solved ?? 0) > 0).length, total: ENDGAMES.length },
    technique: { ok: techniqueStats.win.ok + techniqueStats.hold.ok, tries: techniqueStats.win.tries + techniqueStats.hold.tries },
    course: courseProgress(LESSON_INDEX, course),
  };
}

/** První pokusy u strategických úloh s obtížností podle úrovně úlohy. */
function planFirstItems(): { r: number; ok: 0 | 1 }[] {
  const first = readPlanFirst();
  // obtížnost: výchozí podle úrovně úlohy, upravená změřenými součty prvních pokusů (lib/planStats)
  const measured = readPlanStats().stats;
  // pořadí jako v obsahu úloh (rejstřík ho zachovává)
  return Object.entries(PLAN_PUZZLE_LEVELS)
    .filter(([id]) => first[id])
    .map(([id, level]) => ({ r: planDifficulty(PLAN_LEVEL_RATING[level] ?? 1500, measured[id]), ok: first[id].ok }));
}

/** Šest dovedností z měřených výkonů (lib/skills). Volej uvnitř $derived. */
export function skillsNow(input: LevelInput = levelInput()): SkillEst[] {
  return skillEstimates({
    strength: estimateRating(input),
    puzzles: rated.log.puzzles,
    puzzleRating: input.puzzleRating,
    history: input.history,
    plans: input.plans,
    evalQuiz: input.evalQuiz,
    endgames: input.endgames,
    repertoire: input.repertoire,
    planFirst: planFirstItems(),
    puzzlesDone: input.puzzlesDone,
  });
}
/** dovednost s největším prokazatelným propadem – pro „Na čem teď pracovat“ */
export const weakSkillNow = () => weakestSkill(skillsNow());

/** týden (pondělí, YYYY-MM-DD) → stav na začátku toho týdne */
export const profileLog = $state<Record<string, Snapshot>>(readJson('sachmat.profileLog', {}));

/** Jednou týdně si uloží aktuální stav, aby šlo ukázat vývoj. Volá se při otevření Domů a Profilu. */
export function snapshotProfile(now = today()) {
  const key = weekKey(now);
  if (profileLog[key]) return;
  const input = levelInput(now);
  const est = estimateRating(input);
  // dokud nejsou žádná data, není co zaznamenat – výchozí hodnoty by se jinak staly základem pro srovnání
  if (est.confidence === 0) return;
  profileLog[key] = { r: est.rating, pr: stats.puzzleRating, gr: stats.gameRating, sk: {}, pn: input.puzzlesDone, gn: input.ratedGames, b: 2, src: sourceSet(est), sc: Math.round(est.sdChange), u: Math.round(est.sd) };
  const keys = Object.keys(profileLog).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 104))) delete profileLog[k];
  persist('sachmat.profileLog', profileLog);
}

/** jméno hráče: vlastní z profilu, jinak online přezdívka */
export function playerName(): string {
  if (settings.playerName?.trim()) return settings.playerName.trim();
  const online = readJson<{ name?: string } | null>('sachmat.online', null);
  return online?.name ?? '';
}

/** první den, kdy hráč v aplikaci trénoval */
export function firstDay(): string | null {
  const days = Object.keys(stats.days).sort();
  // partie hrané jinde (import) můžou být starší než první trénink v aplikaci
  const h = history.find((g) => g.source !== 'import')?.date;
  const first = [days[0], h].filter(Boolean).sort()[0];
  return first ?? null;
}
