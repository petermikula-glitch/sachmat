<script lang="ts">
  // Lišta řízeného tréninku: vede hráče kroky dnešního plánu jeden po druhém.
  import { route } from '../lib/store.svelte';
  import { todaySteps, session, endSession, sessionView, goNextStep } from '../lib/todayPlan.svelte';

  const view = $derived(sessionView(session.on ? todaySteps() : [], session.step, route.path));
  const { steps, idx, cur, curDone, next, allDone, here } = $derived(view);
  const home = $derived(route.path.split('?')[0].replace(/\/$/, '') === '');
  const goNext = () => goNextStep(view);
</script>

{#if session.on && cur && !home}
  <div class="sbar" role="status">
    {#if allDone}
      <span class="t"><strong>Dnešní plán splněn 🎉</strong></span>
      <a class="button primary" href="#/" onclick={endSession}>Hotovo</a>
    {:else}
      <span class="t">
        <span class="muted">{idx + 1}/{steps.length}</span>
        <strong>{cur.label}</strong>
        {#if cur.goal > 1 && !curDone}<span class="muted">{Math.min(cur.done, cur.goal)}/{cur.goal}</span>{/if}
        {#if curDone}<span class="ok">✓</span>{/if}
      </span>
      <!-- vždy jen jedna hlavní akce, ať se na telefon vejde název kroku -->
      {#if curDone && next}
        <button class="primary" onclick={goNext}>Další krok →</button>
      {:else if curDone}
        <a class="button primary" href="#/" onclick={endSession}>Hotovo</a>
      {:else if !here}
        <a class="button" href={cur.href}>Zpět ke kroku</a>
      {:else if next}
        <button onclick={goNext}>Přeskočit</button>
      {/if}
    {/if}
    <button class="x" onclick={endSession} aria-label="Ukončit trénink">✕</button>
  </div>
{/if}

<style>
  .sbar {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0 0 0.5rem;
    padding: 0.2rem 0.2rem 0.2rem 0.75rem;
    border-radius: 12px;
    background: var(--panel);
    border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    box-shadow: var(--shadow-sm);
    font-size: var(--fs-sm);
  }
  .t {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 0.4rem;
    align-items: baseline;
    white-space: nowrap;
    overflow: hidden;
  }
  .t strong {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ok {
    color: var(--good);
    font-weight: 700;
  }
  /* tlačítka lišty jsou plnohodnotný cíl pro prst (44 px), i když je lišta nízká */
  button,
  .button {
    flex: none;
    padding: 0.3rem 0.8rem;
    min-block-size: 44px;
    font-size: var(--fs-sm);
  }
  .x {
    background: none;
    border: 0;
    color: var(--muted);
    min-inline-size: 44px;
    padding: 0;
  }
</style>
