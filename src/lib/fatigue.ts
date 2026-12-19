// Hlídání únavy: po sérii proher nebo při klesající přesnosti je lepší přestávka než další partie.

export interface PlayedGame {
  /** čas dohrání (ms) */
  at?: number;
  outcome?: 'win' | 'loss' | 'draw';
  accuracy: number;
  blunders: number;
}

export interface FatigueAdvice {
  kind: 'losses' | 'dropping' | 'blunders' | 'late';
  text: string;
}

/** partie v jednom „sezení“: mezi dvěma po sobě jdoucími není delší pauza než tato */
const SESSION_GAP = 45 * 60_000;
/** rada platí jen chvíli po poslední partii */
const FRESH = 30 * 60_000;

/** Partie posledního sezení (od nejstarší), nebo prázdné pole, když poslední partie skončila dávno. */
export function lastSession<T extends PlayedGame>(games: T[], now: number): T[] {
  const timed = games.filter((g) => typeof g.at === 'number' && g.at <= now).sort((a, b) => a.at! - b.at!);
  if (!timed.length || now - timed.at(-1)!.at! > FRESH) return [];
  const out = [timed.at(-1)!];
  for (let i = timed.length - 2; i >= 0; i--) {
    if (out[0].at! - timed[i].at! > SESSION_GAP) break;
    out.unshift(timed[i]);
  }
  return out;
}

/** Má si hráč dát pauzu? Vrací radu, nebo null. `hour` = hodina místního času (0–23). */
export function fatigueAdvice(games: PlayedGame[], now: number, hour: number): FatigueAdvice | null {
  const s = lastSession(games, now);
  if (!s.length) return null;
  const last = s.at(-1)!;
  if (s.length >= 2 && last.outcome === 'loss' && s.at(-2)!.outcome === 'loss') {
    const n = [...s].reverse().findIndex((g) => g.outcome !== 'loss');
    const streak = n === -1 ? s.length : n;
    return {
      kind: 'losses',
      text: `${streak === 2 ? 'Dvě prohry' : `${streak} prohry`} za sebou. Partie hned po prohře bývá horší – dej si aspoň deset minut pauzu, nebo si místo další partie projdi chyby z té poslední.`,
    };
  }
  if (s.length >= 3 && last.accuracy <= s[0].accuracy - 10) {
    return {
      kind: 'dropping',
      text: `Tohle by byla ${s.length + 1}. partie v řadě a přesnost ti klesá (${s[0].accuracy} % → ${last.accuracy} %). Hlava je unavená; další partie teď spíš uškodí.`,
    };
  }
  if (last.blunders >= 3) {
    return {
      kind: 'blunders',
      text: `V poslední partii byly ${last.blunders} hrubé chyby. Než začneš další, zopakuj si je – jinak je zahraješ znovu.`,
    };
  }
  if ((hour >= 23 || hour < 5) && s.length >= 2) {
    return { kind: 'late', text: 'Je pozdě a máš za sebou už víc partií. Unavený hráč přehlíží hrozby – pokračuj raději zítra.' };
  }
  return null;
}
