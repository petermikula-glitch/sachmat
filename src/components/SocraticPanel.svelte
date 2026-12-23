<script lang="ts">
  // Navádění otázkami: hráč odpovídá ťuknutím na pole šachovnice.
  // Rodič předává ťuknutá pole (picked) a zobrazuje `shapes` na šachovnici.
  import { socraticSteps, checkAnswer, type SocraticResult } from '../lib/socratic';
  import { parseUci } from '../lib/chessutil';
  import { recordThinking } from '../lib/memory.svelte';

  interface Props {
    fen: string;
    best: string;
    /** pole, na která hráč ťukl (rodič je plní z onselect) */
    picked: string[];
    /** značky na šachovnici (výsledek kontroly) */
    shapes: { orig: string; dest?: string; brush: string }[];
    /** zavřít navádění (hráč chce táhnout sám) */
    onclose: () => void;
    /** poslední krok: ukázat celý tah */
    onreveal?: (uci: string) => void;
    /** bez rámečku (uvnitř panelu trenéra) */
    plain?: boolean;
  }
  let { fen, best, picked = $bindable(), shapes = $bindable(), onclose, onreveal, plain = false }: Props = $props();

  const steps = $derived(socraticSteps(fen, best));
  let i = $state(0);
  let result = $state<SocraticResult | null>(null);
  const step = $derived(steps[i]);
  const last = $derived(i >= steps.length - 1);

  // u otázky s jedním polem nechá rodič vždy jen poslední ťuknutí
  $effect(() => {
    if (step && !step.multi && picked.length > 1) picked = [picked[picked.length - 1]];
  });

  function check() {
    if (!step) return;
    result = checkAnswer(fen, step, picked);
    recordThinking('socratic', result.ok);
    shapes = [
      ...step.answer.map((s) => ({ orig: s, brush: 'green' })),
      ...result.wrong.map((s) => ({ orig: s, brush: 'red' })),
    ];
  }

  function giveUp() {
    if (!step) return;
    result = checkAnswer(fen, step, []);
    result = { ...result, text: step.why };
    shapes = step.answer.map((s) => ({ orig: s, brush: 'green' }));
  }

  function next() {
    picked = [];
    result = null;
    if (last) {
      const m = parseUci(best);
      shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
      onreveal?.(best);
      onclose();
      return;
    }
    shapes = [];
    i++;
  }

  function close() {
    picked = [];
    shapes = [];
    onclose();
  }
</script>

{#if step}
  <div class="socratic" class:plain aria-live="polite">
    <p class="q"><span class="badge">{i + 1}/{steps.length}</span> {step.question}</p>
    {#if result}
      <p class:good={result.ok} class:bad={!result.ok}>{result.text}</p>
      <div class="row">
        <button class="primary" onclick={next}>{last ? 'Ukaž tah' : 'Další otázka'}</button>
        <button class="link" onclick={close}>Zahraju sám</button>
      </div>
    {:else}
      <p class="muted small">
        {#if picked.length}Vybráno: {picked.join(', ')}{:else}Ťukni na šachovnici{step.multi ? ' (i víc polí)' : ''}.{/if}
      </p>
      <div class="row">
        <button class="primary" onclick={check} disabled={!picked.length}>Zkontrolovat</button>
        <button onclick={giveUp}>Nevím</button>
        <button class="link" onclick={close}>Zavřít</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .socratic {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
    padding: 0.7rem 0.8rem;
    border: 1px solid var(--accent-2);
    border-radius: var(--radius, 12px);
    background: color-mix(in srgb, var(--accent) 8%, var(--panel));
  }
  .socratic.plain {
    padding: 0;
    border: 0;
    background: none;
  }
  .q {
    margin: 0;
    font-weight: 600;
  }
  .badge {
    display: inline-block;
    min-width: 2.2em;
    padding: 0 0.35em;
    border-radius: 999px;
    background: var(--accent-2);
    color: var(--bg);
    font-size: 0.8em;
    text-align: center;
    margin-right: 0.2rem;
  }
  p {
    margin: 0;
  }
  .good {
    color: var(--good, #2f9e44);
  }
  .bad {
    color: var(--bad, #e03131);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
