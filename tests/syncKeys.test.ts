// Synchronizace: server přijme jen klíče určitého tvaru a nejvýš SYNC_MAX_TOTAL různých klíčů na hráče – nad strop
// odmítne celou dávku a synchronizace tiše přestane fungovat (druhá hloubková kontrola, S12). Tenhle test čte
// zdrojové soubory a hlídá, že klíče aplikace mají k limitům rezervu a vyhovují tvaru.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : /\.(ts|svelte)$/.test(f) ? [join(dir, f)] : []));
const api = readFileSync('netlify/functions/api.mts', 'utf8');
const num = (name: string) => Number(new RegExp(`const ${name} = (\\d+);`).exec(api)![1]);

describe('klíče synchronizace', () => {
  const keys = new Set<string>();
  for (const f of walk('src')) for (const m of readFileSync(f, 'utf8').matchAll(/['"`](sachmat\.[A-Za-z0-9_]+)['"`]/g)) keys.add(m[1]);
  const excluded = new Set([...readFileSync('src/lib/sync.ts', 'utf8').matchAll(/^\s+'(sachmat\.[A-Za-z]+)',$/gm)].map((m) => m[1]));
  const synced = [...keys].filter((k) => !excluded.has(k));

  it('počet klíčů má k limitům serveru rezervu', () => {
    expect(synced.length).toBeGreaterThan(40);
    // nejvýš 60 % stropu: zbytek je místo pro další funkce a pro klíče ze starších verzí, které hráči zůstaly
    expect(synced.length).toBeLessThanOrEqual(num('SYNC_MAX_TOTAL') * 0.6);
    expect(synced.length).toBeLessThanOrEqual(num('SYNC_MAX_KEYS'));
  });

  it('každý klíč vyhovuje tvaru, který server přijímá (jen písmena, nejvýš 30)', () => {
    const bad = synced.filter((k) => !/^sachmat\.[A-Za-z]{1,30}$/.test(k));
    expect(bad).toEqual([]);
    // a server má stejné pravidlo
    expect(api).toContain('const SYNC_KEY = /^sachmat\\.[A-Za-z]{1,30}$/;');
  });
});
