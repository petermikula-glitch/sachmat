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
  resolve: (a: Analysis) => void;
  reject: (e: Error) => void;
}

export interface PlayStrength {
  skill?: number; // 0–20
  elo?: number; // 1320–3190
  depth?: number;
  movetime: number;
}

/** Úrovně soupeře, od začátečníka po velmistra. */
export const LEVELS: { label: string; elo: string; strength: PlayStrength }[] = [
  { label: 'Úroveň 1', elo: '≈ 600', strength: { skill: 0, depth: 1, movetime: 200 } },
  { label: 'Úroveň 2', elo: '≈ 900', strength: { skill: 2, depth: 2, movetime: 300 } },
  { label: 'Úroveň 3', elo: '≈ 1100', strength: { skill: 4, depth: 4, movetime: 400 } },
  { label: 'Úroveň 4', elo: '≈ 1300', strength: { skill: 7, depth: 6, movetime: 500 } },
  { label: 'Úroveň 5', elo: '≈ 1500', strength: { elo: 1500, movetime: 600 } },
  { label: 'Úroveň 6', elo: '≈ 1800', strength: { elo: 1800, movetime: 800 } },
  { label: 'Úroveň 7', elo: '≈ 2100', strength: { elo: 2100, movetime: 1000 } },
  { label: 'Úroveň 8', elo: '≈ 2500+', strength: { elo: 2600, movetime: 1500 } },
];

class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Job[] = [];
  private busy = false;
  private listener: ((line: string) => void) | null = null;
  private generation = 0;

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    this.worker = new Worker('/engine/stockfish-19-lite-single.js');
    this.worker.onmessage = (e: MessageEvent) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);
      this.listener?.(line);
    };
    this.ready = new Promise((resolve) => {
      this.listener = (line) => {
        if (line === 'uciok') this.send('isready');
        if (line === 'readyok') {
          this.listener = null;
          this.send('setoption name Hash value 16');
          resolve();
        }
      };
      this.send('uci');
    });
    return this.ready;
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
              this.listener = (line) => {
                if (line.startsWith('info ') && line.includes(' pv ')) {
                  const parsed = parseInfo(line, whiteToMove);
                  if (parsed) lines[parsed.idx] = parsed.line;
                } else if (line.startsWith('bestmove')) {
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

  /** Plná síla – pro trenéra a rozbor. */
  analyse(fen: string, opts: { depth?: number; movetime?: number; multipv?: number } = {}) {
    const depth = opts.depth ?? 14;
    const movetime = opts.movetime ?? 1500;
    return this.search(
      fen,
      ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 20'],
      `go depth ${depth} movetime ${movetime}`,
      opts.multipv ?? 1,
    );
  }

  /** Tah soupeře s omezenou silou. */
  play(fen: string, s: PlayStrength) {
    const setup: string[] = [];
    if (s.elo) {
      setup.push('setoption name Skill Level value 20');
      setup.push('setoption name UCI_LimitStrength value true');
      setup.push(`setoption name UCI_Elo value ${s.elo}`);
    } else {
      setup.push('setoption name UCI_LimitStrength value false');
      setup.push(`setoption name Skill Level value ${s.skill ?? 20}`);
    }
    const go = s.depth ? `go depth ${s.depth} movetime ${s.movetime}` : `go movetime ${s.movetime}`;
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
    this.start().then(() => this.send('ucinewgame'));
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
