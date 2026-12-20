// Maia 3 – soupeř, který volí tahy jako člověk dané síly (neuronová síť naučená na partiích lidí
// z Lichess; CSSLab, University of Toronto: https://github.com/CSSLab/maia3). ZKUŠEBNÍ.
//
// Nic se nestahuje, dokud si hráč Maiu nevybere. Pak se jednorázově stáhne model (10,7 MB) a běhové
// prostředí ONNX (14,8 MB, po síti zabalené asi 4 MB), uloží se do Cache Storage (25,5 MB) a příště fungují
// i bez připojení. Síť počítá ve vlastním Web Workeru (src/lib/maia.worker.ts) – když se zasekne,
// worker se ukončí a tah zahraje běžný „lidský“ soupeř (to už řeší volající, viz Game.svelte).
//
// Model: public/maia/maia3-5m-history-w16.onnx (původ, licence a kontrolní součty v public/maia/NOTICE.md).
//
// Stejná síť umí říct i to, jak často lidé dané síly hrají který tah (maiaMoveProbs) – z toho je v rozboru
// partie věta „Jak častá je tahle chyba u hráčů tvé úrovně?“. Ani ta sama nic nestahuje: počítá, jen když
// je model načtený; jestli ho zařízení už má uložený, řekne maiaLocal().
import { encodeHistory, eloInput, gameFens, gameMoveProbs, legalPolicy, sampleMove, type MoveProb, type Sampling } from './maiaCodec';
import type { LoadRequest, MaiaReply, RunRequest } from './maia.worker';
// adresa běhového prostředí (stejný soubor načítá worker) – jen kvůli dotazu do mezipaměti v maiaLocal()
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

/** model sítě: soubor, velikost a kontrolní součet (hlídá se po stažení i v testech) */
export const MAIA_MODEL: Omit<LoadRequest, 'type'> = {
  modelUrl: '/maia/maia3-5m-history-w16.onnx',
  modelBytes: 10_659_676,
  modelSha256: '9f0c6496ac83cf7ae20b323734069ed87943fd766ad6483ca9feb89c1b3ea0b6',
  runtimeBytes: 14_848_852,
};

/** mezipaměť (Cache Storage) se soubory Maii – stejný název jako v maia.worker.ts, který ji plní */
const MAIA_CACHE = 'maia-v1';

/** kolik se napoprvé přibližně stáhne (model + zabalené běhové prostředí), v MB – pro text v aplikaci */
export const MAIA_DOWNLOAD_MB = 14;

/**
 * Losování tahu. Teplota 1 by přesně kopírovala rozdělení tahů všech hráčů té síly dohromady;
 * mírně nižší teplota a oříznutí nejméně pravděpodobných 5 % ubírají náhodné „úlety“, které jeden
 * konkrétní hráč nedělá, a přitom nechávají typické lidské chyby i pestrost zahájení.
 */
export const MAIA_SAMPLING: Sampling = { temperature: 0.8, topP: 0.95 };

/** nejdéle tak dlouho čeká jeden tah na načtení (z mezipaměti trvá 1–2 s); pak hraje náhradní soupeř */
const LOAD_WAIT_MS = 8000;
/** nejdéle tak dlouho smí trvat výpočet jednoho tahu (běžně desítky ms) */
const INFER_TIMEOUT_MS = 4000;
/** po kolika zaseknutých výpočtech za sebou se Maia vzdá (a zkusí to až po RETRY_AFTER_MS) */
const MAX_TIMEOUTS = 2;
/** stahování je „zaseknuté“, když tak dlouho nepřijde žádná zpráva o průběhu */
const STALL_MS = 30_000;
/** po neúspěchu se další načtení zkouší nejdřív za tuto dobu */
const RETRY_AFTER_MS = 30_000;

export type MaiaStatus = 'idle' | 'loading' | 'ready' | 'failed' | 'unsupported';

export interface MaiaState {
  status: MaiaStatus;
  /** průběh načítání 0–1 */
  progress: number;
  /** naposledy se načetlo z mezipaměti (bez stahování) */
  cached: boolean;
  /** důvod posledního neúspěchu (pro ladění) */
  error: string | null;
}

/** Proč Maia tah nezahrála: 'loading' = ještě se načítá, 'missing' = model není načtený (a nikdo o něj nežádal), jinak chyba. */
export class MaiaError extends Error {
  constructor(
    public reason: 'loading' | 'missing' | 'unsupported' | 'failed' | 'timeout',
    message?: string,
  ) {
    super(message ?? reason);
    this.name = 'MaiaError';
  }
}

export interface MaiaPick {
  fen: string;
  uci: string;
  /** pravděpodobnost zvoleného tahu podle sítě */
  p: number;
  /** tři nejpravděpodobnější tahy */
  top: MoveProb[];
  elo: number;
  /** doba výpočtu sítě v ms */
  ms: number;
}

const state: MaiaState = { status: 'idle', progress: 0, cached: false, error: null };
const listeners = new Set<(s: MaiaState) => void>();

/** Ladicí stopa (i pro prohlížečové testy): window.__sachmatMaia */
export const maiaDebug: {
  state: MaiaState;
  picks: MaiaPick[];
  failures: string[];
  /** poslední načtení: celkem ms, z toho soubory (síť nebo mezipaměť); zbytek je příprava sítě */
  load: { ms: number; filesMs: number; cached: boolean } | null;
  /** dotazy „jak často se tenhle tah hraje“ (maiaMoveProbs): počet a doba výpočtu sítě posledního a nejdelšího v ms */
  probs: { calls: number; lastMs: number; maxMs: number };
} = { state, picks: [], failures: [], load: null, probs: { calls: 0, lastMs: 0, maxMs: 0 } };
(globalThis as { __sachmatMaia?: typeof maiaDebug }).__sachmatMaia = maiaDebug;

function set(patch: Partial<MaiaState>) {
  Object.assign(state, patch);
  for (const cb of listeners) cb(state);
}

export function maiaState(): Readonly<MaiaState> {
  return state;
}

/** Odběr změn stavu (průběh stahování…). Vrací funkci pro odhlášení. */
export function onMaiaState(cb: (s: MaiaState) => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

let worker: Worker | null = null;
let loading: Promise<void> | null = null;
let failedAt = 0;
let timeouts = 0;
let runId = 0;
const pending = new Map<number, { resolve: (r: { logits: Float32Array; ms: number }) => void; reject: (e: Error) => void }>();

function stopWorker(error: Error) {
  worker?.terminate();
  worker = null;
  loading = null;
  for (const p of pending.values()) p.reject(error);
  pending.clear();
}

function fail(status: 'failed' | 'unsupported', message: string): MaiaError {
  failedAt = Date.now();
  maiaDebug.failures.push(message);
  const err = new MaiaError(status, message);
  stopWorker(err);
  set({ status, error: message, progress: 0 });
  return err;
}

/**
 * Načte model a běhové prostředí (z mezipaměti, jinak ze sítě). Volá se, až když si hráč Maiu vybere
 * (nebo o stažení požádá v rozboru partie). Opakované volání vrací totéž načítání; po neúspěchu se nové
 * zkusí nejdřív za půl minuty – ledaže o něj hráč výslovně požádal (`force`, tlačítko „Zkusit znovu“).
 */
export function loadMaia(force = false): Promise<void> {
  if (state.status === 'ready' && worker) return Promise.resolve();
  if (loading) return loading;
  if (state.status === 'unsupported') return Promise.reject(new MaiaError('unsupported', state.error ?? undefined));
  if (state.status === 'failed' && !force && Date.now() - failedAt < RETRY_AFTER_MS)
    return Promise.reject(new MaiaError('failed', state.error ?? undefined));
  if (typeof Worker === 'undefined' || typeof WebAssembly !== 'object')
    return Promise.reject(fail('unsupported', 'prohlížeč neumí Web Worker nebo WebAssembly'));

  set({ status: 'loading', progress: 0, error: null });
  const p = new Promise<void>((resolve, reject) => {
    let w: Worker;
    try {
      w = new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' });
    } catch (e) {
      reject(fail('failed', `worker: ${(e as Error).message}`));
      return;
    }
    worker = w;
    let stall = setTimeout(() => reject(fail('failed', 'načítání se zaseklo')), STALL_MS);
    const alive = () => {
      clearTimeout(stall);
      stall = setTimeout(() => reject(fail('failed', 'načítání se zaseklo')), STALL_MS);
    };
    w.onerror = (e) => {
      clearTimeout(stall);
      if (worker === w) reject(fail('failed', `worker: ${e.message || 'chyba'}`));
    };
    w.onmessage = (e: MessageEvent<MaiaReply>) => {
      const m = e.data;
      if (worker !== w) return;
      if (m.type === 'progress') {
        alive();
        set({ progress: m.total ? Math.min(1, m.loaded / m.total) : 0 });
      } else if (m.type === 'ready') {
        clearTimeout(stall);
        maiaDebug.load = { ms: m.ms, filesMs: m.filesMs, cached: m.cached };
        set({ status: 'ready', progress: 1, cached: m.cached, error: null });
        resolve();
      } else if (m.type === 'failed') {
        clearTimeout(stall);
        reject(fail(m.reason === 'unsupported' ? 'unsupported' : 'failed', `${m.reason}: ${m.message}`));
      } else {
        const job = pending.get(m.id);
        if (!job) return;
        pending.delete(m.id);
        if (m.type === 'result') job.resolve({ logits: m.logits, ms: m.ms });
        else job.reject(new MaiaError('failed', m.message));
      }
    };
    w.postMessage({ type: 'load', ...MAIA_MODEL } satisfies LoadRequest);
  });
  loading = p;
  // neúspěšné načítání si nepamatujeme – další pokus začne znovu
  p.catch(() => {
    if (loading === p) loading = null;
  });
  return p;
}

function timeout<T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), Math.max(0, ms));
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function infer(input: Float32Array, elo: number, oppElo: number): Promise<{ logits: Float32Array; ms: number }> {
  const w = worker;
  if (!w) return Promise.reject(new MaiaError('failed', 'worker neběží'));
  return new Promise((resolve, reject) => {
    const id = ++runId;
    pending.set(id, { resolve, reject });
    w.postMessage({ type: 'run', id, input, elo, oppElo } satisfies RunRequest, [input.buffer]);
  });
}

/** Jeden výpočet načtené sítě s hlídáním času (vstup viz encodeHistory, ratingy už oříznuté). */
async function run(input: Float32Array, elo: number, oppElo: number): Promise<{ logits: Float32Array; ms: number }> {
  const out = await timeout(infer(input, elo, oppElo), INFER_TIMEOUT_MS, () => {
    // Když výpočet neodpoví, worker je zaseknutý nebo uspaný (iOS na pozadí) → ukončit;
    // příští tah si ho spustí znovu a model vezme z mezipaměti.
    const message = 'výpočet neodpověděl včas';
    if (++timeouts >= MAX_TIMEOUTS) {
      timeouts = 0;
      return new MaiaError('timeout', fail('failed', message).message);
    }
    const err = new MaiaError('timeout', message);
    maiaDebug.failures.push(message);
    stopWorker(err);
    set({ status: 'idle', progress: 0 });
    return err;
  });
  timeouts = 0;
  return out;
}

/**
 * Rozdělení pravděpodobnosti přes legální tahy pozice podle Maii (od nejpravděpodobnějšího).
 * @param fen aktuální pozice
 * @param elo síla hráče na tahu (rating; ořízne se na rozsah sítě)
 * @param history předchozí pozice partie (FEN, od nejstarší po poslední před `fen`); síť jich využije 7
 * @param oppElo síla soupeře hráče na tahu (výchozí: stejná)
 */
export async function maiaPolicy(fen: string, elo: number, history: string[] = [], oppElo = elo): Promise<{ policy: MoveProb[]; ms: number }> {
  // Ještě se stahuje → tento tah nečeká déle než limit, načítání běží dál na pozadí.
  await timeout(loadMaia(), LOAD_WAIT_MS, () => new MaiaError('loading'));
  const { logits, ms } = await run(encodeHistory([...history, fen]), eloInput(elo), eloInput(oppElo));
  return { policy: legalPolicy(fen, logits), ms };
}

/**
 * Má zařízení Maiu u sebe – je načtená, nebo jsou model i běhové prostředí uložené v mezipaměti?
 * Pak ji loadMaia() připraví bez stahování. Jen se ptá: nic nestahuje ani nenačítá.
 */
export async function maiaLocal(): Promise<boolean> {
  if (state.status === 'ready' && worker) return true;
  try {
    // když mezipaměť neexistuje, has() ji na rozdíl od open() nezaloží
    if (typeof caches === 'undefined' || !(await caches.has(MAIA_CACHE))) return false;
    const cache = await caches.open(MAIA_CACHE);
    const hits = await Promise.all([cache.match(MAIA_MODEL.modelUrl), cache.match(wasmUrl)]);
    return hits.every(Boolean);
  } catch {
    return false;
  }
}

/**
 * Jak často lidé dané síly hrají který tah: legální tah (UCI) → pravděpodobnost podle Maii, od nejčastějšího,
 * součet 1. Pozice je ta po odehrání `moves` (UCI) z `startFen`; předchozí tahy partie síť bere v úvahu.
 * Nelosuje se. Sama nic nestahuje ani nenačítá: když model není připravený, odmítne se s MaiaError
 * ('loading' = právě se načítá, 'missing' = načíst ho musí volající přes loadMaia()).
 * @param elo síla hráče na tahu i jeho soupeře (rating; ořízne se na rozsah sítě)
 */
export async function maiaMoveProbs(startFen: string, moves: string[], elo: number): Promise<Record<string, number>> {
  if (state.status !== 'ready' || !worker) throw new MaiaError(state.status === 'loading' ? 'loading' : 'missing', 'model není načtený');
  return gameMoveProbs(startFen, moves, elo, async (input, self, oppo) => {
    const { logits, ms } = await run(input, self, oppo);
    const t = maiaDebug.probs;
    maiaDebug.probs = { calls: t.calls + 1, lastMs: ms, maxMs: Math.max(t.maxMs, ms) };
    return logits;
  });
}

/**
 * Tah Maii (UCI) pro pozici – vždy legální. Když Maia hrát nemůže (stahuje se, prohlížeč ji neumí,
 * chyba, vypršel čas), odmítne se s MaiaError a volající zahraje náhradního soupeře.
 * Pozice bez legálního tahu → null.
 */
export async function pickMove(fen: string, elo: number, history: string[] = [], rnd: () => number = Math.random): Promise<string | null> {
  const { policy, ms } = await maiaPolicy(fen, elo, history);
  const pick = sampleMove(policy, MAIA_SAMPLING, rnd);
  if (!pick) return null;
  maiaDebug.picks.push({ fen, uci: pick.uci, p: pick.p, top: policy.slice(0, 3), elo: eloInput(elo), ms });
  if (maiaDebug.picks.length > 200) maiaDebug.picks.shift();
  return pick.uci;
}

/** Krátká poznámka pro hráče, proč tah nezahrála Maia. */
export function maiaNote(reason: MaiaError['reason']): string {
  if (reason === 'loading') return 'Maia se ještě stahuje – zatím hraje běžný „lidský“ soupeř.';
  if (reason === 'unsupported') return 'Tento prohlížeč Maiu nespustí – hraje běžný „lidský“ soupeř.';
  return 'Maia teď není k dispozici – hraje běžný „lidský“ soupeř.';
}

/**
 * Tah Maii v rozehrané partii (výchozí pozice + dosavadní tahy v UCI, na tahu je Maia).
 * Nikdy nevyhazuje výjimku: když Maia hrát nemůže, vrací uci = null a poznámku pro hráče.
 * @param rating síla soupeře (LEVELS[…].rating)
 */
export async function maiaGameMove(startFen: string, moves: string[], rating: number): Promise<{ uci: string | null; note: string }> {
  try {
    const fens = gameFens(startFen, moves);
    const uci = await pickMove(fens[fens.length - 1], rating, fens.slice(0, -1));
    return { uci, note: uci ? '' : maiaNote('failed') };
  } catch (e) {
    const reason = e instanceof MaiaError ? e.reason : 'failed';
    if (!(e instanceof MaiaError)) maiaDebug.failures.push(String((e as Error)?.message ?? e));
    return { uci: null, note: maiaNote(reason) };
  }
}
