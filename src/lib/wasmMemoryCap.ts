// Strop pro sdílenou paměť WebAssembly. Běhové prostředí Maii (onnxruntime-web) si při startu říká
// o rezervu 4 GB sdílené paměti (maximum 65 536 stránek po 64 kB). Chrome to povolí, iPhone a iPad
// ne – Safari skončí chybou „RangeError: Out of memory“ a Maia se vůbec nespustí. Stockfish si bere
// nejvýš 2 GB a na iPhonu běží. Maia sama potřebuje kolem 75 MB, takže stačí mnohem menší strop.
//
// Modul webassembly přijme paměť s menším maximem, než deklaruje (menší maximum je dovolený podtyp),
// proto stačí maximum při vytváření paměti snížit. Když zařízení neuvolní ani to, zkusí se polovina, atd.

export const WASM_PAGE = 65_536;
/** výchozí strop: 512 MB */
export const DEFAULT_CAP_PAGES = 8_192;
/** pod tuhle hranici (128 MB) už nesnižujeme – to by nestačilo */
export const FLOOR_PAGES = 2_048;

type MemoryCtor = new (d: WebAssembly.MemoryDescriptor) => WebAssembly.Memory;
interface WasmNs {
  Memory: MemoryCtor;
}

/** Poslední nastavené maximum (stránky) – pro ladění a pro hlášení ze zkoušky zařízení. */
export const capInfo: { requested: number | null; granted: number | null; attempts: number } = { requested: null, granted: null, attempts: 0 };

/**
 * Nahradí `WebAssembly.Memory` verzí, která u sdílené paměti sníží maximum na `capPages`
 * (a při RangeError zkouší polovinu, dokud nedojde na `floorPages`). Nesdílená paměť a menší
 * požadavky projdou beze změny. Volat jednou, dřív než běhové prostředí paměť vytvoří.
 */
export function capSharedMemory(wa: WasmNs = WebAssembly as unknown as WasmNs, capPages = DEFAULT_CAP_PAGES, floorPages = FLOOR_PAGES): void {
  const Orig = wa.Memory as MemoryCtor & { __capped?: boolean };
  if (Orig.__capped) return;
  function Capped(this: unknown, desc: WebAssembly.MemoryDescriptor) {
    if (!desc || !desc.shared || desc.maximum === undefined || desc.maximum <= capPages) return new Orig(desc);
    capInfo.requested = desc.maximum;
    let max = Math.max(capPages, desc.initial ?? 0);
    for (;;) {
      capInfo.attempts++;
      try {
        const m = new Orig({ ...desc, maximum: max });
        capInfo.granted = max;
        return m;
      } catch (e) {
        const next = Math.floor(max / 2);
        if (!(e instanceof RangeError) || next < Math.max(desc.initial ?? 0, floorPages)) throw e;
        max = next;
      }
    }
  }
  // `instanceof WebAssembly.Memory` a statické vlastnosti musí dál fungovat
  Capped.prototype = Orig.prototype;
  Object.setPrototypeOf(Capped, Orig);
  (Capped as unknown as { __capped: boolean }).__capped = true;
  wa.Memory = Capped as unknown as MemoryCtor;
}
