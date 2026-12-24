<script lang="ts">
  import Icon from './Icon.svelte';
  // Strážce pozornosti: zastaví hráče u (hrubé) chyby dřív, než tah platí – může ho vrátit, nebo zahrát přesto.
  // Není to okno přes šachovnici: na širokém displeji je panel ve sloupci vedle ní, na telefonu pruh u spodního
  // okraje bez ztmavení. Šachovnice tak zůstává celá vidět a po „ukaž proč“ na ní Game.svelte nakreslí šipky
  // (červeně soupeřova odpověď, zeleně lepší tah).
  import type { MoveReview } from '../lib/coach';

  let {
    review,
    step = $bindable(),
    ontakeback,
    onplay,
  }: {
    /** rozbor tahu, který Strážce zastavil */
    review: MoveReview;
    /** 0 = jen výzva podívat se znovu, 1 = i vysvětlení chyby a šipky na šachovnici */
    step: number;
    ontakeback: () => void;
    onplay: () => void;
  } = $props();

  const hasArrows = $derived(review.arrows.length > 0);

  /** panel se objeví sám od sebe – klávesnice i čtečka mají skončit na hlavní akci a panel má být vidět */
  function arrive(node: HTMLElement) {
    node.querySelector<HTMLElement>('button.primary')?.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && ontakeback()} />

<div class="guard" role="dialog" aria-modal="false" aria-labelledby="guard-title" data-testid="guard" use:arrive>
  <h2 id="guard-title"><Icon name="stop" size={18} /> Zastav se!</h2>
  <p>Tah <strong>{review.san}</strong> je {review.cls === 'blunder' ? 'hrubá chyba' : 'chyba'}.</p>
  {#if step === 0}
    <p>Podívej se na pozici očima soupeře: jaký má šach, braní nebo hrozbu?</p>
    <button class="link" onclick={() => (step = 1)}>Nevidím to – ukaž proč</button>
  {:else}
    {#each review.lines as l}<p>{l}</p>{/each}
    {#if hasArrows}
      <p class="muted small legend" data-testid="guard-legend">
        Na šachovnici: <span class="key red"></span> co teď hrozí{#if review.arrows.some((a) => a.brush === 'green')}, <span class="key green"></span> lepší tah{/if}.
      </p>
    {/if}
  {/if}
  <div class="row">
    <button class="primary" onclick={ontakeback}>Vrátit tah a přemýšlet</button>
    <button onclick={onplay}>Hrát přesto</button>
  </div>
</div>

<style>
  .guard {
    background: var(--panel);
    border: 2px solid var(--bad);
    border-radius: var(--radius);
    padding: 0.8rem 1rem;
    box-shadow: var(--shadow-sm);
  }
  .guard h2 {
    color: var(--bad);
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  .guard p {
    margin: 0.3rem 0;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-top: 0.6rem;
  }
  .key {
    display: inline-block;
    inline-size: 1.1em;
    block-size: 0.35em;
    border-radius: 2px;
    vertical-align: middle;
  }
  .key.red {
    background: #c33;
  }
  .key.green {
    background: #15781b;
  }
  /* telefon na výšku: pruh u spodního okraje nad lištou – šachovnice nahoře zůstává celá vidět a neztmaví se */
  @media (max-width: 899px) and (orientation: portrait) {
    .guard {
      position: fixed;
      inset-inline: 0.5rem;
      inset-block-end: calc(var(--nav-h) + env(safe-area-inset-bottom, 0px) + 0.5rem);
      z-index: 30;
      /* jen do místa pod šachovnicí (šachovnice je široká jako displej); na malém telefonu se obsah posouvá uvnitř */
      max-block-size: max(9rem, calc(100dvh - 100vw - 12rem));
      overflow-y: auto;
      box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
    }
  }
</style>
