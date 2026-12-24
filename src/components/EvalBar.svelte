<script lang="ts">
  import type { Score } from '../lib/engine';
  import { winPct, formatScore } from '../lib/chessutil';

  let { score, orientation = 'white' }: { score?: Score; orientation?: 'white' | 'black' } = $props();
  const white = $derived(score ? winPct(score, 'w') : 50);
</script>

<div
  class="bar"
  class:flip={orientation === 'black'}
  role="meter"
  aria-label="Hodnocení pozice"
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={Math.round(white)}
  title={score ? formatScore(score) : ''}
>
  <div class="white" style:--p="{white}%"></div>
</div>

<style>
  /* Proužek hodnocení: světlá část = bílý, tmavá = černý. Uprostřed je ryska (vyrovnaná pozice),
     na hranici obou částí zlatá linka – i malá změna je tak vidět. */
  .bar {
    position: relative;
    width: 14px;
    border-radius: 6px;
    background: var(--chart-black);
    /* obrys: bílá část proužku jinak na světlém pozadí splývá */
    border: 1px solid color-mix(in srgb, var(--muted) 55%, transparent);
    overflow: hidden;
    display: flex;
    flex-direction: column-reverse;
  }
  .bar.flip {
    flex-direction: column;
  }
  .white {
    background: var(--chart-white);
    height: var(--p);
    border-block-start: 2px solid var(--accent);
    box-sizing: border-box;
    transition:
      height 0.5s cubic-bezier(0.3, 0.9, 0.3, 1),
      width 0.5s cubic-bezier(0.3, 0.9, 0.3, 1);
  }
  .bar.flip .white {
    border-block-start: 0;
    border-block-end: 2px solid var(--accent);
  }
  /* ryska vyrovnané pozice */
  .bar::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    inset-block-start: calc(50% - 1px);
    block-size: 2px;
    background: color-mix(in srgb, #8c8272 80%, transparent);
    pointer-events: none;
  }
  /* telefon na výšku: vodorovný proužek nad šachovnicí (bílý zleva, při otočení zprava),
     aby šachovnice mohla stát přesně uprostřed */
  @media (max-width: 899px) and (orientation: portrait) {
    .bar {
      width: auto;
      height: 12px;
      flex-direction: row;
    }
    .bar.flip {
      flex-direction: row-reverse;
    }
    .white {
      height: auto;
      width: var(--p);
      border-block: 0;
      border-inline-end: 2px solid var(--accent);
    }
    .bar.flip .white {
      border-block: 0;
      border-inline-end: 0;
      border-inline-start: 2px solid var(--accent);
    }
    .bar::after {
      inset-inline: auto;
      inset-block: 0;
      inset-inline-start: calc(50% - 1px);
      inline-size: 2px;
      block-size: auto;
    }
  }
</style>
