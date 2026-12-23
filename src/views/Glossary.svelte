<script lang="ts">
  import { tick } from 'svelte';
  import { GLOSSARY } from '../content/glossary';
  import { BOOK } from '../content/book';
  import { md } from '../lib/md';

  let { term }: { term?: string } = $props();
  let q = $state('');

  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const list = $derived(
    q.trim()
      ? GLOSSARY.filter((t) => norm(t.term + ' ' + (t.aliases ?? []).join(' ') + ' ' + t.def).includes(norm(q.trim())))
      : GLOSSARY,
  );
  const letters = $derived([...new Set(list.map((t) => t.term[0].toUpperCase()))]);
  const chapterTitle = (id?: string) => BOOK.find((c) => c.id === id)?.title;

  $effect(() => {
    const t = term;
    if (!t) return;
    tick().then(() => document.getElementById('t-' + t)?.scrollIntoView({ block: 'start' }));
  });
</script>

<section class="glossary">
  <a class="back" href="#/knizka">← Knížka</a>
  <h1>Slovníček pojmů</h1>
  <input type="search" placeholder="Hledat pojem…" bind:value={q} aria-label="Hledat pojem" />
  {#if !q}
    <nav class="letters" aria-label="Písmena">
      {#each letters as l}<a href="#/knizka/slovnicek/{list.find((t) => t.term[0].toUpperCase() === l)?.id}">{l}</a>{/each}
    </nav>
  {/if}
  <dl>
    {#each list as t (t.id)}
      <div class="item card" id="t-{t.id}" class:hit={t.id === term}>
        <dt>{t.term}</dt>
        <dd>
          {@html md(t.def)}
          {#if t.chapter && chapterTitle(t.chapter)}
            <a class="ch" href="#/knizka/{t.chapter}">Kapitola: {chapterTitle(t.chapter)} →</a>
          {/if}
        </dd>
      </div>
    {:else}
      <p class="muted">Nic jsem nenašel.</p>
    {/each}
  </dl>
</section>

<style>
  .glossary {
    max-width: 46rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  h1 {
    margin: 0;
  }
  .letters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  input[type='search'] {
    width: 100%;
    margin-bottom: 0.5rem;
  }
  .letters a {
    min-width: 2.6rem;
    min-height: 2.6rem;
    display: inline-grid;
    place-items: center;
    padding: 0.2rem;
    text-decoration: none;
    font-weight: 700;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    margin: 0;
  }
  dt {
    font-weight: 700;
    color: var(--accent);
  }
  dd {
    margin: 0.2rem 0 0;
    line-height: 1.5;
  }
  .ch {
    display: block;
    margin-top: 0.3rem;
    font-size: var(--fs-sm);
  }
  .item {
    scroll-margin-top: 1rem;
  }
  .item.hit {
    outline: 2px solid var(--accent);
  }
</style>
