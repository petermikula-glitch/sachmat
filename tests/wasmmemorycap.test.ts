import { describe, it, expect } from 'vitest';
import { capSharedMemory, capInfo, DEFAULT_CAP_PAGES } from '../src/lib/wasmMemoryCap';

/** Náhrada WebAssembly, která se chová jako Safari na iPhonu: sdílenou paměť nad `limit` stránek odmítne. */
function fakeWasm(limit: number) {
  const made: WebAssembly.MemoryDescriptor[] = [];
  class Memory {
    desc: WebAssembly.MemoryDescriptor;
    constructor(d: WebAssembly.MemoryDescriptor) {
      if (d.shared && (d.maximum ?? 0) > limit) throw new RangeError('Out of memory');
      made.push(d);
      this.desc = d;
    }
  }
  return { ns: { Memory } as unknown as { Memory: new (d: WebAssembly.MemoryDescriptor) => WebAssembly.Memory }, made, Memory };
}

describe('strop sdílené paměti pro Maiu (iPhone)', () => {
  it('bez stropu by 4 GB na „iPhonu“ selhaly, se stropem projdou s 512 MB', () => {
    const { ns, made, Memory } = fakeWasm(32_768);
    expect(() => new ns.Memory({ initial: 256, maximum: 65_536, shared: true })).toThrow(RangeError);
    capSharedMemory(ns);
    const m = new ns.Memory({ initial: 256, maximum: 65_536, shared: true });
    expect(made.at(-1)).toEqual({ initial: 256, maximum: DEFAULT_CAP_PAGES, shared: true });
    expect(m instanceof Memory).toBe(true);
    expect(capInfo).toMatchObject({ requested: 65_536, granted: DEFAULT_CAP_PAGES });
  });

  it('když zařízení nedá ani 512 MB, zkusí se polovina, pak čtvrtina', () => {
    const { ns, made } = fakeWasm(2_500);
    capSharedMemory(ns);
    new ns.Memory({ initial: 256, maximum: 65_536, shared: true });
    expect(made.at(-1)!.maximum).toBe(2_048);
  });

  it('pod 128 MB už nejde a chyba se předá dál (Maia se pak vypne a hraje běžný soupeř)', () => {
    const { ns } = fakeWasm(1_000);
    capSharedMemory(ns);
    expect(() => new ns.Memory({ initial: 256, maximum: 65_536, shared: true })).toThrow(RangeError);
  });

  it('nesdílená paměť, malé požadavky a zjišťovací paměť 0/0 projdou beze změny', () => {
    const { ns, made } = fakeWasm(32_768);
    capSharedMemory(ns);
    new ns.Memory({ initial: 0, maximum: 0, shared: true });
    new ns.Memory({ initial: 2_048, maximum: 4_096, shared: true });
    new ns.Memory({ initial: 16, maximum: 65_536 });
    expect(made.map((d) => d.maximum)).toEqual([0, 4_096, 65_536]);
  });

  it('jiná chyba než nedostatek paměti se nezakrývá a druhé zapnutí nic nezdvojí', () => {
    class Memory {
      constructor() {
        throw new TypeError('špatný popis');
      }
    }
    const ns = { Memory } as unknown as { Memory: new (d: WebAssembly.MemoryDescriptor) => WebAssembly.Memory };
    capSharedMemory(ns);
    const once = ns.Memory;
    capSharedMemory(ns);
    expect(ns.Memory).toBe(once);
    expect(() => new ns.Memory({ initial: 1, maximum: 65_536, shared: true })).toThrow(TypeError);
  });

  it('skutečné WebAssembly v Node: paměť se sníženým maximem jde vytvořit a je to WebAssembly.Memory', () => {
    const wa = { Memory: WebAssembly.Memory } as unknown as { Memory: new (d: WebAssembly.MemoryDescriptor) => WebAssembly.Memory };
    capSharedMemory(wa);
    const m = new wa.Memory({ initial: 1, maximum: 65_536, shared: true });
    expect(m).toBeInstanceOf(WebAssembly.Memory);
    expect(m.buffer.byteLength).toBe(65_536);
  });
});

import { maiaFailKind, maiaFailText } from '../src/lib/maiaFail';

describe('proč se Maia nenačetla', () => {
  it('chyba zařízení se neplete s chybou připojení', () => {
    expect(maiaFailKind('runtime: no available backend found. ERR: [wasm] RangeError: Out of memory')).toBe('device');
    expect(maiaFailKind('worker: chyba')).toBe('device');
    expect(maiaFailKind('download: HTTP 503 (/maia/x.onnx)')).toBe('net');
    expect(maiaFailKind('download: Failed to fetch')).toBe('net');
    expect(maiaFailKind('načítání se zaseklo')).toBe('net');
    expect(maiaFailKind(null)).toBe('net');
    expect(maiaFailText('device', 'opponent')).not.toContain('připojený');
    expect(maiaFailText('net', 'share')).toContain('připojený');
  });
});
