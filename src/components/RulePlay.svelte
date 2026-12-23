<script lang="ts">
  // První kroky – úloha na pravidla: poznat šach, dostat krále ze šachu, mat nebo pat, mat jedním tahem.
  import Board from './Board.svelte';
  import type { Square } from 'chess.js';
  import { Chess } from 'chess.js';
  import { untrack } from 'svelte';
  import { sound } from '../lib/sound';
  import { escapeWay, isMatingMove, WAY_TEXT, type RuleTask } from '../lib/firstRules';

  let { task, ondone }: { task: RuleTask; ondone: (firstTry: boolean) => void } = $props();

  // komponenta se pro každou úlohu vytváří znovu (klíč podle id), výchozí pozice se proto čte jen jednou
  let fen = $state(untrack(() => task.fen ?? ''));
  /** hráč už odpověděl špatně (úloha se dá dořešit, ale ne napoprvé) */
  let missed = $state(false);
  let solved = $state(false);
  let hint = $state('');
  const turn = $derived((task.fen ?? '').split(' ')[1] === 'b' ? 'black' : 'white');
  const moves = $derived(task.kind === 'escape' || task.kind === 'mate1' || task.kind === 'move');

  /** šipka tahu, na jehož zápis se úloha ptá */
  const shapes = $derived(task.kind === 'choice' && task.arrow ? [{ orig: task.arrow[0], dest: task.arrow[1], brush: 'green' }] : []);

  function tapSquare(sq: Square) {
    if (solved || task.kind !== 'square') return;
    if (sq === task.target) finish();
    else wrong(`To je pole ${sq}. Nejdřív najdi sloupec ${task.target[0]} (písmena jdou zleva a, b, c…), potom řadu ${task.target[1]} (čísla zdola).`);
  }

  function finish() {
    solved = true;
    sound.good();
    ondone(!missed);
  }
  function wrong(msg: string) {
    missed = true;
    hint = msg;
    sound.warn();
  }

  function answer(v: boolean | number | 'mat' | 'pat' | 'sach') {
    if (solved || (task.kind !== 'check' && task.kind !== 'verdict' && task.kind !== 'castle' && task.kind !== 'choice')) return;
    if (v === task.answer) finish();
    else
      wrong(
        task.kind === 'check'
          ? 'Podívej se, kam figura míří – a jestli jí něco nestojí v cestě.'
          : task.kind === 'verdict'
            ? 'Je král v šachu? A má nějaký povolený tah?'
            : task.kind === 'castle'
              ? 'Je král v šachu? A přes která pole by při rošádě šel?'
              : (task.id.startsWith('h') ? 'Spočítej to na pěšce: pěšec 1, jezdec 3, střelec 3, věž 5, dáma 9.' : 'Zkus to ještě jednou – pravidlo je napsané nahoře.'),
      );
  }

  function onmove(from: Square, to: Square, promotion?: string) {
    if (solved) return;
    const uci = from + to + (promotion ?? '');
    if (task.kind === 'escape') {
      const way = escapeWay(task.fen, uci);
      if (way === task.way) {
        fen = after(uci);
        finish();
      } else {
        // povolený tah, ale jiným způsobem – vrátíme pozici a řekneme, co se chtělo
        fen = task.fen;
        wrong(way ? `To je taky cesta ze šachu (${WAY_TEXT[way]}). Teď ale: ${WAY_TEXT[task.way]}.` : 'Tenhle tah šach neruší.');
      }
    } else if (task.kind === 'mate1') {
      if (isMatingMove(task.fen, uci)) {
        fen = after(uci);
        finish();
      } else {
        fen = task.fen;
        wrong('Tohle mat není – král ještě má cestu. Zkus to znovu.');
      }
    } else if (task.kind === 'move') {
      if (task.accept.includes(uci)) {
        fen = after(uci);
        finish();
      } else {
        fen = task.fen;
        wrong(task.miss);
      }
    }
  }
  function after(uci: string): string {
    const c = new Chess(task.fen!);
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
    return c.fen();
  }
</script>

<section class="rule-play" data-task={task.id}>
  <div class="board-col">
    {#if fen}
      {#key fen + String(missed) + hint}
        <Board
          {fen}
          movable={moves && !solved ? turn : 'none'}
          {onmove}
          {shapes}
          marked={solved && task.kind === 'square' ? [task.target] : []}
          coordinates={task.kind === 'square' ? task.coords || solved : true}
          onselect={task.kind === 'square' ? tapSquare : undefined}
        />
      {/key}
    {/if}
  </div>
  <div class="side card">
    {#if !solved}
      <h1>{task.text}</h1>
      {#if task.kind === 'check'}
        <div class="row">
          <button class="primary" onclick={() => answer(true)}>Ano, je v šachu</button>
          <button onclick={() => answer(false)}>Ne, není</button>
        </div>
      {:else if task.kind === 'castle'}
        <div class="row">
          <button onclick={() => answer(true)}>Ano, smí</button>
          <button onclick={() => answer(false)}>Ne, nesmí</button>
        </div>
      {:else if task.kind === 'choice'}
        <div class="row">
          {#each task.options as o, i}<button onclick={() => answer(i)}>{o}</button>{/each}
        </div>
      {:else if task.kind === 'verdict'}
        <div class="row">
          <button onclick={() => answer('mat')}>Mat</button>
          <button onclick={() => answer('pat')}>Pat</button>
          <button onclick={() => answer('sach')}>Jen šach</button>
        </div>
      {:else if task.kind === 'square'}
        <p class="muted small">Ťukni na pole na šachovnici.</p>
      {:else}
        <p class="muted small">Zahraj tah na šachovnici.</p>
      {/if}
      {#if hint}<p class="hint" aria-live="polite" data-testid="rule-hint">{hint}</p>{/if}
    {:else}
      <h1 data-testid="rule-done">{missed ? 'Správně.' : 'Správně napoprvé! ★★★'}</h1>
      <p>{task.why}</p>
    {/if}
  </div>
</section>

<style>
  .rule-play {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .rule-play {
      grid-template-columns: minmax(0, min(75vh, 58%)) minmax(300px, 1fr);
      align-items: start;
    }
  }
  h1 {
    margin: 0 0 0.5rem;
    font-size: var(--fs-lg);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .hint {
    margin-top: 0.6rem;
    color: var(--bad);
  }
</style>
