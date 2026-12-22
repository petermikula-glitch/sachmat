import { describe, it, expect } from 'vitest';
import { gameVerdict, lostOnTime, VERDICT_MIN_MOVES, type VerdictInput } from '../src/lib/verdict';

const v = (p: Partial<VerdictInput>): string => gameVerdict({ moves: 30, accuracy: 91, blunders: 0, mistakes: 0, ...p });

describe('slovní hodnocení partie', () => {
  it('prohra: první věta jmenuje hrubé chyby, přesnost až potom', () => {
    expect(v({ outcome: 'loss', blunders: 3 })).toBe('Partii rozhodly 3 hrubé chyby. Zbytek jsi hrál přesně – 91 %.');
    expect(v({ outcome: 'loss', blunders: 1 })).toBe('Partii rozhodla 1 hrubá chyba. Zbytek jsi hrál přesně – 91 %.');
    expect(v({ outcome: 'loss', blunders: 5, accuracy: 60 })).toBe('Partii rozhodlo 5 hrubých chyb.');
    expect(v({ outcome: 'loss', blunders: 0 })).toBe('Bez hrubé chyby, soupeř byl přesnější.');
  });

  it('výhra: čistá partie se pochválí, hrubé chyby se nezamlčí', () => {
    expect(v({ outcome: 'win', accuracy: 94 })).toBe('Čistá partie bez hrubé chyby – 94 %.');
    expect(v({ outcome: 'win', accuracy: 88, mistakes: 2 })).toBe('Výhra bez hrubé chyby – 88 %.');
    expect(v({ outcome: 'win', blunders: 1 })).toBe('Výhra, i když v partii byla 1 hrubá chyba. Silnější soupeř by ji potrestal.');
    expect(v({ outcome: 'win', blunders: 3 })).toBe('Výhra, i když v partii byly 3 hrubé chyby. Silnější soupeř by je potrestal.');
  });

  it('remíza', () => {
    expect(v({ outcome: 'draw', accuracy: 90 })).toBe('Remíza bez hrubé chyby – 90 %.');
    expect(v({ outcome: 'draw', blunders: 1, accuracy: 80 })).toBe('Remíza – v partii byla 1 hrubá chyba.');
    expect(v({ outcome: 'draw', blunders: 3 })).toBe('Remíza – v partii byly 3 hrubé chyby. Zbytek jsi hrál přesně – 91 %.');
  });

  it('po hrubých chybách nikdy nechválí celou partii', () => {
    for (const outcome of ['win', 'draw', 'loss'] as const) {
      for (const blunders of [1, 3]) {
        const t = v({ outcome, blunders, accuracy: 97 });
        expect(t, t).toMatch(/hrub/);
        expect(t, t).not.toMatch(/Výborně|Čistá/);
      }
    }
  });

  it('krátká partie: žádná věta, ať je výsledek a počet chyb jakýkoli', () => {
    for (const outcome of ['win', 'draw', 'loss', undefined] as const) {
      for (const blunders of [0, 1, 3]) expect(v({ outcome, blunders, moves: 3, accuracy: 97 })).toBe('');
    }
    expect(v({ outcome: 'win', moves: VERDICT_MIN_MOVES - 1 })).toBe('');
    expect(v({ outcome: 'win', moves: VERDICT_MIN_MOVES })).not.toBe('');
  });

  it('prohra na čas: nerozhodly tahy, ale hodiny', () => {
    expect(v({ outcome: 'loss', onTime: true })).toBe('Prohra na čas, bez hrubé chyby.');
    expect(v({ outcome: 'loss', onTime: true, blunders: 2 })).toBe('Prohra na čas. V partii byly 2 hrubé chyby.');
    // výhra na čas je obyčejná výhra
    expect(v({ outcome: 'win', onTime: true, accuracy: 94 })).toBe('Čistá partie bez hrubé chyby – 94 %.');
  });

  it('bez známého výsledku mluví jen o chybách', () => {
    expect(v({ blunders: 2 })).toBe('V partii byly 2 hrubé chyby. Zbytek jsi hrál přesně – 91 %.');
    expect(v({ accuracy: 77 })).toBe('Bez hrubé chyby – 77 %.');
  });

  it('pozná prohru na čas z textu výsledku', () => {
    expect(lostOnTime('Prohrál jsi na čas.')).toBe(true);
    expect(lostOnTime('Prohrál jsi (došel čas)')).toBe(true);
    expect(lostOnTime('Prohrál jsi (vypršel čas na tah)')).toBe(true);
    expect(lostOnTime('Vyhrál jsi (došel čas)')).toBe(false);
    expect(lostOnTime('Prohrál jsi – mat.')).toBe(false);
    expect(lostOnTime(null)).toBe(false);
  });
});
