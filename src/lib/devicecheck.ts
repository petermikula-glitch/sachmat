// Zkouška zařízení: co na tomto telefonu / tabletu / počítači opravdu funguje.
// Každá zkouška vrací výsledek s krátkým českým popisem; nic neukládá a nic neposílá sama.

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'skip';

export interface CheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  /** co se zjistilo (pro hráče) */
  detail: string;
  /** jak dlouho zkouška trvala (ms), pokud to dává smysl */
  ms?: number;
}

export interface Check {
  id: string;
  label: string;
  run: () => Promise<Omit<CheckResult, 'id' | 'label'>>;
}

/** Spustí zkoušku s časovým limitem; výjimka nebo vypršení = neúspěch s popisem. */
export async function runCheck(c: Check, timeoutMs = 30_000): Promise<CheckResult> {
  const started = Date.now();
  try {
    const r = await Promise.race([
      c.run(),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`nedoběhlo do ${Math.round(timeoutMs / 1000)} s`)), timeoutMs)),
    ]);
    return { id: c.id, label: c.label, ...r, ms: r.ms ?? Date.now() - started };
  } catch (e) {
    return { id: c.id, label: c.label, status: 'fail', detail: (e as Error)?.message || 'chyba', ms: Date.now() - started };
  }
}

/** Shrnutí pro nadpis: kolik zkoušek prošlo a kolik ne. */
export function summarize(results: CheckResult[]): { ok: number; warn: number; fail: number; skip: number; text: string } {
  const n = { ok: 0, warn: 0, fail: 0, skip: 0 };
  for (const r of results) n[r.status]++;
  const text = n.fail
    ? `${n.fail} ${n.fail === 1 ? 'věc nefunguje' : n.fail < 5 ? 'věci nefungují' : 'věcí nefunguje'}, ${n.ok} v pořádku.`
    : n.warn
      ? `Všechno podstatné funguje, ${n.warn} ${n.warn === 1 ? 'věc' : n.warn < 5 ? 'věci' : 'věcí'} jen částečně.`
      : 'Všechno funguje.';
  return { ...n, text };
}

export const STATUS_ICON: Record<CheckStatus, string> = { ok: '✓', warn: '!', fail: '✗', skip: '–' };
