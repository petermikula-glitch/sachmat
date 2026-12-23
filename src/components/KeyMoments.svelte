<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Square } from 'chess.js';
  import Board from './Board.svelte';
  import { engine } from '../lib/engine';
  import { CLASS_LABEL, type MoveReview } from '../lib/coach';
  import { cz, parseUci, tryMove, winPct } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { modal } from '../lib/modal';

  let {
    moments,
    onclose,
  }: {
    /** vybrané klíčové momenty (pozice před mou slabou volbou) */
    moments: MoveReview[];
    onclose: () => void;
  } = $props();

  let i = $state(0);
  let fen = $state('');
  let lastMove = $state<[string, string] | null>(null);
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let status = $state<'play' | 'checking' | 'ok' | 'fail'>('play');
  let verdict = $state('');
  let solved = $state(0);
  let tries = 0;

  const m = $derived(moments[i]);
  const color = $derived((m?.fenBefore.split(' ')[1] ?? 'w') as 'w' | 'b');
  const orientation = $derived<'white' | 'black'>(color === 'w' ? 'white' : 'black');
  const finished = $derived(i >= moments.length);

  function start(k: number) {
    i = k;
    const mm = moments[k];
    if (!mm) return;
    fen = mm.fenBefore;
    lastMove = null;
    shapes = [];
    verdict = '';
    status = 'play';
    tries = 0;
  }
  start(0);

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' || !m) return;
    const mm = m;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(mm.fenBefore, uci);
    if (!r) return;
    fen = r.chess.fen();
    lastMove = [from, to];
    r.move.captured ? sound.capture() : sound.move();
    let ok = false;
    if (uci === mm.bestUci || r.chess.isCheckmate()) {
      ok = true;
      verdict = `Přesně! ${cz(r.move.san)} je nejlepší tah.`;
    } else if (uci === mm.uci) {
      verdict = `To je tah z partie (${cz(mm.san)}). Zkus najít lepší.`;
    } else {
      status = 'checking';
      try {
        const [a, b] = await Promise.all([
          engine.analyse(mm.fenBefore, { depth: 12, movetime: 800 }),
          engine.analyse(r.chess.fen(), { depth: 12, movetime: 800 }),
        ]);
        const drop = (a.lines[0] ? winPct(a.lines[0].score, color) : 50) - (b.lines[0] ? winPct(b.lines[0].score, color) : 50);
        if (drop < 5) {
          ok = true;
          verdict = `Dobře! ${cz(r.move.san)} je také v pořádku${mm.bestSan ? ` (nejlepší byl ${mm.bestSan})` : ''}.`;
        } else verdict = `${cz(r.move.san)} pořád není ono – šance klesla o ${Math.round(drop)} %. Zkus to znovu.`;
      } catch {
        verdict = 'Tohle není ono. Zkus to znovu.';
      }
    }
    if (mm !== m) return;
    if (ok) {
      status = 'ok';
      sound.good();
      if (tries === 0) solved++;
      return;
    }
    sound.warn();
    tries++;
    // vrátíme pozici a necháme hráče zkusit znovu
    setTimeout(() => {
      if (mm !== m) return;
      fen = mm.fenBefore;
      lastMove = null;
      status = 'play';
    }, 700);
  }

  function hint() {
    if (!m?.bestUci) return;
    tries++;
    const b = parseUci(m.bestUci);
    shapes = [{ orig: b.from, dest: b.from, brush: 'green' }];
    verdict = 'Nápověda: táhni figurou na zvýrazněném poli.';
  }

  function reveal() {
    if (!m?.bestUci) return;
    tries++;
    const b = parseUci(m.bestUci);
    const p = parseUci(m.uci);
    fen = m.fenBefore;
    lastMove = null;
    shapes = [
      { orig: b.from, dest: b.to, brush: 'green' },
      { orig: p.from, dest: p.to, brush: 'red' },
    ];
    verdict = `Správně bylo ${m.bestSan}${m.bestLine.length > 1 ? ` (${m.bestLine.slice(0, 4).join(' ')})` : ''}.`;
    status = 'fail';
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
  }

  onDestroy(() => engine.cancelAll());
</script>

<svelte:window onkeydown={onKey} />

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="km-title" use:modal>
  <div class="dialog km">
    <div class="head">
      <h2 id="km-title">Klíčové momenty</h2>
      <button class="link" onclick={onclose} aria-label="Zavřít">✕</button>
    </div>
    {#if finished}
      <p>
        <strong>Hotovo!</strong> Napoprvé jsi našel lepší tah v {solved} z {moments.length}
        {moments.length === 1 ? 'pozice' : 'pozic'}.
      </p>
      <p class="muted">
        {solved === moments.length
          ? 'Výborně – v klidu tyhle tahy vidíš. V partii si dej před každým tahem chvilku na kontrolu.'
          : 'Tyhle pozice se ti vrátí v Mých chybách, dokud je nebudeš hrát jistě.'}
      </p>
      <button class="primary" onclick={onclose}>Zpět k partii</button>
    {:else if m}
      <p class="muted small">
        Pozice {i + 1} z {moments.length} · táhne {color === 'w' ? 'bílý' : 'černý'} · v partii jsi zahrál
        <strong>{cz(m.san)}</strong> ({CLASS_LABEL[m.cls].toLowerCase()})
      </p>
      <p class="task">Najdi lepší tah.</p>
      <div class="board">
        <Board {fen} {orientation} movable={status === 'play' ? orientation : 'none'} {lastMove} {shapes} onmove={onMove} />
      </div>
      <p class="verdict" class:ok={status === 'ok'} aria-live="polite">
        {status === 'checking' ? 'Trenér tah ověřuje…' : verdict}
      </p>
      {#if status === 'ok' || status === 'fail'}
        {#if m.lines.length}<p class="small muted"><strong>Proč ne {cz(m.san)}:</strong> {m.lines[0]}</p>{/if}
        <button class="primary" onclick={() => start(i + 1)}>
          {i + 1 < moments.length ? 'Další moment ▶' : 'Dokončit'}
        </button>
      {:else}
        <div class="row">
          <button onclick={hint} disabled={status !== 'play'}>Nápověda</button>
          <button onclick={reveal} disabled={status !== 'play'}>Ukaž řešení</button>
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .km {
    width: min(28rem, 100%);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .head h2 {
    margin: 0;
    font-size: var(--fs-md);
  }
  .link {
    background: none;
    border: none;
    font-size: var(--fs-md);
    padding: 0.3rem 0.5rem;
    color: var(--muted);
  }
  p {
    margin: 0;
  }
  .task {
    font-weight: 650;
  }
  .board {
    width: min(100%, 60dvh);
    justify-self: center;
  }
  .verdict {
    min-height: 1.4em;
  }
  .verdict.ok {
    color: #2f9e44;
    font-weight: 650;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
</style>
