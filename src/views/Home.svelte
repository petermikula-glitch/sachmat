<script lang="ts">
  import { stats, today, streak } from '../lib/store.svelte';
  import { BOOK } from '../content/book';
  import { mistakes, themeStats, drill, kindTotals, kindLog } from '../lib/training.svelte';
  import { buildPlan, planProgress } from '../lib/plan';
  import { KIND_INFO } from '../lib/coach';
  import InstallCard from '../components/InstallCard.svelte';
  import JournalCard from '../components/JournalCard.svelte';
  import Icon from '../components/Icon.svelte';
  import Board from '../components/Board.svelte';
  import { dailyPuzzle, type Puzzle } from '../content/puzzles';
  import { tryMove } from '../lib/chessutil';
  import { course, currentLesson } from '../lib/course.svelte';
  import { LESSONS } from '../content/curriculum';

  const days = $derived(streak());
  const R = 34;
  const CIRC = 2 * Math.PI * R;

  let daily = $state<{ p: Puzzle; fen: string } | null>(null);
  const dailyDone = $derived(stats.dailyDone.includes(today()));
  dailyPuzzle(today()).then((p) => {
    const r = p.pre ? tryMove(p.fen, p.pre) : null;
    daily = { p, fen: r ? r.chess.fen() : p.fen };
  });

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
  const kinds = $derived((void kindLog, kindTotals(3)));
  const planLesson = $derived.by(() => {
    const doneToday = course.active === today();
    if (!course.diagnosis) return { id: 'test', title: 'Vstupní test', doneToday, diagnostic: true };
    const l = currentLesson(LESSONS, course);
    return l ? { id: l.id, title: l.title, doneToday } : undefined;
  });
  const steps = $derived.by(() => {
    const g = drill.days[today()];
    return buildPlan({
      dueMistakes: due,
      themeStats,
      kinds,
      today: {
        puzzles: day.puzzles,
        games: day.games,
        drills: day.drills ?? 0,
        reading: day.reading ?? 0,
        guard: g ? g.ok + g.fail : 0,
        mistakesDone: day.mistakes ?? 0,
      },
      nextChapter,
      puzzleRating: stats.puzzleRating,
      lesson: planLesson,
    });
  });
  const progress = $derived(planProgress(steps));
  const minutesLeft = $derived(steps.filter((s) => s.done < s.goal).reduce((a, s) => a + s.minutes, 0));
  const blind = $derived(kinds.find((k) => k.kind !== 'pozicni'));

  const greeting = (() => {
    const h = new Date().getHours();
    return h < 5 ? 'Dobrou noc' : h < 10 ? 'Dobré ráno' : h < 18 ? 'Dobrý den' : 'Dobrý večer';
  })();
</script>

<section class="home">
  <header class="hero">
    <div class="hero-text">
      <span class="eyebrow">{greeting}</span>
      <h1>Šachmat <span>– můj trenér</span></h1>
      <p>Méně přehlédnutí, víc kombinací. Každý den kousek.</p>
      <span class="streak" class:off={!days}>
        <Icon name="flame" size={18} />
        {days ? `${days} ${days === 1 ? 'den' : days < 5 ? 'dny' : 'dní'} v řadě` : 'Začni dnes sérii tréninku'}
      </span>
    </div>
    <div class="ring" title="Dnešní plán">
      <svg viewBox="0 0 80 80" width="92" height="92" role="img" aria-label="Dnešní plán splněn na {Math.round(progress * 100)} %">
        <circle cx="40" cy="40" r={R} class="track" />
        <circle
          cx="40"
          cy="40"
          r={R}
          class="fill"
          class:full={progress >= 1}
          class:empty={progress <= 0}
          stroke-dasharray="{CIRC * progress} {CIRC}"
          transform="rotate(-90 40 40)"
        />
        <text x="40" y="44" text-anchor="middle">{Math.round(progress * 100)}%</text>
      </svg>
    </div>
  </header>

  <InstallCard />

  <div class="card plan">
    <h2>
      {progress >= 1 ? 'Dnešní plán splněn! 🎉' : 'Tvůj plán na dnes'}
      {#if progress < 1}<span class="chip">≈ {minutesLeft} min</span>{/if}
    </h2>
    <ol class="steps">
      {#each steps as s (s.id)}
        <li class:done={s.done >= s.goal}>
          <a href={s.href}>
            <span class="check">{s.done >= s.goal ? '✓' : ''}</span>
            <span class="txt">
              <strong>{s.label}</strong>
              <span class="muted small">{s.why}</span>
            </span>
            <span class="meta muted small">{s.goal > 1 ? `${s.done}/${s.goal}` : `${s.minutes} min`}</span>
          </a>
          {#if s.goal > 1}<progress max={s.goal} value={s.done}></progress>{/if}
        </li>
      {/each}
    </ol>
  </div>

  <JournalCard active={day.puzzles + day.games + (day.drills ?? 0) + (day.reading ?? 0) > 0} />

  {#if blind}
    <a class="card blind" href={KIND_INFO[blind.kind].drill}>
      <span class="ico"><Icon name="eye" size={22} /></span>
      <span>
        <strong>Tvoje slepé místo: {KIND_INFO[blind.kind].label.toLowerCase()}</strong>
        <span class="muted small">{blind.n}× za poslední 3 měsíce. {KIND_INFO[blind.kind].tip}</span>
      </span>
    </a>
  {/if}

  {#if daily}
    <a class="card daily" href="#/ulohy/dnes">
      <div class="mini"><Board fen={daily.fen} orientation={daily.fen.split(' ')[1] === 'w' ? 'white' : 'black'} coordinates={false} /></div>
      <div>
        <strong>Taktika dne</strong>
        <span class="muted small">
          {dailyDone ? 'Dnes vyřešeno ✓ Zítra bude nová.' : `Na tahu je ${daily.fen.split(' ')[1] === 'w' ? 'bílý' : 'černý'}. Najdeš nejlepší tah?`}
        </span>
        <span class="chip">obtížnost {daily.p.rating}</span>
      </div>
    </a>
  {/if}

<nav class="tiles" aria-label="Hlavní části">
    <a class="tile" href="#/hra">
      <span class="ico"><Icon name="knight" size={28} /></span>
      <strong>{hasGame ? 'Pokračovat v partii' : 'Hrát s trenérem'}</strong>
      <span class="muted">Trenér hlídá tvou pozornost a vysvětluje chyby.</span>
    </a>
    <a class="tile" href="#/online">
      <span class="ico"><Icon name="users" size={28} /></span>
      <strong>Online s přáteli</strong>
      <span class="muted">Pozvi kamaráda kódem nebo odkazem a hrajte spolu.</span>
    </a>
    <a class="tile" href="#/trenink">
      <span class="ico"><Icon name="bolt" size={28} /></span>
      <strong>Trénink</strong>
      <span class="muted">Úlohy (rating {stats.puzzleRating}), Moje chyby, Strážce, koncovky.</span>
    </a>
    <a class="tile" href="#/knizka">
      <span class="ico"><Icon name="book" size={28} /></span>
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
      <div><dt>Odhad ratingu (partie)</dt><dd>{stats.gameRating}</dd></div>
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
  .hero {
    position: relative;
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1.1rem 1.1rem 1.2rem;
    border-radius: calc(var(--radius) + 4px);
    background:
      radial-gradient(120% 140% at 100% 0%, color-mix(in srgb, var(--accent) 28%, transparent) 0%, transparent 55%),
      linear-gradient(135deg, var(--panel) 0%, var(--panel-2) 100%);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  .hero::after {
    /* jemný šachovnicový vzor v rohu */
    content: '';
    position: absolute;
    right: -30px;
    bottom: -30px;
    width: 160px;
    height: 160px;
    background: conic-gradient(var(--text) 25%, transparent 0 50%, var(--text) 0 75%, transparent 0) 0 0 / 40px 40px;
    opacity: 0.05;
    transform: rotate(12deg);
    pointer-events: none;
  }
  .hero-text {
    flex: 1;
    display: grid;
    gap: 0.25rem;
    justify-items: start;
  }
  .eyebrow {
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent);
    font-weight: 700;
  }
  .hero h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.6rem, 6vw, 2.1rem);
    line-height: 1.1;
  }
  .hero h1 span {
    color: var(--accent);
    font-weight: 500;
    font-size: 0.8em;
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
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0 0 0.6rem;
    font-size: 1.15rem;
  }
  .steps {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.2rem;
  }
  .steps li {
    border-radius: 10px;
  }
  .steps a {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    color: inherit;
    text-decoration: none;
    min-block-size: 52px;
    padding: 0.35rem 0.4rem;
    border-radius: 10px;
    transition: background 0.15s;
  }
  .steps a:hover,
  .steps a:focus-visible {
    background: var(--panel-2);
  }
  .txt {
    flex: 1;
    display: grid;
    gap: 0.1rem;
    min-width: 0;
  }
  .steps li.done strong {
    color: var(--muted);
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--muted) 60%, transparent);
  }
  .meta {
    white-space: nowrap;
  }
  .steps progress {
    display: block;
    width: calc(100% - 2.9rem);
    margin: -0.15rem 0 0.25rem 2.6rem;
    height: 4px;
    accent-color: var(--accent);
  }
  .check {
    flex: none;
    width: 1.6rem;
    height: 1.6rem;
    border: 2px solid color-mix(in srgb, var(--muted) 70%, transparent);
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: 0.85rem;
    font-weight: 800;
  }
  .done .check {
    background: var(--good);
    border-color: var(--good);
    color: #10150f;
  }
  .blind {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    text-decoration: none;
    color: inherit;
    border-left: 4px solid var(--warn);
  }
  .blind > span:last-child {
    display: grid;
    gap: 0.2rem;
  }
  .blind .ico {
    color: var(--warn);
  }
  .tiles {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  }
  .tile {
    display: grid;
    gap: 0.35rem;
    justify-items: start;
    background: var(--panel);
    padding: 1rem;
    border-radius: var(--radius);
    text-decoration: none;
    color: inherit;
    border: 1px solid var(--line);
    box-shadow: var(--shadow-sm);
    transition:
      transform 0.15s,
      border-color 0.15s;
  }
  .tile:hover,
  .tile:focus-visible {
    border-color: var(--accent);
    transform: translateY(-2px);
  }
  .ico {
    color: var(--accent);
  }
  .tile .ico {
    display: grid;
    place-items: center;
    width: 2.8rem;
    height: 2.8rem;
    border-radius: 12px;
    background: color-mix(in srgb, var(--hue, var(--accent)) 18%, transparent);
    color: var(--hue, var(--accent));
  }
  .tile:nth-child(2) {
    --hue: var(--c-blue);
  }
  .tile:nth-child(3) {
    --hue: var(--c-orange);
  }
  .tile:nth-child(4) {
    --hue: var(--c-green);
  }
  .ring .track {
    fill: none;
    stroke: color-mix(in srgb, var(--text) 10%, transparent);
    stroke-width: 8;
  }
  .ring .fill {
    fill: none;
    stroke: var(--accent);
    stroke-width: 8;
    stroke-linecap: round;
    transition: stroke-dasharray 0.6s;
  }
  .ring .fill.empty {
    display: none;
  }
  .ring .fill.full {
    stroke: var(--good);
  }
  .ring text {
    fill: var(--text);
    font-size: 15px;
    font-weight: 800;
  }
  .ring {
    position: relative;
    z-index: 1;
  }
  .streak {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    margin-top: 0.3rem;
    padding: 0.2rem 0.65rem 0.2rem 0.5rem;
    border-radius: 999px;
    background: color-mix(in srgb, #ff922b 16%, transparent);
    color: #ff922b;
    font-weight: 700;
    font-size: 0.9rem;
  }
  .streak.off {
    background: var(--panel-2);
    color: var(--muted);
    font-weight: 500;
  }
  .small {
    font-size: 0.85rem;
  }
  .daily {
    display: flex;
    gap: 1rem;
    align-items: center;
    color: inherit;
    text-decoration: none;
  }
  .daily:hover,
  .daily:focus-visible {
    border-color: var(--accent);
  }
  .daily > div:last-child {
    display: grid;
    gap: 0.3rem;
    justify-items: start;
  }
  .mini {
    width: 110px;
    flex: none;
    pointer-events: none;
    border-radius: 6px;
    overflow: hidden;
    box-shadow: var(--shadow-sm);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: 0.6rem;
    margin: 0;
  }
  .stats > div {
    background: var(--panel-2);
    border-radius: 10px;
    padding: 0.55rem 0.7rem;
  }
  .stats dt {
    font-size: 0.78rem;
    color: var(--muted);
  }
  .stats dd {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
