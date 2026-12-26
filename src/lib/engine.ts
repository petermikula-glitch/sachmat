// Obal kolem Stockfishe (WASM ve Web Workeru) – mluví s ním protokolem UCI.
// Všechny požadavky jdou do fronty a vyřizují se postupně, protože engine
// umí najednou počítat jen jednu pozici.

export interface Score {
  /** hodnocení v setinách pěšce z pohledu bílého */
  cp?: number;
  /** mat za N tahů z pohledu bílého (kladné = bílý dává mat) */
  mate?: number;
}

export interface Line {
  score: Score;
  /** hlavní varianta v UCI notaci (e2e4, e7e8q…) */
  pv: string[];
  depth: number;
}

export interface Analysis {
  fen: string;
  bestmove: string | null;
  lines: Line[];
}

interface Job {
  run: () => void;
  /** výpočet už jednou opakován po restartu enginu */
  retried?: boolean;
  resolve: (a: Analysis) => void;
  reject: (e: Error) => void;
}

/**
 * Síla soupeře „počítač“. Všechny úrovně používají stejný mechanismus: Skill Level Stockfishe
 * a strop hloubky. Volba UCI_Elo se nepoužívá – Stockfish ji převádí na nízký Skill Level bez stropu
 * hloubky a úrovně pak nejdou po sobě (měření: docs/kalibrace-souperu.md).
 */
export interface PlayStrength {
  /** Skill Level 0–20: čím nižší, tím častěji engine schválně vybere horší z nejlepších tahů (20 = nikdy) */
  skill: number;
  /** strop hloubky propočtu – díky němu síla nezávisí na rychlosti zařízení */
  depth: number;
  /** pojistka v ms pro pomalá zařízení; běžně výpočet skončí dřív na stropu hloubky */
  movetime: number;
}

/**
 * Úrovně soupeře od nejslabší po nejsilnější. Pořadí je ověřené zápasy úrovní mezi sebou
 * (scripts/level-ladder.mjs, výsledky v docs/kalibrace-souperu.md); `rating` je jen vnitřní číslo
 * pro přepočet skóre z partií – na lidský rating zatím přepočtené není, proto se hráči neukazuje.
 */
export const LEVELS: { label: string; rating: number; strength: PlayStrength }[] = [
  { label: 'Úroveň 1', rating: 600, strength: { skill: 0, depth: 1, movetime: 200 } },
  { label: 'Úroveň 2', rating: 900, strength: { skill: 2, depth: 2, movetime: 300 } },
  { label: 'Úroveň 3', rating: 1100, strength: { skill: 4, depth: 4, movetime: 400 } },
  { label: 'Úroveň 4', rating: 1300, strength: { skill: 7, depth: 6, movetime: 500 } },
  { label: 'Úroveň 5', rating: 1500, strength: { skill: 11, depth: 9, movetime: 1000 } },
  { label: 'Úroveň 6', rating: 1800, strength: { skill: 15, depth: 11, movetime: 1500 } },
  { label: 'Úroveň 7', rating: 2100, strength: { skill: 18, depth: 13, movetime: 2500 } },
  { label: 'Úroveň 8', rating: 2500, strength: { skill: 20, depth: 14, movetime: 2500 } },
  // pro pokročilé (0.98): plná síla motoru, liší se jen hloubkou propočtu
  { label: 'Úroveň 9', rating: 2700, strength: { skill: 20, depth: 16, movetime: 3500 } },
  { label: 'Úroveň 10', rating: 3000, strength: { skill: 20, depth: 19, movetime: 5000 } },
];
/** kolik úrovní měla aplikace do 0.97 – stupnice síly soupeřů je ukotvená na nich (scripts/calibrate-fit.mjs) */
export const BASE_LEVELS = 8;

/**
 * Příkazy UCI pro tah soupeře dané síly. Tabulka pozic (hash) se před každým tahem maže:
 * jinak by slabý soupeř četl hluboký rozbor trenéra a v partii s trenérem by hrál silněji než naostro.
 * Stejné příkazy používá i měření úrovní (scripts/level-ladder.mjs).
 */
export function playCommands(s: PlayStrength): { setup: string[]; go: string } {
  return {
    setup: ['setoption name Clear Hash', 'setoption name UCI_LimitStrength value false', `setoption name Skill Level value ${s.skill}`],
    go: `go depth ${s.depth} movetime ${s.movetime}`,
  };
}

/**
 * Zpráva chyby (Error.message), když se engine opakovaně nepodařilo spustit. Volající podle ní
 * pozná, že nemá cenu čekat, a řekne to hráči. Jiné chyby: 'zrušeno' (cancelAll), 'engine' (jednorázové selhání).
 */
export const ENGINE_UNAVAILABLE = 'engine-unavailable';
/** po kolika nepovedených startech za sebou se engine hlásí jako nedostupný */
const MAX_BOOT_FAILS = 2;
/** nedostupný engine se zkouší spustit znovu nejvýš jednou za tuto dobu (ne při každém požadavku) */
const RETRY_AFTER_MS = 15_000;

class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Job[] = [];
  private busy = false;
  private listener: ((line: string) => void) | null = null;
  private generation = 0;
  private bootFails = 0;
  private lastFail = 0;

  /** true, když se engine opakovaně nepodařilo spustit; po úspěšném startu je zase false */
  get unavailable(): boolean {
    return this.bootFails >= MAX_BOOT_FAILS;
  }

  /** počet vláken, se kterými engine běží (1 = jednovláknová verze) */
  threads = 1;

  /**
   * Engine se načítá líně – až při prvním požadavku, aby start aplikace byl rychlý.
   * Když je stránka „cross-origin isolated“ (hlavičky COOP/COEP z netlify.toml),
   * použije se vícevláknová verze. Když se nepovede spustit, přejde se na jednovláknovou.
   */
  private start(): Promise<void> {
    if (this.ready) return this.ready;
    if (this.unavailable && Date.now() - this.lastFail < RETRY_AFTER_MS) return Promise.reject(new Error(ENGINE_UNAVAILABLE));
    const cores = navigator.hardwareConcurrency || 2;
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
    const want = Math.max(1, Math.min(ios ? 2 : 4, cores - 1));
    const multi = typeof SharedArrayBuffer !== 'undefined' && globalThis.crossOriginIsolated === true && want > 1;
    // (start workeru může selhat i synchronně – i to má skončit odmítnutím, ne výjimkou)
    const p: Promise<void> = (multi ? Promise.resolve().then(() => this.boot('/engine/stockfish-19-lite.js', want)) : Promise.reject(new Error('single')))
      .catch(() => this.boot('/engine/stockfish-19-lite-single.js', 1))
      .then(
        () => {
          this.bootFails = 0;
        },
        () => {
          // nepovedený start si nepamatujeme napořád – další požadavek to zkusí znovu
          if (this.ready === p) this.ready = null;
          this.bootFails++;
          this.lastFail = Date.now();
          const err = new Error(this.unavailable ? ENGINE_UNAVAILABLE : 'engine');
          // co čekalo ve frontě, by se už nikdy nedočkalo
          this.busy = false;
          for (const j of this.queue.splice(0)) j.reject(err);
          throw err;
        },
      );
    this.ready = p;
    return p;
  }

  /** Zkusí engine spustit znovu hned, bez čekání (např. tlačítko „Zkusit znovu“). Odmítne se, když se to nepovede. */
  retry(): Promise<void> {
    this.lastFail = 0;
    return this.start();
  }

  private boot(url: string, threads: number): Promise<void> {
    this.worker?.terminate();
    const worker = new Worker(url);
    this.worker = worker;
    worker.onmessage = (e: MessageEvent) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);
      this.listener?.(line);
    };
    return new Promise<void>((resolve, reject) => {
      const fail = () => {
        clearTimeout(timer);
        this.listener = null;
        worker.terminate();
        if (this.worker === worker) this.worker = null;
        reject(new Error('engine'));
      };
      const timer = setTimeout(fail, threads > 1 ? 8000 : 30000);
      worker.onerror = fail;
      this.listener = (line) => {
        if (line === 'uciok') this.send('isready');
        if (line === 'readyok') {
          clearTimeout(timer);
          worker.onerror = null;
          this.listener = null;
          this.threads = threads;
          if (threads > 1) this.send(`setoption name Threads value ${threads}`);
          this.send(`setoption name Hash value ${threads > 1 ? 32 : 16}`);
          resolve();
        }
      };
      this.send('uci');
    });
  }

  /** Nahřát engine v klidu (např. když uživatel otevře obrazovku se šachovnicí). */
  warmup() {
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
    const go = () => void this.start().catch(() => {});
    if (idle) idle(go);
    else setTimeout(go, 500);
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private pump() {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;
    job.run();
  }

  private search(fen: string, setup: string[], go: string, multipv: number): Promise<Analysis> {
    const gen = this.generation;
    return this.start().then(
      () =>
        new Promise<Analysis>((resolve, reject) => {
          const job: Job = {
            resolve,
            reject,
            run: () => {
              if (gen !== this.generation) {
                this.busy = false;
                reject(new Error('zrušeno'));
                this.pump();
                return;
              }
              const whiteToMove = fen.split(' ')[1] !== 'b';
              const lines: Line[] = [];
              // Hlídač: iOS umí uspat nebo ukončit worker (zamčený displej, přepnutí aplikace)
              // a odpověď by nikdy nepřišla – hra by se zasekla. Engine pak restartujeme a výpočet zopakujeme.
              const ms = Number(/movetime (\d+)/.exec(go)?.[1] ?? 2000);
              const watchdog = setTimeout(() => {
                if (this.listener !== listener) return;
                this.listener = null;
                this.busy = false;
                this.worker?.terminate();
                this.worker = null;
                this.ready = null;
                if (job.retried || gen !== this.generation) {
                  reject(new Error(gen !== this.generation ? 'zrušeno' : 'engine'));
                  this.start().then(() => this.pump(), () => {});
                  return;
                }
                job.retried = true;
                this.queue.unshift(job);
                // když se restart nepovede, start() sám odmítne všechno ve frontě (včetně této úlohy)
                this.start().then(
                  () => this.pump(),
                  () => {},
                );
              }, ms + 10000);
              const listener = (line: string) => {
                if (line.startsWith('info ') && line.includes(' pv ')) {
                  const parsed = parseInfo(line, whiteToMove);
                  if (parsed) lines[parsed.idx] = parsed.line;
                } else if (line.startsWith('bestmove')) {
                  clearTimeout(watchdog);
                  this.listener = null;
                  this.busy = false;
                  const bm = line.split(' ')[1];
                  const result: Analysis = {
                    fen,
                    bestmove: bm && bm !== '(none)' ? bm : null,
                    lines: lines.filter(Boolean),
                  };
                  if (gen !== this.generation) reject(new Error('zrušeno'));
                  else resolve(result);
                  this.pump();
                }
              };
              this.listener = listener;
              for (const c of setup) this.send(c);
              this.send(`setoption name MultiPV value ${multipv}`);
              this.send(`position fen ${fen}`);
              this.send(go);
            },
          };
          this.queue.push(job);
          this.pump();
        }),
    );
  }

  /**
   * Plná síla – pro trenéra a rozbor. `clearHash`: před výpočtem smazat paměť motoru – pro soupeře „jako
   * člověk“ v partii s trenérem, aby nečetl trenérův hlubší rozbor téže pozice (stejně jako playCommands).
   */
  analyse(fen: string, opts: { depth?: number; movetime?: number; multipv?: number; clearHash?: boolean } = {}) {
    const depth = opts.depth ?? 14;
    const movetime = opts.movetime ?? 1500;
    return this.search(
      fen,
      [...(opts.clearHash ? ['setoption name Clear Hash'] : []), 'setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 20'],
      `go depth ${depth} movetime ${movetime}`,
      opts.multipv ?? 1,
    );
  }

  /** Tah soupeře s omezenou silou (před výpočtem se maže hash, viz playCommands). */
  play(fen: string, s: PlayStrength) {
    const { setup, go } = playCommands(s);
    return this.search(fen, setup, go, 1);
  }

  /** Zahodí všechny čekající požadavky (např. při nové partii). */
  cancelAll() {
    this.generation++;
    const pending = this.queue.splice(0);
    for (const j of pending) j.reject(new Error('zrušeno'));
    if (this.busy) this.send('stop');
  }

  newGame() {
    this.cancelAll();
    this.start().then(
      () => this.send('ucinewgame'),
      () => {},
    );
  }
}

function parseInfo(line: string, whiteToMove: boolean): { idx: number; line: Line } | null {
  const t = line.split(' ');
  let depth = 0;
  let idx = 0;
  let score: Score | null = null;
  let pv: string[] = [];
  for (let i = 0; i < t.length; i++) {
    switch (t[i]) {
      case 'depth':
        depth = +t[++i];
        break;
      case 'multipv':
        idx = +t[++i] - 1;
        break;
      case 'score': {
        const kind = t[++i];
        const v = +t[++i];
        const sign = whiteToMove ? 1 : -1;
        score = kind === 'mate' ? { mate: v * sign } : { cp: v * sign };
        if (t[i + 1] === 'lowerbound' || t[i + 1] === 'upperbound') return null;
        break;
      }
      case 'pv':
        pv = t.slice(i + 1);
        i = t.length;
        break;
    }
  }
  if (!score || !pv.length) return null;
  return { idx, line: { score, pv, depth } };
}

export const engine = new Engine();
