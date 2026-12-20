// Maia 3 (zkušební soupeř): převod pozice na vstup sítě, číslování tahů a výběr tahu.
// Vzorová data v tests/fixtures/maia-reference.json spočítala referenční implementace v PyTorchi
// (scripts/maia-fixtures.py) – testy hlídají, že náš kód i převedený model dávají totéž.
import { describe, it, expect, beforeAll } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  POLICY_SIZE,
  INPUT_SIZE,
  ELO_MIN,
  ELO_MAX,
  eloInput,
  mirrorUci,
  vocabIndex,
  vocabMove,
  moveIndex,
  indexMove,
  encodeBoard,
  encodeHistory,
  gameFens,
  legalMoves,
  legalPolicy,
  sampleMove,
  gameMoveProbs,
  type Infer,
  type MoveProb,
} from '../src/lib/maiaCodec';
import { MAIA_MODEL, MAIA_SAMPLING, MaiaError, maiaLocal, maiaMoveProbs, maiaState } from '../src/lib/maia';

interface RefPosition {
  name: string;
  startFen: string;
  moves: string[];
  fen: string;
  board: number[];
  history: number[];
  legal: Record<string, number>;
  policy: Record<string, [string, number][]>;
}
const ref: { vocab: { size: number; sha256: string; samples: Record<string, string> }; positions: RefPosition[] } = JSON.parse(
  readFileSync(new URL('./fixtures/maia-reference.json', import.meta.url), 'utf8'),
);
const modelPath = new URL(`../public${MAIA_MODEL.modelUrl}`, import.meta.url);

const ones = (a: Float32Array) => [...a.keys()].filter((i) => a[i] !== 0);

describe('slovník tahů', () => {
  it('má stejné pořadí jako referenční implementace', () => {
    expect(POLICY_SIZE).toBe(ref.vocab.size);
    const all = Array.from({ length: POLICY_SIZE }, (_, i) => vocabMove(i));
    expect(createHash('sha256').update(all.join('\n')).digest('hex')).toBe(ref.vocab.sha256);
    for (const [i, uci] of Object.entries(ref.vocab.samples)) {
      expect(vocabMove(Number(i))).toBe(uci);
      expect(vocabIndex(uci)).toBe(Number(i));
    }
  });

  it('index → tah → index sedí pro všech 4352 tahů a obě barvy', () => {
    const seen = new Set<string>();
    for (let i = 0; i < POLICY_SIZE; i++) {
      const uci = vocabMove(i);
      seen.add(uci);
      expect(vocabIndex(uci)).toBe(i);
      expect(moveIndex(indexMove(i, 'w'), 'w')).toBe(i);
      expect(moveIndex(indexMove(i, 'b'), 'b')).toBe(i);
    }
    expect(seen.size).toBe(POLICY_SIZE);
    expect(() => vocabMove(POLICY_SIZE)).toThrow();
    expect(() => vocabMove(-1)).toThrow();
  });

  it('černý táhne v zrcadle (řady 1↔8), sloupce zůstávají', () => {
    expect(mirrorUci('e7e5')).toBe('e2e4');
    expect(mirrorUci('g8f6')).toBe('g1f3');
    expect(mirrorUci('b2a1n')).toBe('b7a8n');
    expect(moveIndex('e7e5', 'b')).toBe(moveIndex('e2e4', 'w'));
    expect(indexMove(moveIndex('e2e4', 'w'), 'b')).toBe('e7e5');
  });

  it('rošády, proměny a braní mimochodem', () => {
    // rošáda = tah krále o dvě pole (stejně jako UCI)
    expect(moveIndex('e1g1', 'w')).toBe(4 * 64 + 6);
    expect(moveIndex('e1c1', 'w')).toBe(4 * 64 + 2);
    expect(moveIndex('e8g8', 'b')).toBe(4 * 64 + 6);
    expect(moveIndex('e8c8', 'b')).toBe(4 * 64 + 2);
    // proměny mají vlastní indexy za 4096 tahy odkud–kam: sloupec odkud, sloupec kam, figura q r b n
    expect(moveIndex('a7a8q', 'w')).toBe(4096);
    expect(moveIndex('a7a8n', 'w')).toBe(4099);
    expect(moveIndex('h7g8r', 'w')).toBe(4096 + 7 * 32 + 6 * 4 + 1);
    expect(moveIndex('h2g1r', 'b')).toBe(4096 + 7 * 32 + 6 * 4 + 1);
    expect(indexMove(4096 + 2 * 32 + 1 * 4 + 2, 'b')).toBe('c2b1b');
    // všech 16 proměn pěšce na 7. řadě (4 figury × rovně a dvě braní) má různé indexy ≥ 4096
    const promo = ['c7c8', 'c7b8', 'c7d8'].flatMap((m) => [...'qrbn'].map((p) => moveIndex(m + p, 'w')));
    expect(new Set(promo).size).toBe(12);
    expect(Math.min(...promo)).toBeGreaterThanOrEqual(4096);
    // braní mimochodem je obyčejný tah odkud–kam
    expect(moveIndex('e5d6', 'w')).toBe(36 * 64 + 43);
    expect(moveIndex('d4e3', 'b')).toBe(moveIndex('d5e6', 'w'));
    // co ve slovníku není
    expect(vocabIndex('e2e1q')).toBe(-1);
    expect(vocabIndex('e7e8k')).toBe(-1);
    expect(vocabIndex('i2i4')).toBe(-1);
    expect(vocabIndex('')).toBe(-1);
  });
});

describe('vstup sítě', () => {
  it('jedna pozice se kóduje stejně jako v referenční implementaci (bílý i černý na tahu)', () => {
    expect(ref.positions.length).toBeGreaterThanOrEqual(12);
    expect(ref.positions.some((p) => p.fen.split(' ')[1] === 'b')).toBe(true);
    for (const p of ref.positions) expect(encodeBoard(p.fen), p.name).toEqual(p.board);
  });

  it('historie partie se kóduje stejně jako v referenční implementaci', () => {
    for (const p of ref.positions) {
      const fens = gameFens(p.startFen, p.moves);
      expect(fens.at(-1)!.split(' ').slice(0, 2), p.name).toEqual(p.fen.split(' ').slice(0, 2));
      const input = encodeHistory(fens);
      expect(input.length).toBe(INPUT_SIZE);
      expect(ones(input), p.name).toEqual(p.history);
    }
  });

  it('krátkou historii doplní nejstarší pozice, dlouhá se ořízne na 8', () => {
    const start = new Chess().fen();
    const alone = encodeHistory([start]);
    // 32 figur × 8 stejných pozic
    expect(ones(alone).length).toBe(32 * 8);
    const game = ref.positions.find((p) => p.moves.length > 8)!;
    const all = gameFens(game.startFen, game.moves, 100);
    expect(all.length).toBe(game.moves.length + 1);
    expect(encodeHistory(all)).toEqual(encodeHistory(all.slice(-8)));
    expect(gameFens(game.startFen, game.moves).length).toBe(8);
    expect(() => encodeHistory([])).toThrow();
    expect(() => encodeBoard('nesmysl')).toThrow();
    expect(() => gameFens(start, ['e2e5'])).toThrow();
  });

  it('rating se ořízne na rozsah sítě', () => {
    expect(eloInput(100)).toBe(ELO_MIN);
    expect(eloInput(1500)).toBe(1500);
    expect(eloInput(9999)).toBe(ELO_MAX);
    expect(eloInput(NaN)).toBe(1500);
  });
});

describe('legální tahy a výběr', () => {
  it('legální tahy mají stejné indexy jako v referenční implementaci', () => {
    for (const p of ref.positions) {
      const mine = Object.fromEntries(legalMoves(p.fen).map((m) => [m.uci, m.index]));
      expect(mine, p.name).toEqual(p.legal);
    }
  });

  it('nelegální tah nedostane žádnou pravděpodobnost, ani když ho síť „chce“', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
    const logits = new Float32Array(POLICY_SIZE).fill(50); // všechno nelegální má obří hodnotu
    const legal = legalMoves(fen);
    for (const m of legal) logits[m.index] = 0;
    logits[moveIndex('b8c6', 'b')] = 2;
    const policy = legalPolicy(fen, logits);
    expect(policy.map((m) => m.uci).sort()).toEqual(legal.map((m) => m.uci).sort());
    expect(policy[0].uci).toBe('b8c6');
    expect(policy.reduce((a, m) => a + m.p, 0)).toBeCloseTo(1, 6);
    const chess = new Chess(fen);
    for (const m of policy) expect(() => new Chess(fen).move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })).not.toThrow();
    expect(chess.moves().length).toBe(policy.length);
  });

  it('mat nebo pat → žádný tah; vadný výstup sítě → výjimka (volající přejde na náhradního soupeře)', () => {
    const mate = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    expect(legalPolicy(mate, new Float32Array(POLICY_SIZE))).toEqual([]);
    expect(sampleMove([], MAIA_SAMPLING)).toBeNull();
    const start = new Chess().fen();
    expect(() => legalPolicy(start, new Float32Array(10))).toThrow();
    expect(() => legalPolicy(start, new Float32Array(POLICY_SIZE).fill(NaN))).toThrow();
  });

  it('losování: teplota 0 = nejlepší tah, top-p ořízne chvost, výsledek je vždy z nabídky', () => {
    const policy: MoveProb[] = [
      { uci: 'e2e4', p: 0.6 },
      { uci: 'd2d4', p: 0.3 },
      { uci: 'g1f3', p: 0.07 },
      { uci: 'a2a4', p: 0.03 },
    ];
    expect(sampleMove(policy, { temperature: 0, topP: 1 }, () => 0.999)!.uci).toBe('e2e4');
    // teplota 1 bez oříznutí: přesně podle pravděpodobností
    const plain = { temperature: 1, topP: 1 };
    expect(sampleMove(policy, plain, () => 0.59)!.uci).toBe('e2e4');
    expect(sampleMove(policy, plain, () => 0.61)!.uci).toBe('d2d4');
    expect(sampleMove(policy, plain, () => 0.95)!.uci).toBe('g1f3');
    expect(sampleMove(policy, plain, () => 0.99)!.uci).toBe('a2a4');
    // top-p 0,9: zůstanou jen e4 a d4 (jako v referenční implementaci: dokud součet nepřesáhne top-p)
    const nucleus = { temperature: 1, topP: 0.9 };
    expect(sampleMove(policy, nucleus, () => 0.999)!.uci).toBe('d2d4');
    // nejlepší tah zůstává, i když sám top-p přesahuje
    expect(sampleMove(policy, { temperature: 1, topP: 0.1 }, () => 0.999)!.uci).toBe('e2e4');
    // nižší teplota přidává nejlepšímu tahu
    let first = 0;
    let rare = 0;
    let x = 0;
    const rnd = () => (x = (x + 0.6180339887) % 1);
    for (let i = 0; i < 4000; i++) {
      const m = sampleMove(policy, MAIA_SAMPLING, rnd)!;
      expect(policy).toContain(m);
      if (m.uci === 'e2e4') first++;
      if (m.uci === 'a2a4') rare++;
    }
    expect(first / 4000).toBeGreaterThan(0.62);
    expect(rare).toBe(0); // 3% tah je za hranicí top-p 0,95
  });
});

describe('pravděpodobnosti tahů bez losování (gameMoveProbs, maiaMoveProbs)', () => {
  const START = new Chess().fen();

  it('síť dostane pozici po odehraných tazích s historií a oříznutý rating; vrací jen legální tahy od nejčastějšího', async () => {
    const seen: { input: Float32Array; elo: number; oppElo: number }[] = [];
    const logits = new Float32Array(POLICY_SIZE).fill(40); // nelegální tahy mají obří hodnotu
    const moves = ['e2e4', 'e7e5', 'g1f3'];
    const fen = gameFens(START, moves).at(-1)!;
    for (const m of legalMoves(fen)) logits[m.index] = 0;
    logits[moveIndex('b8c6', 'b')] = 3;
    logits[moveIndex('g8f6', 'b')] = 2;
    const infer: Infer = async (input, elo, oppElo) => {
      seen.push({ input, elo, oppElo });
      return logits;
    };
    const probs = await gameMoveProbs(START, moves, 100, infer);
    expect(seen.length).toBe(1);
    expect(seen[0].input).toEqual(encodeHistory(gameFens(START, moves)));
    expect(seen[0].input).not.toEqual(encodeHistory([fen]));
    expect(seen[0]).toMatchObject({ elo: ELO_MIN, oppElo: ELO_MIN });
    expect(Object.keys(probs).sort()).toEqual(legalMoves(fen).map((m) => m.uci).sort());
    expect(Object.keys(probs).slice(0, 2)).toEqual(['b8c6', 'g8f6']);
    expect(Object.values(probs).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(probs.b8c6 / probs.g8f6).toBeCloseTo(Math.E, 4);
    // proměna má vlastní tah pro každou figuru, mat nemá žádný tah, nelegální zápis se odmítne
    const promo = await gameMoveProbs('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', [], 1500, async () => new Float32Array(POLICY_SIZE));
    expect(Object.keys(promo)).toEqual(expect.arrayContaining(['e7e8q', 'e7e8r', 'e7e8b', 'e7e8n']));
    expect(await gameMoveProbs(START, ['f2f3', 'e7e5', 'g2g4', 'd8h4'], 1500, infer)).toEqual({});
    await expect(gameMoveProbs(START, ['e2e5'], 1500, infer)).rejects.toThrow();
  });

  it('bez načteného modelu se nic nepočítá, nenačítá ani nestahuje', async () => {
    expect(maiaState().status).toBe('idle');
    expect(await maiaLocal()).toBe(false);
    const err = await maiaMoveProbs(START, ['e2e4'], 1500).catch((e) => e);
    expect(err).toBeInstanceOf(MaiaError);
    expect((err as MaiaError).reason).toBe('missing');
    expect(maiaState().status).toBe('idle');
  });
});

describe('model v běhovém prostředí ONNX (WebAssembly)', () => {
  type Session = { run: (feeds: Record<string, unknown>) => Promise<Record<string, { data: Float32Array }>>; inputNames: readonly string[] };
  let ort: typeof import('onnxruntime-web/wasm');
  let session: Session;

  beforeAll(async () => {
    ort = await import('onnxruntime-web/wasm');
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = 'error';
    session = (await ort.InferenceSession.create(new Uint8Array(readFileSync(modelPath)), {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'basic',
    })) as unknown as Session;
  });

  async function policy(p: RefPosition, elo: number) {
    const fens = gameFens(p.startFen, p.moves);
    const out = await session.run({
      history: new ort.Tensor('float32', encodeHistory(fens), [1, 64, 96]),
      elo_self: new ort.Tensor('float32', Float32Array.of(eloInput(elo)), [1]),
      elo_oppo: new ort.Tensor('float32', Float32Array.of(eloInput(elo)), [1]),
    });
    return legalPolicy(fens.at(-1)!, out.logits_move.data);
  }

  it('soubor modelu je ten, se kterým aplikace počítá', () => {
    const bytes = readFileSync(modelPath);
    expect(bytes.byteLength).toBe(MAIA_MODEL.modelBytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(MAIA_MODEL.modelSha256);
    expect(session.inputNames).toEqual(['history', 'elo_self', 'elo_oppo']);
  });

  it('dává stejné pravděpodobnosti tahů jako původní model v PyTorchi', async () => {
    let worst = 0;
    for (const p of ref.positions)
      for (const elo of [1100, 1900]) {
        const mine = await policy(p, elo);
        expect(mine.reduce((a, m) => a + m.p, 0)).toBeCloseTo(1, 5);
        expect(mine.length, p.name).toBe(Object.keys(p.legal).length);
        const expected = p.policy[String(elo)];
        expect(mine[0].uci, `${p.name} (${elo})`).toBe(expected[0][0]);
        for (const [uci, prob] of expected) {
          const got = mine.find((m) => m.uci === uci)!.p;
          worst = Math.max(worst, Math.abs(got - prob));
          expect(Math.abs(got - prob), `${p.name} (${elo}) ${uci}`).toBeLessThan(0.005);
        }
      }
    expect(worst).toBeLessThan(0.005);
  });

  it('gameMoveProbs: pravděpodobnosti legálních tahů sedí s původním modelem a berou v úvahu historii partie', async () => {
    const infer: Infer = async (input, elo, oppElo) =>
      (
        await session.run({
          history: new ort.Tensor('float32', input, [1, 64, 96]),
          elo_self: new ort.Tensor('float32', Float32Array.of(elo), [1]),
          elo_oppo: new ort.Tensor('float32', Float32Array.of(oppElo), [1]),
        })
      ).logits_move.data;
    let withHistory = 0;
    let historyMatters = 0;
    for (const p of ref.positions)
      for (const elo of [1100, 1900]) {
        const probs = await gameMoveProbs(p.startFen, p.moves, elo, infer);
        expect(Object.keys(probs).sort(), p.name).toEqual(Object.keys(p.legal).sort());
        const values = Object.values(probs);
        expect(values.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
        expect(values, p.name).toEqual([...values].sort((a, b) => b - a));
        for (const [uci, prob] of p.policy[String(elo)]) expect(Math.abs(probs[uci] - prob), `${p.name} (${elo}) ${uci}`).toBeLessThan(0.005);
        if (!p.moves.length) continue;
        // stejná pozice bez předchozích tahů: síť dostane jiný vstup a odhad se (aspoň někde) liší
        withHistory++;
        const alone = await gameMoveProbs(gameFens(p.startFen, p.moves).at(-1)!, [], elo, infer);
        expect(Object.keys(alone).sort()).toEqual(Object.keys(probs).sort());
        if (Object.keys(probs).some((uci) => Math.abs(probs[uci] - alone[uci]) > 0.01)) historyMatters++;
      }
    expect(withHistory).toBeGreaterThan(4);
    expect(historyMatters).toBeGreaterThan(withHistory / 2);
  });

  it('hraje rozumně a liší se podle síly', async () => {
    const at = (name: string) => ref.positions.find((p) => p.name.startsWith(name))!;
    const prob = (pol: MoveProb[], uci: string) => pol.find((m) => m.uci === uci)?.p ?? 0;
    // 1.e4 e5 2.Jf3 → nejčastěji 2…Jc6
    for (const elo of [1100, 1900]) {
      const pol = await policy(at('španělská'), elo);
      expect(pol[0].uci).toBe('b8c6');
      expect(pol[0].p).toBeGreaterThan(0.5);
    }
    // visící dámu bere naprostá většina hráčů
    expect((await policy(at('visící dáma, bílý'), 1900))[0]).toMatchObject({ uci: 'f3h4' });
    expect(prob(await policy(at('visící dáma, černý'), 1900), 'f3g4')).toBeGreaterThan(0.9);
    // po 1.e4 hrají silnější hráči sicilskou mnohem častěji než slabší
    const weak = await policy(at('černý na tahu po 1.e4'), 1100);
    const strong = await policy(at('černý na tahu po 1.e4'), 1900);
    expect(prob(strong, 'c7c5')).toBeGreaterThan(prob(weak, 'c7c5') + 0.1);
    expect(prob(weak, 'e7e5')).toBeGreaterThan(prob(strong, 'e7e5') + 0.1);
  });
});
