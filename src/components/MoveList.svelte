<script lang="ts">
  // Zápis partie: tahy po dvojicích se značkou hodnocení; ťuknutí na tah ho ukáže na šachovnici.
  // Na úzkém displeji (kontejner „game“) je zápis jeden vodorovný řádek, který se sám posouvá na aktivní tah.
  import { CLASS_ICON, type MoveReview } from '../lib/coach';
  import { movePairs } from '../lib/game';

  let {
    startFen,
    sans,
    reviews,
    ply,
    onselect,
  }: {
    startFen: string;
    /** tahy česky, podle půltahu */
    sans: string[];
    reviews: (MoveReview | null)[];
    /** zobrazená pozice (počet odehraných půltahů) */
    ply: number;
    onselect: (ply: number) => void;
  } = $props();

  const pairs = $derived(movePairs(startFen, sans.length));

  let movesEl: HTMLDivElement | undefined = $state();
  $effect(() => {
    void [sans.length, ply];
    const el = movesEl;
    if (!el) return;
    queueMicrotask(() => {
      const act = el.querySelector('.mv.active') as HTMLElement | null;
      if (el.scrollWidth <= el.clientWidth + 2) {
        if (act && el.scrollHeight > el.clientHeight) el.scrollTop = act.offsetTop - el.clientHeight / 2;
        else if (!act) el.scrollTop = el.scrollHeight;
        return;
      }
      // jeden vodorovný řádek (telefon): posunout na aktivní nebo poslední tah
      el.scrollLeft = act ? act.offsetLeft - el.clientWidth / 2 : el.scrollWidth;
    });
  });
</script>

{#if pairs.length}
  <div class="moves" role="list" aria-label="Zápis partie" bind:this={movesEl}>
    {#each pairs as pair}
      <div class="pair" role="listitem">
        <span class="no">{pair.no}.</span>
        {#each [pair.w, pair.b] as i}
          {#if i !== undefined}
            {@const r = reviews[i]}
            <button class="mv {r ? r.cls : ''}" class:only={r?.only} class:active={ply === i + 1} title={r?.only ? 'Skvělý tah' : undefined} onclick={() => onselect(i + 1)}>
              {sans[i]}{#if r && r.cls !== 'ok'}<sup>{r.only ? '!' : CLASS_ICON[r.cls]}</sup>{/if}
            </button>
          {:else}
            <span class="mv empty">…</span>
          {/if}
        {/each}
      </div>
    {/each}
  </div>
{/if}

<style>
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.6rem;
    max-height: 9.5rem;
    overflow-y: auto;
    padding: 0.5rem;
    background: var(--panel);
    border-radius: var(--radius);
  }
  .pair {
    display: flex;
    align-items: center;
    gap: 0.15rem;
  }
  .no {
    color: var(--muted);
    font-size: var(--fs-sm);
    min-width: 1.6rem;
  }
  .mv {
    background: none;
    border: 0;
    padding: 0.15rem 0.45rem;
    min-block-size: 40px;
    min-inline-size: 0;
    color: var(--text);
    font: inherit;
    border-radius: 4px;
  }
  .mv.active {
    background: var(--accent);
    color: var(--on-accent);
  }
  .mv sup {
    font-size: 0.7em;
    margin-left: 1px;
  }
  .mv.blunder sup {
    color: var(--bad);
  }
  .mv.mistake sup {
    color: var(--warn);
  }
  .mv.inaccuracy sup {
    color: var(--c-yellow);
  }
  .mv.best sup,
  .mv.good sup {
    color: var(--good);
  }
  /* skvělý tah (jediný dobrý v pozici): modrý vykřičník jako v hodnocení partie */
  .mv.only sup {
    color: var(--c-blue);
    font-weight: 800;
    font-size: 0.85em;
  }
  .mv.empty {
    color: var(--muted);
  }
  /* úzký displej (telefon na výšku): zápis tahů v jednom řádku */
  @container game (max-width: 620px) {
    .moves {
      flex-wrap: nowrap;
      overflow-x: auto;
      overflow-y: hidden;
      max-height: none;
      padding: 0.1rem 0.4rem;
      gap: 0 0.45rem;
      scrollbar-width: none;
      overscroll-behavior-x: contain;
    }
    .moves::-webkit-scrollbar {
      display: none;
    }
    .pair {
      flex: none;
    }
  }
</style>
