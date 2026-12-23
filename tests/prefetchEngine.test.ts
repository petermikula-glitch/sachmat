import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { engineWasmUrl, ENGINE_CACHE } from '../src/lib/prefetchEngine';

afterEach(() => vi.unstubAllGlobals());

describe('šachový motor v mezipaměti', () => {
  it('vybere variantu, kterou zařízení použije (stejné pravidlo jako lib/engine)', () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 8 });
    vi.stubGlobal('crossOriginIsolated', true);
    expect(engineWasmUrl()).toBe('/engine/stockfish-19-lite.wasm');
    vi.stubGlobal('crossOriginIsolated', false);
    expect(engineWasmUrl()).toBe('/engine/stockfish-19-lite-single.wasm');
    vi.stubGlobal('crossOriginIsolated', true);
    vi.stubGlobal('navigator', { hardwareConcurrency: 1 });
    expect(engineWasmUrl()).toBe('/engine/stockfish-19-lite-single.wasm');
  });

  it('soubory existují, service worker je neukládá předem a čte je ze stejné mezipaměti', () => {
    for (const f of ['stockfish-19-lite.wasm', 'stockfish-19-lite-single.wasm']) expect(readFileSync(`public/engine/${f}`).length).toBeGreaterThan(1_000_000);
    const cfg = readFileSync('vite.config.ts', 'utf8');
    expect(cfg).toContain("'engine/*.wasm'");
    expect(cfg).toContain(`cacheName: '${ENGINE_CACHE}'`);
    // lib/engine načítá motor ze stejných adres
    const engine = readFileSync('src/lib/engine.ts', 'utf8');
    expect(engine).toContain('/engine/stockfish-19-lite.js');
    expect(engine).toContain('/engine/stockfish-19-lite-single.js');
  });
});
