// Upozornění se ukazují jen hráči mimo aplikaci (public/push-sw.js).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/push-sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://sachmat-trener.netlify.app';

async function push(windows: { url: string; visibilityState: string }[], data: Record<string, unknown>) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const shown: { title: string; tag: string }[] = [];
  const self = {
    addEventListener: (n: string, h: (e: unknown) => void) => (handlers[n] = h),
    location: { origin: ORIGIN },
    navigator: {},
    registration: { showNotification: async (title: string, o: { tag: string }) => void shown.push({ title, tag: o.tag }) },
  };
  const clients = { matchAll: async () => windows };
  new Function('self', 'clients', src)(self, clients);
  let done: Promise<unknown> = Promise.resolve();
  handlers.push({ data: { json: () => data, text: () => '' }, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
  return shown;
}

describe('upozornění jen mimo aplikaci', () => {
  const move = { title: 'Jsi na tahu', body: 'x', gameId: 'ABC', url: '/#/online/ABC' };
  it('aplikace zavřená nebo na pozadí: upozornění se ukáže', async () => {
    expect(await push([], move)).toEqual([{ title: 'Jsi na tahu', tag: 'ABC' }]);
    expect(await push([{ url: ORIGIN + '/#/hra', visibilityState: 'hidden' }], move)).toHaveLength(1);
  });
  it('aplikace otevřená a viditelná: nic nevyskočí, ať je hráč na kterékoli obrazovce', async () => {
    for (const h of ['/#/online/ABC', '/#/online/XYZ', '/#/hra', '/#/ulohy', '/'])
      expect(await push([{ url: ORIGIN + h, visibilityState: 'visible' }], move), h).toEqual([]);
    // i upozornění bez partie (výzva, připomínka tréninku)
    expect(await push([{ url: ORIGIN + '/#/hra', visibilityState: 'visible' }], { title: 'Výzva', gameId: '', url: '/#/online' })).toEqual([]);
  });
  it('viditelné okno jiného webu se nepočítá', async () => {
    expect(await push([{ url: 'https://jinde.example/', visibilityState: 'visible' }], move)).toHaveLength(1);
  });
});
