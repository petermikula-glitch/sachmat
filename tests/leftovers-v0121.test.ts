// v0.12.1: odstraněné chyby se nevracejí, obnovení stránky jen na přehledových obrazovkách, staré názvy zahájení.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { posKey, dropRemoved, markRemoved } from '../src/lib/mistakeutil';
import { mergeValue, safeRoute } from '../src/lib/sync';
import { czechOpeningName } from '../src/lib/openings';

const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

describe('Moje chyby: odstraněné pozice', () => {
  it('klíč pozice nezávisí na číslech tahů', () => {
    expect(posKey(FEN)).toBe(posKey(FEN.replace('3 3', '0 12')));
  });
  it('odstraněná pozice se po sloučení z druhého zařízení vyřadí, novější stejná chyba zůstane', () => {
    const removed = markRemoved({}, FEN, '2026-12-10');
    const list = [
      { id: 'a', fen: FEN.replace('3 3', '5 9'), added: '2026-12-01' },
      { id: 'b', fen: FEN, added: '2026-12-10' },
      { id: 'c', fen: FEN, added: '2026-12-15' },
      { id: 'd', fen: '8/8/8/8/8/8/8/K1k5 w - - 0 1', added: '2026-12-01' },
    ];
    expect(dropRemoved(list, removed).map((m) => m.id)).toEqual(['c', 'd']);
  });
  it('drží jen nejnovější záznamy', () => {
    let r = {};
    for (let i = 0; i < 12; i++) r = markRemoved(r, `8/8/8/8/8/8/8/K1k${i % 8 || 1}4 w - - ${i} 1`.replace('k', `k`), `2026-12-${String(i + 1).padStart(2, '0')}`, 5);
    expect(Object.keys(r).length).toBeLessThanOrEqual(5);
  });
  it('synchronizace seznam odstraněných sjednotí a bere pozdější den', () => {
    const a = JSON.stringify({ x: '2026-12-01', y: '2026-12-05' });
    const b = JSON.stringify({ y: '2026-12-03', z: '2026-12-07' });
    expect(JSON.parse(mergeValue('sachmat.mistakesRemoved', a, b))).toEqual({ x: '2026-12-01', y: '2026-12-05', z: '2026-12-07' });
    expect(JSON.parse(mergeValue('sachmat.mistakesRemoved', b, a))).toEqual({ x: '2026-12-01', y: '2026-12-05', z: '2026-12-07' });
  });
});

describe('obnovení stránky po synchronizaci', () => {
  it('smí se jen na přehledových obrazovkách', () => {
    for (const h of ['', '#/', '#/trenink', '#/knizka', '#/profil', '#/nastaveni', '#/kurz/']) expect(safeRoute(h), h).toBe(true);
    for (const h of ['#/hra', '#/ulohy', '#/ulohy?filtr=vidlicka', '#/trenink/bourka', '#/kurz/myslenkovy-postup', '#/knizka/taktika', '#/online/ABC123']) expect(safeRoute(h), h).toBe(false);
  });
});

describe('názvy zahájení', () => {
  it('převod je stabilní: už český název se dalším převodem nemění', () => {
    const data = JSON.parse(readFileSync('public/data/openings.json', 'utf8')) as Record<string, string>;
    const names = [...new Set(Object.values(data).map((v) => v.split('|')[1]))];
    const unstable = names.map((n) => czechOpeningName(n)).filter((c) => czechOpeningName(c) !== c);
    expect(unstable.slice(0, 5)).toEqual([]);
  });
});
