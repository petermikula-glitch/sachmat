import { describe, it, expect } from 'vitest';
import { modeFromRoute, gameHref, dialogMode } from '../src/lib/gameMode';

describe('režim nové partie z adresy', () => {
  it('čte ?rezim=trener|naostro, jiné hodnoty ignoruje', () => {
    expect(modeFromRoute('/hra?rezim=trener')).toBe('coach');
    expect(modeFromRoute('/hra?rezim=naostro')).toBe('real');
    expect(modeFromRoute('/hra?x=1&rezim=naostro')).toBe('real');
    expect(modeFromRoute('/hra')).toBeNull();
    expect(modeFromRoute('/hra?rezim=neco')).toBeNull();
    expect(modeFromRoute('/hra?rezim=')).toBeNull();
  });

  it('odkaz a jeho čtení si odpovídají', () => {
    for (const m of ['coach', 'real'] as const) expect(modeFromRoute(gameHref(m).slice(1))).toBe(m);
  });

  it('okno nové partie: adresa má přednost před výchozím režimem, jinak platí Nastavení', () => {
    expect(dialogMode('/hra', 'real')).toBe('real');
    expect(dialogMode('/hra', 'coach')).toBe('coach');
    expect(dialogMode('/hra', undefined)).toBe('coach');
    expect(dialogMode('/hra?rezim=trener', 'real')).toBe('coach');
    expect(dialogMode('/hra?rezim=naostro', 'coach')).toBe('real');
  });
});
