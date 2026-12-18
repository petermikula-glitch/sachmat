<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { api, identity, register, myTurn, resultText, updateBadge, MOVE_LIMITS, TIME_CONTROLS, clockLabel, type OnlineGame, type Friend } from '../lib/online';
  import Icon from '../components/Icon.svelte';
  import { go } from '../lib/store.svelte';
  import OnlineGameView from './OnlineGame.svelte';
  import PushCard from '../components/PushCard.svelte';

  let { id }: { id?: string } = $props();

  let me = $state(identity());
  let name = $state(identity()?.name ?? '');
  let games = $state<OnlineGame[]>([]);
  let loading = $state(false);
  let error = $state('');
  let code = $state('');
  let newColor = $state<'w' | 'b' | 'random'>('random');
  let newLimit = $state<number | null>(Number(localStorage.getItem('sachmat.moveLimit')) || null);
  const savedClock = localStorage.getItem('sachmat.clock');
  let newMode = $state<'corr' | 'clock'>(savedClock ? 'clock' : 'corr');
  let newClock = $state(TIME_CONTROLS.some((t) => t.id === savedClock) ? savedClock! : '10+5');
  let busy = $state(false);
  let editName = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let friends = $state<Friend[]>([]);
  let meRating = $state<{ rating: number; ratedGames: number } | null>(null);
  /** komu posíláme výzvu (id hráče) */
  let challengeTo = $state<string | null>(null);

  async function saveName() {
    if (!name.trim()) return;
    busy = true;
    error = '';
    try {
      me = await register(name.trim());
      editName = false;
      refresh();
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  async function refresh() {
    if (!me || id) return;
    loading = true;
    try {
      games = await api.myGames();
      updateBadge(games);
      error = '';
      api
        .friends()
        .then((f) => {
          friends = f.friends;
          meRating = { rating: f.me.rating, ratedGames: f.me.ratedGames };
        })
        .catch(() => {});
    } catch (e) {
      error = (e as Error).message;
    }
    loading = false;
  }

  async function create() {
    busy = true;
    error = '';
    try {
      localStorage.setItem('sachmat.moveLimit', String(newLimit ?? ''));
      if (newMode === 'clock') localStorage.setItem('sachmat.clock', newClock);
      else localStorage.removeItem('sachmat.clock');
      const g = await api.create(
        newColor,
        newMode === 'clock' ? null : newLimit,
        newMode === 'clock' ? newClock : null,
        challengeTo ?? undefined,
      );
      challengeTo = null;
      go(`/online/${g.id}`);
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  function joinByCode() {
    const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 6) {
      error = 'Kód partie má 6 znaků.';
      return;
    }
    go(`/online/${c}`);
  }

  function opponent(g: OnlineGame) {
    const o = g.myColor === 'w' ? g.black : g.white;
    if (o) return o.name;
    if (g.invited && !g.invited.me) return `výzva: ${g.invited.name}`;
    return 'čeká se na soupeře';
  }

  async function accept(g: OnlineGame) {
    busy = true;
    try {
      await api.join(g.id);
      go(`/online/${g.id}`);
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  async function decline(g: OnlineGame) {
    busy = true;
    try {
      await api.cancel(g.id);
      refresh();
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  const partie = (n: number) => (n >= 1 && n <= 4 ? 'partie' : 'partií');

  function challenge(f: Friend) {
    challengeTo = f.id;
    document.getElementById('nova-partie')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const challengeName = $derived(friends.find((f) => f.id === challengeTo)?.name ?? null);
  const incoming = $derived(games.filter((g) => g.status === 'waiting' && g.invited?.me));
  const board = $derived(
    meRating && me
      ? [
          { id: me.id, name: me.name, rating: meRating.rating, games: meRating.ratedGames, me: true },
          ...friends.map((f) => ({ id: f.id, name: f.name, rating: f.rating, games: f.ratedGames, me: false })),
        ].sort((a, b) => b.rating - a.rating)
      : [],
  );

  onMount(() => {
    refresh();
    timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 15000);
  });
  onDestroy(() => clearInterval(timer));

  const waitingTurn = $derived(games.filter(myTurn));
  const listed = $derived(games.filter((g) => !(g.status === 'waiting' && g.invited?.me)));
</script>

{#if !me || editName}
  <section class="narrow">
    <h1>Online hra s přáteli</h1>
    <div class="card">
      <p>Zahraj si s kamarády, kteří mají aplikaci taky. Nepotřebuješ účet – stačí přezdívka.</p>
      <form
        onsubmit={(e) => {
          e.preventDefault();
          saveName();
        }}
      >
        <label class="field">
          Tvoje přezdívka
          <input bind:value={name} maxlength="24" autocomplete="nickname" placeholder="např. Petr" required />
        </label>
        <button class="primary" disabled={busy || !name.trim()}>{me ? 'Uložit' : 'Pokračovat'}</button>
      </form>
      {#if error}<p class="err">{error}</p>{/if}
    </div>
  </section>
{:else if id}
  {#key id}
    <OnlineGameView gameId={id} />
  {/key}
{:else}
  <section class="narrow">
    <h1>Online hra s přáteli</h1>
    <p class="muted">
      Hraješ jako <strong>{me.name}</strong>
      <button class="link" onclick={() => (editName = true)}>změnit</button>
      {#if meRating}· rating <strong>{meRating.rating}</strong>{#if meRating.ratedGames < 10}<span class="small">?</span>{/if}{/if}
    </p>

    {#each incoming as g (g.id)}
      <div class="card challenge-in">
        <h2><Icon name="bolt" size={20} /> {(g.myColor === 'w' ? g.black : g.white)?.name ?? 'Kamarád'} tě vyzývá</h2>
        <p class="muted small">
          {g.clock ? `Na hodiny ${clockLabel(g.clock)}` : 'Bez spěchu'} · budeš hrát {g.white ? 'černými' : g.black ? 'bílými' : 'náhodnou barvou'}
        </p>
        <div class="row">
          <button class="primary" disabled={busy} onclick={() => accept(g)}>Přijmout</button>
          <button disabled={busy} onclick={() => decline(g)}>Odmítnout</button>
        </div>
      </div>
    {/each}

    {#if friends.length}
      <div class="card">
        <h2><Icon name="users" size={20} /> Přátelé</h2>
        <ul class="friends">
          {#each friends as f (f.id)}
            <li>
              <span class="dot" class:on={f.online} title={f.online ? 'online' : 'offline'}></span>
              <span class="fname">
                <strong>{f.name}</strong>
                <span class="muted small">
                  {f.rating}{f.ratedGames < 10 ? '?' : ''} · skóre {f.myScore}:{f.oppScore} ({f.games} {partie(f.games)})
                </span>
              </span>
              {#if f.liveGame}
                <a class="button small-btn" href="#/online/{f.liveGame}"><Icon name="eye" size={16} /> Sledovat</a>
              {/if}
              <button class="small-btn" onclick={() => challenge(f)}><Icon name="bolt" size={16} /> Vyzvat</button>
            </li>
          {/each}
        </ul>
      </div>

      <div class="card">
        <h2><Icon name="trophy" size={20} /> Žebříček</h2>
        <ol class="board">
          {#each board as r, i (r.id)}
            <li class:me={r.me}>
              <span class="pos">{i + 1}.</span>
              <span class="bname">{r.name}{r.me ? ' (ty)' : ''}</span>
              <span class="muted small">{r.games} {partie(r.games)}</span>
              <strong>{r.rating}</strong>
            </li>
          {/each}
        </ol>
        <p class="muted small">Rating se počítá z dokončených online partií (Elo). Otazník = zatím málo partií.</p>
      </div>
    {/if}

    <div class="card" id="nova-partie">
      <h2>{challengeName ? `Výzva pro ${challengeName}` : 'Nová partie'}</h2>
      {#if challengeName}
        <p class="muted small">
          {challengeName} dostane upozornění a partii uvidí v seznamu.
          <button class="link" onclick={() => (challengeTo = null)}>zrušit výzvu</button>
        </p>
      {/if}
      <fieldset>
        <legend class="muted">Hraju za</legend>
        <div class="seg">
          <label><input type="radio" bind:group={newColor} value="w" /> Bílé</label>
          <label><input type="radio" bind:group={newColor} value="b" /> Černé</label>
          <label><input type="radio" bind:group={newColor} value="random" /> Náhodně</label>
        </div>
      </fieldset>
      <fieldset>
        <legend class="muted">Tempo partie</legend>
        <div class="seg">
          <label><input type="radio" bind:group={newMode} value="corr" /> 📬 Bez spěchu</label>
          <label><input type="radio" bind:group={newMode} value="clock" /> ⏱ Na hodiny</label>
        </div>
      </fieldset>
      {#if newMode === 'clock'}
        <fieldset>
          <legend class="muted">Čas na partii + sekundy za tah</legend>
          <div class="seg">
            {#each TIME_CONTROLS as t}
              <label class="tc"><input type="radio" bind:group={newClock} value={t.id} /> <strong>{t.label}</strong> <span class="muted small">{t.kind}</span></label>
            {/each}
          </div>
          <p class="muted small hint">
            Např. 5 + 3 = každý má 5 minut na celou partii a za každý tah dostane 3 s navíc. Komu dojde čas, prohrává.
            Hraje se naživo, takže mějte oba aplikaci otevřenou. Hodiny se spustí po prvním tahu obou hráčů.
          </p>
        </fieldset>
      {:else}
        <fieldset>
          <legend class="muted">Čas na jeden tah</legend>
          <div class="seg">
            {#each MOVE_LIMITS as l}
              <label><input type="radio" bind:group={newLimit} value={l.hours} /> {l.label}</label>
            {/each}
          </div>
        </fieldset>
      {/if}
      <button class="primary" onclick={create} disabled={busy}>
        {challengeName ? `Vyzvat ${challengeName}` : 'Vytvořit partii a pozvat kamaráda'}
      </button>
    </div>

    <div class="card">
      <h2>Mám kód od kamaráda</h2>
      <form
        class="joinrow"
        onsubmit={(e) => {
          e.preventDefault();
          joinByCode();
        }}
      >
        <input
          bind:value={code}
          maxlength="7"
          placeholder="např. K7MPQ2"
          aria-label="Kód partie"
          autocapitalize="characters"
          autocomplete="off"
          spellcheck="false"
        />
        <button class="primary" disabled={code.trim().length < 6}>Připojit se</button>
      </form>
    </div>

    {#if error}<p class="err">{error}</p>{/if}

    <PushCard />

    <div class="card">
      <h2>
        Moje partie
        {#if waitingTurn.length}<span class="chip turn">na tahu: {waitingTurn.length}</span>{/if}
      </h2>
      {#if loading && !games.length}
        <p class="muted">Načítám…</p>
      {:else if !listed.length}
        <p class="muted">Zatím žádné online partie.</p>
      {:else}
        <ul class="games">
          {#each listed as g (g.id)}
            <li>
              <a href="#/online/{g.id}" class:mine={myTurn(g)}>
                <span class="vs">
                  <strong>{opponent(g)}</strong>
                  <span class="muted small">
                    {g.myColor === 'w' ? 'hraješ bílými' : g.myColor === 'b' ? 'hraješ černými' : ''} · {g.moves.length} půltahů{#if g.clock}{' · '}⏱ {clockLabel(g.clock)}{/if}
                  </span>
                </span>
                <span class="state">
                  {#if g.status === 'waiting'}
                    <span class="chip">čeká na soupeře</span>
                  {:else if g.status === 'finished'}
                    <span class="chip">{resultText(g)}</span>
                  {:else if myTurn(g)}
                    <span class="chip turn">Jsi na tahu</span>
                  {:else}
                    <span class="chip">Táhne soupeř</span>
                  {/if}
                </span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <p class="muted small">
      V online partii trenér nenapovídá – je to férová hra. Po skončení si ale partii můžeš nechat od trenéra rozebrat.
      Partie nemají časový limit, takže můžete hrát i „korespondenčně“ během dne.
    </p>
  </section>
{/if}

<style>
  .narrow {
    max-width: 40rem;
    margin: 0 auto;
    display: grid;
    gap: 1rem;
  }
  h1 {
    margin-bottom: 0;
  }
  h2 {
    margin: 0 0 0.6rem;
    font-size: 1.1rem;
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .field {
    display: grid;
    gap: 0.35rem;
    margin-bottom: 0.8rem;
  }
  input:not([type='radio']) {
    font: inherit;
    padding: 0.5rem 0.7rem;
    border-radius: 8px;
    border: 1px solid var(--panel-2);
    background: var(--bg);
    color: var(--text);
  }
  .hint {
    margin: 0.5rem 0 0;
  }
  .tc .small {
    font-size: 0.75rem;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0 0 0.75rem;
  }
  .seg {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .seg label {
    background: var(--panel-2);
    padding: 0 0.8rem;
    border-radius: 999px;
    gap: 0.35rem;
  }
  .joinrow {
    display: flex;
    gap: 0.5rem;
  }
  .joinrow input {
    flex: 1;
    min-width: 0;
    text-transform: uppercase;
    letter-spacing: 0.15em;
    font-weight: 600;
  }
  .games {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.4rem;
  }
  .games a {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6rem 0.7rem;
    border-radius: 8px;
    background: var(--panel-2);
    color: inherit;
    text-decoration: none;
    min-block-size: 48px;
    border: 1px solid transparent;
  }
  .games a.mine {
    border-color: var(--accent);
  }
  .vs {
    display: grid;
  }
  .turn {
    background: var(--accent);
    color: #1c1a17;
    font-weight: 600;
  }
  .err {
    color: #ff8787;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .challenge-in {
    border: 1px solid var(--accent);
  }
  .friends,
  .board {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.35rem;
  }
  .friends li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0.5rem;
    border-radius: 8px;
    background: var(--panel-2);
  }
  .fname {
    display: grid;
    flex: 1;
    min-width: 0;
  }
  .dot {
    inline-size: 0.6rem;
    block-size: 0.6rem;
    border-radius: 50%;
    background: var(--muted, #888);
    opacity: 0.5;
    flex: none;
  }
  .dot.on {
    background: #51cf66;
    opacity: 1;
  }
  .small-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.35rem 0.6rem;
    min-block-size: 40px;
    font-size: 0.85rem;
  }
  .board li {
    display: grid;
    grid-template-columns: 2rem 1fr auto auto;
    gap: 0.5rem;
    align-items: center;
    padding: 0.35rem 0.5rem;
    border-radius: 8px;
  }
  .board li.me {
    background: var(--panel-2);
  }
  .pos {
    color: var(--muted, #888);
  }
  .small {
    font-size: 0.85rem;
  }
</style>
