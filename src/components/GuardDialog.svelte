<script lang="ts">
  // Strážce pozornosti: zastaví hráče u (hrubé) chyby dřív, než tah platí – může ho vrátit, nebo zahrát přesto.
  // Na telefonu je okno dole, aby šachovnice zůstala vidět.
  import type { MoveReview } from '../lib/coach';
  import { modal } from '../lib/modal';

  let {
    review,
    step = $bindable(),
    ontakeback,
    onplay,
  }: {
    /** rozbor tahu, který Strážce zastavil */
    review: MoveReview;
    /** 0 = jen výzva podívat se znovu, 1 = i vysvětlení chyby */
    step: number;
    ontakeback: () => void;
    onplay: () => void;
  } = $props();
</script>

<div class="overlay sheet" role="dialog" aria-modal="true" aria-labelledby="guard-title" use:modal>
  <div class="dialog guard">
    <h2 id="guard-title">✋ Zastav se!</h2>
    <p>Tah <strong>{review.san}</strong> je {review.cls === 'blunder' ? 'hrubá chyba' : 'chyba'}.</p>
    {#if step === 0}
      <p>Podívej se na pozici očima soupeře: jaký má šach, braní nebo hrozbu?</p>
      <button class="link" onclick={() => (step = 1)}>Nevidím to – ukaž proč</button>
    {:else}
      {#each review.lines as l}<p>{l}</p>{/each}
    {/if}
    <div class="row">
      <button class="primary" onclick={ontakeback}>Vrátit tah a přemýšlet</button>
      <button onclick={onplay}>Hrát přesto</button>
    </div>
  </div>
</div>

<style>
  .guard h2 {
    color: var(--bad);
  }
  /* Strážce na telefonu: okno dole, šachovnice zůstane vidět */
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
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
</style>
