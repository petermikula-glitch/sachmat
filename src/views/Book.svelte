<script lang="ts">
  import { BOOK, PARTS, type Block } from '../content/book';
  import { QUIZZES } from '../content/quizzes';
  import { FAMOUS_GAMES } from '../content/games';
  import { GLOSSARY } from '../content/glossary';
  import Diagram from '../components/Diagram.svelte';
  import QuizBlock from '../components/QuizBlock.svelte';
  import Icon from '../components/Icon.svelte';
  import { md } from '../lib/md';
  import { linkTerms } from '../lib/glossaryLinks';
  import { stats, saveStats, go, bumpDay } from '../lib/store.svelte';

  let { id }: { id?: string } = $props();
  const chapter = $derived(id ? BOOK.find((c) => c.id === id) : undefined);
  const index = $derived(chapter ? BOOK.indexOf(chapter) : -1);
  const next = $derived(index >= 0 ? BOOK[index + 1] : undefined);
  type QuizItem = Extract<Block, { t: 'quiz' | 'choice' }>;
  const quiz = $derived(
    chapter ? (QUIZZES[chapter.id] ?? []).filter((b): b is QuizItem => b.t === 'quiz' || b.t === 'choice') : [],
  );
  const numOf = (cid: string) => BOOK.findIndex((c) => c.id === cid) + 1;

  // odkazy do slovníčku – každý pojem jen jednou za kapitolu
  const seen = new Set<string>();
  const txt = (s: string) => linkTerms(md(s), seen);

  function markRead() {
    if (chapter && !stats.chaptersRead.includes(chapter.id)) {
      stats.chaptersRead = [...stats.chaptersRead, chapter.id];
      saveStats();
      bumpDay('reading');
    }
  }

  let quizScore = $state({ ok: 0, done: 0 });
  function quizDone(ok: boolean) {
    quizScore = { ok: quizScore.ok + (ok ? 1 : 0), done: quizScore.done + 1 };
    if (chapter && quizScore.done === quiz.length && !stats.quizzesDone.includes(chapter.id)) {
      stats.quizzesDone = [...stats.quizzesDone, chapter.id];
      saveStats();
      bumpDay('drills');
    }
  }
</script>

{#if !chapter}
  <section class="toc">
    <h1>Knížka</h1>
    <p class="muted">Kapitoly k přečtení po kouskách. Diagramy si můžeš přehrát, pozice zahrát s trenérem a na konci kapitoly si ověřit, co sis zapamatoval.</p>
    <div class="extras">
      <a class="card extra" href="#/knizka/partie">
        <Icon name="trophy" size={26} />
        <span><strong>Slavné partie s komentářem</strong><span class="muted small">{FAMOUS_GAMES.length} partií mistrů tah po tahu. Občas se tě zeptám, co bys zahrál.</span></span>
      </a>
      <a class="card extra" href="#/knizka/slovnicek">
        <Icon name="list" size={26} />
        <span><strong>Slovníček pojmů</strong><span class="muted small">{GLOSSARY.length} šachových pojmů od vazby po zugzwang.</span></span>
      </a>
    </div>
    {#each PARTS as part}
      <h2 class="part">{part.title}</h2>
      <ol>
        {#each part.ids.map((cid) => BOOK.find((c) => c.id === cid)).filter((c) => !!c) as c}
          <li>
            <a class="card chapter" href="#/knizka/{c.id}">
              <span class="num">{numOf(c.id)}</span>
              <span class="body">
                <strong>{c.title}</strong>
                <span class="muted">{c.lead}</span>
                <span class="meta">
                  {c.minutes} min čtení
                  {#if stats.chaptersRead.includes(c.id)}<span class="done">✓ přečteno</span>{/if}
                  {#if stats.quizzesDone.includes(c.id)}<span class="done">✓ kvíz</span>{/if}
                </span>
              </span>
            </a>
          </li>
        {/each}
      </ol>
    {/each}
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
        <p>{@html txt(b.text)}</p>
      {:else if b.t === 'tip'}
        <aside class="tip"><strong>Tip trenéra:</strong> {@html txt(b.text)}</aside>
      {:else if b.t === 'list'}
        {#if b.ordered}
          <ol>{#each b.items as it}<li>{@html txt(it)}</li>{/each}</ol>
        {:else}
          <ul>{#each b.items as it}<li>{@html txt(it)}</li>{/each}</ul>
        {/if}
      {:else if b.t === 'board'}
        <Diagram {...b} />
      {:else if b.t === 'quiz' || b.t === 'choice'}
        <QuizBlock block={b} n={1} />
      {:else if b.t === 'go'}
        <p><button class="primary" onclick={() => { markRead(); go(b.to); }}>{b.label}</button></p>
      {/if}
    {/each}
    {#if quiz.length}
      <h2 class="quiz-h">Ověř si to</h2>
      <p class="muted">{quiz.length} otázek k této kapitole.{#if quizScore.done} Zatím správně {quizScore.ok} z {quizScore.done}.{/if}</p>
      {#each quiz as q, i}
        <QuizBlock block={q} n={i + 1} ondone={quizDone} />
      {/each}
      {#if quizScore.done === quiz.length}
        <p class="done">Kvíz hotový: {quizScore.ok} / {quiz.length} správně.</p>
      {/if}
    {/if}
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
  .part {
    font-size: 1rem;
    color: var(--muted);
    margin: 1.4rem 0 0.4rem;
  }
  .extras {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: 0.6rem;
    margin-top: 0.75rem;
  }
  .extra {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    color: inherit;
    text-decoration: none;
  }
  .extra > :global(svg) {
    color: var(--accent);
  }
  .extra > span {
    display: grid;
    gap: 0.2rem;
  }
  .quiz-h {
    margin-top: 2.5rem;
  }
  .chapter-text :global(a.term) {
    color: inherit;
    text-decoration: underline dotted var(--accent);
    text-underline-offset: 3px;
  }
</style>
