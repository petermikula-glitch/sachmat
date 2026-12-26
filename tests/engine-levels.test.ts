// Úrovně soupeře „počítač“ (lib/engine.ts): jeden mechanismus síly pro všechny úrovně
// a mazání hashe před tahem soupeře. Pořadí úrovní podle skutečných zápasů měří scripts/level-ladder.mjs.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LEVELS, playCommands } from '../src/lib/engine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('úrovně soupeře', () => {
  it('všech deset úrovní používá stejný mechanismus: Skill Level, strop hloubky a časovou pojistku', () => {
    expect(LEVELS).toHaveLength(10);
    for (const l of LEVELS) {
      expect(Object.keys(l.strength).sort(), l.label).toEqual(['depth', 'movetime', 'skill']);
      expect(Number.isInteger(l.strength.skill) && l.strength.skill >= 0 && l.strength.skill <= 20, l.label).toBe(true);
      expect(Number.isInteger(l.strength.depth) && l.strength.depth >= 1, l.label).toBe(true);
      expect(l.strength.movetime, l.label).toBeGreaterThan(0);
    }
  });

  it('Skill Level, hloubka i vnitřní rating s úrovní rostou; nejvyšší úroveň hraje bez záměrných chyb', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      // úrovně 9–10 hrají plnou silou jako osmá; liší se hloubkou
      if (i < 8) expect(LEVELS[i].strength.skill, LEVELS[i].label).toBeGreaterThan(LEVELS[i - 1].strength.skill);
      else expect(LEVELS[i].strength.skill, LEVELS[i].label).toBe(20);
      expect(LEVELS[i].strength.depth, LEVELS[i].label).toBeGreaterThan(LEVELS[i - 1].strength.depth);
      expect(LEVELS[i].strength.movetime, LEVELS[i].label).toBeGreaterThanOrEqual(LEVELS[i - 1].strength.movetime);
      expect(LEVELS[i].rating, LEVELS[i].label).toBeGreaterThan(LEVELS[i - 1].rating);
    }
    expect(LEVELS.at(-1)!.strength.skill).toBe(20);
  });

  it('úrovně 1–4 se nemění (hráči na ně jsou zvyklí)', () => {
    expect(LEVELS.slice(0, 4).map((l) => l.strength)).toEqual([
      { skill: 0, depth: 1, movetime: 200 },
      { skill: 2, depth: 2, movetime: 300 },
      { skill: 4, depth: 4, movetime: 400 },
      { skill: 7, depth: 6, movetime: 500 },
    ]);
  });

  it('popisek je jen „Úroveň N“ – bez čísla ratingu, dokud úrovně nejsou přepočtené', () => {
    LEVELS.forEach((l, i) => {
      expect(l.label).toBe(`Úroveň ${i + 1}`);
      expect(Object.keys(l).sort()).toEqual(['label', 'rating', 'strength']);
    });
  });

  it('příkazy pro tah soupeře: nejdřív smazat hash, nikdy UCI_Elo', () => {
    for (const l of LEVELS) {
      const { setup, go } = playCommands(l.strength);
      expect(setup[0]).toBe('setoption name Clear Hash');
      expect(setup).toContain('setoption name UCI_LimitStrength value false');
      expect(setup).toContain(`setoption name Skill Level value ${l.strength.skill}`);
      expect(setup.join('\n')).not.toContain('UCI_Elo');
      expect(go).toBe(`go depth ${l.strength.depth} movetime ${l.strength.movetime}`);
    }
  });
});

// ---------- engine s falešným workerem: co a v jakém pořadí se Stockfishi posílá ----------

/** příkazy poslané enginu (bez startovních uci/isready) */
let sent: string[] = [];
/** odpovědi na „go“, které čekají, až je test pustí */
let pendingGo: (() => void)[] = [];

class FakeWorker {
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(cmd: string) {
    const reply = (line: string) => queueMicrotask(() => this.onmessage?.({ data: line }));
    if (cmd === 'uci') return reply('uciok');
    if (cmd === 'isready') return reply('readyok');
    sent.push(cmd);
    if (cmd.startsWith('go ')) pendingGo.push(() => reply('bestmove e2e4 ponder e7e5'));
  }
  terminate() {}
}

/** počká, až engine pošle další „go“, a odpoví na něj */
async function answerGo() {
  await vi.waitFor(() => expect(pendingGo.length).toBeGreaterThan(0));
  pendingGo.shift()!();
}

async function freshEngine() {
  vi.resetModules();
  return (await import('../src/lib/engine')).engine;
}

describe('engine: tah soupeře a rozbor trenéra na jednom enginu', () => {
  beforeEach(() => {
    sent = [];
    pendingGo = [];
    vi.stubGlobal('Worker', FakeWorker);
  });

  it('před tahem soupeře se maže hash; rozbor trenéra ho nemaže a hraje plnou silou', async () => {
    const engine = await freshEngine();
    const played = engine.play(START, LEVELS[2].strength);
    await answerGo();
    expect((await played).bestmove).toBe('e2e4');
    const boot = sent.findIndex((c) => c === 'setoption name Clear Hash');
    expect(sent.slice(boot)).toEqual([
      'setoption name Clear Hash',
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 4',
      'setoption name MultiPV value 1',
      `position fen ${START}`,
      'go depth 4 movetime 400',
    ]);

    sent = [];
    const analysed = engine.analyse(START, { depth: 14, movetime: 1500, multipv: 2 });
    await answerGo();
    await analysed;
    expect(sent).toEqual([
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 20',
      'setoption name MultiPV value 2',
      `position fen ${START}`,
      'go depth 14 movetime 1500',
    ]);
  });

  it('příkazy pro tah soupeře jdou enginu až po dokončení rozběhnutého rozboru', async () => {
    const engine = await freshEngine();
    const analysed = engine.analyse(START);
    const played = engine.play(START, LEVELS[7].strength);
    await vi.waitFor(() => expect(pendingGo).toHaveLength(1));
    // rozbor ještě počítá: mazání hashe ani nastavení síly soupeře mu do výpočtu nesmí vstoupit
    expect(sent).not.toContain('setoption name Clear Hash');
    expect(sent.filter((c) => c.startsWith('go '))).toEqual(['go depth 14 movetime 1500']);
    await answerGo();
    await analysed;
    await answerGo();
    await played;
    const go1 = sent.indexOf('go depth 14 movetime 1500');
    expect(sent.slice(go1 + 1)).toEqual([
      'setoption name Clear Hash',
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 20',
      'setoption name MultiPV value 1',
      `position fen ${START}`,
      `go depth ${LEVELS[7].strength.depth} movetime ${LEVELS[7].strength.movetime}`,
    ]);
  });

  it('zrušení během tahu soupeře: výpočet se zastaví, další požadavek se dočká', async () => {
    const engine = await freshEngine();
    const played = engine.play(START, LEVELS[0].strength);
    await vi.waitFor(() => expect(pendingGo).toHaveLength(1));
    engine.cancelAll();
    expect(sent.at(-1)).toBe('stop');
    const analysed = engine.analyse(START);
    await answerGo();
    await expect(played).rejects.toThrow('zrušeno');
    await answerGo();
    expect((await analysed).bestmove).toBe('e2e4');
  });
});
