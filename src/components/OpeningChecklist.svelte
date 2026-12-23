<script lang="ts">
  // První vedená partie: tři zásady zahájení jako živý seznam, který se odškrtává podle zahraných tahů.
  import { openingChecks, DEVELOP_GOAL } from '../lib/firstGame';

  let { startFen, moves, color }: { startFen: string; moves: string[]; color: 'w' | 'b' } = $props();
  const c = $derived(openingChecks(startFen, moves, color));
</script>

<div class="card checklist" data-testid="opening-checklist" aria-live="polite">
  <strong>{c.done ? 'Zahájení máš za sebou – všechny tři zásady splněné. 👏' : 'První partie: tři zásady zahájení'}</strong>
  <ul>
    <li class:ok={c.centre}>{c.centre ? '✓' : '○'} Pěšcem do středu ({color === 'w' ? 'e4 nebo d4' : 'e5 nebo d5'})</li>
    <li class:ok={c.developed >= DEVELOP_GOAL}>
      {c.developed >= DEVELOP_GOAL ? '✓' : '○'} Vyveď jezdce a střelce ({Math.min(c.developed, DEVELOP_GOAL)} / {DEVELOP_GOAL})
    </li>
    <li class:ok={c.castled}>{c.castled ? '✓' : '○'} Udělej rošádu</li>
  </ul>
  {#if c.movedTwice && !c.done}<p class="muted small">Tip: v zahájení táhni každou figurou jen jednou – nejdřív dostaň do hry ostatní.</p>{/if}
</div>

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.2rem;
  }
  li.ok {
    color: var(--good);
  }
</style>
