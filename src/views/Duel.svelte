<script lang="ts">
  // Souboj v úlohách: ty a kamarád dostanete stejných deset úloh. Kdo jich vyřeší víc (při shodě rychleji), vyhrává.
  import { onDestroy } from 'svelte';
  import PuzzleRunner from '../components/PuzzleRunner.svelte';
  import { api, identity, ApiError, type Duel, type Friend } from '../lib/online';
  import { loadBasePuzzles, type Puzzle } from '../content/puzzles';
  import { pickDuelPuzzles, duelVerdict, clock, DUEL_SIZE } from '../lib/duel';
  import { stats, persist } from '../lib/store.svelte';
  import { keepAwake } from '../lib/device';

  let { id }: { id?: string } = $props();

  const me = identity();
  let duel = $state<Duel | null>(null);
  let list = $state<Duel[]>([]);
  let friends = $state<Friend[]>([]);
  let invite = $state('');
  let error = $state('');
  let busy = $state(false);
  let copied = $state(false);

  // průběh řešení (ukládá se, aby se dal souboj dokončit po návratu)
  const RUN = 'sachmat.duelRun';
  interface Run {
    id: string;
    answers: boolean[];
    ms: number;
  }
  let puzzles = $state<Puzzle[]>([]);
  let answers = $state<boolean[]>([]);
  let spent = $state(0);
  let running = $state(false);
  let answered = $state(false);

  function loadRun(duelId: string): Run | null {
    try {
      const r = JSON.parse(localStorage.getItem(RUN) ?? 'null') as Run | null;
      return r && r.id === duelId && Array.isArray(r.answers) ? r : null;
    } catch {
      return null;
    }
  }

  const link = $derived(duel ? `${location.origin}/#/online/s/${duel.id}` : '');
  const cur = $derived(running ? puzzles[answers.length - (answered ? 1 : 0)] : undefined);
  const name = $derived(duel?.opponent?.name ?? 'Soupeř');

  async function refresh() {
    error = '';
    try {
      if (id) duel = await api.duel(id);
      else {
        [list, friends] = await Promise.all([api.duels(), api.friends().then((f) => f.friends).catch(() => [])]);
      }
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Nepodařilo se načíst souboj.';
    }
  }

  $effect(() => {
    void id;
    duel = null;
    running = false;
    if (me) void refresh();
  });

  // čekání na soupeře: občas se podívat, jestli už má hotovo
  const poll = setInterval(() => {
    if (id && duel && duel.mine && !duel.finished && document.visibilityState === 'visible') void refresh();
  }, 20_000);
  onDestroy(() => clearInterval(poll));

  async function create() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const all = await loadBasePuzzles();
      const picked = pickDuelPuzzles(all, stats.puzzleRating || 1200);
      if (picked.length < DUEL_SIZE) throw new ApiError(0, 'Úlohy se nepodařilo načíst. Zkus to s připojením.');
      const d = await api.createDuel(picked.map((p) => p.id), stats.puzzleRating || 1200, invite || undefined);
      location.hash = `#/online/s/${d.id}`;
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Souboj se nepodařilo založit.';
    } finally {
      busy = false;
    }
  }

  async function join() {
    if (!duel || busy) return;
    busy = true;
    try {
      duel = await api.joinDuel(duel.id);
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Připojení se nepovedlo.';
    } finally {
      busy = false;
    }
  }

  let release: (() => void) | undefined;
  async function start() {
    if (!duel) return;
    error = '';
    const all = await loadBasePuzzles();
    const byId = new Map(all.map((p) => [p.id, p]));
    const found = duel.puzzles.map((x) => byId.get(x)).filter((p): p is Puzzle => !!p);
    if (found.length !== duel.puzzles.length) {
      error = 'Některé úlohy tohoto souboje v tomto zařízení chybí. Zkus to s připojením k internetu a aktuální verzí aplikace.';
      return;
    }
    puzzles = found;
    const saved = loadRun(duel.id);
    answers = saved?.answers.slice(0, DUEL_SIZE) ?? [];
    spent = saved?.ms ?? 0;
    answered = false;
    running = true;
    release = keepAwake();
    if (answers.length >= DUEL_SIZE) void submit();
  }
  onDestroy(() => release?.());

  function onresult(ok: boolean, ms: number) {
    if (answered) return;
    answered = true;
    answers = [...answers, ok];
    spent += Math.max(0, Math.min(ms, 15 * 60_000));
    if (duel) persist(RUN, { id: duel.id, answers, ms: spent } satisfies Run);
  }

  function next() {
    answered = false;
    if (answers.length >= DUEL_SIZE) void submit();
  }

  async function submit() {
    if (!duel || busy) return;
    busy = true;
    error = '';
    try {
      duel = await api.duelResult(duel.id, answers, spent);
      running = false;
      release?.();
      localStorage.removeItem(RUN);
    } catch (e) {
      // výsledek už na serveru je (např. odesláno z jiného zařízení) → jen načíst
      if (e instanceof ApiError && e.status === 409) {
        running = false;
        localStorage.removeItem(RUN);
        await refresh();
      } else error = e instanceof ApiError ? `${e.message} Výsledek máš uložený, zkus to znovu.` : 'Odeslání se nepovedlo. Výsledek máš uložený, zkus to znovu.';
    } finally {
      busy = false;
    }
  }

  async function share() {
    const text = `Souboj v úlohách na Šachmatu: stejných ${DUEL_SIZE} úloh, kdo jich vyřeší víc?`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Souboj v úlohách', text, url: link });
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 2500);
    } catch {
      error = `Odkaz se nepodařilo zkopírovat: ${link}`;
    }
  }

  const statusOf = (d: Duel) =>
    d.finished
      ? d.winner === 1
        ? 'výhra'
        : d.winner === -1
          ? 'prohra'
          : 'nerozhodně'
      : !d.mine
        ? d.role === 'guest'
          ? 'výzva pro tebe'
          : 'jsi na řadě'
        : d.opponent
          ? 'čeká se na soupeře'
          : 'čeká na kamaráda';
</script>

{#if !me}
  <section class="narrow">
    <a class="back" href="#/online">← Online</a>
    <h1>Souboj v úlohách</h1>
    <div class="card">
      <p>K souboji potřebuješ přezdívku, pod kterou tě kamarád uvidí.</p>
      <a class="button primary" href="#/online">Zvolit přezdívku v Online</a>
    </div>
  </section>
{:else if running && cur}
  <a class="back" href="#/online/s" onclick={() => (running = false)}>← Přerušit (rozdělané se uloží)</a>
  {#key cur.id}
    <PuzzleRunner puzzle={cur} hints={false} explain={false} {onresult} onnext={next} nextLabel={answers.length >= DUEL_SIZE ? 'Odevzdat výsledek →' : 'Další úloha →'}>
      {#snippet header()}
        <p class="muted small duel-head">Souboj · úloha {Math.min(answers.length + (answered ? 0 : 1), DUEL_SIZE)} z {DUEL_SIZE} · správně {answers.filter(Boolean).length} · jeden pokus na úlohu</p>
      {/snippet}
    </PuzzleRunner>
  {/key}
  {#if error}<p class="bad-text" role="alert">{error} <button class="link" onclick={submit}>Zkusit znovu</button></p>{/if}
{:else if id}
  <section class="narrow">
    <a class="back" href="#/online/s">← Souboje</a>
    <h1>Souboj v úlohách</h1>
    {#if !duel}
      <p class="muted">{error || 'Načítám…'}</p>
    {:else}
      <div class="card">
        <p>
          Stejných {DUEL_SIZE} úloh pro oba, od lehčích po těžší. Na každou máš jeden pokus, bez nápověd. Vyhrává, kdo jich vyřeší víc; při shodě
          rozhoduje čas.
        </p>
        <p class="muted small">Soupeř: <strong>{duel.opponent ? duel.opponent.name : duel.role === 'guest' ? '?' : 'zatím nikdo – pošli odkaz kamarádovi'}</strong></p>
        {#if duel.role === 'guest'}
          <button class="primary" disabled={busy} onclick={join}>Přijmout souboj</button>
        {:else if !duel.mine}
          <div class="row">
            <button class="primary" onclick={start}>{loadRun(duel.id)?.answers.length ? `Pokračovat (úloha ${loadRun(duel.id)!.answers.length + 1})` : 'Začít řešit'}</button>
            {#if duel.role === 'creator' && !duel.opponent}<button onclick={share}>{copied ? 'Odkaz zkopírován ✓' : 'Poslat odkaz kamarádovi'}</button>{/if}
          </div>
          {#if duel.theirsDone}<p class="muted small">{name} už má hotovo. Výsledek uvidíš, až odevzdáš svůj.</p>{/if}
        {:else}
          <div class="res">
            <div>
              <strong>Ty</strong>
              <span class="score">{duel.mine.solved} / {DUEL_SIZE}</span>
              <span class="muted small">{clock(duel.mine.ms)}</span>
              <span class="dots" aria-label="Tvoje úlohy">{#each duel.mine.answers as a}<span class:on={a}></span>{/each}</span>
            </div>
            {#if duel.theirs}
              <div>
                <strong>{name}</strong>
                <span class="score">{duel.theirs.solved} / {DUEL_SIZE}</span>
                <span class="muted small">{clock(duel.theirs.ms)}</span>
                <span class="dots" aria-label="Úlohy soupeře">{#each duel.theirs.answers as a}<span class:on={a}></span>{/each}</span>
              </div>
            {/if}
          </div>
          {#if duel.theirs}
            <p class={duel.winner === 1 ? 'good-text' : duel.winner === -1 ? 'bad-text' : ''}><strong>{duelVerdict(duel.mine, duel.theirs, name)}</strong></p>
            <a class="button primary" href="#/online/s">Nový souboj</a>
          {:else}
            <p class="muted">{duel.opponent ? `Čeká se na hráče ${name}. Dám ti vědět upozorněním, až dohraje.` : 'Zatím se nikdo nepřidal.'}</p>
            <div class="row">
              {#if !duel.opponent}<button class="primary" onclick={share}>{copied ? 'Odkaz zkopírován ✓' : 'Poslat odkaz kamarádovi'}</button>{/if}
              <button onclick={refresh}>Obnovit</button>
            </div>
          {/if}
        {/if}
        {#if error}<p class="bad-text" role="alert">{error}</p>{/if}
      </div>
    {/if}
  </section>
{:else}
  <section class="narrow">
    <a class="back" href="#/online">← Online</a>
    <h1>Souboj v úlohách</h1>
    <div class="card">
      <p>Ty a kamarád dostanete stejných {DUEL_SIZE} úloh kolem tvého ratingu ({stats.puzzleRating || 1200}). Každý řeší, kdy má čas. Kdo jich dá víc, vyhrává.</p>
      {#if friends.length}
        <label class="field">
          <span>Koho vyzvat</span>
          <select bind:value={invite}>
            <option value="">Kohokoli – pošlu odkaz</option>
            {#each friends as f}<option value={f.id}>{f.name}</option>{/each}
          </select>
        </label>
      {/if}
      <button class="primary" disabled={busy} onclick={create}>{busy ? 'Zakládám…' : 'Nový souboj'}</button>
      {#if error}<p class="bad-text" role="alert">{error}</p>{/if}
    </div>
    {#if list.length}
      <div class="card">
        <h2>Moje souboje</h2>
        <ul class="list">
          {#each list as d}
            <li>
              <a href="#/online/s/{d.id}">
                <span><strong>{d.opponent?.name ?? 'Bez soupeře'}</strong> <span class="muted small">· {new Date(d.createdAt).toLocaleDateString('cs-CZ')}</span></span>
                <span class="chip" class:ok={d.winner === 1} class:todo={!d.mine}>{statusOf(d)}{d.mine && d.theirs ? ` ${d.mine.solved}:${d.theirs.solved}` : ''}</span>
              </a>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </section>
{/if}

<style>
  .duel-head {
    margin: 0 0 0.4rem;
  }
  .res {
    display: grid;
    gap: 0.7rem;
    margin: 0.6rem 0;
  }
  .res > div {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: baseline;
    gap: 0.2rem 0.7rem;
  }
  .score {
    font-family: var(--font-display);
    font-size: var(--fs-lg);
    font-weight: 600;
  }
  .dots {
    grid-column: 1 / -1;
    display: flex;
    gap: 0.3rem;
  }
  .dots span {
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    background: color-mix(in srgb, var(--bad) 55%, transparent);
  }
  .dots span.on {
    background: var(--good);
  }
  .list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.3rem;
  }
  .list a {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.2rem;
    min-height: 44px;
    text-decoration: none;
    color: inherit;
    border-bottom: 1px solid var(--line);
  }
  .chip.todo {
    background: var(--accent);
    color: var(--on-accent);
  }
</style>
