// AI trenér jen na přístupový kód: skutečná funkce /api/coach/check nad databází v paměti (PGlite).
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const { pg } = vi.hoisted(() => ({ pg: { db: null as unknown as import('@electric-sql/pglite').PGlite } }));

vi.mock('@netlify/database', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  pg.db = new PGlite();
  const dir = 'netlify/database/migrations';
  const ready = (async () => {
    for (const d of readdirSync(dir).sort()) await pg.db.exec(readFileSync(`${dir}/${d}/migration.sql`, 'utf8'));
  })();
  return {
    getDatabase: () => ({
      sql: async (strings: TemplateStringsArray, ...vals: unknown[]) => {
        await ready;
        let text = strings[0];
        vals.forEach((_, i) => (text += '$' + (i + 1) + strings[i + 1]));
        return (await pg.db.query(text, vals)).rows;
      },
    }),
  };
});
vi.mock('web-push', () => {
  const m = { generateVAPIDKeys: () => ({ publicKey: 'x', privateKey: 'y' }), sendNotification: async () => ({}) };
  return { ...m, default: m };
});

const env: Record<string, string | undefined> = { AI_ACCESS_CODES: 'petr:Spravny-Kod-1, jana:Druhy-Kod-22, kratky' };
(globalThis as unknown as { Netlify: unknown }).Netlify = { env: { get: (k: string) => env[k] } };

type Handler = (req: Request, ctx: unknown) => Promise<Response>;
let handler: Handler;

async function api(path: string, token: string | undefined, body: unknown, ip = '10.0.0.1'): Promise<[number, Record<string, unknown>]> {
  const req = new Request(`http://localhost/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const res = await handler(req, { params: { '0': path }, waitUntil: () => {}, ip });
  return [res.status, await res.json()];
}
const player = async (name: string) => (await api('player', undefined, { name }))[1].token as string;
const check = async (token: string, code: unknown, ip?: string) => (await api('coach/check', token, { code }, ip))[0];

beforeAll(async () => {
  handler = (await import('../netlify/functions/api.mts')).default as unknown as Handler;
});

describe('přístupový kód k AI trenérovi', () => {
  it('pustí jen platný kód (i s popiskem), krátký kód neplatí', async () => {
    const t = await player('Kody');
    expect(await check(t, 'Spravny-Kod-1')).toBe(200);
    expect(await check(t, ' Druhy-Kod-22 ')).toBe(200);
    expect(await check(t, 'kratky')).toBe(403);
    expect(await check(t, '')).toBe(403);
    expect(await check(t, undefined)).toBe(403);
    expect(await check(t, 'petr:Spravny-Kod-1')).toBe(403);
  });
  it('po 10 chybných pokusech hráče zamkne i pro platný kód; souběžné hádání limit neobejde', async () => {
    const t = await player('Hadac');
    // každý pokus z jiné adresy – limit se váže na hráče, střídání adres ho neobejde
    const res = await Promise.all(Array.from({ length: 14 }, (_, i) => check(t, `spatny-kod-${i}`, `10.0.1.${i}`)));
    expect(res.filter((s) => s === 403).length).toBe(10);
    expect(res.filter((s) => s === 429).length).toBe(4);
    expect(await check(t, 'Spravny-Kod-1')).toBe(429);
  });
  it('jiný hráč ze stejné adresy zamčený není a úspěšné použití se do limitu nepočítá', async () => {
    const t = await player('Majitel');
    for (let i = 0; i < 25; i++) expect(await check(t, 'Spravny-Kod-1')).toBe(200);
    expect(await check(t, 'spatny-kod-xyz')).toBe(403);
    expect(await check(t, 'Spravny-Kod-1')).toBe(200);
  });
  it('bez nastavených kódů je AI trenér vypnutý pro všechny', async () => {
    const t = await player('Nikdo');
    const saved = env.AI_ACCESS_CODES;
    env.AI_ACCESS_CODES = undefined;
    expect(await check(t, 'Spravny-Kod-1')).toBe(403);
    env.AI_ACCESS_CODES = saved;
  });
});
