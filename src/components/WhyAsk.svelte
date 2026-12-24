<script lang="ts">
  // Deník přehlédnutí: jedna otázka k nejnovější chybě z partie – „co se tu stalo?“. Pozice před tahem se šipkami
  // (červeně zahraný tah, zeleně lepší), pět odpovědí na jedno ťuknutí, jde přeskočit. Souhrn je na kartě Pozornost.
  import Board from './Board.svelte';
  import { mistakes } from '../lib/training.svelte';
  import { whyLog, answerWhy } from '../lib/whyLog.svelte';
  import { nextWhy, WHY_CAUSES } from '../lib/whyLog';
  import { parseUci } from '../lib/chessutil';
  import { today } from '../lib/store.svelte';

  const m = $derived(nextWhy(mistakes, whyLog, today()));
  /** poděkování po odpovědi, než se karta schová nebo ukáže další chybu */
  let thanks = $state(false);
  const arrows = $derived.by(() => {
    if (!m) return [];
    const out: { orig: string; dest: string; brush: string }[] = [];
    try {
      const p = parseUci(m.played);
      out.push({ orig: p.from, dest: p.to, brush: 'red' });
      if (m.best) {
        const b = parseUci(m.best);
        out.push({ orig: b.from, dest: b.to, brush: 'green' });
      }
    } catch {
      /* neúplný záznam: pozice bez šipek */
    }
    return out;
  });
  const orientation = $derived<'white' | 'black'>(m && m.fen.split(' ')[1] === 'b' ? 'black' : 'white');

  /** odkud chyba je: „Partie s trenérem.“, „Lichess proti Karlovi.“ – popisek už slovo „partie“ často obsahuje */
  const origin = $derived(m?.from ? `${m.from.charAt(0).toLocaleUpperCase('cs')}${m.from.slice(1)}. ` : '');

  function answer(c: Parameters<typeof answerWhy>[1]) {
    if (!m) return;
    answerWhy(m.id, c);
    thanks = c !== 'skip';
    if (thanks) setTimeout(() => (thanks = false), 2500);
  }
</script>

{#if m}
  <div class="card why" data-testid="why-ask">
    <h2>Co se tu stalo?</h2>
    <p class="muted small">
      {origin}Zahrál jsi <strong>{m.playedSan}</strong>{m.bestSan ? `, lepší bylo ${m.bestSan}` : ''}. Trenér ví, co jsi přehlédl – proč, víš jen ty.
    </p>
    <div class="row">
      <div class="mini"><Board fen={m.fen} {orientation} movable="none" shapes={arrows} /></div>
      <div class="opts" role="group" aria-label="Příčina chyby">
        {#each WHY_CAUSES as c (c.id)}
          <button onclick={() => answer(c.id)} data-cause={c.id}>{c.label}</button>
        {/each}
        <button class="link small" onclick={() => answer('skip')}>Nevím / přeskočit</button>
      </div>
    </div>
  </div>
{:else if thanks}
  <p class="card thanks muted small" role="status" data-testid="why-thanks">Zapsáno. Souhrn příčin najdeš na profilu v kartě Pozornost.</p>
{/if}

<style>
  h2 {
    margin: 0 0 0.2rem;
    font-size: var(--fs-md);
  }
  /* Rozložení se řídí šířkou karty, ne displeje: na tabletu je karta v polovině obrazovky a je užší než na telefonu na šířku.
     Úzká karta (telefon): šachovnice nahoře přes celou šířku, odpovědi pod ní ve dvou sloupcích.
     Širší karta (tablet, počítač): šachovnice vlevo zabírá větší díl, odpovědi vedle ní menším písmem. */
  .why {
    container-type: inline-size;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
    align-items: start;
    margin-top: 0.5rem;
  }
  .mini {
    pointer-events: none;
    inline-size: 100%;
    max-inline-size: 21rem;
    margin-inline: auto;
  }
  .opts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.35rem;
  }
  .opts button:not(.link) {
    padding-inline: 0.55rem;
    font-size: var(--fs-sm);
    min-block-size: 44px;
    text-align: center;
  }
  /* pátá odpověď a „přeskočit“ přes obě políčka */
  .opts button:nth-child(5),
  .opts .link {
    grid-column: 1 / -1;
  }
  @container (min-width: 25rem) {
    .row {
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
      gap: 0.75rem;
    }
    .mini {
      max-inline-size: 24rem;
      margin-inline: 0;
    }
    .opts {
      grid-template-columns: minmax(0, 1fr);
    }
    .opts button:not(.link) {
      text-align: left;
      justify-content: flex-start;
      min-block-size: 40px;
      padding-block: 0.3rem;
      line-height: 1.25;
    }
    .opts button:nth-child(5),
    .opts .link {
      grid-column: auto;
    }
  }
</style>
