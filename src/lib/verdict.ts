// Slovní hodnocení dohrané partie v kartě „Hodnocení partie“.
// První věta říká, co partii rozhodlo – výsledek a hrubé chyby. Průměrná přesnost sama o sobě klame:
// jedna hrubá chyba ji sníží jen málo a spousta snadných tahů v prohrané pozici ji naopak zvedne.
import type { Outcome } from './game';

/** pod tolik vlastních ohodnocených tahů se partie slovně nehodnotí (jen fakta) */
export const VERDICT_MIN_MOVES = 10;
/** od téhle přesnosti se k hrubým chybám dodá „zbytek jsi hrál přesně“ */
const PRECISE = 85;

export interface VerdictInput {
  /** výsledek z pohledu hráče; chybí-li, věta mluví jen o chybách */
  outcome?: Outcome | null;
  /** počet vlastních ohodnocených tahů */
  moves: number;
  /** průměrná přesnost vlastních tahů (0–100) */
  accuracy: number;
  blunders: number;
  mistakes: number;
  /** prohra na čas (pak nerozhodly tahy, ale hodiny) */
  onTime?: boolean;
}

/** „1 hrubá chyba“, „3 hrubé chyby“, „5 hrubých chyb“ */
function blunderCount(n: number): string {
  return n === 1 ? '1 hrubá chyba' : n < 5 ? `${n} hrubé chyby` : `${n} hrubých chyb`;
}

/** sloveso v minulém čase podle počtu: rozhodla 1 / rozhodly 2–4 / rozhodlo 5+ */
function past(stem: string, n: number): string {
  return stem + (n === 1 ? 'a' : n < 5 ? 'y' : 'o');
}

/**
 * Věta (nebo dvě) o tom, co partii rozhodlo. Prázdný text = partie je na slovní hodnocení moc krátká.
 */
export function gameVerdict(v: VerdictInput): string {
  if (v.moves < VERDICT_MIN_MOVES) return '';
  const acc = Math.round(v.accuracy);
  const n = v.blunders;
  const rest = acc >= PRECISE ? ` Zbytek jsi hrál přesně – ${acc} %.` : '';

  if (v.outcome === 'loss' && v.onTime) {
    return n ? `Prohra na čas. V partii ${past('byl', n)} ${blunderCount(n)}.` : 'Prohra na čas, bez hrubé chyby.';
  }
  if (n) {
    if (v.outcome === 'loss') return `Partii ${past('rozhodl', n)} ${blunderCount(n)}.${rest}`;
    if (v.outcome === 'win') {
      return `Výhra, i když v partii ${past('byl', n)} ${blunderCount(n)}. Silnější soupeř by ${n === 1 ? 'ji' : 'je'} potrestal.`;
    }
    if (v.outcome === 'draw') return `Remíza – v partii ${past('byl', n)} ${blunderCount(n)}.${rest}`;
    return `V partii ${past('byl', n)} ${blunderCount(n)}.${rest}`;
  }
  if (v.outcome === 'loss') return 'Bez hrubé chyby, soupeř byl přesnější.';
  if (v.outcome === 'win') return v.mistakes ? `Výhra bez hrubé chyby – ${acc} %.` : `Čistá partie bez hrubé chyby – ${acc} %.`;
  if (v.outcome === 'draw') return `Remíza bez hrubé chyby – ${acc} %.`;
  return `Bez hrubé chyby – ${acc} %.`;
}

/** Prohra na čas podle textu výsledku, jak ho hráč viděl („Prohrál jsi na čas.“, „Prohrál jsi (došel čas)“). */
export function lostOnTime(result: string | null | undefined): boolean {
  return !!result && /^Prohrál/.test(result) && / čas\b/.test(result);
}

/** Vysvětlení čísla přesnosti a značek u tahů – ukáže se po ťuknutí na přesnost v hodnocení partie. */
export const ACCURACY_HELP =
  'Přesnost = jak blízko byly tvoje tahy nejlepším tahům počítače, průměr za všechny tvoje tahy. Jedna hrubá chyba ji sníží jen málo – proto sleduj hlavně počet hrubých chyb.';
export const MARKS_LEGEND = '?! nepřesnost · ? chyba · ?? hrubá chyba';
