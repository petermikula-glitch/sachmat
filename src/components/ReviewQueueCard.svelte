<script lang="ts">
  // Jedna fronta opakování: co je dnes na řadě ze všech míst, kde aplikace opakování plánuje (lib/reviewQueue).
  import { mistakes } from '../lib/training.svelte';
  import { course, awaitingConfirm } from '../lib/course.svelte';
  import { dueReviews } from '../lib/teacher';
  import { LESSON_INDEX } from '../content/contentIndex';
  import { today } from '../lib/store.svelte';
  import { kv } from '../lib/kv';
  import { openingsDue, puzzlesDue, queueTotal, reviewQueue } from '../lib/reviewQueue';

  function read<T>(key: string, fallback: T): T {
    try {
      const raw = kv.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }
  const t = today();
  const title = (id: string) => LESSON_INDEX.find((l) => l.id === id)?.title ?? id;
  const items = $derived(
    reviewQueue({
      mistakesDue: mistakes.filter((m) => m.due <= t).length,
      lessonReviews: dueReviews(course.lessons, t)
        .filter((d) => LESSON_INDEX.some((l) => l.id === d.id))
        .map((d) => ({ id: d.id, title: title(d.id) })),
      lessonConfirms: awaitingConfirm(LESSON_INDEX, course, t).map((l) => ({ id: l.id, title: l.title })),
      openingsDue: openingsDue(read<Record<string, { due?: string }>>('sachmat.rep', {}), t),
      puzzlesDue: puzzlesDue(read<Record<string, { fail?: number; due?: number }>>('sachmat.puzzles', {}), Number(read<number>('sachmat.puzzleCounter', 0)) || 0),
    }),
  );
  const total = $derived(queueTotal(items));
</script>

{#if items.length}
  <div class="card queue" data-testid="review-queue">
    <h2>Opakování na dnes <span class="muted small">{total.n} · asi {total.minutes} min</span></h2>
    <ul>
      {#each items as it (it.kind)}
        <li><a href={it.href}><span>{it.label}</span><span class="go" aria-hidden="true">→</span></a></li>
      {/each}
    </ul>
    <p class="muted small explain">Co ses naučil, se vrací v delších a delších odstupech – tady je všechno, co je na řadě dnes.</p>
  </div>
{/if}

<style>
  /* telefon: vysvětlení vynecháno, ať je karta krátká */
  @media (max-width: 699px) {
    .explain {
      display: none;
    }
  }
  .queue h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 0.4rem;
  }
  li a {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    min-block-size: 44px;
    color: inherit;
    text-decoration: none;
    border-top: 1px solid color-mix(in srgb, var(--muted) 18%, transparent);
  }
  li:first-child a {
    border-top: 0;
  }
  .go {
    color: var(--accent);
  }
</style>
