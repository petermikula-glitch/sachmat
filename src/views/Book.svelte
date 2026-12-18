<script lang="ts">
  import { BOOK } from '../content/book';
  import Diagram from '../components/Diagram.svelte';
  import { md } from '../lib/md';
  import { stats, saveStats, go } from '../lib/store.svelte';

  let { id }: { id?: string } = $props();
  const chapter = $derived(id ? BOOK.find((c) => c.id === id) : undefined);
  const index = $derived(chapter ? BOOK.indexOf(chapter) : -1);
  const next = $derived(index >= 0 ? BOOK[index + 1] : undefined);

  function markRead() {
    if (chapter && !stats.chaptersRead.includes(chapter.id)) {
      stats.chaptersRead = [...stats.chaptersRead, chapter.id];
      saveStats();
    }
  }
</script>

{#if !chapter}
  <section class="toc">
    <h1>Knížka</h1>
    <p class="muted">Kapitoly k přečtení po kouskách. Diagramy si můžeš přehrát a pozice zahrát s trenérem.</p>
    <ol>
      {#each BOOK as c, i}
        <li>
          <a class="card chapter" href="#/knizka/{c.id}">
            <span class="num">{i + 1}</span>
            <span class="body">
              <strong>{c.title}</strong>
              <span class="muted">{c.lead}</span>
              <span class="meta">
                {c.minutes} min čtení
                {#if stats.chaptersRead.includes(c.id)}<span class="done">✓ přečteno</span>{/if}
              </span>
            </span>
          </a>
        </li>
      {/each}
    </ol>
    <p class="muted small">Další kapitoly (zahájení podrobněji, věžové koncovky, útok na krále…) budou přibývat s aktualizacemi.</p>
  </section>
{:else}
  <article class="chapter-text">
    <a class="back" href="#/knizka">← Obsah</a>
    <h1>{chapter.title}</h1>
    <p class="lead">{chapter.lead}</p>
    {#each chapter.blocks as b}
      {#if b.t === 'h'}
        <h2>{b.text}</h2>
      {:else if b.t === 'p'}
        <p>{@html md(b.text)}</p>
      {:else if b.t === 'tip'}
        <aside class="tip"><strong>Tip trenéra:</strong> {@html md(b.text)}</aside>
      {:else if b.t === 'list'}
        {#if b.ordered}
          <ol>{#each b.items as it}<li>{@html md(it)}</li>{/each}</ol>
        {:else}
          <ul>{#each b.items as it}<li>{@html md(it)}</li>{/each}</ul>
        {/if}
      {:else if b.t === 'board'}
        <Diagram {...b} />
      {:else if b.t === 'go'}
        <p><button class="primary" onclick={() => { markRead(); go(b.to); }}>{b.label}</button></p>
      {/if}
    {/each}
    <div class="row end">
      {#if !stats.chaptersRead.includes(chapter.id)}
        <button onclick={markRead}>✓ Označit jako přečtené</button>
      {:else}
        <span class="done">✓ Přečteno</span>
      {/if}
      {#if next}
        <a class="button primary" href="#/knizka/{next.id}" onclick={markRead}>Další: {next.title} →</a>
      {/if}
    </div>
  </article>
{/if}

<style>
  .toc ol {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 0.6rem;
  }
  .chapter {
    display: flex;
    gap: 0.8rem;
    text-decoration: none;
    color: inherit;
  }
  .num {
    font-size: 1.6rem;
    font-weight: 700;
    color: var(--accent);
    min-width: 2rem;
  }
  .body {
    display: grid;
    gap: 0.2rem;
  }
  .meta {
    font-size: 0.85rem;
    color: var(--muted);
    display: flex;
    gap: 0.6rem;
  }
  .done {
    color: #69db7c;
  }
  .chapter-text {
    max-width: 46rem;
    margin: 0 auto;
    line-height: 1.6;
  }
  .chapter-text p,
  .chapter-text li {
    text-wrap: pretty;
  }
  .lead {
    font-size: 1.1rem;
    color: var(--muted);
  }
  .back {
    display: inline-block;
    margin-bottom: 0.5rem;
  }
  .tip {
    background: rgba(116, 192, 252, 0.12);
    border-left: 4px solid #74c0fc;
    padding: 0.6rem 0.8rem;
    border-radius: var(--radius);
    margin: 1rem 0;
  }
  .end {
    justify-content: space-between;
    margin-top: 2rem;
    flex-wrap: wrap;
  }
  .small {
    font-size: 0.85rem;
  }
</style>
