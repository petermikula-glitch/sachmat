// „Kontrola před tahem“: v rozhodující chvíli partie s trenérem se tah hned nezahraje. Hráč nejdřív ukáže,
// co jeho tah dovolí soupeři (zahraje za soupeře jeho nejlepší odpověď, nebo řekne „Nic nebezpečného“),
// trenér to porovná s enginem a teprve pak hráč tah potvrdí, nebo vybere jiný.
// Čistá logika bez prohlížeče – testy v tests/precheck.test.ts.
//
// Kdy se kontrola spustí (precheckDue):
//  - jen v partii s trenérem (naostro nikdy) a jen když je zapnutá (precheckEnabled),
//  - pozice je rozhodující podle pravidla v critical.ts (isCritical) a hráč signál „Tady se rozhoduje“
//    ještě potřebuje (critSignalNeeded – ubývající pomoc),
//  - nejvýš PRECHECK_MAX× za partii a mezi dvěma kontrolami aspoň PRECHECK_GAP půltahů,
//  - tah nekončí partii (po matu nebo patu není co odhadovat).
//
// Míra pomoci (teacher.ts): na nejvyšší úrovni „Bez Strážce“ (nic tě nezastaví) se kontrola nespouští,
// i když je v nastavení zapnutá – ubírání pomoci ji tak vypne samo. Při vrácení pomoci se zase vrátí.
import type { Color } from 'chess.js';
import type { Analysis, Score } from './engine';
import { winPct } from './chessutil';
import { vOf, zOf } from './critical';

/** nejvýš tolik kontrol za partii */
export const PRECHECK_MAX = 3;
/** mezi dvěma kontrolami aspoň tolik půltahů */
export const PRECHECK_GAP = 8;
/** tip hráče je „stejně dobrý“ jako nejlepší odpověď, když soupeři dá nejvýš o tolik % šance na výhru méně */
export const EQUAL_MARGIN = 5;

/** Je kontrola zapnutá? Nastavení (výchozí zapnuto) a míra pomoci: na nejvyšší úrovni (`maxHelp`) ne. */
export function precheckEnabled(setting: boolean | undefined, helpLevel: number, maxHelp: number): boolean {
  return setting !== false && helpLevel < maxHelp;
}

/** Kontroly v jedné partii (ukládá se v partii, aby obnovení stránky nepřidalo další). */
export interface PrecheckLog {
  /** kolik kontrol v partii začalo */
  n: number;
  /** půltah (počet tahů v partii), ve kterém začala poslední */
  ply: number;
}

export interface PrecheckWhen {
  /** partie naostro */
  real: boolean;
  /** kontrola zapnutá (precheckEnabled) */
  enabled: boolean;
  /** pozice je rozhodující (isCritical) */
  critical: boolean;
  /** hráč rozhodující chvíle ještě nezvládá (critSignalNeeded) */
  needed: boolean;
  /** kontroly v partii zatím */
  log?: PrecheckLog | null;
  /** počet tahů v partii před zvažovaným tahem */
  ply: number;
  /** zvažovaný tah končí partii (mat, pat…) */
  gameOver: boolean;
}

/** Má se před tímto tahem spustit kontrola? */
export function precheckDue(w: PrecheckWhen): boolean {
  if (w.real || !w.enabled || !w.critical || !w.needed || w.gameOver) return false;
  const log = w.log;
  if (!log) return true;
  return log.n < PRECHECK_MAX && w.ply - log.ply >= PRECHECK_GAP;
}

/** Zápis nově začaté kontroly do partie. */
export function logPrecheck(log: PrecheckLog | null | undefined, ply: number): PrecheckLog {
  return { n: (log?.n ?? 0) + 1, ply };
}

/**
 * Jak dobře hráč odhadl soupeřovu odpověď:
 *  - 'best': zahrál přesně nejlepší odpověď enginu,
 *  - 'equal': jiná odpověď, ale pro soupeře stejně dobrá (nejvýš o EQUAL_MARGIN % horší),
 *  - 'weaker': soupeř má výrazně lepší odpověď,
 *  - 'none': hráč řekl „Nic nebezpečného“.
 */
export type GuessKind = 'best' | 'equal' | 'weaker' | 'none';

/**
 * Porovná tip hráče s rozborem pozice po zvažovaném tahu (`after`, soupeř na tahu, ideálně víc variant).
 * `guessScore` = hodnocení pozice po tipu, když tip mezi variantami rozboru není (jinak se nepoužije).
 * `opp` = barva soupeře.
 */
export function judgeGuess(guess: string | null, after: Analysis, guessScore: Score | null, opp: Color): GuessKind {
  if (!guess) return 'none';
  if (guess === after.bestmove) return 'best';
  const best = after.lines[0]?.score;
  if (!best) return 'weaker';
  const line = after.lines.find((l) => l.pv[0] === guess);
  const sc = line?.score ?? guessScore;
  if (!sc) return 'weaker';
  return winPct(best, opp) - winPct(sc, opp) <= EQUAL_MARGIN ? 'equal' : 'weaker';
}

/** Kazí zvažovaný tah partii? Stejné hranice jako hodnocení tahů (chyba a hrubá chyba, coach.ts). */
export function isDanger(cls: string): boolean {
  return cls === 'mistake' || cls === 'blunder';
}

export interface PrecheckResult {
  /** hráč odpověděl správně: našel nejlepší (nebo stejně dobrou) odpověď, nebo správně řekl, že nic nehrozí */
  found: boolean;
  /** zvažovaný tah něco kazí */
  danger: boolean;
  /** tah něco kazil a hráč hrozbu našel sám */
  threatFound: boolean;
  /** nadpis panelu */
  title: string;
  /** tón: dobře / pozor */
  tone: 'good' | 'warn' | 'info';
}

/** Výsledek kontroly ze tipu hráče a hodnocení zvažovaného tahu. `bestSan` = soupeřova nejlepší odpověď. */
export function precheckResult(kind: GuessKind, danger: boolean, bestSan: string): PrecheckResult {
  const right = kind === 'best' || kind === 'equal';
  const found = right || (kind === 'none' && !danger);
  const threatFound = danger && right;
  let title: string;
  let tone: PrecheckResult['tone'];
  if (kind === 'best') {
    title = 'Správně, tohle je soupeřova nejlepší odpověď.';
    tone = danger ? 'warn' : 'good';
  } else if (kind === 'equal') {
    title = `Správně – pro soupeře stejně dobrá odpověď jako jeho nejlepší (${bestSan}).`;
    tone = danger ? 'warn' : 'good';
  } else if (kind === 'weaker') {
    title = `Soupeř má silnější odpověď: ${bestSan}.`;
    tone = danger ? 'warn' : 'info';
  } else if (danger) {
    title = `Pozor, něco tu je: soupeř odpoví ${bestSan}.`;
    tone = 'warn';
  } else {
    title = `Souhlasím, nic vážného soupeři nedovoluješ. Jeho nejlepší odpověď je ${bestSan}.`;
    tone = 'good';
  }
  return { found, danger, threatFound, title, tone };
}

/** Druhá věta výsledku: co z toho plyne pro zvažovaný tah. `cls` = hodnocení zvažovaného tahu. */
export function precheckAdvice(r: PrecheckResult, cls: string): string {
  if (r.danger) return cls === 'blunder' ? 'Tvůj tah by byl hrubá chyba – zvaž jiný.' : 'Tvůj tah by pozici zhoršil – zvaž jiný.';
  if (r.found) return 'Tvůj tah ji snese – můžeš ho zahrát.';
  return 'Tvůj tah ji ale snese – můžeš ho zahrát.';
}

/**
 * Vysvětlení chyby z hodnocení tahu (coach.ts) bez prozrazení lepšího tahu: hráč ho má najít sám,
 * když se rozhodne vybrat jiný tah.
 */
export function threatLines(lines: string[]): string[] {
  return lines.filter((l) => !/^(Lepší bylo|Přehlédl jsi mat)/.test(l));
}

/** Tah, který hráč po kontrole odmítl („Vybrat jiný tah“) a za který se připsala zachráněná hrubá chyba. */
export interface RejectedMove {
  /** pozice před tahem */
  fen: string;
  uci: string;
}

/**
 * Zahrál hráč po „Vybrat jiný tah“ ve stejné pozici přesto odmítnutý tah? Pak se zachráněná hrubá chyba
 * nepočítá (jinak by ji započítal ještě Strážce, nebo by byla zachráněná i zahraná zároveň).
 */
export function replaysRejected(r: RejectedMove | null | undefined, fen: string, uci: string): boolean {
  return !!r && r.fen === fen && r.uci === uci;
}

// ---------- statistika (sachmat.precheck, synchronizuje se jako počítadla) ----------

export interface PrecheckStats {
  /** dokončené kontroly */
  checks: number;
  /** správné odpovědi (found) */
  found: number;
  /** kontroly, kde tah něco kazil */
  threats: number;
  /** z nich hrozbu hráč našel sám */
  threatsFound: number;
  /** po kontrole hráč vybral jiný tah */
  changed: number;
}

export const EMPTY_PRECHECK: PrecheckStats = { checks: 0, found: 0, threats: 0, threatsFound: 0, changed: 0 };

/** Přičte dokončenou kontrolu (vrací nový objekt). */
export function addPrecheck(s: PrecheckStats, r: Pick<PrecheckResult, 'found' | 'danger' | 'threatFound'>, changed: boolean): PrecheckStats {
  return {
    checks: s.checks + 1,
    found: s.found + (r.found ? 1 : 0),
    threats: s.threats + (r.danger ? 1 : 0),
    threatsFound: s.threatsFound + (r.threatFound ? 1 : 0),
    changed: s.changed + (changed ? 1 : 0),
  };
}

/** Řádek do profilu, nebo null bez dokončené kontroly. */
export function precheckSummary(s: PrecheckStats): string | null {
  if (!s.checks) return null;
  let out = `Správně jsi odhadl soupeřovu odpověď ${vOf(s.found)} ${s.found} ${zOf(s.checks)} ${s.checks} ${s.checks === 1 ? 'případu' : 'případů'}.`;
  if (s.threats) out += ` Když tah něco kazil (${s.threats}×), hrozbu jsi odhalil ${s.threatsFound}×.`;
  out += s.changed ? ` Po kontrole jsi tah změnil ${s.changed}×.` : ' Tah jsi po kontrole zatím nikdy nezměnil.';
  return out;
}
