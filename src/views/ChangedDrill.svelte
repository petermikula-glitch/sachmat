<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { keepAwake } from '../lib/device';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { ACC, NAME, cz, parseUci } from '../lib/chessutil';
  import { pickRounds, type ChangedRound } from '../lib/changed';
  import { sound } from '../lib/sound';
  import { stats, bumpDay, persist } from '../lib/store.svelte';
  import { recordDrill } from '../lib/training.svelte';

  // Cvičení pozornosti „Co se změnilo?“: soupeř zahraje tah a ty máš poznat,
  // co tím nově napadl a co přestal krýt. Pozice jsou z úloh Lichess – tahy, které opravdu něco hrozí.

  type Phase = 'loading' | 'show' | 'q1' | 'a1' | 'q2' | 'a2' | 'summary';
  type Shape = { orig: string; dest?: string; brush?: string };
  interface Best {
    best: number;
    sessions: number;
    ok: number;
    total: number;
  }

  const ROUNDS = 8;
  const KEY = 'sachmat.changed';

  function loadBest(): Best {
    const empty: Best = { best: 0, sessions: 0, ok: 0, total: 0 };
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? { ...empty, ...JSON.parse(raw) } : empty;
    } catch {
      return empty;
    }
  }

  let puzzles: Puzzle[] = [];
  let rounds = $state<ChangedRound[]>([]);
  let idx = $state(0);
  let phase = $state<Phase>('loading');
  let fen = $state('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  let lastMove = $state<[string, string] | null>(null);
  let shapes = $state<Shape[]>([]);
  let marked = $state<string[]>([]);
  let feedback = $state<{ ok: boolean; text: string } | null>(null);
  let correct = $state(0);
  let asked = $state(0);
  let error = $state('');
  let newBest = $state(false);
  const best = $state<Best>(loadBest());
  let roundOk = true;
  let roundMs = 0;
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const round = $derived<ChangedRound | null>(rounds[idx] ?? null);
  const me = $derived(round ? round.change.me : 'w');
  const orientation = $derived<'white' | 'black'>(me === 'w' ? 'white' : 'black');
  const san = $derived(round ? cz(round.change.san) : '');
  const total = $derived(rounds.length * 2);
  const asking = $derived(phase === 'q1' || phase === 'q2');

  function startSession() {
    clearTimeout(timer);
    rounds = pickRounds(puzzles, stats.puzzleRating, ROUNDS, Math.random);
    correct = 0;
    asked = 0;
    newBest = false;
    if (!rounds.length) {
      error = 'Nepodařilo se připravit pozice. Zkus to znovu, až budeš online.';
      return;
    }
    startRound(0);
  }

  function startRound(i: number) {
    idx = i;
    const r = rounds[i];
    fen = r.fen;
    lastMove = null;
    shapes = [];
    marked = [];
    feedback = null;
    roundOk = true;
    roundMs = 0;
    phase = 'show';
    // nejdřív chvíli ukážeme pozici, pak zahrajeme soupeřův tah
    timer = setTimeout(() => {
      const m = parseUci(r.uci);
      fen = r.change.fenAfter;
      lastMove = [m.from, m.to];
      if (r.change.check) sound.check();
      else if (r.change.san.includes('x')) sound.capture();
      else sound.move();
      phase = 'q1';
      shownAt = performance.now();
    }, 600);
  }

  /** Ťuknutí na pole: v první otázce se označují vlastní figury, ve druhé soupeřovy. */
  function tap(sq: Square) {
    if (!round || !asking) return;
    const piece = new Chess(round.change.fenAfter).get(sq);
    if (!piece || (piece.color === me) !== (phase === 'q1')) return;
    marked = marked.includes(sq) ? marked.filter((s) => s !== sq) : [...marked, sq];
  }

  function list(items: string[]): string {
    return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} a ${items[items.length - 1]}`;
  }

  function explainAttacks(r: ChangedRound, sel: string[], ok: boolean): string {
    const c = r.change;
    const before = new Chess(r.fen);
    const after = new Chess(c.fenAfter);
    const them = before.turn();
    const to = r.uci.slice(2, 4);
    const old = sel.find((s) => !c.newlyAttacked.includes(s) && before.isAttacked(s as Square, them));
    if (!c.newlyAttacked.length) {
      if (ok) return `Správně – tah ${san} nenapadá nic nového.`;
      return `Tentokrát nic nového: ${old ? `na ${old} soupeř útočil už před tahem` : `tah ${san} na žádnou tvou figuru nově nemíří`}.`;
    }
    const items = c.newlyAttacked.map((sq) => {
      // útok jinou než táhnoucí figurou = odkrytý útok, ten se přehlíží nejčastěji
      const hidden = c.attackers[sq].filter((a) => a !== to).map((a) => `${NAME[after.get(a as Square)!.type]} z ${a}`);
      return `${ACC[after.get(sq as Square)!.type]} ${sq}${hidden.length ? ` (útočí ${hidden.join(' i ')})` : ''}`;
    });
    const main = `tah ${san} nově napadá ${list(items)}`;
    if (ok) return `Přesně – ${main}.`;
    return `${main[0].toUpperCase()}${main.slice(1)}${old ? `; na ${old} soupeř útočil už před tahem` : ''}.`;
  }

  function explainGuards(r: ChangedRound, ok: boolean): string {
    const c = r.change;
    if (!c.unguarded.length) {
      return ok
        ? 'Správně – nic, na co útočíš, o krytí nepřišlo.'
        : 'Tentokrát nic: o krytí nepřišla žádná soupeřova figura, na kterou útočíš.';
    }
    const after = new Chess(c.fenAfter);
    const them = me === 'w' ? 'b' : 'w';
    const items = c.unguarded.map((sq) => {
      const left = after.attackers(sq as Square, them).length;
      return `${ACC[after.get(sq as Square)!.type]} ${sq} (${left ? `obránců zbývá ${left}` : 'teď bez obránce'})`;
    });
    const main = `tahem ${san} přestal krýt ${list(items)} – a ty tam útočíš`;
    return ok ? `Přesně – soupeř ${main}.` : `Soupeř ${main}.`;
  }

  function submit(sel: string[]) {
    if (!round || !asking) return;
    const r = round;
    const c = r.change;
    const first = phase === 'q1';
    const want = first ? c.newlyAttacked : c.unguarded;
    const ok = sel.length === want.length && sel.every((s) => want.includes(s));
    roundMs += performance.now() - shownAt;
    asked++;
    if (ok) {
      correct++;
      sound.good();
    } else {
      roundOk = false;
      sound.warn();
    }
    // žluté podbarvení = tvůj výběr, zelený kroužek = správně, červený kroužek = omyl
    marked = sel;
    const rings: Shape[] = [
      ...want.map((sq) => ({ orig: sq, brush: 'green' })),
      ...sel.filter((sq) => !want.includes(sq)).map((sq) => ({ orig: sq, brush: 'red' })),
    ];
    if (first) {
      shapes = [...c.newlyAttacked.flatMap((sq) => c.attackers[sq].map((a) => ({ orig: a, dest: sq, brush: 'red' }))), ...rings];
      feedback = { ok, text: explainAttacks(r, sel, ok) };
      phase = 'a1';
    } else {
      const after = new Chess(c.fenAfter);
      shapes = [
        ...c.unguarded.flatMap((sq) => after.attackers(sq as Square, me).map((a) => ({ orig: a, dest: sq, brush: 'blue' }))),
        ...rings,
      ];
      feedback = { ok, text: explainGuards(r, ok) };
      phase = 'a2';
      recordDrill(roundOk, roundMs);
    }
  }

  function next() {
    if (phase === 'a1') {
      marked = [];
      shapes = [];
      feedback = null;
      phase = 'q2';
      shownAt = performance.now();
    } else if (phase === 'a2') {
      if (idx + 1 < rounds.length) startRound(idx + 1);
      else finish();
    }
  }

  function finish() {
    phase = 'summary';
    bumpDay('drills');
    recordUse('zmena');
    best.sessions++;
    best.ok += correct;
    best.total += asked;
    if (correct > best.best) {
      best.best = correct;
      newBest = true;
    }
    persist(KEY, best);
  }

  onMount(async () => {
    try {
      puzzles = await loadPuzzles();
      startSession();
    } catch (e) {
      error = (e as Error).message;
    }
  });
  onDestroy(() => clearTimeout(timer));

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
  // průběh kola pro lištu dnešního plánu (kolik pozic je hotovo a kolik zbývá)
  $effect(() => {
    reportLive(phase === 'summary' ? ROUNDS : idx, phase === 'loading' ? 0 : ROUNDS, 'pozic');
  });
</script>

<a class="back" href="#/trenink">← Trénink</a>
<section class="trainer">
  <div class="board-col">
    <Board {fen} {orientation} movable="none" {lastMove} {shapes} {marked} onselect={tap} />
  </div>
  <div class="side">
    <div class="card">
      <div class="top">
        <span class="chip">Kolo {Math.min(idx + 1, rounds.length || ROUNDS)}/{rounds.length || ROUNDS}</span>
        {#if phase !== 'summary' && phase !== 'loading'}
          <span class="chip">Otázka {phase === 'q2' || phase === 'a2' ? 2 : 1}/2</span>
        {/if}
        <span class="chip">Správně {correct}/{asked}</span>
        {#if best.best}<span class="chip">Rekord {best.best}</span>{/if}
      </div>
      {#if error}
        <p class="bad-text">{error}</p>
      {:else if phase === 'loading'}
        <p>Připravuji pozice…</p>
      {:else if phase === 'summary'}
        <h2>Správně {correct} z {total} otázek</h2>
        <p>
          {correct >= total * 0.85
            ? 'Výborně – změny na šachovnici ti neunikají.'
            : correct >= total * 0.6
              ? 'Dobrá práce. Nejčastěji uniká odkrytý útok a figura, která přišla o krytí.'
              : 'Zpomal: po každém soupeřově tahu projdi, kam táhnoucí figura míří, co za sebou odkryla a co přestala krýt.'}
        </p>
        <p class="muted small">
          {newBest ? 'Nový osobní rekord! ' : ''}Nejlepší výsledek: {best.best} z {ROUNDS * 2}. Dokončené série: {best.sessions},
          celkem {best.ok} z {best.total} otázek správně.
        </p>
        <button class="primary wide" onclick={startSession}>Znovu</button>
      {:else if round}
        {#if phase === 'show'}
          <h2>Sleduj soupeřův tah…</h2>
          <p class="muted">Hraješ {me === 'w' ? 'bílými' : 'černými'}. Všimni si, co se na šachovnici změní.</p>
        {:else if phase === 'q1'}
          <h2>Soupeř zahrál {san}.</h2>
          <p>Označ všechny své figury, které jsou teď napadené a před tahem nebyly.</p>
          <div class="choices">
            <button class="primary" disabled={!marked.length} onclick={() => submit(marked)}>
              Hotovo{marked.length ? ` (${marked.length})` : ''}
            </button>
            <button onclick={() => submit([])}>Nic nového</button>
          </div>
        {:else if phase === 'q2'}
          <h2>Co soupeř tímto tahem přestal krýt?</h2>
          <p>
            Ťukni na soupeřovy figury a pěšce, které před tahem {san} kryla táhnoucí figura, teď mají obránců méně a ty na
            ně útočíš.
          </p>
          <div class="choices">
            <button class="primary" disabled={!marked.length} onclick={() => submit(marked)}>
              Hotovo{marked.length ? ` (${marked.length})` : ''}
            </button>
            <button onclick={() => submit([])}>Nic</button>
          </div>
        {:else if feedback}
          <p class={feedback.ok ? 'good-text' : 'bad-text'}><strong>{feedback.text}</strong></p>
          {#if !feedback.ok}
            <p class="muted small">Zelený kroužek = správná odpověď, žluté podbarvení = tvůj výběr, červený kroužek = omyl.</p>
          {/if}
          <button class="primary wide" onclick={next}>
            {phase === 'a2' && idx + 1 >= rounds.length ? 'Výsledek' : 'Další'}
          </button>
        {/if}
      {/if}
    </div>
    <p class="muted small">
      Pozice jsou z databáze úloh Lichess (CC0). Trénuješ reflex, který chrání před přehlédnutím: po každém soupeřově
      tahu se zeptat, co se změnilo – co nově napadá a co přestal krýt.
    </p>
  </div>
</section>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-bottom: 0.6rem;
  }
  h2 {
    margin: 0.3rem 0 0.5rem;
    font-size: var(--fs-md);
  }
  p {
    margin: 0 0 0.6rem;
  }
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .choices button,
  .wide {
    font-size: var(--fs-base);
    min-height: 48px;
    padding: 0.7rem;
  }
  .wide {
    width: 100%;
  }
</style>
