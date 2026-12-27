<script lang="ts">
  import More from '../components/More.svelte';
  import Face from '../components/Face.svelte';
  import { AVATARS, avatarImage, themeImage } from '../lib/faces';
  import { estimateRating } from '../lib/level';
  import { levelInput } from '../lib/profileData.svelte';
  import { THEMATIC, thematicFen } from '../content/thematic';
  import { onMount, onDestroy, untrack } from 'svelte';
  import { api, identity, register, readOnlineCache, writeOnlineCache, myTurn, resultText, isAborted, savedMoveLimit, rankLabel, updateBadge, MOVE_LIMITS, TIME_CONTROLS, clockLabel, points, ApiError, type OnlineGame, type Friend, type OtherPlayer, type OnlineEvent } from '../lib/online';
  import Icon from '../components/Icon.svelte';
  import Illustration from '../components/Illustration.svelte';
  import { go, settings } from '../lib/store.svelte';
  import { history } from '../lib/training.svelte';
  import { tiltTrigger, TILT_ONLINE_NOTE } from '../lib/tilt';
  import { gate } from '../lib/attention.svelte';
  import OnlineGameView from './OnlineGame.svelte';
  import PushCard from '../components/PushCard.svelte';

  /** po prohře jen jemná poznámka – online partie s lidmi brána „nejdřív krátký rozbor“ nezdržuje (tilt.ts) */
  const tiltNote = $derived(settings.tiltGate !== false && !!tiltTrigger(history, Date.now(), gate.done));
  let { id, invite }: { id?: string; /** id hráče z odkazu s pozvánkou (#/online/p/<id>) */ invite?: string } = $props();

  let me = $state(identity());
  let name = $state(identity()?.name ?? '');
  // poslední známý stav se ukáže hned; server ho přepíše, jakmile odpoví (po delší pauze mu to chvíli trvá)
  const cached = identity() ? readOnlineCache() : null;
  let games = $state<OnlineGame[]>(cached?.games ?? []);
  let loading = $state(false);
  /** kdy byl zobrazený stav naposledy potvrzený serverem (null = čerstvý) */
  let staleSince = $state<number | null>(cached?.at ?? null);
  let error = $state('');
  /** poslední načtení selhalo, protože zařízení není připojené (ne chyba serveru) */
  let offline = $state(false);
  let code = $state('');
  let newColor = $state<'w' | 'b' | 'random'>('random');
  /** přátelská partie: rating nemění */
  let newFriendly = $state(false);
  /** tematická partie: id výchozí pozice ('' = normální partie) */
  let newTheme = $state('');
  const theme = $derived(THEMATIC.find((t) => t.id === newTheme));
  // výchozí čas na tah jsou 3 dny (partie bez limitu jde opustit a nikdy neskončí)
  let newLimit = $state<number | null>(savedMoveLimit(localStorage.getItem('sachmat.moveLimit')));
  const savedClock = localStorage.getItem('sachmat.clock');
  let newMode = $state<'corr' | 'clock'>(savedClock ? 'clock' : 'corr');
  let newClock = $state(TIME_CONTROLS.some((t) => t.id === savedClock) ? savedClock! : '10+5');
  let busy = $state(false);
  let editName = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let friends = $state<Friend[]>(cached?.friends ?? []);
  /** všichni ostatní registrovaní hráči (kdo se nenechal skrýt) a moje vlastní viditelnost */
  let others = $state<OtherPlayer[]>(cached?.others ?? []);
  let visible = $state(true);
  let listedLoaded = $state(false);
  let listedError = $state('');
  async function setListed(v: boolean) {
    const before = visible;
    visible = v;
    listedError = '';
    try {
      visible = (await api.setListed(v)).listed;
    } catch (e) {
      visible = before;
      listedError = (e as Error).message || 'Nepodařilo se uložit.';
    }
  }
  let meRating = $state<{ rating: number; ratedGames: number; ratingClock?: number; ratedClockGames?: number; avatar?: string | null } | null>(cached?.me ?? null);
  /** žebříček: partie bez spěchu, nebo na hodiny (každé má svůj rating) */
  let boardKind = $state<'slow' | 'clock'>('slow');
  let boardTouched = false;
  /** komu posíláme výzvu (id hráče) */
  let challengeTo = $state<string | null>(null);
  /** formát: jedna partie, zápas na více partií, turnaj */
  let newKind = $state<'game' | 'match' | 'tournament'>('game');
  let matchCount = $state(3);
  let tourName = $state('');
  let events = $state<OnlineEvent[]>(cached?.events ?? []);
  const saveCache = () => writeOnlineCache({ games: $state.snapshot(games), friends: $state.snapshot(friends), others: $state.snapshot(others), events: $state.snapshot(events), me: $state.snapshot(meRating) });

  async function saveName() {
    if (!name.trim()) return;
    busy = true;
    error = '';
    try {
      me = await register(name.trim(), seedStrength());
      editName = false;
      refresh();
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  // ---- pozvánka kamaráda: odkaz s mým id; kdo ho otevře a přijme, je se mnou spojený ----
  let inviteFrom = $state<{ id: string; name: string; avatar: string | null } | null>(null);
  let inviteState = $state<'none' | 'open' | 'accepted' | 'own' | 'bad'>('none');
  let inviteError = $state('');
  let inviteBusy = $state(false);
  $effect(() => {
    if (!invite) return;
    untrack(() => {
      inviteState = 'none';
      if (me?.id === invite) {
        inviteState = 'own';
        return;
      }
      api
        .inviteInfo(invite)
        .then((p) => {
          inviteFrom = p;
          inviteState = 'open';
        })
        .catch(() => (inviteState = 'bad'));
    });
  });
  async function acceptInvite() {
    if (!inviteFrom || !me) return;
    inviteBusy = true;
    inviteError = '';
    try {
      await api.acceptInvite(inviteFrom.id);
      inviteState = 'accepted';
      lastRefresh = 0;
      await refresh();
    } catch (e) {
      inviteError = (e as Error).message;
    }
    inviteBusy = false;
  }
  /** výzva hráči z pozvánky (v seznamu hráčů už je – pozvánka nás spojila) */
  function challengeInviter() {
    if (!inviteFrom) return;
    challenge(inviteFrom);
  }
  let shareNote = $state('');
  async function shareInvite() {
    if (!me) return;
    const url = `${location.origin}/#/online/p/${me.id}`;
    const text = `Zahraj si se mnou šachy v aplikaci Šachmat. Otevři odkaz, zvol si přezdívku a můžeme hrát.`;
    shareNote = '';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Šachmat – pozvánka', text, url });
        return;
      }
    } catch (e) {
      // sdílení zavřené hráčem není chyba; jinak zkusíme schránku
      if ((e as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      shareNote = 'Odkaz je zkopírovaný – pošli ho kamarádovi.';
    } catch {
      shareNote = url;
    }
  }

  let lastRefresh = 0;
  async function refresh() {
    if (!me || id) return;
    lastRefresh = Date.now();
    loading = true;
    try {
      games = await api.myGames();
      updateBadge(games);
      error = '';
      offline = false;
      staleSince = null;
      saveCache();
      api
        .events()
        .then((e) => ((events = e), saveCache()))
        .catch(() => {});
      api
        .friends()
        .then((f) => {
          friends = f.friends;
          others = f.others ?? [];
          visible = f.me.listed ?? true;
          listedLoaded = true;
          meRating = { rating: f.me.rating, ratedGames: f.me.ratedGames, ratingClock: f.me.ratingClock, ratedClockGames: f.me.ratedClockGames, avatar: f.me.avatar ?? null };
          // žebříček napoprvé ukáže ten druh partií, kterých mám víc
          if (!boardTouched) boardKind = (f.me.ratedClockGames ?? 0) > f.me.ratedGames ? 'clock' : 'slow';
          saveCache();
        })
        .catch(() => {});
    } catch (e) {
      offline = e instanceof ApiError && e.status === 0;
      // bez připojení místo červené hlášky klidný stav (níž); ostatní chyby zůstávají vidět
      error = offline ? '' : (e as Error).message;
    }
    loading = false;
  }

  async function create() {
    busy = true;
    error = '';
    try {
      localStorage.setItem('sachmat.moveLimit', String(newLimit ?? 'none'));
      if (newMode === 'clock') localStorage.setItem('sachmat.clock', newClock);
      else localStorage.removeItem('sachmat.clock');
      if (newKind !== 'game') {
        const clock = newKind === 'match' && newMode === 'clock' ? newClock : null;
        const ev = await api.createEvent({
          kind: newKind,
          name: newKind === 'tournament' ? tourName.trim() : undefined,
          gamesCount: matchCount,
          clock,
          moveLimitHours: clock ? null : newLimit,
          opponent: newKind === 'match' ? (challengeTo ?? undefined) : undefined,
        });
        challengeTo = null;
        go(`/online/z/${ev.id}`);
        busy = false;
        return;
      }
      const g = await api.create(
        newColor,
        newMode === 'clock' ? null : newLimit,
        newMode === 'clock' ? newClock : null,
        challengeTo ?? undefined,
        theme ? thematicFen(theme) : undefined,
        newFriendly,
      );
      challengeTo = null;
      go(`/online/${g.id}`);
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
  }

  async function joinByCode() {
    const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 6) {
      error = 'Kód partie má 6 znaků.';
      return;
    }
    // kód může patřit partii, nebo zápasu či turnaji
    try {
      await api.get(c);
      go(`/online/${c}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        try {
          await api.event(c);
          go(`/online/z/${c}`);
          return;
        } catch {
          /* ani zápas */
        }
      }
      error = (e as Error).message;
    }
  }

  const EV_STATUS = { open: 'čeká na hráče', active: 'hraje se', finished: 'dohráno' } as const;
  function eventLine(e: OnlineEvent): string {
    if (e.kind === 'match' && e.standings.length === 2) {
      const [x, y] = e.standings;
      return `${x.name} ${points(x.points)} : ${points(y.points)} ${y.name}`;
    }
    const pos = e.standings.findIndex((r) => r.id === me?.id);
    return `${e.players.length} hráčů${e.status !== 'open' && pos >= 0 ? ` · jsi ${rankLabel(e.standings, pos)} s ${points(e.standings[pos].points)} b.` : ''}`;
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

  /** Zablokovaný hráč mě nemůže vyzvat (partie, zápas, souboj, odveta); o blokování se nedozví. */
  async function setBlocked(f: { id: string; name: string }, blocked: boolean) {
    if (blocked && !confirm(`Zablokovat hráče ${f.name}? Nebude ti moct posílat výzvy. Rozehrané partie běží dál.`)) return;
    try {
      const r = await api.block(f.id, blocked);
      friends = r.friends;
      others = r.others ?? others;
      if (challengeTo === f.id) challengeTo = null;
      saveCache();
    } catch (e) {
      error = (e as Error).message;
    }
  }

  function challenge(f: { id: string }) {
    challengeTo = f.id;
    document.getElementById('nova-partie')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const challengeName = $derived(
    (friends.find((f) => f.id === challengeTo) ?? others.find((f) => f.id === challengeTo) ?? (inviteFrom?.id === challengeTo ? inviteFrom : undefined))?.name ?? null,
  );
  const incoming = $derived(games.filter((g) => g.status === 'waiting' && g.invited?.me));
  type Rated = { rating: number; ratedGames: number; ratingClock?: number; ratedClockGames?: number };
  /** „1250“, „1250 · ⏱ 1310?“ nebo jen „⏱ 1180?“ – rating bez spěchu a na hodiny (otazník = méně než 10 partií) */
  function ratingText(p: Rated): string {
    const slow = `${p.rating}${p.ratedGames < 10 ? '?' : ''}`;
    if (!p.ratedClockGames) return slow;
    const clock = `⏱\uFE0E ${p.ratingClock}${p.ratedClockGames < 10 ? '?' : ''}`;
    return p.ratedGames ? `${slow} · ${clock}` : clock;
  }
  // avatar: z odpovědi serveru; po výběru se ukáže hned a při chybě se vrátí původní
  let pickAvatar = $state(false);
  let avatarLocal = $state<string | null | undefined>(undefined);
  let avatarError = $state('');
  const myAvatar = $derived(avatarLocal !== undefined ? avatarLocal : (meRating?.avatar ?? null));
  async function chooseAvatar(id: string | null) {
    const before = myAvatar;
    avatarLocal = id;
    avatarError = '';
    try {
      await api.setAvatar(id);
      pickAvatar = false;
    } catch (e) {
      avatarLocal = before;
      avatarError = (e as Error).message || 'Avatar se nepodařilo uložit.';
    }
  }
  /** rating a počet partií podle zvoleného žebříčku */
  const pick = (p: { rating: number; ratedGames: number; ratingClock?: number; ratedClockGames?: number }) =>
    boardKind === 'clock' ? { rating: p.ratingClock ?? 1200, games: p.ratedClockGames ?? 0 } : { rating: p.rating, games: p.ratedGames };
  const board = $derived(
    meRating && me
      ? [
          { id: me.id, name: me.name, avatar: myAvatar, ...pick(meRating), me: true },
          ...friends.map((f) => ({ id: f.id, name: f.name, avatar: f.avatar ?? null, ...pick(f), me: false })),
        ].sort((a, b) => b.rating - a.rating)
      : [],
  );

  const LOBBY_REFRESH_MS = 45_000;
  function onVisible() {
    if (document.visibilityState === 'visible') refresh();
  }

  onMount(() => {
    refresh();
    // přehled se obnovuje jednou za 45 s (dřív 15 s – tři dotazy pokaždé) a hned při návratu na stránku
    timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      // bez rozehrané nebo čekající partie není co hlídat – stačí jednou za tři minuty
      const live = games.some((g) => g.status !== 'finished') || events.some((e) => e.status !== 'finished');
      if (live || Date.now() - lastRefresh >= 4 * LOBBY_REFRESH_MS) refresh();
    }, LOBBY_REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
  });
  onDestroy(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  });

  const waitingTurn = $derived(games.filter(myTurn));
  const listed = $derived(games.filter((g) => !(g.status === 'waiting' && g.invited?.me)));
  /** odhad síly pro výchozí online rating nového hráče (jen když už nějaký odhad je) */
  function seedStrength(): number | undefined {
    const e = estimateRating(levelInput());
    return e.confidence > 0 ? e.rating : undefined;
  }

  /** telefon: méně posouvání – delší karty jsou sbalené, na širším displeji rozbalené */
  const roomy = typeof matchMedia === 'function' ? matchMedia('(min-width: 700px)').matches : true;
  // Formulář nové partie: na telefonu sbalený, když už hráč někoho má (podle uloženého stavu při otevření obrazovky).
  // Rozhoduje se jednou – kdyby se řídil živým seznamem, zavřel by se hráči pod rukama, jakmile se přátelé načtou.
  const newOpen = roomy || (!(cached?.friends?.length ?? 0) && !(cached?.games?.length ?? 0));
</script>

{#if !me || editName}
  <section class="narrow">
    <h1>Online hra s přáteli</h1>
    <div class="card">
      {#if invite && inviteFrom && !me}
        <p class="invite-line" data-testid="invite-intro"><strong>{inviteFrom.name}</strong> tě zve na partii. Zvol si přezdívku a můžete hrát.</p>
      {/if}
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
    <p class="muted meline">
      <button class="avatar-btn" onclick={() => (pickAvatar = !pickAvatar)} aria-expanded={pickAvatar} aria-label="Vybrat avatar" data-testid="avatar-open">
        {#if avatarImage(myAvatar)}<Face name={avatarImage(myAvatar)!} size={40} eager />{:else}<span class="noavatar" aria-hidden="true">+</span>{/if}
      </button>
      <span>
        Hraješ jako <strong>{me.name}</strong>
        <button class="link" onclick={() => (editName = true)}>změnit</button>
        {#if meRating}· rating {ratingText(meRating)}{#if ratingText(meRating).includes('?')}{' '}<span class="muted small">(předběžný)</span>{/if}{/if}
      </span>
    </p>
    {#if pickAvatar}
      <div class="card avatars" data-testid="avatar-picker">
        <strong>Vyber si avatar</strong>
        <span class="muted small">Uvidí ho tví soupeři u tvého jména.</span>
        <div class="agrid">
          {#each AVATARS as a (a.id)}
            <button class="apick" class:on={myAvatar === a.id} onclick={() => chooseAvatar(a.id)} aria-pressed={myAvatar === a.id} aria-label={a.label} data-avatar={a.id}>
              <Face name={avatarImage(a.id)!} size={52} eager />
            </button>
          {/each}
        </div>
        {#if myAvatar}<button class="link small" onclick={() => chooseAvatar(null)}>Bez avataru</button>{/if}
        {#if avatarError}<p class="error small" role="alert">{avatarError}</p>{/if}
      </div>
    {/if}
    {#if offline}
      <div class="card offline-card" role="status">
        <Illustration name="offline" size={96} alt="Pěšec pod deštníkem na šachovnici, kolem padají kapky" />
        <span>
          <strong>Jsi bez připojení</strong>
          <span class="muted small">
            Online partie potřebují internet. {games.length ? 'Ukazuji poslední uložený stav. ' : ''}Až se připojíš, načtu je znovu sám.
          </span>
        </span>
      </div>
    {/if}
    {#if tiltNote}
      <p class="muted small tilt-note" role="note"><Icon name="coffee" size={18} /> {TILT_ONLINE_NOTE} <a href="#/trenink/chyby">Moje chyby →</a></p>
    {/if}

    {#if invite && inviteState !== 'none'}
      <div class="card challenge-in" data-testid="invite-card">
        {#if inviteState === 'own'}
          <span><strong>To je tvoje vlastní pozvánka.</strong> <span class="muted small">Pošli odkaz kamarádovi – až ho otevře, uvidíte se v seznamu hráčů.</span></span>
        {:else if inviteState === 'bad'}
          <span><strong>Pozvánka už neplatí.</strong> <span class="muted small">Hráč, který ji poslal, tu už není.</span></span>
        {:else if inviteFrom}
          {#if avatarImage(inviteFrom.avatar)}<Face name={avatarImage(inviteFrom.avatar)!} size={40} />{/if}
          {#if inviteState === 'accepted'}
            <span><strong>Jste spojení: {inviteFrom.name}</strong><br /><span class="muted small">Najdeš ho v seznamu hráčů a můžete se vyzývat.</span></span>
            <div class="row">
              <button class="primary" onclick={challengeInviter}><Icon name="bolt" size={18} /> Vyzvat na partii</button>
              <a class="button" href="#/online">Hotovo</a>
            </div>
          {:else}
            <span><strong>{inviteFrom.name} tě zve na partii</strong><br /><span class="muted small">Po přijetí se uvidíte v seznamu hráčů a můžete se vyzývat.</span></span>
            <div class="row">
              <button class="primary" disabled={inviteBusy} onclick={acceptInvite}>Přijmout pozvánku</button>
              <a class="button" href="#/online">Teď ne</a>
            </div>
          {/if}
        {/if}
        {#if inviteError}<p class="err small">{inviteError}</p>{/if}
      </div>
    {/if}

    {#each incoming as g (g.id)}
      <div class="card challenge-in">
        <h2><Icon name="bolt" size={20} /> {(g.myColor === 'w' ? g.black : g.white)?.name ?? 'Kamarád'} tě vyzývá</h2>
        <p class="muted small">
          {g.clock ? `Na hodiny ${clockLabel(g.clock)}` : `Bez spěchu${g.moveLimitHours ? ` (${MOVE_LIMITS.find((l) => l.hours === g.moveLimitHours)?.label ?? `${g.moveLimitHours} h`} na tah)` : ''}`} · budeš hrát {g.white ? 'černými' : g.black ? 'bílými' : 'náhodnou barvou'}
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
              {#if avatarImage(f.avatar)}<Face name={avatarImage(f.avatar)!} size={32} />{/if}
              <span class="fname">
                <strong>{f.name}</strong>
                <span class="muted small">
                  {ratingText(f)} · skóre {f.myScore}:{f.oppScore} ({f.games} {partie(f.games)})
                </span>
              </span>
              {#if f.liveGame}
                <a class="button small-btn" href="#/online/{f.liveGame}"><Icon name="eye" size={16} /> Sledovat</a>
              {/if}
              {#if f.blocked}
                <span class="muted small">zablokován</span>
                <button class="small-btn" onclick={() => setBlocked(f, false)}>Odblokovat</button>
              {:else}
                <button class="small-btn" onclick={() => challenge(f)}><Icon name="bolt" size={16} /> Vyzvat</button>
                <!-- blokování je schované pod „⋯“: hned vedle „Vyzvat“ se dalo zmáčknout omylem -->
                <details class="fmenu">
                  <summary aria-label="Další možnosti pro hráče {f.name}">⋯</summary>
                  <button class="small-btn" onclick={() => setBlocked(f, true)} aria-label="Blokovat hráče {f.name}">Blokovat</button>
                </details>
              {/if}
            </li>
          {/each}
        </ul>
      </div>

      <div class="card">
        <h2><Icon name="trophy" size={20} /> Žebříček</h2>
        <div class="seg" role="group" aria-label="Který rating" onchange={() => (boardTouched = true)}>
          <label><input type="radio" bind:group={boardKind} value="slow" /> Partie bez spěchu</label>
          <label><input type="radio" bind:group={boardKind} value="clock" /> Partie na hodiny</label>
        </div>
        <ol class="board">
          {#each board as r, i (r.id)}
            <li class:me={r.me}>
              <span class="pos">{i + 1}.</span>
              {#if avatarImage(r.avatar)}<Face name={avatarImage(r.avatar)!} size={24} />{/if}
              <span class="bname">{r.name}{r.me ? ' (ty)' : ''}</span>
              <span class="muted small">{r.games} {partie(r.games)}</span>
              <strong>{r.rating}</strong>
            </li>
          {/each}
        </ol>
        <p class="muted small">Otazník u ratingu = předběžný, zatím méně než 10 hodnocených partií.</p>
        <More label="Jak se rating počítá">
          Partie na hodiny a partie bez spěchu mají každá svůj rating. Rating (Elo) i skóre se počítají z partií, které mají aspoň 10 tahů, nebo skončí matem, patem či na čas. Se stejným
          soupeřem se hodnotí nejvýš 5 partií denně.
        </More>
      </div>
    {:else if !offline && !loading}
      <!-- prázdný stav: přátelé = hráči, se kterými už byla odehraná online partie -->
      <div class="card empty-card friends-empty">
        <Illustration name="prazdne-pratele" size={96} alt="Dvě židle u stolku s rozehranou šachovnicí" />
        <span>
          <strong>Zatím tu nikoho nemáš</strong>
          <span class="muted small">Pozvi kamaráda odkazem níž, nebo založ partii a pošli mu její kód. Kdo s tebou jednou odehraje partii, objeví se tu i se skóre a žebříčkem.</span>
        </span>
      </div>
    {/if}

    {#if (others.length || listedLoaded) && !offline}
      <div class="card" data-testid="all-players">
        <h2><Icon name="users" size={20} /> Všichni hráči</h2>
        {#if others.length}
          <ul class="others">
            {#each others as f (f.id)}
              <li data-id={f.id}>
                <span class="dot" class:on={f.online} title={f.online ? 'online' : 'offline'}></span>
                {#if avatarImage(f.avatar)}<Face name={avatarImage(f.avatar)!} size={32} />{/if}
                <span class="fname">
                  <strong>{f.name}</strong>
                  <span class="muted small">{ratingText(f)}{f.online ? ' · online' : ''}</span>
                </span>
                {#if f.blocked}
                  <span class="muted small">zablokován</span>
                  <button class="small-btn" onclick={() => setBlocked(f, false)}>Odblokovat</button>
                {:else}
                  <button class="small-btn" onclick={() => challenge(f)}><Icon name="bolt" size={16} /> Vyzvat</button>
                  <details class="fmenu">
                    <summary aria-label="Další možnosti pro hráče {f.name}">⋯</summary>
                    <button class="small-btn" onclick={() => setBlocked(f, true)} aria-label="Blokovat hráče {f.name}">Blokovat</button>
                  </details>
                {/if}
              </li>
            {/each}
          </ul>
        {:else}
          <p class="muted small">Zatím tu není nikdo další. Objeví se tu každý, kdo si v aplikaci založí účet.</p>
        {/if}
        <p class="invite-row">
          <button onclick={shareInvite} data-testid="invite-share"><Icon name="share" size={18} /> Pozvat kamaráda</button>
          <span class="muted small">{shareNote || 'Pošli mu odkaz. Až ho otevře a přijme, uvidíte se tady, i když nemá účet.'}</span>
        </p>
        <label class="listed">
          <input type="checkbox" checked={visible} onchange={(e) => setListed(e.currentTarget.checked)} />
          <span>Ukazovat mě ostatním hráčům <span class="muted small">– přezdívku, rating a jestli jsem online. Vypnuto: vidí mě jen ti, se kterými jsem už hrál.</span></span>
        </label>
        {#if listedError}<p class="err small">{listedError}</p>{/if}
      </div>
    {/if}

    <details class="card newgame" id="nova-partie" open={newOpen || !!challengeName} data-testid="new-online">
      <summary><h2>{challengeName ? `Výzva pro ${challengeName}` : 'Nová partie'}</h2><span class="muted small">založit partii, zápas nebo turnaj</span></summary>
      {#if challengeName}
        <p class="muted small">
          {challengeName} dostane upozornění a partii uvidí v seznamu.
          <button class="link" onclick={() => (challengeTo = null)}>zrušit výzvu</button>
        </p>
      {/if}
      <fieldset>
        <legend class="muted">Formát</legend>
        <div class="seg">
          <label><input type="radio" bind:group={newKind} value="game" /> Jedna partie</label>
          <label><input type="radio" bind:group={newKind} value="match" /> <Icon name="swords" size={18} /> Zápas</label>
          <label><input type="radio" bind:group={newKind} value="tournament" disabled={!!challengeName} /> <Icon name="trophy" size={18} /> Turnaj</label>
        </div>
      </fieldset>
      {#if newKind === 'game'}
        <fieldset>
          <legend class="muted">Hraju za</legend>
          <div class="seg">
            <label><input type="radio" bind:group={newColor} value="w" /> Bílé</label>
            <label><input type="radio" bind:group={newColor} value="b" /> Černé</label>
            <label><input type="radio" bind:group={newColor} value="random" /> Náhodně</label>
          </div>
        </fieldset>
        <fieldset>
          <label class="check"><input type="checkbox" bind:checked={newFriendly} disabled={!!theme} /> Přátelská partie (rating se nezmění)</label>
        </fieldset>
        <fieldset>
          <legend class="muted">Začít z pozice</legend>
          <select bind:value={newTheme} aria-label="Výchozí pozice partie" data-testid="theme-select">
            <option value="">Výchozí postavení (normální partie)</option>
            {#each ['Zahájení', 'Koncovky'] as grp}
              <optgroup label={grp}>
                {#each THEMATIC.filter((t) => t.group === grp) as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
              </optgroup>
            {/each}
          </select>
          {#if theme}
            <p class="muted small hint themenote" data-testid="theme-note">
              {#if themeImage(theme.id)}<Illustration name={themeImage(theme.id)!} size={72} decorative />{/if}
              <span>{theme.idea} Tematická partie je cvičení: nepočítá se do ratingu ani do vzájemného skóre. V odvetě si prohodíte barvy a hrajete ze
              stejné pozice.
            </span>
            </p>
          {/if}
        </fieldset>
      {:else if newKind === 'match'}
        <fieldset>
          <legend class="muted">Počet partií</legend>
          <div class="seg">
            {#each [2, 3, 4, 5, 6] as n}<label><input type="radio" bind:group={matchCount} value={n} /> {n}</label>{/each}
          </div>
          <p class="muted small hint">
            Barvy se v každé partii prohodí a po partii začne hned další. Vyhrává, kdo má víc bodů – při náskoku zápas skončí dřív.
          </p>
        </fieldset>
      {:else}
        <label class="field">
          <span class="muted">Název turnaje</span>
          <input bind:value={tourName} maxlength="40" placeholder="např. Vánoční turnaj" />
        </label>
        <p class="muted small hint">
          Každý s každým jednu partii (3–8 hráčů). Partie běží souběžně bez spěchu, proto jen s limitem na tah. Tabulka se počítá
          sama.
        </p>
      {/if}
      {#if newKind !== 'tournament'}
        <fieldset>
          <legend class="muted">Tempo partie</legend>
          <div class="seg">
            <label><input type="radio" bind:group={newMode} value="corr" /> <Icon name="mail" size={18} /> Bez spěchu</label>
            <label><input type="radio" bind:group={newMode} value="clock" /> <Icon name="clock" size={18} /> Na hodiny</label>
          </div>
        </fieldset>
      {/if}
      {#if newMode === 'clock' && newKind !== 'tournament'}
        <fieldset>
          <legend class="muted">Čas na partii + sekundy za tah</legend>
          <div class="seg">
            {#each TIME_CONTROLS as t}
              <label class="tc"><input type="radio" bind:group={newClock} value={t.id} /> <strong>{t.label}</strong> <span class="muted small">{t.kind}</span></label>
            {/each}
          </div>
          <p class="muted small hint">
            Např. 5 + 3 = každý má 5 minut na celou partii a za každý tah dostane 3 s navíc. Komu dojde čas, prohrává.
            Hraje se naživo, takže mějte oba aplikaci otevřenou. Hodiny se spustí po prvním tahu obou hráčů; na první tah
            má každý 10 minut.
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
        {newKind === 'tournament'
          ? 'Založit turnaj a pozvat přátele'
          : newKind === 'match'
            ? challengeName
              ? `Vyzvat ${challengeName} na zápas`
              : 'Založit zápas a pozvat kamaráda'
            : challengeName
              ? `Vyzvat ${challengeName}`
              : 'Vytvořit partii a pozvat kamaráda'}
      </button>
    </details>

    <a class="card duel-link" href="#/online/s">
      <span class="grow">
        <strong><Icon name="puzzle" size={18} /> Souboj v úlohách</strong>
        <span class="muted small">Stejných deset úloh pro tebe i kamaráda. Kdo jich vyřeší víc?</span>
      </span>
      <span aria-hidden="true">→</span>
    </a>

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

    {#if events.length}
      <div class="card">
        <h2><Icon name="trophy" size={20} /> Zápasy a turnaje</h2>
        <ul class="games">
          {#each events as e (e.id)}
            <li>
              <a href="#/online/z/{e.id}" class:mine={e.status === 'open' && !e.joined}>
                <span class="vs">
                  <strong><Icon name={e.kind === 'match' ? 'swords' : 'trophy'} size={18} /> {e.name}</strong>
                  <span class="muted small">{eventLine(e)}</span>
                </span>
                <span class="chip" class:turn={e.status === 'open' && !e.joined}>{e.status === 'open' && !e.joined ? 'pozvánka' : EV_STATUS[e.status]}</span>
              </a>
            </li>
          {/each}
        </ul>
      </div>
    {:else if friends.length && !offline}
      <!-- prázdný stav zápasů a turnajů – jen když už jsou přátelé, koho pozvat (nováček vidí jen kartu výš) -->
      <div class="card empty-card events-empty">
        <Illustration name="prazdne-turnaj" size={96} alt="Stůl se šachovnicí, pohárem a zvonkem" />
        <span>
          <strong>Zatím žádný zápas ani turnaj</strong>
          <span class="muted small">Zápas na více partií nebo turnaj každý s každým založíš v kartě Nová partie (Formát).</span>
        </span>
      </div>
    {/if}

    <div class="card">
      <h2>
        Moje partie
        {#if waitingTurn.length}<span class="chip turn">na tahu: {waitingTurn.length}</span>{/if}
      </h2>
      {#if staleSince && loading}
        <p class="muted small" role="status">Ukazuji stav z {new Date(staleSince).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}, načítám aktuální…</p>
      {/if}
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
                    {g.myColor === 'w' ? 'hraješ bílými' : g.myColor === 'b' ? 'hraješ černými' : ''} · {g.moves.length} půltahů{#if g.clock}{' · '}<Icon name="clock" size={16} /> {clockLabel(g.clock)}{/if}
                  </span>
                </span>
                <span class="state">
                  {#if g.status === 'waiting'}
                    <span class="chip">čeká na soupeře</span>
                  {:else if g.status === 'finished'}
                    <span class="chip">{isAborted(g) ? 'Zrušena' : resultText(g)}</span>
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
      Hrát můžete naživo na hodiny, nebo bez spěchu s časem na tah – třeba „korespondenčně“ během dne.
    </p>
  </section>
{/if}

<style>
  .newgame > summary {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.1rem 0.6rem;
    cursor: pointer;
    min-block-size: 32px;
  }
  .newgame > summary h2 {
    margin: 0;
    display: inline;
  }
  .newgame[open] > summary {
    margin-block-end: 0.6rem;
  }
  .themenote {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .meline {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .avatar-btn {
    flex: none;
    padding: 0;
    border: 0;
    background: none;
    border-radius: 50%;
    min-inline-size: 44px;
    min-block-size: 44px;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .noavatar {
    inline-size: 40px;
    block-size: 40px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    border: 1.5px dashed var(--muted);
    color: var(--muted);
    font-size: var(--fs-md);
  }
  .avatars {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  .agrid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(60px, 1fr));
    gap: 0.4rem;
    margin-block: 0.3rem;
  }
  .apick {
    padding: 4px;
    border: 2px solid transparent;
    border-radius: 50%;
    background: none;
    display: grid;
    place-items: center;
    cursor: pointer;
    justify-self: center;
  }
  .apick.on {
    border-color: var(--accent);
  }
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
    font-size: var(--fs-md);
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
    font-size: var(--fs-xs);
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
    grid-template-columns: minmax(0, 1fr);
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
    grid-template-columns: minmax(0, 1fr);
  }
  .turn {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
  .err {
    color: var(--bad);
  }
  .offline-card,
  .empty-card {
    display: flex;
    align-items: center;
    gap: 0.9rem;
  }
  .offline-card > span,
  .empty-card > span {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.2rem;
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
  .others,
  .board {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.35rem;
  }
  .friends li,
  .others li {
    display: flex;
    /* při větším písmu se tlačítka přesunou pod jméno, místo aby řádek přetekl */
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0.5rem;
    border-radius: 8px;
    background: var(--panel-2);
  }
  .invite-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0.6rem 0 0;
  }
  .invite-row .muted {
    flex: 1 1 12rem;
    overflow-wrap: anywhere;
  }
  .invite-line {
    padding: 0.5rem 0.7rem;
    border-radius: 8px;
    background: var(--panel-2);
  }
  .listed {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    margin-top: 0.6rem;
    font-size: var(--fs-sm);
  }
  /* „Vyzvat“ a „⋯“ drží pohromadě u pravého okraje (s avatarem se jinak „⋯“ zalomilo na vlastní řádek) */
  .others li {
    flex-wrap: nowrap;
  }
  .others .fmenu {
    margin-inline-start: 0;
  }
  .fmenu {
    position: relative;
    /* úzké, ať se vejde na řádek vedle „Vyzvat“; když se při velkém písmu přece zalomí, zůstane u pravého okraje */
    margin-inline-start: auto;
    flex: none;
  }
  .fmenu summary {
    list-style: none;
    cursor: pointer;
    display: grid;
    place-items: center;
    inline-size: 1.9rem;
    min-block-size: 40px;
    border-radius: 8px;
    color: var(--muted);
    font-weight: 700;
  }
  .fmenu summary::-webkit-details-marker {
    display: none;
  }
  .fmenu[open] summary {
    background: var(--panel);
  }
  .fmenu > button {
    position: absolute;
    inset-inline-end: 0;
    inset-block-start: 100%;
    z-index: 5;
    white-space: nowrap;
    box-shadow: var(--shadow, 0 4px 14px rgb(0 0 0 / 0.25));
  }
  .fname {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    flex: 1 1 8rem;
    min-width: 0;
    overflow-wrap: anywhere;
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
    font-size: var(--fs-sm);
  }
  /* Řádek žebříčku: pořadí, (avatar), jméno, počet partií, rating. Pružný řádek místo mřížky s pevným počtem
     sloupců – avatar je v řádku jen někdy a v mřížce o čtyřech sloupcích vytlačil rating na další řádek. */
  .board li {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    padding: 0.35rem 0.5rem;
    border-radius: 8px;
  }
  .board li .pos {
    flex: none;
    inline-size: 2rem;
  }
  .board li .bname {
    flex: 1;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }
  .board li > :global(.face),
  .board li > .small,
  .board li > strong {
    flex: none;
  }
  .board li > strong {
    font-variant-numeric: tabular-nums;
  }
  .board li.me {
    background: var(--panel-2);
  }
  .pos {
    color: var(--muted, #888);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .duel-link {
    display: flex;
    align-items: center;
    gap: 0.8rem;
  }
  .duel-link .grow {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
  }
</style>
