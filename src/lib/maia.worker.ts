/// <reference lib="webworker" />
// Maia 3 ve Web Workeru: stáhne (nebo vezme z mezipaměti) běhové prostředí ONNX a model,
// a pak na požádání spočítá výstup sítě pro jednu pozici. Šachům nerozumí – vstup i výstup
// připravuje a čte hlavní vlákno (src/lib/maiaCodec.ts).
//
// Vše se načítá ze stejné domény (stránka běží s COEP: require-corp) a ukládá do Cache Storage
// „maia-v1“ – ne do precache service workeru, aby instalace aplikace nenarostla.
// strop sdílené paměti musí platit dřív, než běhové prostředí paměť vytvoří (iPhone 4 GB nedovolí)
import { capSharedMemory, capInfo } from './wasmMemoryCap';
import * as ort from 'onnxruntime-web/wasm';

capSharedMemory();
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

export interface LoadRequest {
  type: 'load';
  modelUrl: string;
  modelBytes: number;
  modelSha256: string;
  /** přibližná velikost běhového prostředí (jen pro ukazatel průběhu) */
  runtimeBytes: number;
}
export interface RunRequest {
  type: 'run';
  id: number;
  /** vstup sítě 64 × 96 (viz encodeHistory) */
  input: Float32Array;
  elo: number;
  oppElo: number;
}
export type MaiaRequest = LoadRequest | RunRequest;

export type MaiaReply =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready'; ms: number; filesMs: number; cached: boolean }
  | { type: 'failed'; reason: 'unsupported' | 'download' | 'runtime'; message: string }
  | { type: 'result'; id: number; logits: Float32Array; ms: number }
  | { type: 'error'; id: number; message: string };

const CACHE = 'maia-v1';
const scope = self as unknown as DedicatedWorkerGlobalScope;
const reply = (m: MaiaReply, transfer: Transferable[] = []) => scope.postMessage(m, transfer);

/** WebAssembly se SIMD (běhové prostředí jinou podobu nemá): Safari 16.4+, Chrome 91+, Firefox 89+. */
function simdSupported(): boolean {
  try {
    return (
      typeof WebAssembly === 'object' &&
      // prettier-ignore
      WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]))
    );
  } catch {
    return false;
  }
}

async function sha256(buf: ArrayBuffer): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function download(url: string, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  // no-store: soubor si ukládáme sami, druhá kopie v mezipaměti HTTP by jen zabírala místo
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
  const reader = res.body?.getReader();
  if (!reader) {
    const buf = await res.arrayBuffer();
    onBytes(buf.byteLength);
    return buf;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    onBytes(value.byteLength);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out.buffer;
}

/** Soubor z mezipaměti, jinak ze sítě (a do mezipaměti). `valid` odmítne poškozený nebo neúplný soubor. */
async function cachedFile(
  url: string,
  valid: (buf: ArrayBuffer) => Promise<boolean> | boolean,
  onBytes: (n: number) => void,
): Promise<{ buf: ArrayBuffer; cached: boolean }> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      const buf = await hit.arrayBuffer();
      if (await valid(buf)) {
        onBytes(buf.byteLength);
        return { buf, cached: true };
      }
      await cache.delete(url);
    }
  } catch {
    /* Cache Storage není k dispozici (soukromý režim…) – jen se bude stahovat pokaždé */
  }
  const buf = await download(url, onBytes);
  if (!(await valid(buf))) throw new Error(`poškozený soubor (${url})`);
  try {
    await cache?.put(url, new Response(buf.slice(0), { headers: { 'Content-Type': 'application/octet-stream' } }));
  } catch {
    /* plné úložiště – příště se stáhne znovu */
  }
  return { buf, cached: false };
}

/** Smaže starší verze (jiný model, jiné běhové prostředí po aktualizaci aplikace). */
async function prune(keep: string[]) {
  try {
    for (const name of await caches.keys()) if (name.startsWith('maia-') && name !== CACHE) await caches.delete(name);
    const cache = await caches.open(CACHE);
    const wanted = keep.map((u) => new URL(u, scope.location.href).href);
    for (const req of await cache.keys()) if (!wanted.includes(req.url)) await cache.delete(req);
  } catch {
    /* úklid není nutný */
  }
}

let session: ort.InferenceSession | null = null;

async function load(req: LoadRequest) {
  const started = performance.now();
  if (!simdSupported()) {
    reply({ type: 'failed', reason: 'unsupported', message: 'prohlížeč neumí WebAssembly SIMD' });
    return;
  }
  const total = req.modelBytes + req.runtimeBytes;
  let loaded = 0;
  let lastSent = 0;
  const onBytes = (n: number) => {
    loaded += n;
    const now = performance.now();
    if (now - lastSent > 100 || loaded >= total) {
      lastSent = now;
      reply({ type: 'progress', loaded: Math.min(loaded, total), total });
    }
  };
  let model: ArrayBuffer;
  let runtime: ArrayBuffer;
  let cached: boolean;
  let filesMs: number;
  try {
    const [m, r] = await Promise.all([
      cachedFile(
        req.modelUrl,
        async (buf) => buf.byteLength === req.modelBytes && ((await sha256(buf)) ?? req.modelSha256) === req.modelSha256,
        onBytes,
      ),
      cachedFile(
        wasmUrl,
        // hlavička „\0asm“ a rozumná velikost; přesný obsah hlídá hash v názvu souboru
        (buf) => buf.byteLength > 1_000_000 && new DataView(buf).getUint32(0, true) === 0x6d736100,
        onBytes,
      ),
    ]);
    model = m.buf;
    runtime = r.buf;
    cached = m.cached && r.cached;
    filesMs = Math.round(performance.now() - started);
  } catch (e) {
    reply({ type: 'failed', reason: 'download', message: String((e as Error)?.message ?? e) });
    return;
  }
  try {
    // jedno vlákno: síť je malá (desítky ms na tah) a nevznikají další workery ani sdílená paměť navíc
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmBinary = runtime;
    ort.env.logLevel = 'error';
    session = await ort.InferenceSession.create(new Uint8Array(model), {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'basic',
    });
    for (const name of ['history', 'elo_self', 'elo_oppo'])
      if (!session.inputNames.includes(name)) throw new Error(`model nemá vstup ${name}`);
    if (!session.outputNames.includes('logits_move')) throw new Error('model nemá výstup logits_move');
  } catch (e) {
    session = null;
    const mem = capInfo.requested ? ` [paměť: chtěla ${capInfo.requested} str., povoleno ${capInfo.granted ?? '–'}, pokusů ${capInfo.attempts}]` : '';
    reply({ type: 'failed', reason: 'runtime', message: String((e as Error)?.message ?? e) + mem });
    return;
  }
  reply({ type: 'ready', ms: Math.round(performance.now() - started), filesMs, cached });
  void prune([req.modelUrl, wasmUrl]);
}

async function run(req: RunRequest) {
  try {
    if (!session) throw new Error('model není načtený');
    const started = performance.now();
    const out = await session.run({
      history: new ort.Tensor('float32', req.input, [1, 64, 96]),
      elo_self: new ort.Tensor('float32', Float32Array.of(req.elo), [1]),
      elo_oppo: new ort.Tensor('float32', Float32Array.of(req.oppElo), [1]),
    });
    const logits = Float32Array.from(out.logits_move.data as Float32Array);
    reply({ type: 'result', id: req.id, logits, ms: performance.now() - started }, [logits.buffer]);
  } catch (e) {
    reply({ type: 'error', id: req.id, message: String((e as Error)?.message ?? e) });
  }
}

// požadavky se vyřizují postupně (načtení → výpočty)
let chain: Promise<void> = Promise.resolve();
scope.onmessage = (e: MessageEvent<MaiaRequest>) => {
  const req = e.data;
  chain = chain.then(() => (req.type === 'load' ? load(req) : run(req))).catch(() => {});
};
