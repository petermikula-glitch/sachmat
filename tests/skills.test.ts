import { describe, expect, it } from 'vitest';
import { skillEstimates, weakestSkill, choiceEstimate, planDifficulty, SKILL_THEMES, STRATEGY_MIN, type SkillInput } from '../src/lib/skills';
import { estimateRating, recommendFocus, type LevelGame } from '../src/lib/level';
import type { RatedPuzzle } from '../src/lib/ratedLog';

const g = (blunders: number, extra: Partial<LevelGame> = { mode: 'real' }): LevelGame => ({ date: '2026-12-01', accuracy: 70, blunders, mistakes: 1, moves: 30, source: 'hra', ...extra });
const strength = (puzzlesDone: number, puzzleRating = 1500, ratedGames = 0, gameRating = 1000) => estimateRating({ puzzleRating, puzzlesDone, gameRating, ratedGames });
const input = (over: Partial<SkillInput> = {}): SkillInput => ({
  strength: strength(0),
  puzzles: [],
  puzzleRating: 1500,
  history: [],
  plans: { ok: 0, total: 0 },
  evalQuiz: { total: 0, points: 0 },
  endgames: { mastered: 0, total: 20 },
  repertoire: { cards: 0, total: 30 },
  ...over,
});
const by = (xs: ReturnType<typeof skillEstimates>, id: string) => xs.find((s) => s.id === id)!;

/** hráč s ratingem 1500: úlohy na 1500, podíl výher `rate` (deterministicky rozložený) */
function puzzles(n: number, tags: string[], rate: number, start = 0): RatedPuzzle[] {
  return Array.from({ length: n }, (_, i) => ({ at: start + i, id: `p${start + i}`, r: 1500, w: (Math.floor((i + 1) * rate) > Math.floor(i * rate) ? 1 : 0) as 0 | 1, t: tags }));
}

describe('dovednosti na společné stupnici', () => {
  it('bez dat nic netvrdí: žádné číslo ani verdikt', () => {
    const s = skillEstimates(input());
    expect(s.map((x) => x.id)).toEqual(['pozornost', 'taktika', 'propocet', 'strategie', 'zahajeni', 'koncovky']);
    expect(s.every((x) => x.kind === 'none' && x.verdict === null)).toBe(true);
    // místo „málo dat“ říká, kolik výkonů ještě chybí
    expect(by(s, 'strategie').value).toBe('ještě 12 úloh');
    expect(by(s, 'pozornost').value).toBe('ještě 8 partií');
    expect(by(s, 'taktika').value).toBe('ještě 10 úloh');
    expect(by(skillEstimates(input({ puzzlesDone: 9 })), 'taktika').value).toBe('ještě 1 úloha');
    expect(weakestSkill(s)).toBeUndefined();
  });

  it('taktika je rating úloh převedený na stupnici úrovně, s rozsahem', () => {
    const t = by(skillEstimates(input({ strength: strength(200) })), 'taktika');
    // rating úloh 1500 → 1280 na stupnici úrovně (změřený rozdíl 223 bodů)
    expect(t).toMatchObject({ kind: 'scale', rating: 1280, verdict: 0 });
    expect(t.lo!).toBeLessThan(1280);
    expect(t.hi!).toBeGreaterThan(1280);
    // víc úloh = užší rozsah
    const few = by(skillEstimates(input({ strength: strength(20) })), 'taktika');
    expect(few.hi! - few.lo!).toBeGreaterThan(t.hi! - t.lo!);
  });

  it('propočet: prokazatelně horší vícetahové úlohy jsou slabší místo, stejné nejsou', () => {
    const weak = skillEstimates(input({ strength: strength(300), puzzles: [...puzzles(150, ['fork'], 0.55), ...puzzles(150, ['long'], 0.25, 1000)] }));
    const c = by(weak, 'propocet');
    expect(c).toMatchObject({ kind: 'scale', verdict: -1, n: 150 });
    expect(c.rating!).toBeLessThan(by(weak, 'taktika').rating!);
    expect(weakestSkill(weak)).toMatchObject({ label: 'Propočet', href: '#/trenink/propocet' });
    const same = skillEstimates(input({ strength: strength(300), puzzles: [...puzzles(150, ['fork'], 0.5), ...puzzles(150, ['long'], 0.5, 1000)] }));
    expect(by(same, 'propocet').verdict).toBe(0);
    expect(weakestSkill(same)).toBeUndefined();
    // málo úloh ve skupině = žádný odhad
    const little = skillEstimates(input({ strength: strength(300), puzzles: [...puzzles(150, ['fork'], 0.5), ...puzzles(8, ['long'], 0, 1000)] }));
    expect(by(little, 'propocet').kind).toBe('none');
  });

  it('koncovky a zahájení se měří stejně; silnější místo se taky pozná', () => {
    const s = skillEstimates(input({ strength: strength(300), puzzles: [...puzzles(150, ['fork'], 0.4), ...puzzles(150, ['endgame'], 0.8, 1000), ...puzzles(5, ['opening'], 1, 2000)] }));
    expect(by(s, 'koncovky')).toMatchObject({ kind: 'scale', verdict: 1 });
    expect(by(s, 'zahajeni').kind).toBe('none');
    expect(SKILL_THEMES).toEqual(expect.arrayContaining(['long', 'endgame', 'opening']));
  });

  it('pozornost: četnost hrubých chyb jen z partií bez pomoci, verdikt až s jistotou', () => {
    // partie s trenérem se nepočítají
    expect(by(skillEstimates(input({ history: Array.from({ length: 12 }, () => g(0, { mode: 'coach' })) })), 'pozornost').kind).toBe('none');
    const bad = by(skillEstimates(input({ history: Array.from({ length: 10 }, () => g(2)) })), 'pozornost');
    expect(bad).toMatchObject({ kind: 'rate', rate: 2, verdict: -1, value: '2,0 hrubé chyby na partii' });
    const good = by(skillEstimates(input({ history: Array.from({ length: 10 }, () => g(0)) })), 'pozornost');
    expect(good.verdict).toBe(1);
    // jedna chyba na dvě partie: nedá se říct
    const mid = by(skillEstimates(input({ history: Array.from({ length: 10 }, (_, i) => g(i % 2)) })), 'pozornost');
    expect(mid.verdict).toBe(0);
    // bere se jen posledních 10 partií
    const recent = by(skillEstimates(input({ history: [...Array.from({ length: 10 }, () => g(3)), ...Array.from({ length: 10 }, () => g(0))] })), 'pozornost');
    expect(recent.rate).toBe(0);
  });

  it('pozornost dává přednost partiím proti lidem, když jich je dost', () => {
    const bots = Array.from({ length: 10 }, () => g(0));
    const people = (n: number, blunders: number) => Array.from({ length: n }, () => g(blunders, { source: 'import' }));
    // osm partií z Lichess s hrubými chybami přebije čisté partie proti počítači, i když jsou ty novější
    const s = by(skillEstimates(input({ history: [...people(8, 2), ...bots] })), 'pozornost');
    expect(s).toMatchObject({ rate: 2, verdict: -1, n: 8 });
    expect(s.detail).toContain('partií proti lidem');
    // sedm partií proti lidem nestačí → berou se všechny bez pomoci
    const few = by(skillEstimates(input({ history: [...people(7, 2), ...bots] })), 'pozornost');
    expect(few.rate).toBe(0);
    expect(few.detail).toContain('partií bez pomoci');
  });

  it('doporučení: slabá dovednost má přednost před slabým tématem, hrubé chyby před obojím', () => {
    const weakSkill = { label: 'Propočet', note: 'o 150 ± 80 bodů pod tvou taktikou jako celkem', href: '#/trenink/propocet' };
    const weakTheme = { id: 'vidlicka', label: 'Vidličky', note: 'o 110 ± 70 bodů pod tvým průměrem' };
    expect(recommendFocus([], weakTheme, weakSkill)).toEqual({ text: 'Propočet: o 150 ± 80 bodů pod tvou taktikou jako celkem.', href: '#/trenink/propocet' });
    expect(recommendFocus(Array.from({ length: 6 }, () => g(2)), weakTheme, weakSkill)!.href).toBe('#/trenink/strazce');
    expect(recommendFocus([], weakTheme)!.href).toBe('#/ulohy?filtr=vidlicka');
  });
});

describe('strategie z úloh s výběrem odpovědi', () => {
  /** jednoduchý opakovatelný generátor */
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296);
  const play = (theta: number, n: number, rnd: () => number) =>
    Array.from({ length: n }, (_, i) => {
      const r = [1100, 1500, 1850][i % 3];
      const pr = 1 / 3 + (2 / 3) / (1 + Math.pow(10, (r - theta) / 400));
      return { r, ok: (rnd() < pr ? 1 : 0) as 0 | 1 };
    });

  it('odhad s hádáním trefuje skutečnou sílu a rozsah ji většinou obsahuje', () => {
    const rnd = rng(7);
    for (const theta of [1000, 1400, 1800]) {
      let sum = 0;
      let covered = 0;
      const runs = 300;
      for (let k = 0; k < runs; k++) {
        const e = choiceEstimate(play(theta, 30, rnd))!;
        sum += e.theta;
        if (Math.abs(e.theta - theta) <= 1.64 * e.se) covered++;
      }
      // na okrajích stupnice se odhad stahuje dovnitř (málo informace), proto volnější mez
      expect(Math.abs(sum / runs - theta), `θ=${theta}`).toBeLessThan(170);
      expect(covered / runs, `θ=${theta}`).toBeGreaterThan(0.8);
    }
    expect(choiceEstimate([])).toBeNull();
  });

  it('samé uhodnuté odpovědi nevydává za sílu: tři ze tří špatně vyjde nízko, vše správně vysoko', () => {
    const all = (ok: 0 | 1) => Array.from({ length: 15 }, (_, i) => ({ r: [1100, 1500, 1850][i % 3], ok }));
    expect(choiceEstimate(all(0))!.theta).toBeLessThan(700);
    expect(choiceEstimate(all(1))!.theta).toBeGreaterThan(2000);
  });

  it('dovednost Strategie: až od dvanácti prvních pokusů, s širokým rozsahem a opatrným verdiktem', () => {
    const rnd = rng(11);
    const few = by(skillEstimates(input({ planFirst: play(1500, STRATEGY_MIN - 1, rnd) })), 'strategie');
    expect(few.kind).toBe('none');
    const s = by(skillEstimates(input({ strength: strength(300, 1800), planFirst: play(1500, 36, rnd) })), 'strategie');
    expect(s.kind).toBe('scale');
    expect(s.hi! - s.lo!).toBeGreaterThan(600);
    // hráč se stejnou silou ve strategii jako celkově nedostane nálepku
    expect(s.verdict).toBe(0);
    // falešná nálepka u hráče beze slabiny je vzácná
    let flagged = 0;
    for (let k = 0; k < 200; k++) if (by(skillEstimates(input({ strength: strength(300, 1800), planFirst: play(1500, 36, rnd) })), 'strategie').verdict !== 0) flagged++;
    expect(flagged / 200).toBeLessThan(0.05);
  });
});

describe('změřená obtížnost strategické úlohy', () => {
  it('bez dat platí odhad podle úrovně; s daty se obtížnost posouvá ke skutečné', () => {
    expect(planDifficulty(1100)).toBe(1100);
    expect(planDifficulty(1100, [])).toBe(1100);
    // úloha je ve skutečnosti těžká (1800): hráči kolem 1400 ji řeší skoro jen hádáním, kolem 2000 většinou
    const truth = (band: number) => 1 / 3 + (2 / 3) / (1 + Math.pow(10, (1800 - band) / 400));
    const data = (n: number) => [1200, 1400, 1600, 1800, 2000].map((band) => ({ band, total: n, ok: Math.round(n * truth(band)) }));
    const few = planDifficulty(1100, data(3));
    const many = planDifficulty(1100, data(60));
    expect(few).toBeGreaterThan(1100);
    expect(few).toBeLessThan(many);
    expect(Math.abs(many - 1800)).toBeLessThan(80);
    // lehká úloha označená jako těžká se posune dolů
    const easy = [1000, 1200, 1400].map((band) => ({ band, total: 40, ok: 38 }));
    expect(planDifficulty(1850, easy)).toBeLessThan(1300);
  });
});

