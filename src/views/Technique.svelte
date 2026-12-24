<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onDestroy } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import { engine, type Score } from '../lib/engine';
  import { cz, parseUci, tryMove } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { keepAwake } from '../lib/device';
  import { loadPositions, pickFresh, type EvalPosition } from '../content/positions';
  import { techniqueStats, recordTechnique } from '../lib/drills.svelte';
  import { bumpDay } from '../lib/store.svelte';

  type Mode = 'win' | 'hold';
  const RULES = {
    win: { limit: 40, goal: 900, fail: 150 },
    hold: { limit: 20, ok: -200, fail: -350 },
  };

  let mode = $state<Mode | null>(null);
  let pos = $state<{ item: EvalPosition; index: number } | null>(null);
  let fens = $state<string[]>([]);
  let lastMoves = $state<([string, string] | null)[]>([]);
  let status = $state<'play' | 'thinking' | 'won' | 'lost'>('play');
  let message = $state('');
  let evalCp = $state<number | null>(null);
  let undos = $state(0);
  let loading = $state(false);
  let error = $state('');
  let recorded = false;

  const fen = $derived(fens[fens.length - 1] ?? '8/8/8/8/8/8/8/K6k w - - 0 1');
  const me = $derived<'w' | 'b'>((pos?.item.fen.split(' ')[1] as 'w' | 'b') ?? 'w');
  const orientation = $derived<'white' | 'black'>(me === 'w' ? 'white' : 'black');
  const myMoves = $derived(Math.floor(fens.length / 2));
  const lastMove = $derived(lastMoves[lastMoves.length - 1] ?? null);

  function cpFor(s: Score, color: 'w' | 'b'): number {
    const v = s.mate !== undefined ? (s.mate > 0 ? 10000 - s.mate : -10000 - s.mate) : (s.cp ?? 0);
    return color === 'w' ? v : -v;
  }

  async function start(m: Mode) {
    engine.cancelAll();
    mode = m;
    loading = true;
    error = '';
    const data = await loadPositions();
    loading = false;
    const list = data[m];
    if (!list.length) {
      error = 'Pozice se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.';
      mode = null;
      return;
    }
    pos = pickFresh(list, new Set(techniqueStats.seen[m]), 1)[0];
    restart();
  }

  function restart() {
    if (!pos) return;
    engine.cancelAll();
    fens = [pos.item.fen];
    lastMoves = [null];
    status = 'play';
    message = '';
    evalCp = pos.item.cp;
    undos = 0;
    recorded = false;
  }

  function end(won: boolean, text: string) {
    status = won ? 'won' : 'lost';
    message = text;
    won ? sound.good() : sound.warn();
    if (!recorded && pos && mode) {
      recorded = true;
      recordTechnique(mode, pos.index, won && undos === 0);
      bumpDay('drills');
      recordUse('technika');
    }
  }

  /** Vyhodnotí pozici po tahu; vrací true, když je cvičení rozhodnuté. */
  function judge(c: Chess, cp: number | null): boolean {
    if (!mode) return true;
    if (c.isCheckmate()) {
      const iWon = c.turn() !== me;
      end(iWon, iWon ? `Mat! Výhra dotažená za ${myMoves} tahů.` : 'Dostal jsi mat.');
      return true;
    }
    if (c.isDraw()) {
      const why = c.isStalemate() ? 'pat' : c.isInsufficientMaterial() ? 'nedostatek materiálu' : c.isThreefoldRepetition() ? 'opakování pozice' : 'remíza';
      if (mode === 'hold') end(true, `Remíza (${why}) – ubránil ses!`);
      else end(false, `Remíza (${why}). Výhra utekla – ${c.isStalemate() ? 'pozor na pat.' : 'zkus to znovu a plánuj dopředu.'}`);
      return true;
    }
    if (cp === null) return false;
    if (mode === 'win') {
      if (cp >= RULES.win.goal && myMoves >= 3) {
        end(true, `Výhoda je teď rozhodující (+${(Math.min(cp, 9999) / 100).toFixed(1)}). Technika zvládnutá!`);
        return true;
      }
      if (cp < RULES.win.fail) {
        end(false, 'Výhoda se rozplynula. Vrať se k pozici a hledej jednodušší cestu: vyměnit figury, aktivovat krále, tlačit volného pěšce.');
        return true;
      }
      if (myMoves >= RULES.win.limit) {
        end(false, `Za ${RULES.win.limit} tahů se výhru nepodařilo dotáhnout. Zkus být důraznější.`);
        return true;
      }
    } else {
      if (cp <= RULES.hold.fail) {
        end(false, 'Pozice se teď už nedá udržet. Zkus to znovu – hledej aktivní protihru a výměny pěšců.');
        return true;
      }
      if (myMoves >= RULES.hold.limit && cp >= RULES.hold.ok) {
        end(true, `Vydržel jsi ${RULES.hold.limit} tahů a pozice drží. Ubráněno!`);
        return true;
      }
    }
    return false;
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' || !pos) return;
    const r = tryMove(fen, from + to + (promotion ?? ''));
    if (!r) return;
    fens = [...fens, r.chess.fen()];
    lastMoves = [...lastMoves, [from, to]];
    r.move.captured ? sound.capture() : sound.move();
    if (judge(r.chess, null)) return;
    status = 'thinking';
    const base = fens.length;
    try {
      const a = await engine.analyse(r.chess.fen(), { depth: 18, movetime: 1200 });
      if (fens.length !== base) return;
      const line = a.lines[0];
      const cp = line ? cpFor(line.score, me) : null;
      evalCp = cp;
      if (judge(r.chess, cp)) return;
      if (!a.bestmove) return;
      const e = tryMove(r.chess.fen(), a.bestmove)!;
      fens = [...fens, e.chess.fen()];
      const m = parseUci(a.bestmove);
      lastMoves = [...lastMoves, [m.from, m.to]];
      e.move.captured ? sound.capture() : sound.move();
      status = 'play';
      judge(e.chess, null);
    } catch (err) {
      if ((err as Error).message !== 'zrušeno') console.error(err);
      status = 'play';
    }
  }

  function undo() {
    if (status === 'thinking' || fens.length < 3) return;
    engine.cancelAll();
    fens = fens.slice(0, -2);
    lastMoves = lastMoves.slice(0, -2);
    status = 'play';
    message = '';
    undos++;
  }

  const sanList = $derived.by(() => {
    if (!pos) return [];
    const c = new Chess(pos.item.fen);
    const out: string[] = [];
    for (let i = 1; i < fens.length; i++) {
      const next = c.moves({ verbose: true }).find((m) => {
        const t = new Chess(c.fen());
        t.move(m);
        return t.fen() === fens[i];
      });
      if (!next) break;
      out.push(cz(c.move(next).san));
    }
    return out;
  });

  const evalText = $derived(
    evalCp === null ? '–' : Math.abs(evalCp) >= 9000 ? (evalCp > 0 ? 'vynucený mat' : 'soupeř má mat') : `${evalCp > 0 ? '+' : ''}${(evalCp / 100).toFixed(1)}`,
  );

  onDestroy(() => engine.cancelAll());
  $effect(() => keepAwake());
</script>

{#if !mode || !pos}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow">
    <h1>Technika</h1>
    <p>
      Vyhraná pozice ještě není vyhraná partie. Tady dotahuješ výhodu proti Stockfishi v plné síle – nebo naopak držíš
      horší pozici. Pozice jsou koncovky ze skutečných partií s hodnocením motoru.
    </p>
    <div class="modes">
      <button class="card mode" disabled={loading} onclick={() => start('win')}>
        <strong><Icon name="crown" size={18} /> Dotáhni výhru</strong>
        <span class="muted small">Stojíš lépe o několik pěšců. Zvyš výhodu na rozhodující (+9) nebo dej mat do {RULES.win.limit} tahů.</span>
        {#if techniqueStats.win.tries}<span class="small">Úspěšně {techniqueStats.win.ok} z {techniqueStats.win.tries}</span>{/if}
      </button>
      <button class="card mode" disabled={loading} onclick={() => start('hold')}>
        <strong><Icon name="shield" size={18} /> Udrž remízu</strong>
        <span class="muted small">Stojíš o něco hůř. Vydrž {RULES.hold.limit} tahů, aniž by se pozice zhoršila pod −2.</span>
        {#if techniqueStats.hold.tries}<span class="small">Úspěšně {techniqueStats.hold.ok} z {techniqueStats.hold.tries}</span>{/if}
      </button>
    </div>
    {#if loading}<p class="muted">Načítám pozice…</p>{/if}
    {#if error}<p class="bad-text">{error}</p>{/if}
    <aside class="card tips">
      <strong>Zásady techniky</strong>
      <ul>
        <li>Když vedeš: vyměňuj figury (ne pěšce), aktivuj krále, nespěchej a nedej soupeři protihru.</li>
        <li>Když se bráníš: hledej aktivitu, vyměňuj pěšce, drž věž za volným pěšcem, znej remízové pozice.</li>
      </ul>
      <span class="muted small">Teorie: kapitola <a href="#/knizka/koncovky">Koncovky</a>. Zřetelně horší pozici (−1 až −2,5) zkus ubránit v cvičení <a href="#/trenink/obrana">Ubraň horší pozici</a>.</span>
    </aside>
  </section>
{:else}
  <a class="back" href="#/trenink/technika" onclick={() => { engine.cancelAll(); mode = null; pos = null; }}>← Technika</a>
  <section class="trainer">
    <div class="board-col">
      <Board {fen} {orientation} movable={status === 'play' ? orientation : 'none'} {lastMove} onmove={onMove} />
    </div>
    <div class="side">
      <div class="card">
        <h2>{mode === 'win' ? 'Dotáhni výhru' : 'Udrž remízu'}</h2>
        <p>
          Hraješ za {me === 'w' ? 'bílého' : 'černého'}.
          {mode === 'win' ? `Cíl: hodnocení aspoň +9 nebo mat, do ${RULES.win.limit} tahů.` : `Cíl: vydržet ${RULES.hold.limit} tahů s hodnocením lepším než −2.`}
        </p>
        <p class="muted small">Tahů: {myMoves} · hodnocení pro tebe: {evalText}{undos ? ` · vráceno ${undos}×` : ''}</p>
        {#if status === 'thinking'}<p class="muted">Soupeř přemýšlí…</p>{/if}
        {#if message}
          <p class={status === 'won' ? 'good-text' : 'bad-text'}><strong>{message}</strong></p>
          {#if status === 'won' && undos}<p class="muted small">Do statistiky se počítá jen pokus bez vracení tahů.</p>{/if}
        {/if}
        <div class="row">
          {#if status === 'won' || status === 'lost'}
            <button class="primary" onclick={() => mode && start(mode)}>Další pozice</button>
            <button onclick={restart}>Znovu stejnou</button>
          {:else}
            <button onclick={undo} disabled={status !== 'play' || fens.length < 3}>↶ Zpět</button>
            <button class="link" onclick={restart}>Začít znovu</button>
          {/if}
        </div>
      </div>
      {#if sanList.length}
        <p class="muted small">{sanList.map((s, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ${s}` : s)).join(' ')}</p>
      {/if}
    </div>
  </section>
{/if}

<style>
  .modes {
    display: grid;
    gap: 0.6rem;
  }
  @media (min-width: 640px) {
    .modes {
      grid-template-columns: 1fr 1fr;
    }
  }
  .mode {
    display: grid;
    gap: 0.3rem;
    text-align: left;
    white-space: normal;
    cursor: pointer;
    font: inherit;
    color: inherit;
  }
  .mode:hover {
    border-color: var(--accent);
  }
  .tips ul {
    padding-left: 1.2rem;
    margin: 0.4rem 0;
  }
</style>
