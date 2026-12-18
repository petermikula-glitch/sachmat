<script lang="ts">
  import { stats, today } from '../lib/store.svelte';
  import { BOOK } from '../content/book';
  import { mistakes } from '../lib/training.svelte';
  import InstallCard from '../components/InstallCard.svelte';

  const day = $derived(stats.days[today()] ?? { puzzles: 0, games: 0 });
  const nextChapter = $derived(BOOK.find((c) => !stats.chaptersRead.includes(c.id)));
  const avgAcc = $derived(stats.accuracyGames ? Math.round(stats.accuracySum / stats.accuracyGames) : null);
  const hasGame = (() => {
    try {
      const g = JSON.parse(localStorage.getItem('sachmat.game') ?? 'null');
      return g && !g.result && g.moves.length > 0;
    } catch {
      return false;
    }
  })();
  const due = $derived(mistakes.filter((m) => m.due <= today()).length);
  const goals = $derived([
    ...(due ? [{ label: `Zopakovat Moje chyby (${due})`, done: 0, of: 1, href: '#/trenink/chyby' }] : []),
    { label: '10 úloh', done: Math.min(day.puzzles, 10), of: 10, href: '#/ulohy' },
    { label: '1 partie s trenérem', done: Math.min(day.games, 1), of: 1, href: '#/hra' },
  ]);
</script>

<section class="home">
  <header class="hero">
    <h1>Šachmat <span>– můj trenér</span></h1>
    <p>Méně přehlédnutí, víc kombinací. Každý den kousek.</p>
  </header>

  <InstallCard />

  <div class="card">
    <h2>Dnešní trénink</h2>
    <ul class="goals">
      {#each goals as g}
        <li>
          <a href={g.href}>
            <span class="check" class:ok={g.done >= g.of}>{g.done >= g.of ? '✓' : ''}</span>
            <span>{g.label}</span>
            <span class="muted">{g.done}/{g.of}</span>
          </a>
          <progress max={g.of} value={g.done}></progress>
        </li>
      {/each}
      {#if nextChapter}
        <li>
          <a href="#/knizka/{nextChapter.id}">
            <span class="check"></span>
            <span>Číst: {nextChapter.title}</span>
            <span class="muted">{nextChapter.minutes} min</span>
          </a>
        </li>
      {/if}
    </ul>
  </div>

  <nav class="tiles" aria-label="Hlavní části">
    <a class="tile" href="#/hra">
      <span class="ico" aria-hidden="true">♞</span>
      <strong>{hasGame ? 'Pokračovat v partii' : 'Hrát s trenérem'}</strong>
      <span class="muted">Trenér hlídá tvou pozornost a vysvětluje chyby.</span>
    </a>
    <a class="tile" href="#/online">
      <span class="ico" aria-hidden="true">👥</span>
      <strong>Online s přáteli</strong>
      <span class="muted">Pozvi kamaráda kódem nebo odkazem a hrajte spolu.</span>
    </a>
    <a class="tile" href="#/trenink">
      <span class="ico" aria-hidden="true">⚡</span>
      <strong>Trénink</strong>
      <span class="muted">Úlohy (rating {stats.puzzleRating}), Moje chyby, Strážce, koncovky.</span>
    </a>
    <a class="tile" href="#/knizka">
      <span class="ico" aria-hidden="true">📖</span>
      <strong>Knížka</strong>
      <span class="muted">{stats.chaptersRead.length}/{BOOK.length} kapitol přečteno.</span>
    </a>
  </nav>

  <div class="card">
    <h2>Tvůj postup <a class="more" href="#/pokrok">Můj pokrok →</a></h2>
    <dl class="stats">
      <div><dt>Partie</dt><dd>{stats.games}</dd></div>
      <div><dt>Výhry / remízy / prohry</dt><dd>{stats.wins} / {stats.draws} / {stats.losses}</dd></div>
      <div><dt>Průměrná přesnost</dt><dd>{avgAcc !== null ? avgAcc + ' %' : '–'}</dd></div>
      <div><dt>Zachráněné hrubé chyby</dt><dd>{stats.blundersSaved}</dd></div>
      <div><dt>Hrubé chyby v partiích</dt><dd>{stats.blundersPlayed}</dd></div>
      <div><dt>Úlohy vyřešeno</dt><dd>{stats.puzzlesSolved}</dd></div>
    </dl>
  </div>
</section>

<style>
  .home {
    display: grid;
    gap: 1rem;
    max-width: 52rem;
    margin: 0 auto;
  }
  .hero h1 {
    margin: 0.2rem 0;
    font-size: 1.8rem;
  }
  .hero h1 span {
    color: var(--accent);
    font-weight: 500;
  }
  .hero p {
    margin: 0;
    color: var(--muted);
  }
  .more {
    font-size: 0.9rem;
    font-weight: 500;
    margin-left: auto;
  }
  h2 {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    margin: 0 0 0.5rem;
    font-size: 1.1rem;
  }
  .goals {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.4rem;
  }
  .goals a {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    color: inherit;
    text-decoration: none;
    min-block-size: 44px;
  }
  .goals a span:nth-child(2) {
    flex: 1;
  }
  .goals progress {
    width: 100%;
    height: 4px;
    accent-color: var(--accent);
  }
  .check {
    width: 1.5rem;
    height: 1.5rem;
    border: 2px solid var(--muted);
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: 0.85rem;
  }
  .check.ok {
    background: #69db7c;
    border-color: #69db7c;
    color: #1c1a17;
  }
  .tiles {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  }
  .tile {
    display: grid;
    gap: 0.3rem;
    background: var(--panel);
    padding: 1rem;
    border-radius: var(--radius);
    text-decoration: none;
    color: inherit;
    border: 1px solid transparent;
  }
  .tile:hover,
  .tile:focus-visible {
    border-color: var(--accent);
  }
  .ico {
    font-size: 1.8rem;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: 0.6rem;
    margin: 0;
  }
  .stats dt {
    font-size: 0.8rem;
    color: var(--muted);
  }
  .stats dd {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 600;
  }
</style>
