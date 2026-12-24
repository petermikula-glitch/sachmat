<script lang="ts">
  // „Podrobnosti“ pod závěrem karty: karta řekne jednu větu a čísla, ze kterých vychází, jsou na jedno ťuknutí.
  import type { Snippet } from 'svelte';
  let { label = 'Podrobnosti', children }: { label?: string; children: Snippet } = $props();
</script>

<details class="more">
  <summary>{label}</summary>
  <div class="muted small">{@render children()}</div>
</details>

<style>
  .more {
    margin-block-start: 0.3rem;
    font-size: var(--fs-sm);
  }
  summary {
    display: inline-block;
    cursor: pointer;
    list-style: none;
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 2px;
    /* pohodlný cíl pro prst, i když je to jen řádek textu */
    padding-block: 0.3rem;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary::after {
    content: '▾';
    display: inline-block;
    margin-inline-start: 0.3em;
  }
  .more[open] summary::after {
    content: '▴';
  }
  .more > div {
    margin-block-start: 0.2rem;
  }
</style>
