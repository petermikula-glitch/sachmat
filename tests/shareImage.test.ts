import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareWithImage } from '../src/lib/shareImage';
import { faceFromOpponent, themeImage } from '../src/lib/faces';
import { THEMATIC } from '../src/content/thematic';
import { ILLUSTRATIONS } from '../src/content/illustrations';

const data = { title: 'T', text: 'Text', url: 'https://example.test/x' };
const stub = (nav: Record<string, unknown>, fetchOk = true) => {
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('fetch', async () => ({ ok: fetchOk, blob: async () => new Blob(['x'], { type: 'image/jpeg' }) }));
};
afterEach(() => vi.unstubAllGlobals());

describe('sdílení s obrázkem', () => {
  it('kde prohlížeč umí soubory, pošle obrázek s textem a odkazem', async () => {
    const share = vi.fn(async () => {});
    stub({ share, canShare: () => true });
    expect(await shareWithImage('pozvanka', data)).toBe('shared');
    const sent = share.mock.calls[0][0] as { files: File[]; url: string };
    expect(sent.files[0].name).toBe('sachmat-pozvanka.jpg');
    expect(sent.url).toBe(data.url);
  });
  it('bez podpory souborů (nebo bez připojení) sdílí jen text s odkazem', async () => {
    const share = vi.fn(async () => {});
    stub({ share, canShare: () => false });
    expect(await shareWithImage('vyhra', data)).toBe('shared');
    expect(share.mock.calls[0][0]).toEqual(data);
    const share2 = vi.fn(async () => {});
    stub({ share: share2, canShare: () => true }, false);
    expect(await shareWithImage('vyhra', data)).toBe('shared');
    expect(share2.mock.calls[0][0]).toEqual(data);
  });
  it('zrušené sdílení nic nekopíruje; bez sdílení se text zkopíruje do schránky', async () => {
    const writeText = vi.fn(async () => {});
    stub({ share: async () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })), canShare: () => true, clipboard: { writeText } });
    expect(await shareWithImage('milnik', data)).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
    stub({ clipboard: { writeText } });
    expect(await shareWithImage('turnaj', data)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('Text\nhttps://example.test/x');
    stub({});
    expect(await shareWithImage('turnaj', data)).toBe('failed');
  });
});

describe('obrázky podle popisku', () => {
  it('tvář soupeře z popisku v archivu; partie s člověkem tvář nemá', () => {
    expect(faceFromOpponent('Počítač · Úroveň 3')).toBe('souper-pocitac-3');
    expect(faceFromOpponent('Maia · Úroveň 8')).toBe('souper-maia-8');
    expect(faceFromOpponent('Lidský soupeř · Úroveň 1')).toBe('souper-clovek-1');
    expect(faceFromOpponent('Mikulax')).toBeNull();
    expect(faceFromOpponent(undefined)).toBeNull();
  });
  it('každá tematická pozice má svou obálku', () => {
    for (const t of THEMATIC) {
      const img = themeImage(t.id);
      expect(img, t.id).not.toBeNull();
      expect(ILLUSTRATIONS[img!], t.id).toBeTruthy();
    }
    expect(themeImage('neznama')).toBeNull();
  });
});
