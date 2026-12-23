<script lang="ts">
  import Board from './Board.svelte';
  import { FACTORS, VERDICTS, scoreEval, verdictOf, type FactorId, type Verdict, type EvalScore } from '../lib/evaluate';
  import { parseUci } from '../lib/chessutil';
  import { sound } from '../lib/sound';

  interface Props {
    fen: string;
    /** hodnocení enginu v setinách pěšce z pohledu bílého */
    cp: number;
    best?: string;
    onresult?: (r: EvalScore & { points: number; guess: Verdict; chosen: FactorId[] }) => void;
    onnext?: () => void;
    nextLabel?: string;
  }
  let { fen, cp, best, onresult, onnext, nextLabel = 'Další pozice →' }: Props = $props();

  let guess = $state<Verdict | null>(null);
  let chosen = $state<FactorId[]>([]);
  let result = $state<EvalScore | null>(null);

  const truth = $derived(verdictOf(cp));
  const turn = $derived(fen.split(' ')[1] === 'b' ? 'černý' : 'bílý');
  const orientation = $derived<'white' | 'black'>(fen.split(' ')[1] === 'b' ? 'black' : 'white');
  const shapes = $derived.by(() => {
    if (!result || !best) return [];
    const m = parseUci(best);
    return [{ orig: m.from, dest: m.to, brush: 'green' }];
  });

  $effect(() => {
    void fen;
    guess = null;
    chosen = [];
    result = null;
  });

  function toggle(id: FactorId) {
    if (result) return;
    chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : chosen.length >= 2 ? [chosen[1], id] : [...chosen, id];
  }

  function submit() {
    if (guess === null || result) return;
    const r = scoreEval(fen, cp, guess, chosen);
    result = r;
    const points = r.verdictPoints + (r.factorHit ? 1 : 0);
    r.ok ? sound.good() : sound.warn();
    onresult?.({ ...r, points, guess, chosen });
  }
</script>

<div class="trainer">
  <div class="board-col">
    <Board {fen} {orientation} movable="none" {shapes} />
  </div>
  <div class="side">
    <div class="card">
      <h2>Kdo stojí lépe?</h2>
      <p class="muted small">Na tahu je {turn}. Nepočítej varianty – posuď pozici jako celek.</p>
      <div class="verdicts">
        {#each VERDICTS as v}
          <button
            class:sel={guess === v.v}
            class:right={result && truth === v.v}
            class:wrong={result && guess === v.v && truth !== v.v}
            disabled={!!result}
            aria-pressed={guess === v.v}
            onclick={() => (guess = v.v)}>{v.label}</button
          >
        {/each}
      </div>
      <h3>Proč? <span class="muted small">(vyber 1–2 hlavní důvody)</span></h3>
      <div class="factors">
        {#each FACTORS as f}
          <button
            class="chip-btn"
            class:sel={chosen.includes(f.id)}
            class:right={result && result.key.some((k) => k.id === f.id)}
            disabled={!!result}
            aria-pressed={chosen.includes(f.id)}
            onclick={() => toggle(f.id)}>{f.label}</button
          >
        {/each}
      </div>
      {#if !result}
        <div class="row">
          <button class="primary" disabled={guess === null} onclick={submit}>Vyhodnotit</button>
        </div>
      {:else}
        <p class={result.ok ? 'good-text' : 'bad-text'}>
          <strong>{result.ok ? '✓ Dobrý odhad.' : result.verdictPoints > 0 ? '½ Verdikt sedí, ale hlavní důvod ne.' : '✗ Tady se odhad rozešel s motorem.'}</strong>
        </p>
        <p>{result.text}</p>
        {#if best}<p class="muted small">Zelená šipka ukazuje nejlepší tah motoru.</p>{/if}
        {#if onnext}
          <div class="row"><button class="primary" onclick={onnext}>{nextLabel}</button></div>
        {/if}
      {/if}
    </div>
  </div>
</div>


<style>
  h3 {
    margin: 0.8rem 0 0.4rem;
    font-size: var(--fs-base);
  }
  .verdicts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
    gap: 0.4rem;
    margin-top: 0.5rem;
  }
  .verdicts button {
    white-space: normal;
    font-size: var(--fs-sm);
  }
  .factors {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .sel {
    outline: 2px solid var(--accent);
    background: var(--panel-2);
  }
  .right {
    outline: 2px solid var(--good);
  }
  .wrong {
    outline: 2px solid var(--bad);
  }
  button:disabled {
    opacity: 1;
  }
</style>
