// Rozdělaná práce (test lekce, vstupní test, kvíz, Hádej tah…): průběžně se ukládá,
// aby se po odchodu z aplikace dalo pokračovat tam, kde hráč skončil.
import { persist } from './store.svelte';

type Entry = { t: number } & Record<string, unknown>;

const KEY = 'sachmat.resume';
const MAX_AGE = 30 * 86_400_000;

function load(): Record<string, Entry> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export const resume = $state<Record<string, Entry>>(load());

/** Uložený rozdělaný stav (nebo null, když není nebo je starší než 30 dní). */
export function getResume<T extends object>(key: string): (T & { t: number }) | null {
  const e = resume[key];
  if (!e || e.done || typeof e.t !== 'number' || Date.now() - e.t > MAX_AGE) return null;
  return e as unknown as T & { t: number };
}

export function setResume(key: string, data: object) {
  resume[key] = { ...data, t: Date.now() };
  // staré záznamy průběžně uklízíme
  for (const k of Object.keys(resume)) if (Date.now() - (resume[k]?.t ?? 0) > MAX_AGE) delete resume[k];
  persist(KEY, resume);
}

/**
 * Rozdělaná práce je dokončená nebo zahozená. Místo smazání zůstane značka s časem – jinak by ji
 * synchronizace vrátila z druhého zařízení, které o dokončení ještě neví.
 */
export function clearResume(key: string) {
  if (!key || !(key in resume) || resume[key]?.done) return;
  resume[key] = { t: Date.now(), done: true };
  for (const k of Object.keys(resume)) if (Date.now() - (resume[k]?.t ?? 0) > MAX_AGE) delete resume[k];
  persist(KEY, resume);
}

/** „před 5 minutami“, „včera“ … pro nabídku Pokračovat */
export function agoText(t: number): string {
  const min = Math.round((Date.now() - t) / 60_000);
  if (min < 2) return 'před chvílí';
  if (min < 60) return `před ${min} minutami`;
  const h = Math.round(min / 60);
  if (h < 24) return h === 1 ? 'před hodinou' : `před ${h} hodinami`;
  const d = Math.round(h / 24);
  return d === 1 ? 'včera' : `před ${d} dny`;
}
