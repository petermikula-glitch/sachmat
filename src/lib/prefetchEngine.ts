// Šachový motor (WebAssembly, 1,7–1,8 MB) se nestahuje při instalaci aplikace – předem by se stahovaly obě
// varianty, i když zařízení použije jen jednu. Místo toho si aplikace chvíli po spuštění stáhne tu svou
// (stejné pravidlo jako lib/engine): mezipaměť service workeru ji pak má i pro hru bez připojení.

/** Která varianta motoru na tomto zařízení poběží (vícevláknová potřebuje izolovaný původ a SharedArrayBuffer). */
export function engineWasmUrl(): string {
  const multi = typeof SharedArrayBuffer !== 'undefined' && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true && (navigator.hardwareConcurrency ?? 1) > 1;
  return multi ? '/engine/stockfish-19-lite.wasm' : '/engine/stockfish-19-lite-single.wasm';
}

/** jméno mezipaměti musí být stejné jako v pravidle service workeru (vite.config.ts, runtimeCaching) */
export const ENGINE_CACHE = 'motor-v1';

/**
 * Po spuštění, až má prohlížeč klid: uložit motor do mezipaměti. Zapisuje se do ní přímo (Cache API), ne přes
 * service worker – ten při prvním spuštění stránku ještě neobsluhuje a stažený soubor by se neuložil.
 * Bez připojení, bez service workeru nebo v úsporném režimu dat nic (motor se pak stáhne s první partií).
 */
export function prefetchEngine(): void {
  if (typeof navigator === 'undefined' || typeof caches === 'undefined' || !('serviceWorker' in navigator) || navigator.onLine === false) return;
  const run = async () => {
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    try {
      const url = engineWasmUrl();
      const cache = await caches.open(ENGINE_CACHE);
      if (!(await cache.match(url))) await cache.add(url);
    } catch {
      /* nepovedlo se (síť, plné úložiště): motor se stáhne, až bude potřeba */
    }
  };
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(() => void run(), { timeout: 8000 });
  else setTimeout(() => void run(), 4000);
}
