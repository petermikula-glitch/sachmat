import { describe, expect, it } from 'vitest';
import { skillEstimates, weakestSkill, SKILL_THEMES, type SkillInput } from '../src/lib/skills';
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
  it('bez dat nic netvrdí: žádné číslo ani verdikt, strategie říká, že se neměří', () => {
    const s = skillEstimates(input());
    expect(s.map((x) => x.id)).toEqual(['pozornost', 'taktika', 'propocet', 'strategie', 'zahajeni', 'koncovky']);
    expect(s.every((x) => x.kind === 'none' && x.verdict === null)).toBe(true);
    expect(by(s, 'strategie').value).toBe('neměří se');
    expect(weakestSkill(s)).toBeUndefined();
  });

  it('taktika je rating úloh převedený na stupnici úrovně, s rozsahem', () => {
    const t = by(skillEstimates(input({ strength: strength(200) })), 'taktika');
    expect(t).toMatchObject({ kind: 'scale', rating: 1200, verdict: 0 });
    expect(t.lo!).toBeLessThan(1200);
    expect(t.hi!).toBeGreaterThan(1200);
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

  it('doporučení: slabá dovednost má přednost před slabým tématem, hrubé chyby před obojím', () => {
    const weakSkill = { label: 'Propočet', note: 'o 150 ± 80 bodů pod tvou taktikou jako celkem', href: '#/trenink/propocet' };
    const weakTheme = { id: 'vidlicka', label: 'Vidličky', note: 'o 110 ± 70 bodů pod tvým průměrem' };
    expect(recommendFocus([], weakTheme, weakSkill)).toEqual({ text: 'Propočet: o 150 ± 80 bodů pod tvou taktikou jako celkem.', href: '#/trenink/propocet' });
    expect(recommendFocus(Array.from({ length: 6 }, () => g(2)), weakTheme, weakSkill)!.href).toBe('#/trenink/strazce');
    expect(recommendFocus([], weakTheme)!.href).toBe('#/ulohy?filtr=vidlicka');
  });
});
