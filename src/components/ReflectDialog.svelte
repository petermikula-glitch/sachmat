<script lang="ts" module>
  import type { Surprise, ReflectionResult } from '../lib/why';

  /** Rozpracovaná sebereflexe: odhad zlomu (index půltahu, null = žádný zlom, undefined = ještě nevybráno), překvapení, poznámka a výsledek porovnání. */
  export interface Reflection {
    guess: number | null | undefined;
    surprise: Surprise | null;
    note: string;
    result: ReflectionResult | null;
  }
</script>

<script lang="ts">
  // Sebereflexe po partii („Nejdřív ty, pak engine“): hráč odhadne zlom partie, co ho překvapilo, a zapíše si poučení;
  // potom uvidí porovnání s rozborem. Rozpracované odpovědi drží obrazovka partie (přežijí skrytí okna).
  import CoachText from './CoachText.svelte';
  import { SURPRISES, turningPoint } from '../lib/why';
  import type { MoveReview } from '../lib/coach';
  import { modal } from '../lib/modal';

  let {
    form = $bindable(),
    moves,
    label,
    reviews,
    onsubmit,
    onclose,
    onshow,
  }: {
    form: Reflection;
    /** indexy vlastních (ohodnocených) půltahů */
    moves: number[];
    /** popisek tahu: „3. Sc4“ */
    label: (i: number) => string;
    reviews: (MoveReview | null)[];
    /** porovnat s rozborem (výsledek zapíše volající do `form.result`) */
    onsubmit: () => void;
    onclose: () => void;
    /** ukázat na šachovnici pozici po daném půltahu */
    onshow: (ply: number) => void;
  } = $props();

  /** od kolika vlastních tahů se nabídka dělí na části partie */
  const PHASE_FROM = 13;
  const PHASES = [
    { id: 'z', label: 'Zahájení' },
    { id: 's', label: 'Střední hra' },
    { id: 'k', label: 'Koncovka' },
  ] as const;
  type Phase = (typeof PHASES)[number]['id'];
  /** část partie podle pořadí půltahu: do 10. tahu zahájení, do 30. střední hra, pak koncovka */
  const phaseOf = (i: number): Phase => (i < 20 ? 'z' : i < 60 ? 's' : 'k');
  const phased = $derived(moves.length >= PHASE_FROM);
  // svelte-ignore state_referenced_locally
  let phase = $state<Phase | null>(typeof form.guess === 'number' ? phaseOf(form.guess) : null);
  const shown = $derived(!phased ? moves : phase ? moves.filter((i) => phaseOf(i) === phase) : []);
</script>

<div class="overlay sheet" role="dialog" aria-modal="true" aria-labelledby="refl-h" use:modal>
  <div class="dialog reflect">
    <h2 id="refl-h">Nejdřív ty, pak motor</h2>
    {#if !form.result}
      <p class="muted">Než se podíváš na rozbor: jak jsi partii viděl ty? Tak pracují silní hráči – nejdřív vlastní rozbor.</p>
      <h3>1. Kde byl podle tebe zlom partie?</h3>
      {#if phased}
        <!-- dlouhá partie: nejdřív část partie, pak jen její tahy (dřív 50 a víc tlačítek v malém okně) -->
        <div class="pick" role="group" aria-label="Část partie" data-testid="reflect-phases">
          {#each PHASES as ph}
            {#if moves.some((i) => phaseOf(i) === ph.id)}
              <button class:sel={phase === ph.id} aria-pressed={phase === ph.id} onclick={() => (phase = ph.id)}>{ph.label}</button>
            {/if}
          {/each}
        </div>
      {/if}
      <div class="pick moves-pick">
        {#each shown as i}
          <button class:sel={form.guess === i} aria-pressed={form.guess === i} onclick={() => (form.guess = i)}>{label(i)}</button>
        {/each}
        <button class:sel={form.guess === null} aria-pressed={form.guess === null} onclick={() => (form.guess = null)}>Žádný zlom</button>
      </div>
      <h3>2. Co tě u soupeře nejvíc překvapilo?</h3>
      <div class="pick">
        {#each SURPRISES as o}
          <button class:sel={form.surprise === o.id} aria-pressed={form.surprise === o.id} onclick={() => (form.surprise = o.id)}>{o.label}</button>
        {/each}
      </div>
      <label class="field">
        <span>3. Co si z partie odnáším <span class="muted">(nepovinné, uloží se do deníku)</span></span>
        <textarea bind:value={form.note} rows="2" maxlength="280" placeholder="např. Před výměnou dám se podívám na šachy soupeře."></textarea>
      </label>
      <div class="row">
        <button class="primary" disabled={form.guess === undefined} onclick={onsubmit}>Porovnat s rozborem</button>
        <button class="link" onclick={onclose}>Přeskočit</button>
      </div>
    {:else}
      {#each form.result.lines as l}<CoachText text={l} />{/each}
      <div class="row">
        {#if turningPoint(reviews)}
          <button
            class="primary"
            onclick={() => {
              const tp = turningPoint(reviews);
              onclose();
              if (tp) onshow(tp.index + 1);
            }}>Ukázat zlom</button
          >
        {/if}
        <button onclick={onclose}>Zavřít</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .field {
    display: grid;
    gap: 0.35rem;
    margin-bottom: 0.9rem;
  }
  /* na telefonu je okno dole, šachovnice zůstane vidět */
  @media (max-width: 899px) and (orientation: portrait) {
    .overlay.sheet {
      place-items: end center;
      background: rgba(0, 0, 0, 0.3);
      padding-bottom: calc(var(--nav-h) + env(safe-area-inset-bottom, 0px) + 0.5rem);
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .overlay.sheet {
      place-items: end end;
      background: rgba(0, 0, 0, 0.3);
    }
    .overlay.sheet .dialog {
      width: min(26rem, 44vw);
    }
  }
  .reflect {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .reflect h3 {
    margin: 0.3rem 0 0;
    font-size: var(--fs-base);
  }
  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .moves-pick {
    max-height: 9.5rem;
    overflow-y: auto;
  }
  .pick button {
    min-block-size: 2.2rem;
    padding: 0.25rem 0.6rem;
    font-size: var(--fs-sm);
  }
  .pick button.sel {
    background: var(--accent-2);
    color: var(--bg);
    border-color: var(--accent-2);
  }
  .reflect textarea {
    width: 100%;
    font: inherit;
    padding: 0.45rem 0.6rem;
    border-radius: 10px;
    border: 1px solid var(--panel-2);
    background: var(--bg);
    color: var(--text);
  }
  .reflect .field {
    display: grid;
    gap: 0.3rem;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
</style>
