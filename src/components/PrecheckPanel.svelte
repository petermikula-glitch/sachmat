<script lang="ts">
  import Icon from './Icon.svelte';
  // „Kontrola před tahem“: panel pod šachovnicí (šachovnici nezakrývá). Hráč nejdřív za soupeře zahraje jeho
  // nejlepší odpověď na zvažovaný tah (nebo řekne „Nic nebezpečného“), trenér to posoudí a hráč pak tah
  // zahraje, nebo vybere jiný. Stav i logiku drží obrazovka partie (lib/precheck.ts).
  import CoachText from './CoachText.svelte';

  let {
    step,
    san,
    guessSan,
    title = '',
    tone = 'info',
    lines = [],
    advice = '',
    failed = false,
    onnone,
    oncommit,
    onchange,
  }: {
    step: 'guess' | 'eval' | 'result';
    /** zvažovaný tah (zápis) */
    san: string;
    /** odpověď, kterou hráč zahrál za soupeře */
    guessSan?: string;
    title?: string;
    tone?: 'good' | 'warn' | 'info';
    /** vysvětlení hrozby (bez prozrazení lepšího tahu) */
    lines?: string[];
    advice?: string;
    /** trenér pozici neposoudil (engine) */
    failed?: boolean;
    onnone: () => void;
    oncommit: () => void;
    onchange: () => void;
  } = $props();
</script>

<section class="precheck {step === 'result' && !failed ? tone : ''}" aria-labelledby="precheck-title" aria-live="polite">
  <h2 id="precheck-title"><Icon name="search" size={18} /> Kontrola před tahem: <span class="san">{san}</span></h2>
  {#if step === 'guess'}
    <p><strong>Co tvůj tah dovolí soupeři? Ukaž jeho nejlepší odpověď.</strong></p>
    <p class="muted small">Táhni za soupeře na šachovnici.</p>
    <div class="row">
      <button class="primary" onclick={onnone}>Nic nebezpečného</button>
      <button class="link" onclick={onchange}>Vybrat jiný tah</button>
    </div>
  {:else if step === 'eval'}
    <p>{guessSan ? `Tvůj odhad: ${guessSan}. ` : ''}Trenér to posuzuje…</p>
  {:else if failed}
    <p>Trenér teď pozici posoudit nestihl. Chceš tah {san} zahrát?</p>
    <div class="row">
      <button class="primary" onclick={oncommit}>Zahrát tah</button>
      <button onclick={onchange}>Vybrat jiný tah</button>
    </div>
  {:else}
    <p class="verdict"><strong>{title}</strong></p>
    {#each lines as l}<CoachText text={l} />{/each}
    {#if advice}<p>{advice}</p>{/if}
    <div class="row">
      {#if tone === 'warn'}
        <button class="primary" onclick={onchange}>Vybrat jiný tah</button>
        <button onclick={oncommit}>Zahrát tah</button>
      {:else}
        <button class="primary" onclick={oncommit}>Zahrát tah</button>
        <button onclick={onchange}>Vybrat jiný tah</button>
      {/if}
    </div>
  {/if}
</section>

<style>
  .precheck {
    margin-top: 0.4rem;
    padding: 0.6rem 0.8rem;
    border-radius: 12px;
    border: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
    background: color-mix(in srgb, var(--accent) 8%, var(--panel));
  }
  .precheck.good {
    border-color: color-mix(in srgb, var(--good) 60%, transparent);
    background: color-mix(in srgb, var(--good) 8%, var(--panel));
  }
  .precheck.warn {
    border-color: color-mix(in srgb, var(--bad) 60%, transparent);
    background: color-mix(in srgb, var(--bad) 8%, var(--panel));
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-base);
  }
  .san {
    white-space: nowrap;
  }
  p,
  .precheck :global(.coach-text) {
    margin: 0.25rem 0;
    line-height: 1.4;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.4rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
