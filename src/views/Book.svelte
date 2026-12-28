<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { untrack } from 'svelte';
  import { count } from '../lib/plural';
  import { BOOK, PARTS, type Block } from '../content/book';
  import Illustration from '../components/Illustration.svelte';
  import { QUIZZES } from '../content/quizzes';
  import { FAMOUS_GAMES } from '../content/games';
  import { GLOSSARY } from '../content/glossary';
  import Diagram from '../components/Diagram.svelte';
  import QuizBlock from '../components/QuizBlock.svelte';
  import Icon from '../components/Icon.svelte';
  import { md } from '../lib/md';
  import { linkTerms } from '../lib/glossaryLinks';
  import { stats, saveStats, go, bumpDay, persist } from '../lib/store.svelte';
  import { getResume, setResume, clearResume } from '../lib/resume.svelte';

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

  // ---------- kvíz: odpovědi se ukládají průběžně, výsledek natrvalo ----------
  type Ans = { ok: boolean; v: number | boolean };
  const qkey = $derived(chapter ? `quiz:${chapter.id}` : '');
  // Načte se hned při vytvoření obrazovky (kapitola = nová instance), aby otázky dostaly dřívější
  // odpovědi už při prvním vykreslení – dodatečné doplnění by přišlo pozdě a otázky by zůstaly prázdné.
  function savedAnswers(): (Ans | null)[] {
    const sv = qkey ? getResume<{ ans: (Ans | null)[] }>(qkey) : null;
    return Array.from({ length: quiz.length }, (_, i) => sv?.ans?.[i] ?? null);
  }
  let answers = $state<(Ans | null)[]>(savedAnswers());
  let quizRound = $state(0);
  const quizScore = $derived({ ok: answers.filter((a) => a?.ok).length, done: answers.filter((a) => a).length });
  function quizDone(i: number, ok: boolean, v: number | boolean) {
    if (!chapter || answers[i]) return;
    answers[i] = { ok, v };
    setResume(qkey, { ans: $state.snapshot(answers) });
    if (quizScore.done === quiz.length) {
      stats.quizBest = { ...(stats.quizBest ?? {}), [chapter.id]: Math.max(stats.quizBest?.[chapter.id] ?? 0, quizScore.ok) };
      if (!stats.quizzesDone.includes(chapter.id)) {
        stats.quizzesDone = [...stats.quizzesDone, chapter.id];
        bumpDay('drills');
      }
      saveStats();
    }
  }
  function quizAgain() {
    clearResume(qkey);
    answers = answers.map(() => null);
    quizRound++;
  }

  // ---------- místo ve čtení: kam nejdál jsi v kapitole došel (v procentech) ----------
  const bookPos = $state<Record<string, number>>(
    (() => {
      try {
        const v = JSON.parse(localStorage.getItem('sachmat.bookPos') ?? '{}');
        return v && typeof v === 'object' ? v : {};
      } catch {
        return {};
      }
    })(),
  );
  /** pozice při otevření kapitoly (nabídka „pokračovat“) */
  let resumeAt = $state(0);
  const scrollMax = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  $effect(() => {
    const ch = chapter;
    if (!ch) return;
    const startAt = untrack(() => bookPos[ch.id] ?? 0);
    resumeAt = startAt >= 8 && startAt < 95 ? startAt : 0;
    let last = 0;
    const onScroll = () => {
      const now = Date.now();
      if (now - last < 400) return;
      last = now;
      const pct = Math.round((window.scrollY / scrollMax()) * 100);
      if (pct > 12) resumeAt = 0;
      if (pct > (bookPos[ch.id] ?? 0)) {
        bookPos[ch.id] = Math.min(100, pct);
        persist('sachmat.bookPos', bookPos);
        // dočteno až na konec → kapitola je přečtená
        if (pct >= 97) markRead();
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });
  function continueReading() {
    window.scrollTo({ top: (resumeAt / 100) * scrollMax(), behavior: 'smooth' });
    resumeAt = 0;
  }
  // kolik z kapitoly je přečteno – pro lištu dnešního plánu
  $effect(() => {
    reportLive(chapter ? Math.round(bookPos[chapter.id] ?? 0) : 0, chapter ? 100 : 0, '%');
  });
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
      <!-- obálka oddílu jen doprovází nadpis (čtečka ji přeskočí) -->
      <div class="part-head">
        <h2 class="part">{part.title}</h2>
        <span class="part-art"><Illustration name={part.art} size={72} decorative /></span>
      </div>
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
                  {#if stats.chaptersRead.includes(c.id)}<span class="done">✓ přečteno</span>
                  {:else if (bookPos[c.id] ?? 0) >= 8}<span class="part-read">rozečteno {bookPos[c.id]} %</span>{/if}
                  {#if stats.quizzesDone.includes(c.id)}<span class="done">✓ kvíz{stats.quizBest?.[c.id] !== undefined ? ` ${stats.quizBest[c.id]}/${(QUIZZES[c.id] ?? []).filter((b) => b.t === 'quiz' || b.t === 'choice').length}` : ''}</span>
                  {:else if getResume(`quiz:${c.id}`)}<span class="part-read">kvíz rozdělaný</span>{/if}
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
    {#if resumeAt}
      <button class="card continue" onclick={continueReading}>
        <span><strong>Pokračovat ve čtení</strong><span class="muted small">Minule jsi došel do {resumeAt} % kapitoly.</span></span>
        <span aria-hidden="true">↓</span>
      </button>
    {/if}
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
      <p class="muted">{count(quiz.length, 'otázka', 'otázky', 'otázek')} k této kapitole.{#if quizScore.done}{' '}Zatím správně {quizScore.ok} z {quizScore.done}.{/if}</p>
      {#key `${chapter.id}:${quizRound}`}
        {#each quiz as q, i}
          <QuizBlock block={q} n={i + 1} prior={answers[i]?.v ?? null} ondone={(ok, v) => quizDone(i, ok, v)} />
        {/each}
      {/key}
      {#if quizScore.done === quiz.length}
        <p class="done">Kvíz hotový: {quizScore.ok} / {quiz.length} správně.</p>
        <p><button onclick={quizAgain}>Zkusit kvíz znovu</button></p>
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
  /* telefon: úvod kapitoly jen na jeden řádek, ať je obsah knížky kratší (celý úvod je v kapitole) */
  @media (max-width: 699px) {
    .chapter .body > .muted {
      display: -webkit-box;
      -webkit-line-clamp: 1;
      line-clamp: 1;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  }
  .continue {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.8rem;
    width: 100%;
    text-align: left;
    border-left: 4px solid var(--accent);
    margin: 0 0 1rem;
  }
  .continue span:first-child {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
  }
  .part-read {
    color: var(--accent);
  }
  .toc ol {
    list-style: none;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .chapter {
    display: flex;
    gap: 0.8rem;
    text-decoration: none;
    color: inherit;
  }
  .num {
    font-size: var(--fs-xl);
    font-weight: 700;
    color: var(--accent);
    min-width: 2rem;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.2rem;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--muted);
    display: flex;
    gap: 0.6rem;
  }
  .done {
    color: var(--good);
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
    font-size: var(--fs-md);
    color: var(--muted);
  }
  .back {
    display: inline-block;
    margin-bottom: 0.5rem;
  }
  .tip {
    background: rgba(116, 192, 252, 0.12);
    border-left: 4px solid var(--c-blue);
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
    font-size: var(--fs-sm);
  }
  .part-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.75rem;
    margin: 1.2rem 0 0.4rem;
    border-bottom: 1px solid var(--line);
  }
  .part {
    font-size: var(--fs-base);
    color: var(--muted);
    margin: 0 0 0.4rem;
  }
  .part-art {
    flex: none;
    max-width: 48%;
    display: flex;
    justify-content: flex-end;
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
    grid-template-columns: minmax(0, 1fr);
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
