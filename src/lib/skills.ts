// Šest dovedností na společné stupnici (0.52, algorithms.md F1.4). Dřív to bylo šest čísel 0–100, každé z jiného
// vzorce a z celoživotních průměrů – nedala se srovnat mezi sebou ani v čase. Teď:
//  · co se změřit dá, je odhad na stejné stupnici jako úroveň (Lichess rapid) s rozsahem, jen z měřených výkonů
//    bez pomoci a z klouzavého okna (posledních 400 hodnocených úloh, posledních 10 partií bez pomoci);
//  · „slabší místo“ / „silnější místo“ se řekne jen u rozdílu většího než dvojnásobek nejistoty;
//  · strategie (od 0.60) se měří z prvních pokusů u úloh „Vyber plán“ – hrubě, s přiznanou nejistotou stupnice.
import type { RatedPuzzle } from './ratedLog';
import type { LevelGame, SkillId, Strength } from './level';
import { groupVsRest, groupCount, THEME_MIN } from './themePerf';
import { Z, MIN_GAMES } from './significance';

/** vícetahové úlohy (tři a víc tahů řešení) – měří, jak daleko hráč dopočítá */
export const CALC_THEMES = ['long', 'veryLong', 'mateIn3'];
/** úlohy z koncovek (značka fáze partie u úlohy) */
export const ENDGAME_THEMES = ['endgame', 'rookEndgame', 'pawnEndgame'];
/** úlohy z prvních tahů partie */
export const OPENING_THEMES = ['opening'];
/** témata, která se kvůli dovednostem zapisují k hodnocené úloze navíc k tématům z filtrů */
export const SKILL_THEMES = [...CALC_THEMES, ...ENDGAME_THEMES, ...OPENING_THEMES];

/** nejmíň strategických úloh řešených poprvé, aby se strategie odhadla */
export const STRATEGY_MIN = 12;
/** obtížnost strategické úlohy podle její úrovně 1–3 (stupnice Lichess rapid; odhad, ne měření) */
export const PLAN_LEVEL_RATING: Record<number, number> = { 1: 1100, 2: 1500, 3: 1850 };
/** nejistota té stupnice */
export const STRATEGY_SCALE_SD = 200;
/** pravděpodobnost uhodnutí při výběru ze tří plánů */
const GUESS = 1 / 3;

/**
 * Odhad síly z úloh s výběrem odpovědi (model s hádáním): P(správně) = c + (1 − c) / (1 + 10^((r − θ)/400)).
 * Největší věrohodnost hledaná půlením na 400–2600; směrodatná chyba z Fisherovy informace.
 */
export function choiceEstimate(items: { r: number; ok: 0 | 1 }[], guess = GUESS, prior?: { mu: number; sd: number }): { theta: number; se: number } | null {
  if (!items.length) return null;
  const K = Math.LN10 / 400;
  const parts = (theta: number) => {
    let grad = 0;
    let info = 0;
    for (const it of items) {
      const e = 1 / (1 + Math.pow(10, (it.r - theta) / 400));
      const pr = guess + (1 - guess) * e;
      const dp = (1 - guess) * K * e * (1 - e);
      grad += ((it.ok - pr) * dp) / (pr * (1 - pr));
      info += (dp * dp) / (pr * (1 - pr));
    }
    // Slabý výchozí odhad (jako u vstupního testu): bez něj dá 12 z 12 krajní hodnotu 2600 a tři správně 400 –
    // jedna odpověď by hýbala číslem o tisíc bodů (druhá kontrola, S1).
    if (prior) {
      grad += (prior.mu - theta) / prior.sd ** 2;
      info += 1 / prior.sd ** 2;
    }
    return { grad, info };
  };
  let lo = 400;
  let hi = 2600;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (parts(mid).grad > 0) lo = mid;
    else hi = mid;
  }
  const theta = (lo + hi) / 2;
  const info = parts(theta).info;
  return { theta, se: info > 0 ? Math.min(600, 1 / Math.sqrt(info)) : 600 };
}

export interface PlanStat {
  /** pásmo síly hráčů (střed, po 200 bodech) */
  band: number;
  ok: number;
  total: number;
}

/** nejistota výchozí obtížnosti podle úrovně úlohy – jak rychle ji změřená data přebijí */
export const PLAN_PRIOR_SD = 200;

/**
 * Obtížnost strategické úlohy na stupnici ratingu: výchozí odhad podle úrovně (`prior`) upravený podle toho,
 * jak úlohu napoprvé řešili hráči různé síly (`stats`). Bez dat vrací `prior`; s přibývajícími pokusy data
 * převáží (odhad s apriorním rozdělením N(prior, PLAN_PRIOR_SD) a stejným modelem s hádáním jako choiceEstimate).
 */
export function planDifficulty(prior: number, stats: PlanStat[] = [], guess = GUESS): number {
  const data = stats.filter((s) => s.total > 0);
  if (!data.length) return prior;
  // derivace logaritmu věrohodnosti podle obtížnosti r (klesá s r); hledáme její nulu půlením
  const K = Math.LN10 / 400;
  const grad = (r: number) => {
    let g = -(r - prior) / PLAN_PRIOR_SD ** 2;
    for (const s of data) {
      const e = 1 / (1 + Math.pow(10, (r - s.band) / 400));
      const pr = guess + (1 - guess) * e;
      const dp = -(1 - guess) * K * e * (1 - e);
      g += ((s.ok - s.total * pr) * dp) / (pr * (1 - pr));
    }
    return g;
  };
  let lo = 400;
  let hi = 2800;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (grad(mid) > 0) lo = mid;
    else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}

/** kolik posledních partií bez pomoci se bere pro pozornost */
export const ATTENTION_WINDOW = 10;
/** hranice hrubých chyb na partii: prokazatelně nad ní = slabší místo, prokazatelně pod ní = silnější */
export const ATTENTION_RATE = 0.5;

export interface SkillEst {
  id: SkillId;
  label: string;
  /** kde dovednost trénovat */
  href: string;
  /** 'scale' = odhad na společné stupnici, 'rate' = četnost (hrubé chyby na partii), 'none' = neměřeno */
  kind: 'scale' | 'rate' | 'none';
  /** odhad na stupnici Lichess rapid (zaokrouhlený na desítky) a rozsah 90 % – jen u 'scale' */
  rating?: number;
  lo?: number;
  hi?: number;
  /** o kolik se dovednost liší od hráčovy taktiky jako celku (body ratingu) a směrodatná chyba – jen u dílčích */
  diff?: number;
  se?: number;
  /** hrubé chyby na partii – jen u 'rate' */
  rate?: number;
  /** počet výkonů, ze kterých odhad je */
  n: number;
  /** −1 = prokazatelně slabší místo, 1 = prokazatelně silnější, 0 = nedá se odlišit, null = neměřeno / málo dat */
  verdict: -1 | 0 | 1 | null;
  /** hlavní údaj pro řádek („1 180“, „1,8 hrubé chyby na partii“, „zatím málo dat“) */
  value: string;
  /** z čeho údaj je, případně co udělat, aby byl */
  detail: string;
}

export interface SkillInput {
  strength: Strength;
  /** hodnocené úlohy (naslepo, napoprvé) ze záznamu měřených výkonů */
  puzzles: RatedPuzzle[];
  puzzleRating: number;
  history: LevelGame[];
  plans: { ok: number; total: number };
  evalQuiz: { total: number; points: number };
  endgames: { mastered: number; total: number };
  repertoire: { cards: number; total: number };
  /** kolik úloh naslepo má hráč celkem (pro „ještě N úloh“ u taktiky) */
  puzzlesDone?: number;
  /** první pokusy u strategických úloh: obtížnost úlohy na stupnici ratingu a výsledek */
  planFirst?: { r: number; ok: 0 | 1 }[];
}

const r10 = (v: number) => Math.round(v / 10) * 10;
const num = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const cz1 = (v: number) => v.toFixed(1).replace('.', ',');
const unassisted = (g: LevelGame) => g.mode === 'real' || g.source === 'online' || g.source === 'import';

/** nejmíň úloh naslepo, aby se taktika odhadla (stejná mez jako v odhadu síly) */
const TACTICS_MIN = 10;

/** „ještě 7 úloh“ – kolik výkonů chybí, než se dovednost dá změřit (lepší než holé „málo dat“) */
function missing(n: number, one: string, few: string, many: string): string {
  const k = Math.max(1, Math.round(n));
  return `ještě ${k} ${k === 1 ? one : k < 5 ? few : many}`;
}

export function skillEstimates(p: SkillInput): SkillEst[] {
  const src = p.strength.sources.find((s) => s.id === 'puzzles');
  const games = p.strength.sources.find((s) => s.id === 'games');

  // ---- Pozornost: hrubé chyby na partii bez pomoci (četnost s Poissonovou nejistotou)
  // přednost mají partie proti lidem (Lichess, Chess.com, online v aplikaci): tam se přehlédnutí trestá doopravdy.
  // Když jich v okně není dost, berou se všechny partie bez pomoci včetně těch proti počítači.
  const vsPeople = p.history.filter((g) => g.source === 'online' || g.source === 'import').slice(-ATTENTION_WINDOW);
  const human = vsPeople.length >= MIN_GAMES;
  const recent = human ? vsPeople : p.history.filter(unassisted).slice(-ATTENTION_WINDOW);
  let attention: SkillEst = {
    id: 'pozornost',
    label: 'Pozornost',
    href: '#/trenink/strazce',
    kind: 'none',
    n: recent.length,
    verdict: null,
    value: missing(MIN_GAMES - recent.length, 'partie', 'partie', 'partií'),
    detail: `Potřebuju aspoň ${MIN_GAMES} partií bez pomoci (naostro, online nebo z Lichess); máš ${recent.length}.`,
  };
  if (recent.length >= MIN_GAMES) {
    const events = recent.reduce((a, g) => a + g.blunders, 0);
    const rate = events / recent.length;
    // při nule chyb nejde nejistotu z Poissonova rozdělení spočítat – bereme ji jako u jedné chyby
    const se = Math.sqrt(Math.max(1, events)) / recent.length;
    attention = {
      ...attention,
      kind: 'rate',
      rate,
      se,
      verdict: rate - Z * se > ATTENTION_RATE ? -1 : rate + Z * se < ATTENTION_RATE ? 1 : 0,
      value: `${cz1(rate)} hrubé chyby na partii`,
      detail: `Posledních ${recent.length} ${human ? 'partií proti lidem' : 'partií bez pomoci'}. Jiné měřítko než u ostatních dovedností – hrubé chyby se na body ratingu převést nedají.`,
    };
  }

  // ---- Taktika: rating úloh převedený na společnou stupnici
  let tactics: SkillEst = { id: 'taktika', label: 'Taktika', href: '#/ulohy', kind: 'none', n: src?.n ?? 0, verdict: null, value: missing(TACTICS_MIN - (p.puzzlesDone ?? 0), 'úloha', 'úlohy', 'úloh'), detail: `Vyřeš aspoň ${TACTICS_MIN} nových úloh naslepo.` };
  if (src) {
    const half = 1.64 * src.sdStat;
    // proti síle z partií: obě nejistoty včetně převodu na společnou stupnici, proto vyjde rozdíl jen zřídka
    const d = games ? src.mid - games.mid : 0;
    const dse = games ? Math.hypot(src.sd, games.sd) : 0;
    tactics = {
      ...tactics,
      kind: 'scale',
      rating: r10(src.mid),
      lo: r10(src.mid - half),
      hi: r10(src.mid + half),
      verdict: games && Math.abs(d) >= Z * dse ? (d > 0 ? 1 : -1) : 0,
      value: num(r10(src.mid)),
      detail: `Rating úloh ${num(p.puzzleRating)} převedený na sílu v partii. ${games ? 'Srovnává se se silou z měřených partií.' : 'Základ, proti kterému se měří propočet, koncovky a zahájení.'}`,
    };
  }

  // ---- dílčí dovednosti z úloh: skupina témat proti ostatním úlohám, přičtená k taktice
  const part = (id: SkillId, label: string, href: string, themes: string[], what: string, empty: string, done: string): SkillEst => {
    const have = groupCount(p.puzzles, themes);
    const base: SkillEst = { id, label, href, kind: 'none', n: have, verdict: null, value: missing(THEME_MIN - have, 'úloha', 'úlohy', 'úloh'), detail: `${empty}${done ? ` ${done}` : ''}` };
    const g = src ? groupVsRest(p.puzzles, p.puzzleRating, themes) : null;
    if (!src || !g) return base;
    const mid = src.mid + g.diff;
    const half = 1.64 * g.se;
    return {
      ...base,
      kind: 'scale',
      n: g.n,
      rating: r10(mid),
      lo: r10(mid - half),
      hi: r10(mid + half),
      diff: Math.round(g.diff),
      se: Math.round(g.se),
      verdict: Math.abs(g.diff) >= Z * g.se ? (g.diff > 0 ? 1 : -1) : 0,
      value: num(r10(mid)),
      detail: `${what} (${g.n} hodnocených) proti tvým ostatním úlohám: ${g.diff >= 0 ? '+' : '−'}${r10(Math.abs(g.diff))} ± ${r10(half)} bodů.${done ? ` ${done}` : ''}`,
    };
  };
  const calc = part('propocet', 'Propočet', '#/trenink/propocet', CALC_THEMES, 'Vícetahové úlohy', 'Vyřeš aspoň 12 nových vícetahových úloh naslepo.', '');
  const endg = part(
    'koncovky',
    'Koncovky',
    '#/trenink/koncovky',
    ENDGAME_THEMES,
    'Úlohy z koncovek',
    'Vyřeš aspoň 12 nových úloh z koncovek naslepo.',
    p.endgames.mastered ? `V trenažéru zvládnuto ${p.endgames.mastered} z ${p.endgames.total} (neměří se, jen přehled).` : '',
  );
  const open = part(
    'zahajeni',
    'Zahájení',
    '#/trenink/repertoar',
    OPENING_THEMES,
    'Taktika v zahájení',
    'Měří se taktika v prvních tazích partie; takových úloh je málo, chce to aspoň 12 hodnocených.',
    p.repertoire.cards ? `Repertoár: naučeno ${p.repertoire.cards} z ${p.repertoire.total} variant (neměří se, jen přehled).` : '',
  );

  // ---- Strategie: první pokusy u úloh „Vyber plán“ (výběr ze tří plánů) s obtížností podle úrovně úlohy
  const sDone = [p.plans.total ? `plány ${p.plans.ok}/${p.plans.total}` : '', p.evalQuiz.total ? `hodnocení pozice ${cz1(p.evalQuiz.points / p.evalQuiz.total)} b. ze 3` : ''].filter(Boolean).join(', ');
  const first = p.planFirst ?? [];
  let strategy: SkillEst = {
    id: 'strategie',
    label: 'Strategie',
    href: '#/trenink/plany',
    kind: 'none',
    n: first.length,
    verdict: null,
    value: missing(STRATEGY_MIN - first.length, 'úloha', 'úlohy', 'úloh'),
    detail: `Potřebuju aspoň ${STRATEGY_MIN} strategických úloh „Vyber plán“ řešených poprvé; máš ${first.length}.${sDone ? ` Odcvičeno dřív: ${sDone}.` : ''}`,
  };
  // výchozí odhad kolem celkové síly hráče (široký: ± 400), bez dat kolem 1200 ± 500
  const stPrior = p.strength.confidence > 0 ? { mu: p.strength.rating, sd: 400 } : { mu: 1200, sd: 500 };
  const st = first.length >= STRATEGY_MIN ? choiceEstimate(first, undefined, stPrior) : null;
  if (st) {
    // obtížnost úloh je odhadnutá z jejich úrovně, ne změřená na hráčích – proto přičtená nejistota stupnice
    const sd = Math.hypot(st.se, STRATEGY_SCALE_SD);
    const half = 1.64 * sd;
    const d = st.theta - p.strength.rating;
    const dse = Math.hypot(sd, p.strength.sd);
    strategy = {
      ...strategy,
      kind: 'scale',
      rating: r10(st.theta),
      lo: r10(st.theta - half),
      hi: r10(st.theta + half),
      diff: Math.round(d),
      se: Math.round(dse),
      verdict: p.strength.confidence > 0 && Math.abs(d) >= Z * dse ? (d > 0 ? 1 : -1) : 0,
      value: num(r10(st.theta)),
      detail: `${first.length} strategických úloh napoprvé: ${first.filter((x) => x.ok).length} správně. Hrubý odhad – obtížnost úloh je určená podle jejich úrovně a při výběru ze tří se dá i uhodnout.`,
    };
  }

  return [attention, tactics, calc, strategy, open, endg];
}

/**
 * Dovednost s největším prokazatelným propadem mezi těmi na společné stupnici (propočet, strategie, koncovky, zahájení),
 * ve tvaru pro „Na čem teď pracovat“. Pozornost a témata úloh řeší `recommendFocus` zvlášť.
 */
export function weakestSkill(skills: SkillEst[]): { label: string; note: string; href: string } | undefined {
  const w = skills.filter((s) => s.kind === 'scale' && s.verdict === -1 && s.diff !== undefined).sort((a, b) => a.diff! - b.diff!)[0];
  return w ? { label: w.label, note: `o ${r10(Math.abs(w.diff!))} ± ${r10(1.64 * w.se!)} bodů pod ${w.id === 'strategie' ? 'tvou celkovou úrovní' : 'tvou taktikou jako celkem'}`, href: w.href } : undefined;
}
