import { describe, expect, it } from 'vitest';
import { attentionTrend, groupOfKind, oversightProfile, oversightText, trendText, OVERSIGHT } from '../src/lib/attention';
import type { MistakeKind } from '../src/lib/coach';

const TODAY = '2026-12-23';
const m = (kind: MistakeKind, source: 'hra' | 'online' | 'import' = 'import', added = '2026-12-10') => ({ kind, source, added });
const many = (n: number, kind: MistakeKind, source: 'hra' | 'online' | 'import' = 'import') => Array.from({ length: n }, () => m(kind, source));
const g = (blunders: number, source: 'hra' | 'online' | 'import' = 'import', mode: 'coach' | 'real' = 'real') => ({ date: TODAY, blunders, source, mode });

describe('pozornost: typ přehlédnutí', () => {
  it('každý typ chyby patří právě do jedné skupiny', () => {
    const kinds: MistakeKind[] = ['visici', 'vidlicka', 'sach', 'mat', 'zakladni-rada', 'prehlednuty-mat', 'prilezitost', 'pozicni'];
    for (const k of kinds) expect(groupOfKind(k), k).not.toBeNull();
    expect(Object.values(OVERSIGHT).flatMap((x) => x.kinds).sort()).toEqual([...kinds].sort());
    expect(groupOfKind(undefined)).toBeNull();
  });

  it('vyčnívající typ se pozná až s dost chybami a jen když opravdu převažuje', () => {
    const p = oversightProfile([...many(8, 'visici'), ...many(2, 'vidlicka'), ...many(2, 'prilezitost')], TODAY);
    expect(p).toMatchObject({ n: 12, human: true, dominant: 'figura' });
    expect(oversightText(p)).toMatchObject({ drill: { href: '#/trenink/strazce' } });
    expect(oversightText(p)!.text).toContain('8 z 12 chyb');
    // rovnoměrně rozložené chyby: žádný typ
    expect(oversightProfile([...many(3, 'visici'), ...many(3, 'vidlicka'), ...many(3, 'prilezitost'), ...many(3, 'pozicni')], TODAY).dominant).toBeNull();
    // tři ze čtyř chyb je málo na závěr
    expect(oversightProfile([...many(3, 'visici'), ...many(1, 'vidlicka')], TODAY).dominant).toBeNull();
    expect(oversightText(oversightProfile([], TODAY))).toBeNull();
  });

  it('přednost mají chyby z partií proti lidem; staré chyby se nepočítají', () => {
    // proti lidem hlavně hrozby, proti počítači hlavně nechané figury
    const p = oversightProfile([...many(11, 'sach', 'online'), ...many(1, 'visici', 'online'), ...many(20, 'visici', 'hra')], TODAY);
    expect(p).toMatchObject({ human: true, n: 12, dominant: 'hrozba' });
    // málo chyb proti lidem → berou se všechny
    expect(oversightProfile([...many(2, 'sach', 'online'), ...many(20, 'visici', 'hra')], TODAY)).toMatchObject({ human: false, dominant: 'figura' });
    expect(oversightProfile(Array.from({ length: 10 }, () => m('visici', 'import', '2026-09-01')), TODAY).n).toBe(0);
  });
});

describe('pozornost: trend hrubých chyb', () => {
  it('posledních deset partií proti deseti předchozím, se zkouškou, jestli je rozdíl skutečný', () => {
    expect(attentionTrend([g(1), g(2)])).toBeNull();
    const better = attentionTrend([...Array.from({ length: 10 }, () => g(3)), ...Array.from({ length: 10 }, () => g(0))])!;
    expect(better).toMatchObject({ human: true, dir: -1, now: { n: 10, rate: 0 }, before: { n: 10, rate: 3 } });
    expect(trendText(better)).toContain('prokazatelně méně');
    const same = attentionTrend([...Array.from({ length: 10 }, (_, i) => g(i % 2)), ...Array.from({ length: 10 }, (_, i) => g((i + 1) % 2))])!;
    expect(same.dir).toBe(0);
    expect(trendText(same)).toContain('běžného kolísání');
    // jen deset partií: číslo ano, srovnání ne
    const first = attentionTrend(Array.from({ length: 10 }, () => g(1)))!;
    expect(first.before).toBeNull();
    expect(trendText(first)).toContain('zatím nemám dost partií');
  });
  it('partie s trenérem se nepočítají; bez partií proti lidem se berou partie naostro', () => {
    expect(attentionTrend(Array.from({ length: 12 }, () => g(0, 'hra', 'coach')))).toBeNull();
    const t = attentionTrend(Array.from({ length: 12 }, () => g(2, 'hra', 'real')))!;
    expect(t).toMatchObject({ human: false, now: { rate: 2 } });
    expect(trendText(t)).toContain('partií bez pomoci');
  });
});

describe('pozornost: doporučení podle typu přehlédnutí', () => {
  it('při hrubých chybách doporučí cvičení podle toho, co hráč přehlíží; bez typu Strážce', async () => {
    const { recommendFocus } = await import('../src/lib/level');
    const games = Array.from({ length: 6 }, () => ({ date: TODAY, accuracy: 60, blunders: 2, mistakes: 1, moves: 30, source: 'import' as const }));
    const type = oversightText(oversightProfile([...many(10, 'sach'), ...many(2, 'visici')], TODAY));
    const f = recommendFocus(games, undefined, undefined, type)!;
    expect(f.href).toBe('#/trenink/zmena');
    expect(f.text).toContain('přehlížíš, co soupeř svým tahem hrozí');
    expect(recommendFocus(games)!.href).toBe('#/trenink/strazce');
  });
});

