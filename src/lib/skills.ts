// Šest dovedností na společné stupnici (0.52, algorithms.md F1.4). Dřív to bylo šest čísel 0–100, každé z jiného
// vzorce a z celoživotních průměrů – nedala se srovnat mezi sebou ani v čase. Teď:
//  · co se změřit dá, je odhad na stejné stupnici jako úroveň (Lichess rapid) s rozsahem, jen z měřených výkonů
//    bez pomoci a z klouzavého okna (posledních 400 hodnocených úloh, posledních 10 partií bez pomoci);
//  · „slabší místo“ / „silnější místo“ se řekne jen u rozdílu většího než dvojnásobek nejistoty;
//  · co se na společné stupnici změřit nedá (strategie), to o sobě řekne a ukáže jen, co má hráč odcvičeno.
import type { RatedPuzzle } from './ratedLog';
import type { LevelGame, SkillId, Strength } from './level';
import { groupVsRest } from './themePerf';
import { Z, MIN_GAMES } from './significance';

/** vícetahové úlohy (tři a víc tahů řešení) – měří, jak daleko hráč dopočítá */
export const CALC_THEMES = ['long', 'veryLong', 'mateIn3'];
/** úlohy z koncovek (značka fáze partie u úlohy) */
export const ENDGAME_THEMES = ['endgame', 'rookEndgame', 'pawnEndgame'];
/** úlohy z prvních tahů partie */
export const OPENING_THEMES = ['opening'];
/** témata, která se kvůli dovednostem zapisují k hodnocené úloze navíc k tématům z filtrů */
export const SKILL_THEMES = [...CALC_THEMES, ...ENDGAME_THEMES, ...OPENING_THEMES];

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
}

const r10 = (v: number) => Math.round(v / 10) * 10;
const num = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const cz1 = (v: number) => v.toFixed(1).replace('.', ',');
const unassisted = (g: LevelGame) => g.mode === 'real' || g.source === 'online' || g.source === 'import';

export function skillEstimates(p: SkillInput): SkillEst[] {
  const src = p.strength.sources.find((s) => s.id === 'puzzles');
  const games = p.strength.sources.find((s) => s.id === 'games');

  // ---- Pozornost: hrubé chyby na partii bez pomoci (četnost s Poissonovou nejistotou)
  const recent = p.history.filter(unassisted).slice(-ATTENTION_WINDOW);
  let attention: SkillEst = {
    id: 'pozornost',
    label: 'Pozornost',
    href: '#/trenink/strazce',
    kind: 'none',
    n: recent.length,
    verdict: null,
    value: 'zatím málo dat',
    detail: `Potřebuju aspoň ${MIN_GAMES} partií bez pomoci (naostro nebo online); máš ${recent.length}.`,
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
      detail: `Posledních ${recent.length} partií bez pomoci. Jiné měřítko než u ostatních dovedností – hrubé chyby se na body ratingu převést nedají.`,
    };
  }

  // ---- Taktika: rating úloh převedený na společnou stupnici
  let tactics: SkillEst = { id: 'taktika', label: 'Taktika', href: '#/ulohy', kind: 'none', n: src?.n ?? 0, verdict: null, value: 'zatím málo dat', detail: 'Vyřeš aspoň 10 nových úloh naslepo.' };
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
    const base: SkillEst = { id, label, href, kind: 'none', n: 0, verdict: null, value: 'zatím málo dat', detail: `${empty}${done ? ` ${done}` : ''}` };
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

  // ---- Strategie: na společné stupnici ji aplikace změřit neumí
  const sDone = [p.plans.total ? `plány ${p.plans.ok}/${p.plans.total} napoprvé` : '', p.evalQuiz.total ? `hodnocení pozice ${cz1(p.evalQuiz.points / p.evalQuiz.total)} b. ze 3` : ''].filter(Boolean).join(', ');
  const strategy: SkillEst = {
    id: 'strategie',
    label: 'Strategie',
    href: '#/trenink/plany',
    kind: 'none',
    n: p.plans.total + p.evalQuiz.total,
    verdict: null,
    value: 'neměří se',
    detail: `Strategické úlohy nemají obtížnost na stupnici ratingu, takže je s ostatními srovnat nejde.${sDone ? ` Odcvičeno: ${sDone}.` : ' Zkus Nejlepší plán nebo Hodnocení pozice.'}`,
  };

  return [attention, tactics, calc, strategy, open, endg];
}

/**
 * Dovednost s největším prokazatelným propadem mezi těmi na společné stupnici (propočet, koncovky, zahájení),
 * ve tvaru pro „Na čem teď pracovat“. Pozornost a témata úloh řeší `recommendFocus` zvlášť.
 */
export function weakestSkill(skills: SkillEst[]): { label: string; note: string; href: string } | undefined {
  const w = skills.filter((s) => s.kind === 'scale' && s.verdict === -1 && s.diff !== undefined).sort((a, b) => a.diff! - b.diff!)[0];
  return w ? { label: w.label, note: `o ${r10(Math.abs(w.diff!))} ± ${r10(1.64 * w.se!)} bodů pod tvou taktikou jako celkem`, href: w.href } : undefined;
}
