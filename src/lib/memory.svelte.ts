// „Trenér si pamatuje“: deník, statistiky myšlenkového postupu (Co hrozí? / Proč tento tah? / sebereflexe)
// a chyby podle zahájení. Data jsou jen v zařízení (a synchronizují se jako ostatní klíče sachmat.*).
import { persist, today } from './store.svelte';
import { czechOpeningName } from './openings';
import type { MistakeKind } from './coach';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// ---------- myšlenkový postup ----------

export interface ThinkingStats {
  threatAsked: number;
  threatOk: number;
  whyAsked: number;
  whyOk: number;
  reflections: number;
  /** zlom partie trefený přesně nebo do dvou tahů */
  reflectHit: number;
  socratic: number;
  socraticOk: number;
}

export const thinking = $state<ThinkingStats>({
  threatAsked: 0,
  threatOk: 0,
  whyAsked: 0,
  whyOk: 0,
  reflections: 0,
  reflectHit: 0,
  socratic: 0,
  socraticOk: 0,
  ...load<Partial<ThinkingStats>>('sachmat.thinking', {}),
});

export function recordThinking(kind: 'threat' | 'why' | 'reflect' | 'socratic', ok: boolean) {
  if (kind === 'threat') {
    thinking.threatAsked++;
    if (ok) thinking.threatOk++;
  } else if (kind === 'why') {
    thinking.whyAsked++;
    if (ok) thinking.whyOk++;
  } else if (kind === 'reflect') {
    thinking.reflections++;
    if (ok) thinking.reflectHit++;
  } else {
    thinking.socratic++;
    if (ok) thinking.socraticOk++;
  }
  persist('sachmat.thinking', thinking);
}

// ---------- deník ----------

export interface JournalEntry {
  id: string;
  date: string;
  text: string;
  source: 'den' | 'partie' | 'lekce';
  /** odpověď na připomenutí po týdnu */
  recall?: 'ano' | 'zatim-ne';
}

export const journal = $state<JournalEntry[]>(load('sachmat.journal', []));

export function addJournal(text: string, source: JournalEntry['source'] = 'den', date = today()) {
  const t = text.trim().slice(0, 280);
  if (!t) return;
  journal.push({ id: `${date}-${Math.random().toString(36).slice(2, 7)}`, date, text: t, source });
  if (journal.length > 400) journal.splice(0, journal.length - 400);
  persist('sachmat.journal', journal);
}

export function wroteToday(date = today()): boolean {
  return journal.some((j) => j.date === date && j.source === 'den');
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86_400_000);
}

/** Záznam starý 6–14 dní, na který se trenér ještě nezeptal („Platí to pořád?“). */
export function recallEntry(date = today()): JournalEntry | null {
  const due = journal.filter((j) => !j.recall && daysBetween(j.date, date) >= 6 && daysBetween(j.date, date) <= 14);
  return due[0] ?? null;
}

export function answerRecall(id: string, answer: 'ano' | 'zatim-ne') {
  const j = journal.find((x) => x.id === id);
  if (!j) return;
  j.recall = answer;
  persist('sachmat.journal', journal);
}

// ---------- chyby podle zahájení ----------

export interface OpeningMistake {
  date: string;
  kind: MistakeKind;
  san: string;
  moveNo: number;
}

/** zahájení (název) → poslední chyby v něm */
export const openingMemory = $state<Record<string, OpeningMistake[]>>(migrateOpenings(load('sachmat.openingMemory', {})));

/**
 * Starší verze ukládaly chyby pod anglickým názvem zahájení („King's Knight Opening“). Názvy jsou teď
 * česky, takže staré záznamy převedeme, jinak by se připomínky se stejným zahájením už nespárovaly.
 */
function migrateOpenings(raw: Record<string, OpeningMistake[]>): Record<string, OpeningMistake[]> {
  const out: Record<string, OpeningMistake[]> = {};
  let changed = false;
  for (const [k, list] of Object.entries(raw ?? {})) {
    if (!Array.isArray(list)) continue;
    const nk = czechOpeningName(k);
    if (nk !== k) changed = true;
    out[nk] = [...(out[nk] ?? []), ...list].sort((x, y) => (x.date < y.date ? -1 : 1)).slice(-6);
  }
  if (changed) persist('sachmat.openingMemory', out);
  return out;
}

export function rememberOpeningMistake(opening: string, m: Omit<OpeningMistake, 'date'>, date = today()) {
  if (!opening) return;
  openingMemory[opening] ??= [];
  const list = openingMemory[opening];
  list.push({ ...m, date });
  if (list.length > 6) list.splice(0, list.length - 6);
  persist('sachmat.openingMemory', openingMemory);
}

/** Nejbližší „rodina“ zahájení: „Italská hra: Giuoco Piano“ → „Italská hra“. */
export function openingFamily(name: string): string {
  return name.split(':')[0].trim();
}

export function openingReminder(opening: string): string | null {
  const fam = openingFamily(opening);
  const list = Object.entries(openingMemory)
    .filter(([k]) => openingFamily(k) === fam)
    .flatMap(([, v]) => v)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!list.length) return null;
  const last = list[0];
  return `Minule jsi v zahájení ${fam} zahrál ${last.moveNo}. ${last.san} – ${KIND_SHORT[last.kind]}. Dej si tentokrát pozor.`;
}

const KIND_SHORT: Record<MistakeKind, string> = {
  visici: 'nechal jsi figuru bez ochrany',
  vidlicka: 'přehlédl jsi vidličku',
  sach: 'přehlédl jsi šach',
  mat: 'dovolil jsi mat',
  'zakladni-rada': 'slabá základní řada',
  'prehlednuty-mat': 'přehlédl jsi vlastní mat',
  prilezitost: 'přehlédl jsi vlastní taktiku',
  pozicni: 'strategická chyba',
};
