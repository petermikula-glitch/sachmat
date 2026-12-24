<script lang="ts">
  import { shareWithImage } from '../lib/shareImage';
  import { estimateRating } from '../lib/level';
  import { levelInput } from '../lib/profileData.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { api, identity, register, points, eventUrl, rankLabel, MOVE_LIMITS, type OnlineEvent } from '../lib/online';
  import { go } from '../lib/store.svelte';
  import Icon from '../components/Icon.svelte';

  let { id }: { id: string } = $props();

  let me = $state(identity());
  let nick = $state('');
  let ev = $state<OnlineEvent | null>(null);
  let error = $state('');
  let busy = $state(false);
  let copied = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  async function signUp(e: SubmitEvent) {
    e.preventDefault();
    if (!nick.trim()) return;
    busy = true;
    try {
      me = await register(nick.trim(), seedStrength());
      error = '';
      await load();
    } catch (err) {
      error = (err as Error).message;
    }
    busy = false;
  }

  async function load() {
    if (!me) return;
    try {
      ev = await api.event(id);
      error = '';
    } catch (e) {
      error = (e as Error).message;
    }
  }

  async function act(action: 'join' | 'start' | 'leave') {
    busy = true;
    try {
      ev = await api.eventAction(id, action);
      // v zápase po přijetí rovnou do první partie
      if (action === 'join' && ev.kind === 'match') {
        const g = ev.games.find((x) => x.mine && x.status === 'active');
        if (g) go(`/online/${g.id}`);
      }
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  async function cancel() {
    busy = true;
    try {
      await api.cancelEvent(id);
      go('/online');
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  async function share() {
    if (!ev) return;
    const url = eventUrl(ev.id);
    const text = ev.kind === 'match' ? `Zahrajeme si zápas v Šachmatu? ${ev.name}` : `Přidej se do turnaje „${ev.name}“ v Šachmatu!`;
    if ((await shareWithImage(ev.kind === 'match' ? 'pozvanka' : 'turnaj', { title: ev.name, text, url })) === 'copied') {
      copied = true;
      setTimeout(() => (copied = false), 2000);
    }
  }

  const tempo = $derived(
    ev ? (ev.clock ? `na hodiny ${ev.clock.replace('+', ' + ')}` : (MOVE_LIMITS.find((m) => m.hours === ev!.moveLimitHours)?.label ?? 'bez limitu') + ' na tah') : '',
  );
  const STATUS = { open: 'Čeká na hráče', active: 'Hraje se', finished: 'Dohráno' } as const;
  const rounds = $derived(ev ? [...new Set(ev.games.map((g) => g.round))] : []);
  /** výsledek partie z pohledu bílého pro křížovou tabulku */
  function cell(rowId: string, colId: string): string {
    if (!ev) return '';
    if (rowId === colId) return '×';
    const g = ev.games.find((x) => (x.white.id === rowId && x.black.id === colId) || (x.white.id === colId && x.black.id === rowId));
    if (!g || !g.result) return g ? '·' : '';
    if (g.result === '1/2-1/2') return '½';
    const whiteWon = g.result === '1-0';
    return (g.white.id === rowId) === whiteWon ? '1' : '0';
  }
  function resultLabel(r: string | null, status: string) {
    if (!r) return status === 'active' ? 'hraje se' : '–';
    return r === '1/2-1/2' ? '½ : ½' : r.replace('-', ' : ');
  }

  onMount(() => {
    load();
    timer = setInterval(() => {
      // dohraný zápas nebo turnaj se už nemění – není proč se ptát dál
      if (document.visibilityState === 'visible' && ev?.status !== 'finished') load();
    }, 10000);
  });
  onDestroy(() => clearInterval(timer));
  /** odhad síly pro výchozí online rating nového hráče (jen když už nějaký odhad je) */
  function seedStrength(): number | undefined {
    const e = estimateRating(levelInput());
    return e.confidence > 0 ? e.rating : undefined;
  }
</script>

<section class="event">
  <a class="back" href="#/online">← Online</a>
  {#if !me}
    <div class="card">
      <h1>Pozvánka do zápasu nebo turnaje</h1>
      <p class="muted">Abys mohl(a) hrát, zvol si přezdívku. Registrace není potřeba.</p>
      <form class="signup" onsubmit={signUp}>
        <label class="field">
          Tvoje přezdívka
          <input bind:value={nick} maxlength="24" autocomplete="nickname" placeholder="např. Petr" required />
        </label>
        <button class="primary" disabled={busy || !nick.trim()}>Pokračovat</button>
      </form>
      {#if error}<p class="bad-text">{error}</p>{/if}
    </div>
  {:else if error && !ev}
    <div class="card"><p class="bad-text">{error}</p></div>
  {:else if !ev}
    <p class="muted">Načítám…</p>
  {:else}
    <header class="card head">
      <span class="ico"><Icon name={ev.kind === 'match' ? 'users' : 'trophy'} size={26} /></span>
      <div>
        <span class="eyebrow">{ev.kind === 'match' ? `Zápas na ${ev.gamesCount} partie` : 'Turnaj každý s každým'}</span>
        <h1>{ev.name}</h1>
        <span class="muted small">{tempo} · kód <strong>{ev.id}</strong></span>
      </div>
      <span class="chip" class:turn={ev.status === 'active'}>{STATUS[ev.status]}</span>
    </header>

    {#if error}<p class="bad-text">{error}</p>{/if}

    {#if ev.status === 'open'}
      <div class="card">
        {#if !ev.joined}
          {#if ev.invited && !ev.invited.me}
            <p>Tahle výzva je pro hráče {ev.invited.name}.</p>
          {:else}
            <p>
              {ev.kind === 'match'
                ? `${ev.players[0]?.name ?? 'Kamarád'} tě vyzývá na zápas na ${ev.gamesCount} partie. Barvy se v každé partii střídají.`
                : `Přidej se do turnaje. Hraje každý s každým jednu partii, všechny najednou.`}
            </p>
            {#if me}
              <button class="primary" disabled={busy} onclick={() => act('join')}>
                {ev.kind === 'match' ? 'Přijmout zápas' : 'Přihlásit se'}
              </button>
              {#if ev.invited?.me}<button disabled={busy} onclick={cancel}>Odmítnout</button>{/if}
            {:else}
              <a class="button primary" href="#/online">Nejdřív si zvol přezdívku</a>
            {/if}
          {/if}
        {:else}
          <p>
            {ev.kind === 'match'
              ? ev.invited
                ? `Výzva odeslána hráči ${ev.invited.name}. Zápas začne, jakmile ji přijme.`
                : 'Pošli kamarádovi odkaz nebo kód. Zápas začne, jakmile se připojí.'
              : `Přihlášeno ${ev.players.length} z 8 hráčů. Pozvi kamarády odkazem nebo kódem.`}
          </p>
          <div class="row">
            <button onclick={share}><Icon name="upload" size={18} /> {copied ? 'Odkaz zkopírován' : 'Sdílet pozvánku'}</button>
            {#if ev.isCreator && ev.kind === 'tournament'}
              <button class="primary" disabled={busy || ev.players.length < 3} onclick={() => act('start')}>
                Spustit turnaj{ev.players.length < 3 ? ' (min. 3 hráči)' : ''}
              </button>
            {/if}
            {#if ev.isCreator}<button class="link" disabled={busy} onclick={cancel}>Zrušit</button>
            {:else}<button class="link" disabled={busy} onclick={() => act('leave')}>Odhlásit se</button>{/if}
          </div>
        {/if}
      </div>
    {/if}

    {#if ev.kind === 'match' && ev.standings.length === 2}
      <div class="card score">
        {#each [...ev.standings].sort((a, b) => (a.id === ev!.players[0]?.id ? -1 : b.id === ev!.players[0]?.id ? 1 : 0)) as s, i}
          {#if i === 1}<span class="colon">:</span>{/if}
          <div class="side">
            <span class="pname">{s.name}{s.id === me?.id ? ' (ty)' : ''}</span>
            <strong>{points(s.points)}</strong>
          </div>
        {/each}
        {#if ev.status === 'finished'}
          <p class="final">
            {#if ev.standings[0].points > ev.standings[1].points}<Icon name="trophy" size={20} /> Zápas vyhrál(a) {ev.standings[0].name}{:else}Zápas skončil nerozhodně 🤝{/if}
          </p>
        {/if}
      </div>
    {:else if ev.kind === 'tournament' && ev.players.length}
      <div class="card">
        <h2><Icon name="trophy" size={20} /> {ev.status === 'open' ? 'Přihlášení hráči' : 'Tabulka'}</h2>
        <div class="table-wrap">
          <table class="cross">
            <thead>
              <tr>
                <th>#</th>
                <th class="name">Hráč</th>
                {#if ev.status !== 'open'}
                  {#each ev.standings as _, j}<th>{j + 1}</th>{/each}
                  <th>Body</th>
                  <th title="Sonneborn–Berger: pomocné hodnocení při rovnosti bodů">SB</th>
                {:else}
                  <th>Rating</th>
                {/if}
              </tr>
            </thead>
            <tbody>
              {#each ev.status === 'open' ? ev.players.map((p) => ({ ...p, points: 0, sb: 0 })) : ev.standings as s, i (s.id)}
                {@const first = ev.status === 'finished' && ((s as { rank?: number }).rank ?? i + 1) === 1}
                <tr class:me={s.id === me?.id} class:winner={first}>
                  <td class="rank">{#if first}<Icon name="trophy" size={18} label="vítěz" />{:else}{ev.status === 'open' ? i + 1 : rankLabel(ev.standings, i)}{/if}</td>
                  <td class="name">{s.name}</td>
                  {#if ev.status !== 'open'}
                    {#each ev.standings as o}<td class="c">{cell(s.id, o.id)}</td>{/each}
                    <td class="pts">{points(s.points)}</td>
                    <td class="muted">{s.sb.toFixed(1)}</td>
                  {:else}
                    <td>{s.rating}</td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if ev.status === 'finished' && ev.standings.filter((r, k) => (r.rank ?? k + 1) === 1).length > 1}
          <p class="muted small shared">Dělené 1. místo – body, pomocné hodnocení i vzájemné partie vyšly stejně.</p>
        {/if}
      </div>
    {/if}

    {#if ev.games.length}
      <div class="card">
        <h2>Partie</h2>
        {#each rounds as r}
          {#if ev.kind === 'tournament'}<h3 class="round">{r}. kolo</h3>{/if}
          <ul class="games">
            {#each ev.games.filter((g) => g.round === r) as g (g.id)}
              <li>
                <a href="#/online/{g.id}" class:mine={g.mine}>
                  <span class="muted small">{ev.kind === 'match' ? `${g.round}.` : ''}</span>
                  <span class="pl">♔ {g.white.name}</span>
                  <span class="res" class:live={g.status === 'active'}>{resultLabel(g.result, g.status)}</span>
                  <span class="pl right">{g.black.name} ♚</span>
                </a>
              </li>
            {/each}
          </ul>
        {/each}
      </div>
    {/if}
  {/if}
</section>

<style>
  .signup .field {
    display: grid;
    gap: 0.35rem;
    margin-bottom: 0.8rem;
  }
  .signup input {
    font: inherit;
    padding: 0.5rem 0.7rem;
    border-radius: 8px;
    border: 1px solid var(--panel-2);
    background: var(--bg);
    color: var(--text);
  }
  .event {
    max-width: 44rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.8rem;
  }
  .head > div {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.1rem;
  }
  .head h1 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  .head .ico {
    display: grid;
    place-items: center;
    width: 3rem;
    height: 3rem;
    border-radius: 14px;
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    color: var(--accent);
    flex: none;
  }
  .eyebrow {
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent);
    font-weight: 700;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0 0 0.5rem;
  }
  .score {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    text-align: center;
  }
  .score .side {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.2rem;
    min-width: 7rem;
  }
  .score strong {
    font-family: var(--font-display);
    font-size: var(--fs-2xl);
    line-height: 1;
  }
  .colon {
    font-size: var(--fs-xl);
    color: var(--muted);
  }
  .final {
    flex-basis: 100%;
    margin: 0.3rem 0 0;
    font-weight: 700;
  }
  .table-wrap {
    overflow-x: auto;
  }
  .cross {
    border-collapse: collapse;
    width: 100%;
    font-variant-numeric: tabular-nums;
  }
  .cross th,
  .cross td {
    padding: 0.35rem 0.4rem;
    text-align: center;
    border-bottom: 1px solid var(--panel-2);
  }
  .cross .name {
    text-align: left;
    white-space: nowrap;
  }
  .cross td.c {
    color: var(--muted);
  }
  .cross .rank {
    white-space: nowrap;
  }
  .shared {
    margin: 0.5rem 0 0;
  }
  .cross .pts {
    font-weight: 800;
  }
  .cross tr.me td {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .round {
    margin: 0.6rem 0 0.2rem;
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .games {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.25rem;
  }
  .games a {
    display: grid;
    grid-template-columns: auto 1fr auto 1fr;
    gap: 0.5rem;
    align-items: center;
    padding: 0.45rem 0.5rem;
    border-radius: 10px;
    color: inherit;
    text-decoration: none;
    min-block-size: 44px;
  }
  .games a:hover {
    background: var(--panel-2);
  }
  .games a.mine {
    background: color-mix(in srgb, var(--accent) 8%, transparent);
  }
  .pl {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .right {
    text-align: right;
  }
  .res {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: var(--panel-2);
    font-size: var(--fs-sm);
  }
  .res.live {
    color: var(--good);
  }
</style>
