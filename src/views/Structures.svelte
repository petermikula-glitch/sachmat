<script lang="ts">
  // Moje typické pozice: ve kterých pěšcových strukturách hráč hraje nejčastěji, jaké plány se v nich hodí
  // a odkazy na jeho partie i na související cvičení. Výpočet je v lib/structures.ts (s mezipamětí).
  import { archive, type ArchivedGame } from '../lib/archive.svelte';
  import { ulohy } from '../lib/plural';
  import { summarizeCached, scoreText, MIN_GAMES, type StructureRow } from '../lib/structures';
  import { STRUCTURES } from '../content/structures';
  import { MASTER_PLANS } from '../content/masterPlans';
  import { gamesWord } from '../lib/archiveList';

  const sum = $derived(summarizeCached(archive));
  const top = $derived(sum.rows.slice(0, 3));
  const rest = $derived(sum.rows.slice(3));
  const byId = $derived(new Map(archive.map((g) => [g.id, g])));

  /** kolik partií struktury je vidět (rozbalení „všechny“) */
  let shown = $state<Record<string, boolean>>({});
  const SHOW = 4;

  const fmt = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return `${day}. ${m}. ${y}`;
  };
  const outcome = { win: 'výhra', draw: 'remíza', loss: 'prohra' } as const;
  const color = (g: ArchivedGame) => (g.myColor === 'w' ? 'bílými' : 'černými');
  const plans = (id: string) => MASTER_PLANS.filter((p) => p.structure === id).length;
  /** hráčova strana byla častěji „vlastník“ struktury → jeho plány první */
  const mineFirst = (r: StructureRow) => r.mine >= r.theirs;
  const inGames = (n: number) => `v ${n} ${n === 1 ? 'partii' : 'partiích'}`;
</script>

<a class="back" href="#/trenink">← Trénink</a>
<section class="narrow structs">
  <h1>Moje typické pozice</h1>
  <p class="muted small">
    Podle pěšců po 12.–16. tahu tvých partií (z Mých partií včetně importovaných) poznám, do jaké typické struktury se partie
    dostala. Ke každé najdeš osvědčené plány pro obě strany.
  </p>

  {#if sum.usable < MIN_GAMES || !top.length}
    <div class="card empty">
      <h2>Zatím málo partií</h2>
      <p>
        Potřebuju aspoň {MIN_GAMES} partií delších než 12 tahů, které začínají ze základního postavení. V Mých partiích jich teď je
        {sum.usable}{sum.usable && !top.length ? ' a žádná z nich zatím nemá jednu z typických struktur' : ''}.
      </p>
      <p>Partie přibývají samy, když hraješ v aplikaci. Rychleji to půjde, když si nahraješ partie, které jsi hrál jinde:</p>
      <ul>
        <li><a href="#/trenink/import">Import z Lichess nebo Chess.com</a> – stačí zadat přezdívku.</li>
        <li><a href="#/trenink/import/vlastni">Vlastní partie</a> – zápis partie z turnaje nebo klubu.</li>
        <li><a href="#/hra">Zahrát partii</a> s trenérem nebo naostro.</li>
      </ul>
      <p class="muted small">Mezitím si plány v typických strukturách můžeš procvičit v úlohách <a href="#/trenink/najdi-plan">Plány mistrů</a>.</p>
    </div>
  {:else}
    <p class="lead">
      Nejčastěji hraješ pozice typu <strong>{STRUCTURES[top[0].id].name}</strong> ({gamesWord(top[0].games)}, výsledky
      {scoreText(top[0])}).
    </p>
    <p class="muted small">
      Posoudil jsem {gamesWord(sum.usable)}, typickou strukturu má {sum.classified}.
    </p>

    {#each top as r, i (r.id)}
      {@const s = STRUCTURES[r.id]}
      {@const list = r.ids.map((id) => byId.get(id)).filter((g): g is ArchivedGame => !!g)}
      {@const n = plans(r.id)}
      <article class="card struct" data-structure={r.id}>
        <h2><span class="rank">{i + 1}.</span> {s.name}</h2>
        <p class="stat">
          {gamesWord(r.games)} · výsledky <strong>{scoreText(r)}</strong>
        </p>
        <p class="muted small">{s.def}</p>

        {#if s.ownerLabel && s.otherLabel && s.otherPlans}
          {@const blocks = [
            { label: s.ownerLabel, plans: s.ownerPlans, n: r.mine },
            { label: s.otherLabel, plans: s.otherPlans, n: r.theirs },
          ]}
          {#each mineFirst(r) ? blocks : [blocks[1], blocks[0]] as b}
            <div class="plans">
              <h3>{b.label}{#if b.n}{' '}<span class="muted small">· tvoje strana {inGames(b.n)}</span>{/if}</h3>
              <ul>
                {#each b.plans as t}<li>{t}</li>{/each}
              </ul>
            </div>
          {/each}
        {:else}
          <div class="plans">
            <h3>Typické plány</h3>
            <ul>
              {#each s.ownerPlans as t}<li>{t}</li>{/each}
            </ul>
          </div>
        {/if}

        <h3>Tvoje partie</h3>
        <ul class="games">
          {#each shown[r.id] ? list : list.slice(0, SHOW) as g (g.id)}
            <li>
              <a href="#/partie/{g.id}">{fmt(g.date)} · {color(g)} proti {g.opponent}</a>
              <span class="res {g.outcome}">{outcome[g.outcome]}</span>
            </li>
          {/each}
        </ul>
        {#if list.length > SHOW && !shown[r.id]}
          <button class="link" onclick={() => (shown = { ...shown, [r.id]: true })}>Zobrazit všech {list.length}</button>
        {/if}

        <h3>Procvič si</h3>
        <ul class="links">
          {#each s.links as l}
            <li>
              <a href={l.href}>{l.label}</a>{#if l.href.startsWith('#/trenink/najdi-plan/')}{' '}<span class="muted small">({n} {ulohy(n)})</span>{/if}
            </li>
          {/each}
        </ul>
      </article>
    {/each}

    {#if rest.length}
      <div class="card">
        <h2>Další struktury</h2>
        <ul class="muted">
          {#each rest as r}<li>{STRUCTURES[r.id].name}: {gamesWord(r.games)}, {scoreText(r)}</li>{/each}
        </ul>
      </div>
    {/if}
  {/if}
</section>

<style>
  .structs {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  h1 {
    margin: 0;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-md);
  }
  h3 {
    margin: 0.8rem 0 0.3rem;
    font-size: var(--fs-base);
  }
  p {
    margin: 0 0 0.4rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .lead {
    font-size: var(--fs-base);
  }
  .rank {
    color: var(--accent);
  }
  .stat {
    font-variant-numeric: tabular-nums;
  }
  ul {
    margin: 0;
    padding-left: 1.1rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
  }
  .empty ul {
    margin-bottom: 0.6rem;
  }
  .plans h3 {
    font-size: var(--fs-base);
  }
  .games {
    list-style: none;
    padding: 0;
  }
  .games li {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    align-items: baseline;
  }
  .games a {
    min-width: 0;
    overflow-wrap: anywhere;
    /* odkazy pod sebou: dost velký cíl pro prst */
    padding-block: 0.55rem;
  }
  .links {
    gap: 0.6rem;
  }
  .res {
    white-space: nowrap;
    font-size: var(--fs-sm);
  }
  .res.win {
    color: var(--good);
  }
  .res.loss {
    color: var(--bad);
  }
  .res.draw {
    color: var(--muted);
  }
</style>
