<script lang="ts">
  // Slova trenéra vedle šachovnice: rozbor právě prohlíženého tahu a pod ním seznam rad (od nejnovější).
  import CoachText from './CoachText.svelte';
  import HumanShare from './HumanShare.svelte';
  import { CLASS_LABEL, KIND_INFO, type MoveReview } from '../lib/coach';
  import KindIcon from './KindIcon.svelte';
  import type { CoachMsg } from '../lib/coachFeed.svelte';

  let {
    review,
    messages,
    startFen,
    moves,
    onshow,
    onreplay,
  }: {
    /** partie, ze které rozbor je – pro větu „jak častá je tahle chyba u hráčů tvé úrovně“ */
    startFen?: string;
    moves?: string[];
    /** rozbor tahu, na který se hráč dívá (při listování partií) */
    review: MoveReview | null | undefined;
    messages: CoachMsg[];
    /** ukázat na šachovnici pozici po daném půltahu */
    onshow: (ply: number) => void;
    /** zahrát si prohlíženou pozici znovu */
    onreplay: () => void;
  } = $props();
</script>

{#if review}
  <article class="msg {review.cls === 'best' || review.cls === 'good' ? 'good' : review.cls === 'ok' ? 'coach' : 'warn'}">
    <h3>{review.san} – {review.only ? 'Skvělý tah!' : CLASS_LABEL[review.cls]}</h3>
    {#if review.kind && (review.cls === 'mistake' || review.cls === 'blunder')}
      <p class="kind"><KindIcon kind={review.kind} size={28} /><span>{KIND_INFO[review.kind].label}</span></p>
    {/if}
    {#each review.lines as l}<CoachText text={l} />{/each}
    {#if review.bestSan && review.cls !== 'best'}
      <p class="muted">Nejlepší pokračování: <CoachText tag="span" text={review.bestLine.join(' ')} /></p>
    {/if}
    {#if startFen && moves}<HumanShare {startFen} {moves} {review} />{/if}
    <button class="link" onclick={onreplay}>Zahrát si tuto pozici znovu</button>
  </article>
{/if}

<div class="feed">
  {#each messages as m (m.id)}
    <article class="msg {m.kind}">
      {#if m.title}<h3>{m.title}</h3>{/if}
      {#each m.lines as l}<CoachText text={l} />{/each}
      {#if m.ply}<button class="link" onclick={() => onshow(m.ply!)}>Ukázat na šachovnici</button>{/if}
    </article>
  {/each}
</div>

<style>
  .feed {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    max-height: 40vh;
    overflow-y: auto;
  }
  .msg {
    background: var(--panel);
    border-left: 4px solid var(--muted);
    border-radius: var(--radius);
    padding: 0.6rem 0.8rem;
  }
  .msg h3 {
    margin: 0 0 0.25rem;
    font-size: var(--fs-base);
  }
  .msg :global(p) {
    margin: 0.2rem 0;
  }
  .msg .kind {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-weight: 600;
    font-size: var(--fs-base);
  }
  .msg.good {
    border-color: var(--good);
  }
  .msg.warn {
    border-color: var(--bad);
  }
  .msg.tip {
    border-color: var(--c-blue);
  }
  .msg.coach {
    border-color: var(--accent);
  }
</style>
