// Klient online partií (src/lib/online.ts): chování při přerušeném požadavku.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { api, ratedNote, resultText, isAborted, savedMoveLimit, rankLabel, type OnlineGame, type Standing } from '../src/lib/online';

afterEach(() => vi.unstubAllGlobals());

describe('čekání na tah soupeře', () => {
  it('přerušení uprostřed odpovědi je přerušení, ne prázdná partie', async () => {
    // hlavičky odpovědi (200) už dorazily, tělo ještě ne – a v tu chvíli klient čekání zruší (po vlastním tahu)
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          init.signal!.addEventListener('abort', () => controller.error(new DOMException('The operation was aborted.', 'AbortError')));
        },
      });
      return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const ctrl = new AbortController();
    const pending = api.get('ABC123', 7, ctrl.signal);
    ctrl.abort();
    // dřív se vrátil prázdný objekt {} a obrazovka partie na něm spadla („moves is not iterable“)
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('odpověď, která není JSON, se dál bere jako prázdná', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 502 }));
    await expect(api.get('ABC123')).rejects.toMatchObject({ status: 502, message: 'Chyba 502' });
  });
});

// ---------- férové partie: texty a výchozí hodnoty na straně aplikace ----------

const game = (over: Partial<OnlineGame>): OnlineGame => ({
  id: 'ABC123',
  startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves: [],
  fen: '',
  status: 'active',
  result: null,
  reason: null,
  drawOffer: null,
  rematchId: null,
  version: 1,
  white: { id: 'a', name: 'Anna' },
  black: { id: 'b', name: 'Bára' },
  myColor: 'w',
  isCreator: true,
  updatedAt: '2026-12-22T10:00:00Z',
  ratedToday: 0,
  ratedCap: 5,
  countPlies: 20,
  ...over,
});
const plies = (n: number) => Array.from({ length: n }, () => 'a2a3');

describe('počítá se partie do ratingu?', () => {
  it('rozehraná partie: nejdřív podmínka, od 10. tahu „hodnocená“, po denním limitu „nehodnocená“', () => {
    expect(ratedNote(game({}))).toBe('Do ratingu a skóre se počítá po 10 tazích, nebo když skončí matem, patem či na čas.');
    expect(ratedNote(game({ moves: plies(19) }))).toMatch(/po 10 tazích/);
    expect(ratedNote(game({ moves: plies(20) }))).toBe('Hodnocená partie – počítá se do ratingu i vzájemného skóre.');
    expect(ratedNote(game({ moves: plies(30), ratedToday: 5 }))).toBe('Nehodnocená partie – dnes už spolu máte 5 hodnocených. Rating se nezmění.');
  });

  it('dohraná partie: započítáno / krátká / přes denní limit / zrušená', () => {
    const done = (over: Partial<OnlineGame>) => game({ status: 'finished', result: '1-0', reason: 'resign', ...over });
    expect(ratedNote(done({ counted: true, rated: true }))).toBe('Započítáno do ratingu i vzájemného skóre.');
    expect(ratedNote(done({ counted: false, rated: false }))).toBe('Krátká partie (méně než 10 tahů) – do ratingu ani vzájemného skóre se nepočítá.');
    expect(ratedNote(done({ counted: false, rated: false, event: { id: 'EV1234', round: 1 } }))).toMatch(/nepočítá\. Do tabulky ano\.$/);
    expect(ratedNote(done({ counted: true, rated: false }))).toBe('Do ratingu se nepočítá – dnes už spolu máte 5 hodnocených partií. Do vzájemného skóre ano.');
    expect(ratedNote(done({ result: null, reason: 'aborted', counted: false }))).toBe('Zrušená partie se nikam nepočítá.');
  });

  it('nic neříká divákovi, u pozvánky, u starší partie ani se starším serverem', () => {
    expect(ratedNote(game({ myColor: null }))).toBeNull();
    expect(ratedNote(game({ status: 'waiting' }))).toBeNull();
    expect(ratedNote(game({ status: 'finished', result: '1-0', counted: null }))).toBeNull();
    expect(ratedNote(game({ ratedToday: undefined }))).toBeNull();
  });
});

describe('zrušená partie', () => {
  it('výsledek říká, kdo a proč ji zrušil', () => {
    const aborted = (over: Partial<OnlineGame>) => game({ status: 'finished', result: null, reason: 'aborted', ...over });
    expect(isAborted(aborted({}))).toBe(true);
    expect(isAborted(game({ status: 'finished', result: '1-0' }))).toBe(false);
    expect(resultText(aborted({ abortedBy: 'w' }))).toBe('Partie zrušena před začátkem');
    expect(resultText(aborted({ abortedBy: 'b' }))).toBe('Partie zrušena – soupeř ji zrušil před začátkem');
    expect(resultText(aborted({ reason: 'nostart', abortedBy: 'b' }))).toBe('Partie zrušena – soupeř nezačal hrát');
    expect(resultText(aborted({ reason: 'nostart', abortedBy: 'w' }))).toBe('Partie zrušena – první tah nepřišel včas');
    expect(resultText(aborted({ reason: 'nostart', abortedBy: 'w', myColor: null }))).toBe('Partie zrušena – první tah nepřišel včas');
    // běžné výsledky se nemění
    expect(resultText(game({ status: 'finished', result: '0-1', reason: 'resign' }))).toBe('Prohrál jsi (vzdání)');
    expect(resultText(game({}))).toBe('');
  });
});

describe('výchozí čas na tah', () => {
  it('nová partie bez spěchu má 3 dny; „Bez limitu“ platí, jen když si ho hráč sám vybral', () => {
    expect(savedMoveLimit(null)).toBe(72);
    // starší verze ukládala prázdnou hodnotu při každé nové partii (výchozí „Bez limitu“) – to není volba hráče
    expect(savedMoveLimit('')).toBe(72);
    expect(savedMoveLimit('none')).toBeNull();
    expect(savedMoveLimit('24')).toBe(24);
    expect(savedMoveLimit('168')).toBe(168);
    expect(savedMoveLimit('999')).toBe(72);
  });
});

describe('pořadí v tabulce turnaje', () => {
  const row = (rank?: number) => ({ id: String(Math.random()), name: 'x', rating: 1200, points: 0, played: 0, wins: 0, draws: 0, losses: 0, sb: 0, rank }) as Standing;
  it('dělené místo se píše jako rozsah', () => {
    const table = [row(1), row(1), row(1), row(4)];
    expect(table.map((_, i) => rankLabel(table, i))).toEqual(['1.–3.', '1.–3.', '1.–3.', '4.']);
    // starší server pořadí neposílá → podle řádku
    const old = [row(), row()];
    expect(old.map((_, i) => rankLabel(old, i))).toEqual(['1.', '2.']);
  });
});
