import { describe, expect, it } from 'vitest';
import { nextWhy, whySummary, whyText, WHY_CAUSES, type WhyLog } from '../src/lib/whyLog';

const TODAY = '2026-12-23';
const m = (id: string, added: string, over: Partial<{ cls: string; source: string }> = {}) => ({ id, added, cls: 'blunder', source: 'import', ...over });

describe('deník přehlédnutí: na co se zeptat', () => {
  it('nejnovější nezodpovězená chyba z partie za poslední týden, hrubá napřed', () => {
    const ms = [m('a', '2026-12-20'), m('b', '2026-12-22', { cls: 'mistake' }), m('c', '2026-12-22'), m('stara', '2026-12-10'), m('uloha', '2026-12-23', { source: 'puzzle' })];
    expect(nextWhy(ms, {}, TODAY)!.id).toBe('c');
    // zodpovězená i přeskočená se už nenabízí
    expect(nextWhy(ms, { c: { c: 'spech', at: TODAY } }, TODAY)!.id).toBe('b');
    expect(nextWhy(ms, { c: { c: 'spech', at: TODAY }, b: { c: 'skip', at: TODAY } }, TODAY)!.id).toBe('a');
    // týden staré a chyby z úloh ne
    expect(nextWhy([m('stara', '2026-12-10'), m('uloha', '2026-12-23', { source: 'puzzle' })], {}, TODAY)).toBeNull();
  });
});

describe('deník přehlédnutí: souhrn', () => {
  const log = (rows: [string, string][]): WhyLog => Object.fromEntries(rows.map(([c, at], i) => [`m${i}`, { c: c as never, at }]));

  it('bez odpovědí nic; s pár odpověďmi počty a upozornění, že je jich málo', () => {
    expect(whyText(whySummary({}, TODAY))).toBeNull();
    const s = whySummary(log([['hrozba', TODAY], ['hrozba', TODAY], ['spech', TODAY], ['skip', TODAY]]), TODAY);
    expect(s).toMatchObject({ n: 3, top: null });
    const t = whyText(s)!;
    expect(t.text).toContain('u 3 chyb');
    expect(t.text).toContain('2× neviděná hrozba, 1× spěch');
    expect(t.text).toContain('zatím málo');
    expect(t.drill).toBeUndefined();
  });

  it('od šesti odpovědí řekne nejčastější příčinu a cvičení k ní – jen když je jasně navrch', () => {
    const clear = whySummary(log([...Array(5).fill(['propocet', TODAY]), ['hrozba', TODAY], ['spech', TODAY]] as [string, string][]), TODAY);
    expect(clear.top).toBe('propocet');
    expect(whyText(clear)).toMatchObject({ drill: { href: '#/trenink/propocet/varianta' } });
    expect(whyText(clear)!.text).toContain('Nejčastěji: špatný propočet');
    const tie = whySummary(log([...Array(3).fill(['propocet', TODAY]), ...Array(3).fill(['hrozba', TODAY])] as [string, string][]), TODAY);
    expect(tie.top).toBeNull();
    expect(whyText(tie)!.text).toContain('jasně nepřevažuje');
    // starší než dva měsíce se nepočítají
    expect(whySummary(log([['hrozba', '2026-09-01']]), TODAY).n).toBe(0);
  });

  it('každá příčina má cvičení s adresou v aplikaci', () => {
    for (const c of WHY_CAUSES) expect(c.drill.href).toMatch(/^#\/trenink\//);
  });
});
