// Dlouhodobý profil hráče pro AI trenéra: co mu jde, co ne a na čem právě pracuje.
// Skládá se jen z dat v zařízení a posílá se jako krátký text spolu s otázkou.
import { KIND_INFO, type MistakeKind } from './coach';
import { weakestTheme } from './plan';
import { FACTORS, type FactorId } from './evaluate';
import type { ThinkingStats, JournalEntry, OpeningMistake } from './memory.svelte';
import type { GameRecord } from './training.svelte';

export interface ProfileInput {
  puzzleRating: number;
  history: GameRecord[];
  kinds: { kind: MistakeKind; n: number }[];
  themeStats: Record<string, { ok: number; fail: number }>;
  evalMissed: Partial<Record<FactorId, number>>;
  evalTotal: number;
  thinking: ThinkingStats;
  journal: JournalEntry[];
  openings: Record<string, OpeningMistake[]>;
  course?: { rating?: number; lesson?: string; passed: number; total: number };
  /** téma úloh prokazatelně pod průměrem hráče (lib/themePerf) */
  provenWeak?: { id: string; label: string; note: string };
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function buildProfile(p: ProfileInput): string {
  const out: string[] = [];
  out.push(`Rating úloh: ${p.puzzleRating}.`);
  if (p.course?.rating) out.push(`Vstupní test kurzu: odhad síly ${p.course.rating}.`);
  if (p.course && p.course.total)
    out.push(`Kurz: splněno ${p.course.passed}/${p.course.total} lekcí${p.course.lesson ? `, teď na lekci „${p.course.lesson}“` : ''}.`);

  const recent = p.history.slice(-10);
  if (recent.length) {
    const acc = Math.round(recent.reduce((s, g) => s + g.accuracy, 0) / recent.length);
    const bl = recent.reduce((s, g) => s + g.blunders, 0);
    out.push(`Posledních ${recent.length} partií: průměrná přesnost ${acc} %, hrubých chyb ${bl}.`);
  }
  const kinds = p.kinds.filter((k) => k.n > 0).slice(0, 3);
  if (kinds.length) out.push(`Nejčastější typy chyb (3 měsíce): ${kinds.map((k) => `${KIND_INFO[k.kind].label.toLowerCase()} ${k.n}×`).join('; ')}.`);
  const weak = p.provenWeak ? null : weakestTheme(p.themeStats);
  if (p.provenWeak) out.push(`Změřená slabina v úlohách: ${p.provenWeak.label} (${p.provenWeak.note}).`);
  if (weak && weak.rate < 0.7) out.push(`Nejslabší téma úloh: ${weak.label} (úspěšnost ${Math.round(weak.rate * 100)} %).`);

  if (p.evalTotal >= 5) {
    const miss = (Object.entries(p.evalMissed) as [FactorId, number][]).sort((a, b) => b[1] - a[1])[0];
    if (miss) out.push(`Při hodnocení pozice nejčastěji přehlíží: ${FACTORS.find((f) => f.id === miss[0])?.label.toLowerCase()}.`);
  }
  const t = p.thinking;
  const th: string[] = [];
  if (t.threatAsked >= 3) th.push(`hrozbu soupeře najde v ${pct(t.threatOk, t.threatAsked)} %`);
  if (t.whyAsked >= 3) th.push(`svůj tah zdůvodní správně v ${pct(t.whyOk, t.whyAsked)} %`);
  if (t.reflections >= 2) th.push(`zlom partie odhadne v ${pct(t.reflectHit, t.reflections)} %`);
  if (th.length) out.push(`Myšlenkový postup: ${th.join(', ')}.`);

  const op = Object.entries(p.openings)
    .flatMap(([name, list]) => list.map((m) => ({ name, ...m })))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 3);
  if (op.length)
    out.push(`Chyby v zahájení: ${op.map((m) => `${m.name.split(':')[0]} – ${m.moveNo}. ${m.san} (${m.date})`).join('; ')}.`);

  const notes = p.journal.slice(-3).reverse();
  if (notes.length) out.push(`Z deníku hráče: ${notes.map((j) => `„${j.text.slice(0, 120)}“ (${j.date})`).join(' ')}`);
  return out.join('\n').slice(0, 1500);
}
