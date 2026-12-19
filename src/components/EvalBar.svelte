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
  .bar {
    width: 12px;
    border-radius: 4px;
    background: #403d39;
    /* obrys: bílá část proužku jinak na světlém pozadí splývá */
    border: 1px solid #7d776d;
    overflow: hidden;
    display: flex;
    flex-direction: column-reverse;
  }
  .bar.flip {
    flex-direction: column;
  }
  .white {
    background: #f1efe9;
    height: var(--p);
    transition:
      height 0.4s ease,
      width 0.4s ease;
  }
  /* telefon na výšku: vodorovný proužek nad šachovnicí (bílý zleva, při otočení zprava),
     aby šachovnice mohla stát přesně uprostřed */
  @media (max-width: 899px) and (orientation: portrait) {
    .bar {
      width: auto;
      height: 8px;
      flex-direction: row;
    }
    .bar.flip {
      flex-direction: row-reverse;
    }
    .white {
      height: auto;
      width: var(--p);
    }
  }
</style>
