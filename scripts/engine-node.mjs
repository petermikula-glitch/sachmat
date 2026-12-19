// Stockfish pod Node.js pro kontrolní skripty obsahu (ne pro aplikaci).
// Každý motor běží jako samostatný proces a mluví UCI přes stdin/stdout.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';

const require = createRequire(import.meta.url);

export class Engine {
  /** @param {'single' | 'lite-single'} flavor */
  constructor(flavor = 'single') {
    const path = require('stockfish').findEngine(flavor);
    this.proc = spawn(process.execPath, [path], { stdio: ['pipe', 'pipe', 'ignore'] });
    this.waiters = [];
    this.lines = [];
    createInterface({ input: this.proc.stdout }).on('line', (line) => {
      this.lines.push(line);
      const w = this.waiters[0];
      if (w && w.test(line)) {
        this.waiters.shift();
        const out = this.lines;
        this.lines = [];
        w.resolve(out);
      }
    });
  }

  send(cmd) {
    this.proc.stdin.write(cmd + '\n');
  }

  until(test) {
    return new Promise((resolve) => this.waiters.push({ test, resolve }));
  }

  async init({ hash = 128 } = {}) {
    this.send('uci');
    await this.until((l) => l === 'uciok');
    this.send(`setoption name Hash value ${hash}`);
    this.send('isready');
    await this.until((l) => l === 'readyok');
  }

  /**
   * Rozbor pozice. Vrací varianty seřazené od nejlepší; hodnocení je v setinách pěšce
   * z pohledu strany na tahu (mat = ±(100000 − počet tahů)).
   * @param {string} fen
   * @param {{ depth?: number, multipv?: number, searchmoves?: string[] }} [opt]
   * @returns {Promise<{ move: string, cp: number, mate: number | null, pv: string[] }[]>}
   */
  async analyse(fen, { depth = 18, multipv = 1, searchmoves } = {}) {
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}${searchmoves?.length ? ' searchmoves ' + searchmoves.join(' ') : ''}`);
    const out = await this.until((l) => l.startsWith('bestmove'));
    const best = new Map();
    for (const l of out) {
      const m = l.match(/^info .*?depth (\d+) .*?multipv (\d+) .*?score (cp|mate) (-?\d+).*? pv (.+)$/);
      if (!m || / (upperbound|lowerbound) /.test(l)) continue;
      const pv = m[5].trim().split(' ');
      const mate = m[3] === 'mate' ? Number(m[4]) : null;
      const cp = mate === null ? Number(m[4]) : Math.sign(mate) * (100000 - Math.abs(mate));
      best.set(Number(m[2]), { move: pv[0], cp, mate, pv, depth: Number(m[1]) });
    }
    return [...best.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  }

  quit() {
    this.send('quit');
    this.proc.stdin.end();
  }
}

/** Zpracuje úlohy na `n` motorech současně; `fn(engine, item, index)` vrací výsledek. */
export async function withEngines(n, items, fn, flavor = 'single') {
  const engines = Array.from({ length: Math.min(n, items.length) || 1 }, () => new Engine(flavor));
  await Promise.all(engines.map((e) => e.init()));
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    engines.map(async (e) => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(e, items[i], i);
      }
    }),
  );
  for (const e of engines) e.quit();
  return results;
}
