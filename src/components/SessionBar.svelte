<script lang="ts">
  // Lišta řízeného tréninku: vede hráče kroky dnešního plánu jeden po druhém.
  import { route } from '../lib/store.svelte';
  import { todaySteps, session, gotoStep, endSession } from '../lib/todayPlan.svelte';

  const steps = $derived(session.on ? todaySteps() : []);
  const idx = $derived(Math.max(0, steps.findIndex((s) => s.id === session.step)));
  const cur = $derived(steps[idx]);
  const curDone = $derived(!!cur && cur.done >= cur.goal);
  const next = $derived(steps.find((s, i) => i !== idx && s.done < s.goal && i > idx) ?? steps.find((s, i) => i !== idx && s.done < s.goal));
  const allDone = $derived(steps.length > 0 && steps.every((s) => s.done >= s.goal));
  const here = $derived(!!cur && ('#' + route.path).split('?')[0] === cur.href.split('?')[0]);
  const home = $derived(route.path.split('?')[0].replace(/\/$/, '') === '');

  function goNext() {
    // cíl si zapamatujeme předem: po změně kroku se `next` přepočítá a ukazoval by až o krok dál
    const target = next;
    if (!target) return endSession();
    gotoStep(target.id);
    location.hash = target.href.slice(1);
  }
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
    padding: 0.3rem 0.3rem 0.3rem 0.75rem;
    border-radius: 12px;
    background: var(--panel);
    border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    box-shadow: var(--shadow-sm);
    font-size: 0.9rem;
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
  button,
  .button {
    flex: none;
    padding: 0.3rem 0.7rem;
    min-block-size: 36px;
    font-size: 0.9rem;
  }
  .x {
    background: none;
    border: 0;
    color: var(--muted);
    min-inline-size: 36px;
    padding: 0;
  }
</style>
