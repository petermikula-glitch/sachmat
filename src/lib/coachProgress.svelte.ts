// Spojení uložených dat s „Co ti pomáhá“ (./effect), s rozložením Tréninku (./exercises) a s měsíční zprávou
// (./monthReport). Funkce čtou reaktivní úložiště – volej je uvnitř $derived.
import { stats, today, settings } from './store.svelte';
import { history, kindDays, kindLog, kindTotals } from './training.svelte';
import { hasPlayedDate } from './played';
import { provenHaste } from './tempo';
import { profileLog } from './profileData.svelte';
import { usage, monthSeen, hasUsed } from './usage.svelte';
import { effectRows, recentWindows, kindCountByDay, helpfulFor, effectNumbers, type EffectRow } from './effect';
import { weaknessTargets, targetsWeakness, type Target } from './exercises';
import { buildMonthReport, monthNotice, monthsWithData, type MonthReport } from './monthReport';
import type { MistakeKind } from './coach';

const playedGames = () => history.filter(hasPlayedDate);

/** Účinek cvičení: posledních 30 dní proti předchozím 30. */
export function effectNow(t = today()): EffectRow[] {
  const { before, now } = recentWindows(t);
  return effectRows({ games: playedGames(), kindCount: kindCountByDay(kindDays), usage }, before, now);
}

/** Nejčastější typy přehlédnutí za poslední tři měsíce (bez strategických chyb), nejvýš dva, každý aspoň 2×. */
export function topKindsNow(): MistakeKind[] {
  return kindTotals(3)
    .filter((k) => k.kind !== 'pozicni' && k.n >= 2)
    .slice(0, 2)
    .map((k) => k.kind);
}

/** Slabiny hráče jako cíle cvičení (typy přehlédnutí a propočet). */
export function weaknessesNow(): Target[] {
  const haste = provenHaste(history.filter((h) => typeof h.timedErr === 'number').slice(-20));
  return weaknessTargets(kindTotals(3), haste?.pct ?? null);
}

/** Cvičení do denního plánu: míří na nejčastější chybu a vypadá to, že pomáhá. */
export function helpfulForPlan(t = today()): { row: EffectRow; numbers: string } | null {
  const row = helpfulFor(effectNow(t), topKindsNow());
  return row ? { row, numbers: effectNumbers(row) } : null;
}

/**
 * Rozložení Tréninku: schovávat nepoužívaná cvičení, která nemíří na slabiny? Jen když slabiny známe
 * a hráč nechce vidět všechno. `planIds` = cvičení, na která odkazuje dnešní plán (Trénink je zná z todayPlan;
 * tady se neimportuje, aby nevznikl kruh) – ta se neschovávají a dostanou místo přednostně.
 */
export function trainingLayout(planIds: string[] = []): {
  showAll: boolean;
  active: boolean;
  relevant: (id: string) => boolean;
  prefer: (id: string) => boolean;
} {
  const weak = weaknessesNow();
  const inPlan = (id: string) => planIds.includes(id);
  return {
    showAll: settings.showAllDrills === true,
    active: weak.length > 0,
    relevant: (id: string) => inPlan(id) || hasUsed(id) || targetsWeakness(id, weak),
    prefer: inPlan,
  };
}

// ---------- měsíční zpráva ----------

function monthInputBase() {
  return {
    today: today(),
    games: playedGames(),
    days: stats.days,
    kindLog,
    usage,
    profileLog,
    current: { puzzleRating: stats.puzzleRating, gameRating: stats.gameRating },
  };
}

export function availableMonths(): string[] {
  return monthsWithData(monthInputBase());
}

export function monthReportFor(month: string): MonthReport {
  return buildMonthReport({ ...monthInputBase(), month });
}

/** Měsíc, na jehož zprávu má upozornit úvodní obrazovka (nebo null). */
export function monthNoticeNow(t = today()): string | null {
  const months = new Set(availableMonths());
  return monthNotice(t, monthSeen.month, (m) => months.has(m));
}
