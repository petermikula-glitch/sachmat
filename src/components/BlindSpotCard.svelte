<script lang="ts">
  import { KIND_INFO, KIND_WEEK } from '../lib/coach';
  import { kindDays, weeklyBlindSpot } from '../lib/training.svelte';
  import KindIcon from './KindIcon.svelte';

  /** téma úloh, které už dnes nabízí denní plán – stejnou věc neříkáme dvakrát */
  let { skipFilter }: { skipFilter?: string } = $props();

  const spot = $derived((void kindDays, weeklyBlindSpot()));
  const w = $derived(spot ? KIND_WEEK[spot.kind] : null);
  const href = $derived(w ? (w.filter ? `#/ulohy?filtr=${w.filter}&serie=5` : KIND_INFO[spot!.kind].drill) : '#/ulohy');
</script>

{#if spot && w && !(skipFilter && w.filter === skipFilter)}
  <a class="card spot" {href}>
    <KindIcon kind={spot.kind} size={40} />
    <span class="grow">
      <strong>Tvé slepé místo tento týden</strong>
      <span>Nejčastěji ti utíkaly {w.phrase} ({spot.n}×).</span>
      <span class="muted small">{KIND_INFO[spot.kind].tip}</span>
      <span class="cta">{w.filter ? `Procvič 5 úloh: ${w.theme} →` : 'Procvič plány →'}</span>
    </span>
  </a>
{/if}

<style>
  .spot {
    display: flex;
    gap: 0.8rem;
    align-items: flex-start;
    text-decoration: none;
    color: inherit;
    border-left: 4px solid var(--warn);
  }
  .grow {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
    flex: 1;
  }
  .cta {
    color: var(--accent);
    font-weight: 650;
    margin-top: 0.15rem;
  }
</style>
