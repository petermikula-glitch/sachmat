// Klient online partií (src/lib/online.ts): chování při přerušeném požadavku.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { api } from '../src/lib/online';

afterEach(() => vi.unstubAllGlobals());

describe('čekání na tah soupeře', () => {
  it('přerušení uprostřed odpovědi je přerušení, ne prázdná partie', async () => {
    // hlavičky odpovědi (200) už dorazily, tělo ještě ne – a v tu chvíli klient čekání zruší (po vlastním tahu)
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          init.signal!.addEventListener('abort', () => controller.error(new DOMException('The operation was aborted.', 'AbortError')));
        },
      });
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const ctrl = new AbortController();
    const pending = api.get('ABC123', 7, ctrl.signal);
    ctrl.abort();
    // dřív se vrátil prázdný objekt {} a obrazovka partie na něm spadla („moves is not iterable“)
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('odpověď, která není JSON, se dál bere jako prázdná', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 502 }));
    await expect(api.get('ABC123')).rejects.toMatchObject({ status: 502, message: 'Chyba 502' });
  });
});
