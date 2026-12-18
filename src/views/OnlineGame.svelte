<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import {
    api,
    myTurn,
    resultText,
    inviteUrl,
    formatLeft,
    formatClock,
    clockLeft,
    clockLabel,
    REACTIONS,
    QUICK_MESSAGES,
    MOVE_LIMITS,
    type OnlineGame,
  } from '../lib/online';
  import { cz, parseUci, tryMove } from '../lib/chessutil';
  import { CLASS_ICON, CLASS_LABEL, type MoveReview } from '../lib/coach';
  import { reviewGame } from '../lib/review';
  import { go, settings } from '../lib/store.svelte';
  import { sound } from '../lib/sound';
  import { haptic, keepAwake, isTyping } from '../lib/device';
  import { addMistakes, addGameRecord } from '../lib/training.svelte';
  import AiCoach from '../components/AiCoach.svelte';
  import ShareGame from '../components/ShareGame.svelte';
  import { gameContext } from '../lib/aicoach';

  let { gameId }: { gameId: string } = $props();

  let game = $state<OnlineGame | null>(null);
  let error = $state('');
  let sending = $state(false);
  let viewPly = $state<number | null>(null);
  let copied = $state(false);
  let reviews = $state<(MoveReview | null)[] | null>(null);
  let savedMistakes = $state(0);
  let reviewProgress = $state<[number, number] | null>(null);
  let alive = true;
  let ctrl: AbortController | null = null;
  // čas serveru minus čas zařízení (kvůli odpočtu limitu na tah)
  let clockOffset = 0;
  let now = $state(Date.now());
  // u běžících hodin překreslujeme 10× za sekundu, jinak stačí občas (limit na tah)
  $effect(() => {
    const fast = !!game?.clock?.running && game.status === 'active';
    const t = setInterval(() => (now = Date.now()), fast ? 100 : 15_000);
    return () => clearInterval(t);
  });
  // bubliny s reakcemi u jmen hráčů
  let bubbles = $state<{ w: string | null; b: string | null }>({ w: null, b: null });
  const bubbleTimers: Record<'w' | 'b', ReturnType<typeof setTimeout> | undefined> = { w: undefined, b: undefined };
  let showReactions = $state(false);

  function showBubble(color: 'w' | 'b', emoji: string) {
    bubbles[color] = emoji;
    clearTimeout(bubbleTimers[color]);
    bubbleTimers[color] = setTimeout(() => (bubbles[color] = null), 4000);
  }

  /** Ukáže reakce, které přibyly od minulého stavu (jen čerstvé, ne staré při načtení). */
  function checkReactions(prev: OnlineGame | null, g: OnlineGame) {
    if (g.serverTime) clockOffset = new Date(g.serverTime).getTime() - Date.now();
    for (const c of ['w', 'b'] as const) {
      const val = g.reactions?.[c];
      if (!val || val === prev?.reactions?.[c]) continue;
      const [emoji, ts] = val.split('|');
      if (Date.now() + clockOffset - Number(ts) < 60_000) showBubble(c, emoji);
    }
  }

  const deadlineLeft = $derived(game?.deadline ? new Date(game.deadline).getTime() - (now + clockOffset) : null);
  const canClaim = $derived(
    !!game && game.status === 'active' && !!game.myColor && !myTurn(game) && deadlineLeft !== null && deadlineLeft <= 0,
  );

  async function react(emoji: string) {
    if (!game?.myColor) return;
    showReactions = false;
    showBubble(game.myColor, emoji);
    haptic('light');
    try {
      const g = await api.react(gameId, emoji);
      checkReactions(game, g);
      game = g;
      ctrl?.abort();
    } catch (e) {
      error = (e as Error).message;
    }
  }

  function claim() {
    if (confirm('Soupeři vypršel čas na tah. Ukončit partii a připsat si výhru?')) act(() => api.claim(gameId));
  }

  const positions = $derived.by(() => {
    if (!game) return { fens: [] as string[], sans: [] as string[], lasts: [] as ([string, string] | null)[] };
    const c = new Chess(game.startFen);
    const fens = [c.fen()];
    const sans: string[] = [];
    const lasts: ([string, string] | null)[] = [null];
    for (const u of game.moves) {
      const m = c.move(parseUci(u));
      fens.push(c.fen());
      sans.push(cz(m.san));
      lasts.push([m.from, m.to]);
    }
    return { fens, sans, lasts };
  });

  const ply = $derived(viewPly ?? (game ? game.moves.length : 0));
  const fen = $derived(positions.fens[ply] ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  const orientation = $derived<'white' | 'black'>(game?.myColor === 'b' ? 'black' : 'white');
  const canMove = $derived(!!game && myTurn(game) && viewPly === null && !sending);
  // u partií na hodiny lze předtahovat (premove) – tah se zahraje hned po soupeřově
  const usePremove = $derived(!!game?.clock && settings.premove);
  const boardMovable = $derived<'white' | 'black' | 'none'>(
    game && game.status === 'active' && game.myColor && viewPly === null && (canMove || usePremove) ? orientation : 'none',
  );

  function step(d: number) {
    if (!game) return;
    if (d < 0) viewPly = Math.max(0, ply - 1);
    else viewPly = ply + 1 >= game.moves.length ? null : ply + 1;
  }
  const opponent = $derived(game ? (game.myColor === 'w' ? game.black : game.white) : null);
  const viewReview = $derived(reviews && viewPly ? reviews[viewPly - 1] : null);

  // ---------- hodiny ----------
  const serverNow = $derived(now + clockOffset);
  function timeLeft(color: 'w' | 'b'): number | null {
    if (!game?.clock) return null;
    return clockLeft(game.clock, color, serverNow);
  }
  let lowWarned = false;
  let flagSent = false;
  $effect(() => {
    if (!game?.clock || game.status !== 'active' || !game.myColor) return;
    const run = game.clock.running;
    if (!run) return;
    const left = clockLeft(game.clock, run, serverNow);
    // varování, když mi dochází čas
    if (run === game.myColor) {
      if (left < 10_000 && left > 0 && !lowWarned) {
        lowWarned = true;
        sound.warn();
        haptic('warn');
      } else if (left > 15_000) lowWarned = false;
    }
    // soupeři došel čas: server partii ukončí sám, pro jistotu ho po chvíli pobídneme
    if (run !== game.myColor && left < -1500 && !flagSent) {
      flagSent = true;
      api
        .claim(gameId)
        .then((g) => apply(g))
        .catch(() => {});
    }
  });

  // ---------- skóre: sebrané figury a materiálová převaha ----------
  const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const START_COUNT: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
  const GLYPH: Record<'w' | 'b', Record<string, string>> = {
    // figury, které sebral bílý, jsou černé a naopak
    w: { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
    b: { q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  };
  const material = $derived.by(() => {
    const cnt: Record<'w' | 'b', Record<string, number>> = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    };
    for (const ch of fen.split(' ')[0]) {
      const t = ch.toLowerCase();
      if (t in VALUE) cnt[ch === t ? 'b' : 'w'][t]++;
    }
    const sum = (c: Record<string, number>) => Object.entries(c).reduce((s, [t, n]) => s + VALUE[t] * n, 0);
    const taken = (by: 'w' | 'b') => {
      const other = cnt[by === 'w' ? 'b' : 'w'];
      return Object.keys(START_COUNT)
        .map((t) => GLYPH[by][t].repeat(Math.max(0, START_COUNT[t] - other[t])))
        .join('');
    };
    return { diff: sum(cnt.w) - sum(cnt.b), taken: { w: taken('w'), b: taken('b') } };
  });

  function half(n: number): string {
    const whole = Math.floor(n);
    return n - whole >= 0.5 ? (whole ? `${whole}½` : '½') : String(whole);
  }

  function apply(g: OnlineGame) {
    const prev = game;
    checkReactions(prev, g);
    game = g;
    // zvuk a vibrace, když soupeř táhl
    if (prev && g.moves.length > prev.moves.length && myTurn(g)) {
      const r = tryMove(positions.fens[positions.fens.length - 2] ?? g.startFen, g.moves[g.moves.length - 1]);
      if (r?.chess.inCheck()) sound.check();
      else if (r?.move.captured) sound.capture();
      else sound.move();
    }
    if (prev && g.status === 'finished' && prev.status !== 'finished') sound.warn();
  }

  async function poll() {
    while (alive) {
      if (document.visibilityState !== 'visible') {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      ctrl = new AbortController();
      try {
        const g = await api.get(gameId, game?.version ?? -1, ctrl.signal);
        if (!alive) return;
        if (!game || g.version !== game.version) apply(g);
        error = '';
        if (g.status === 'finished' && g.rematchId === null) {
          // po konci partie stačí kontrolovat zřídka (kvůli odvetě)
          await new Promise((r) => setTimeout(r, 4000));
        }
      } catch (e) {
        if (!alive) return;
        if ((e as Error).name === 'AbortError') continue;
        error = (e as Error).message;
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  function onVisibility() {
    if (document.visibilityState === 'hidden') ctrl?.abort();
  }

  async function join() {
    sending = true;
    try {
      apply(await api.join(gameId));
      error = '';
    } catch (e) {
      error = (e as Error).message;
    }
    sending = false;
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!game || !canMove) return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(game.fen, uci);
    if (!r) return;
    r.move.captured ? sound.capture() : sound.move();
    // okamžitě ukázat tah, server ho potvrdí
    const version = game.version;
    let clock = game.clock ?? null;
    if (clock && game.myColor) {
      const mine =
        clock.running === game.myColor
          ? Math.max(0, clockLeft(clock, game.myColor, serverNow)) + clock.incrementMs
          : clock[game.myColor];
      clock = {
        ...clock,
        [game.myColor]: mine,
        running: game.moves.length + 1 >= 2 ? (game.myColor === 'w' ? 'b' : 'w') : null,
        turnStartedAt: new Date(serverNow).toISOString(),
      };
    }
    game = { ...game, moves: [...game.moves, uci], fen: r.chess.fen(), drawOffer: null, clock };
    sending = true;
    try {
      game = await api.move(gameId, uci, version, game.moves.length - 1);
      ctrl?.abort();
      error = '';
    } catch (e) {
      error = (e as Error).message;
      try {
        game = await api.get(gameId);
      } catch {
        /* zkusí to smyčka */
      }
    }
    sending = false;
  }

  async function act(fn: () => Promise<OnlineGame>) {
    sending = true;
    try {
      game = await fn();
      ctrl?.abort();
      error = '';
    } catch (e) {
      error = (e as Error).message;
    }
    sending = false;
  }

  function resign() {
    if (confirm('Opravdu se vzdát?')) act(() => api.resign(gameId));
  }

  async function cancel() {
    if (!confirm('Zrušit tuto partii?')) return;
    try {
      await api.cancel(gameId);
      go('/online');
    } catch (e) {
      error = (e as Error).message;
    }
  }

  async function rematch() {
    sending = true;
    try {
      const g = await api.rematch(gameId);
      go(`/online/${g.id}`);
    } catch (e) {
      error = (e as Error).message;
    }
    sending = false;
  }

  async function share() {
    const url = inviteUrl(gameId);
    const text = `Zahraj si se mnou šachy v aplikaci Šachmat! Kód partie: ${gameId}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Šachová partie', text, url });
        return;
      } catch {
        /* zrušeno */
      }
    }
    await navigator.clipboard?.writeText(`${text}\n${url}`);
    copied = true;
    setTimeout(() => (copied = false), 2500);
  }

  async function runReview() {
    if (!game?.myColor) return;
    reviewProgress = [0, 1];
    try {
      reviews = await reviewGame(game.startFen, game.moves, game.myColor, (d, t) => (reviewProgress = [d, t]));
      const opp = (game.myColor === 'w' ? game.black : game.white)?.name ?? 'soupeř';
      savedMistakes = addMistakes(reviews, 'online', `online proti ${opp}`);
      const res = game.result;
      const outcome = res === '1/2-1/2' ? 'draw' : (res === '1-0') === (game.myColor === 'w') ? 'win' : 'loss';
      addGameRecord(reviews, { source: 'online', outcome, label: `proti ${opp}`, key: `online-${game.id}` });
    } catch (e) {
      error = (e as Error).message;
    }
    reviewProgress = null;
  }

  const summary = $derived.by(() => {
    if (!reviews) return null;
    const mine = reviews.filter((r): r is MoveReview => !!r);
    if (!mine.length) return null;
    return {
      acc: Math.round(mine.reduce((s, r) => s + r.accuracy, 0) / mine.length),
      inacc: mine.filter((r) => r.cls === 'inaccuracy').length,
      mist: mine.filter((r) => r.cls === 'mistake').length,
      blund: mine.filter((r) => r.cls === 'blunder').length,
    };
  });

  const movePairs = $derived.by(() => {
    const out: { no: number; w?: number; b?: number }[] = [];
    positions.sans.forEach((_, i) => {
      const no = Math.floor(i / 2) + 1;
      if (i % 2 === 0) out.push({ no, w: i });
      else out[out.length - 1].b = i;
    });
    return out;
  });

  const shapes = $derived(viewReview ? viewReview.arrows.map((a) => ({ orig: a.orig, dest: a.dest, brush: a.brush })) : []);

  onMount(() => {
    document.addEventListener('visibilitychange', onVisibility);
    poll();
  });
  onDestroy(() => {
    alive = false;
    clearTimeout(bubbleTimers.w);
    clearTimeout(bubbleTimers.b);
    ctrl?.abort();
    document.removeEventListener('visibilitychange', onVisibility);
  });

  // displej nezhasíná, dokud partie běží
  $effect(() => {
    if (game?.status === 'active') return keepAwake();
  });

  // klávesnice: ←/→ procházení tahů, Esc zpět do hry
  function onKey(e: KeyboardEvent) {
    if (isTyping(e) || !game) return;
    if (e.key === 'ArrowLeft') viewPly = Math.max(0, ply - 1);
    else if (e.key === 'ArrowRight') viewPly = ply + 1 >= game.moves.length ? null : ply + 1;
    else if (e.key === 'Escape') {
      viewPly = null;
      showReactions = false;
    } else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

{#snippet bar(color: 'w' | 'b', top: boolean)}
  {@const p = color === 'w' ? game?.white : game?.black}
  {@const left = timeLeft(color)}
  {@const running = !!game && game.status === 'active' && game.clock?.running === color}
  {@const lead = color === 'w' ? material.diff : -material.diff}
  <div class="player" class:top>
    <span class="dot {color}"></span>
    <span class="pname">{p?.name ?? '…'}{#if p?.rating}<span class="rating">{p.rating}</span>{/if}</span>
    {#if bubbles[color]}<span class="bubble" class:text={bubbles[color]!.length > 3} aria-live="polite">{bubbles[color]}</span>{/if}
    <span class="taken" aria-label="Sebrané figury">{material.taken[color]}{#if lead > 0}<span class="lead">+{lead}</span>{/if}</span>
    {#if !top && game?.myColor && game.status !== 'waiting'}
      <span class="react">
        <button class="react-btn" aria-label="Poslat reakci" aria-expanded={showReactions} onclick={() => (showReactions = !showReactions)}>😊</button>
        {#if showReactions}
          <span class="react-pick" role="group" aria-label="Reakce">
            <span class="emojis">
              {#each REACTIONS as e}<button onclick={() => react(e)} aria-label="Reakce {e}">{e}</button>{/each}
            </span>
            {#each QUICK_MESSAGES as m}<button class="msg" onclick={() => react(m)}>{m}</button>{/each}
          </span>
        {/if}
      </span>
    {/if}
    {#if left !== null}
      <span class="clock" class:running class:low={left < 20_000} class:out={left <= 0} role="timer" aria-label="Čas: {p?.name ?? ''}"
        >{formatClock(left)}</span
      >
    {/if}
  </div>
{/snippet}

<section class="og">
  <div class="board-col">
    {@render bar(orientation === 'white' ? 'b' : 'w', true)}
    <Board
      {fen}
      {orientation}
      movable={boardMovable}
      premove={usePremove}
      lastMove={positions.lasts[ply] ?? null}
      {shapes}
      onmove={onMove}
      onswipe={step}
    />
    {@render bar(orientation === 'white' ? 'w' : 'b', false)}
  </div>

  <div class="side">
    <a class="back" href="#/online">← Moje partie</a>

    {#if !game}
      <div class="card">{error ? error : 'Načítám partii…'}</div>
      {#if error}<button onclick={() => go('/online')}>Zpět</button>{/if}
    {:else if game.status === 'waiting' && !game.myColor && game.invited && !game.invited.me}
      <div class="card">
        <h2>Soukromá výzva</h2>
        <p>Tahle partie je výzva pro hráče <strong>{game.invited.name}</strong>. Můžeš si založit vlastní partii.</p>
        <button onclick={() => go('/online')}>Zpět do online</button>
      </div>
    {:else if game.status === 'waiting' && !game.myColor}
      <div class="card">
        <h2>Pozvánka do partie</h2>
        <p>
          Hráč <strong>{(game.white ?? game.black)?.name}</strong> tě zve na partii. Budeš hrát
          {game.white ? 'černými' : 'bílými'}.
        </p>
        <button class="primary" onclick={join} disabled={sending}>Přijmout a hrát</button>
      </div>
    {:else if game.status === 'waiting' && game.invited && !game.invited.me}
      <div class="card invite">
        <h2>Výzva odeslána</h2>
        <p>Výzva pro <strong>{game.invited.name}</strong> je odeslaná. Jakmile ji přijme, partie začne.</p>
        <p class="muted small"><span class="dotpulse"></span> Čekám na odpověď…</p>
        <div class="row">
          <button onclick={cancel}>Zrušit výzvu</button>
        </div>
      </div>
    {:else if game.status === 'waiting'}
      <div class="card invite">
        <h2>Pozvi kamaráda</h2>
        <p>Pošli mu odkaz, nebo ať v aplikaci v části <em>Online</em> zadá kód:</p>
        <p class="code" aria-label="Kód partie">{game.id}</p>
        <div class="row">
          <button class="primary" onclick={share}>📤 Poslat pozvánku</button>
          <button onclick={cancel}>Zrušit partii</button>
        </div>
        {#if copied}<p class="muted small">Odkaz zkopírován do schránky.</p>{/if}
        <p class="muted small"><span class="dotpulse"></span> Čekám, až se kamarád připojí…</p>
      </div>
    {:else}
      <div class="card status" aria-live="polite">
        {#if game.status === 'finished'}
          <strong>{resultText(game)}</strong>
        {:else if viewPly !== null}
          Prohlížíš tah {viewPly}. <button class="link" onclick={() => (viewPly = null)}>Zpět do hry</button>
        {:else if myTurn(game)}
          <strong class="turn">Jsi na tahu.</strong>
          {#if game.moves.length}<span class="muted small">Co chtěl soupeř posledním tahem? Šachy, braní, hrozby.</span>{/if}
        {:else if game.myColor}
          <span class="dotpulse"></span> Táhne {opponent?.name ?? 'soupeř'}…
        {:else}
          <span class="spect">👁 Sleduješ partii{#if game.status === 'active'} naživo{/if}.</span>
          <span class="muted small">Tahy se ukazují průběžně, šipkami nebo přejetím po šachovnici procházíš zápis.</span>
        {/if}
        {#if sending}<span class="muted small">odesílám…</span>{/if}
        {#if game.clock && game.status === 'active'}
          <span class="limit small muted">
            ⏱ {clockLabel(game.clock)}{#if !game.clock.running}{' · '}hodiny se spustí po prvním tahu obou hráčů{/if}
          </span>
        {/if}
        {#if game.h2h && game.h2h.games > 0 && opponent}
          <span class="limit small">
            Vzájemné skóre: <strong>Ty {half(game.h2h.me)} : {half(game.h2h.opp)} {opponent.name}</strong>
            <span class="muted">({game.h2h.games} {game.h2h.games < 5 ? 'partie' : 'partií'})</span>
          </span>
        {/if}
        {#if game.status === 'active' && deadlineLeft !== null}
          <span class="limit small" class:urgent={deadlineLeft < 3 * 3600_000}>
            ⏱ {#if deadlineLeft <= 0}{myTurn(game) ? 'Tvůj čas na tah vypršel – zahraj co nejdřív' : 'Soupeři vypršel čas na tah'}{:else}{myTurn(game) ? 'Na tvůj tah zbývá' : 'Soupeři na tah zbývá'} {formatLeft(deadlineLeft)}{/if}
            <span class="muted">(limit {MOVE_LIMITS.find((l) => l.hours === game!.moveLimitHours)?.label ?? `${game.moveLimitHours} h`})</span>
          </span>
        {/if}
      </div>

      {#if canClaim}
        <div class="card offer">
          <p>{opponent?.name ?? 'Soupeř'} nestihl táhnout v časovém limitu.</p>
          <div class="row">
            <button class="primary" onclick={claim} disabled={sending}>🏆 Ukončit a vzít si výhru</button>
          </div>
          <p class="muted small">Nebo počkej – jakmile soupeř zahraje, partie normálně pokračuje.</p>
        </div>
      {/if}

      {#if game.status === 'active' && game.drawOffer && game.myColor && game.drawOffer !== game.myColor}
        <div class="card offer">
          <p><strong>{opponent?.name}</strong> nabízí remízu.</p>
          <div class="row">
            <button class="primary" onclick={() => act(() => api.draw(gameId, 'accept'))}>Přijmout</button>
            <button onclick={() => act(() => api.draw(gameId, 'decline'))}>Odmítnout</button>
          </div>
        </div>
      {/if}

      {#if movePairs.length}
        <div class="moves" role="list" aria-label="Zápis partie">
          {#each movePairs as pair}
            <div class="pair" role="listitem">
              <span class="no">{pair.no}.</span>
              {#each [pair.w, pair.b] as i}
                {#if i !== undefined}
                  {@const r = reviews?.[i]}
                  <button class="mv {r ? r.cls : ''}" class:active={ply === i + 1} onclick={() => (viewPly = i + 1 === game!.moves.length ? null : i + 1)}>
                    {positions.sans[i]}{#if r && r.cls !== 'ok'}<sup>{CLASS_ICON[r.cls]}</sup>{/if}
                  </button>
                {/if}
              {/each}
            </div>
          {/each}
        </div>
      {/if}

      <div class="row nav">
        <button onclick={() => (viewPly = Math.max(0, ply - 1))} aria-label="Předchozí tah">◀</button>
        <button onclick={() => (viewPly = ply + 1 >= game!.moves.length ? null : ply + 1)} aria-label="Další tah">▶</button>
      </div>

      {#if viewReview}
        <article class="card review {viewReview.cls}">
          <h3>{viewReview.san} – {CLASS_LABEL[viewReview.cls]}</h3>
          {#each viewReview.lines as l}<CoachText text={l} />{/each}
        </article>
      {/if}

      {#if game.status === 'active' && game.myColor}
        <div class="row">
          <button onclick={() => act(() => api.draw(gameId, 'offer'))} disabled={sending || game.drawOffer === game.myColor}>
            {game.drawOffer === game.myColor ? 'Remíza nabídnuta' : '½ Nabídnout remízu'}
          </button>
          <button onclick={resign} disabled={sending}>🏳 Vzdát</button>
        </div>
      {/if}

      {#if game.status === 'finished'}
        <div class="card">
          {#if summary}
            <p>
              Tvoje přesnost: <strong>{summary.acc} %</strong>. Nepřesnosti {summary.inacc}, chyby {summary.mist}, hrubé
              chyby {summary.blund}. Klepni na tahy označené ?, ?! a ?? a přečti si vysvětlení.
            </p>
            {#if savedMistakes}
              <p class="muted">
                {savedMistakes === 1 ? 'Jedna chyba se uložila' : `${savedMistakes} chyby se uložily`} do
                <a href="#/trenink/chyby">Mých chyb</a> – vrátí se ti jako úlohy.
              </p>
            {/if}
          {:else if reviewProgress}
            <p>Trenér rozebírá partii… {reviewProgress[0]}/{reviewProgress[1]}</p>
            <progress max={reviewProgress[1]} value={reviewProgress[0]}></progress>
          {:else if game.myColor && game.moves.length >= 2}
            <button class="primary" onclick={runReview}>🔍 Rozebrat partii s trenérem</button>
          {/if}
          <div class="row">
            {#if game.rematchId}
              <button class="primary" onclick={() => go(`/online/${game!.rematchId}`)}>Odveta je připravená →</button>
            {:else if game.myColor}
              <button onclick={rematch} disabled={sending}>🔁 Odveta (barvy se prohodí)</button>
            {/if}
          </div>
        </div>
        <ShareGame
          game={() => ({
            startFen: game!.startFen,
            moves: game!.moves,
            white: game!.white?.name ?? '?',
            black: game!.black?.name ?? '?',
            result: game!.result,
            event: 'Online partie (Šachmat)',
          })}
        />
        {#if summary && reviews && game.myColor}
          <AiCoach
            kind="game"
            title="Rozbor partie s AI trenérem"
            resetKey={game.id}
            context={() =>
              gameContext({
                startFen: game!.startFen,
                moves: game!.moves,
                myColor: game!.myColor!,
                reviews: reviews!,
                result: resultText(game!),
                opponent: opponent?.name,
              })}
            suggestions={['Shrň mi partii', 'Kde se partie zlomila?', 'Na co se zaměřit v tréninku?']}
          />
        {/if}
      {/if}
    {/if}
    {#if error && game}<p class="err">{error}</p>{/if}
  </div>
</section>

<style>
  .og {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .og {
      grid-template-columns: minmax(0, min(74vh, 62%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  .player {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0.2rem;
    font-weight: 600;
    position: relative;
  }
  .pname {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 40%;
  }
  .taken {
    font-weight: 400;
    font-size: 1.05rem;
    letter-spacing: -0.18em;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    min-width: 0;
  }
  .lead {
    letter-spacing: 0;
    margin-left: 0.35rem;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--text);
  }
  .clock {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
    font-size: 1.25rem;
    font-weight: 700;
    padding: 0.1rem 0.55rem;
    border-radius: 8px;
    background: var(--panel-2);
    color: var(--muted);
    min-width: 4.4rem;
    text-align: center;
  }
  .react + .clock {
    margin-left: 0.4rem;
  }
  .clock.running {
    background: var(--accent);
    color: #1c1a17;
  }
  .clock.low.running,
  .clock.out {
    background: #e03131;
    color: #fff;
  }
  .bubble {
    font-size: 1.6rem;
    line-height: 1;
    animation: pop 0.35s ease-out;
  }
  .bubble.text {
    font-size: 0.85rem;
    line-height: 1.2;
    background: var(--panel-2);
    border: 1px solid var(--accent);
    border-radius: 10px;
    padding: 0.2rem 0.5rem;
    max-inline-size: 11rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .rating {
    font-weight: 400;
    font-size: 0.8rem;
    opacity: 0.7;
    margin-left: 0.35rem;
  }
  @keyframes pop {
    from {
      transform: scale(0.3);
      opacity: 0;
    }
    to {
      transform: scale(1);
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bubble {
      animation: none;
    }
  }
  .react {
    margin-left: auto;
    position: relative;
    font-weight: 400;
  }
  .react-btn {
    padding: 0.15rem 0.5rem;
    font-size: 1.1rem;
  }
  .react-pick {
    position: absolute;
    right: 0;
    bottom: calc(100% + 0.3rem);
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.15rem;
    padding: 0.3rem;
    inline-size: max-content;
    max-inline-size: min(18rem, 80vw);
    max-block-size: 60dvh;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--panel-2);
    border-radius: 12px;
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.3);
    z-index: 20;
  }
  .emojis {
    display: flex;
    gap: 0.15rem;
  }
  .react-pick button {
    font-size: 1.35rem;
    padding: 0.2rem 0.3rem;
    background: none;
    border: 0;
    min-width: 2.4rem;
    min-height: 2.4rem;
  }
  .react-pick button.msg {
    font-size: 0.9rem;
    text-align: left;
    padding: 0.35rem 0.6rem;
    border-radius: 8px;
  }
  .react-pick button.msg:hover {
    background: var(--panel-2);
  }
  .spect {
    font-weight: 600;
  }
  .limit {
    display: block;
    margin-top: 0.3rem;
  }
  .limit.urgent {
    color: var(--bad);
    font-weight: 600;
  }
  .dot {
    width: 0.9rem;
    height: 0.9rem;
    border-radius: 50%;
    border: 1px solid var(--muted);
  }
  .dot.w {
    background: #f1efe9;
  }
  .dot.b {
    background: #222;
  }
  .side {
    display: grid;
    gap: 0.75rem;
    align-content: start;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.15rem;
  }
  h3 {
    margin: 0 0 0.3rem;
    font-size: 1rem;
  }
  .code {
    font-size: 2.2rem;
    font-weight: 800;
    letter-spacing: 0.25em;
    text-align: center;
    margin: 0.5rem 0;
    color: var(--accent);
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  .turn {
    color: var(--accent);
  }
  .offer {
    border: 1px solid var(--accent);
  }
  .dotpulse {
    display: inline-block;
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: var(--accent);
    animation: blink 1s infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0.2;
    }
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.6rem;
    max-height: 9.5rem;
    overflow-y: auto;
    padding: 0.5rem;
    background: var(--panel);
    border-radius: var(--radius);
  }
  .pair {
    display: flex;
    align-items: center;
    gap: 0.15rem;
  }
  .no {
    color: var(--muted);
    font-size: 0.85rem;
    min-width: 1.6rem;
  }
  .mv {
    background: none;
    border: 0;
    padding: 0.15rem 0.3rem;
    min-block-size: 32px;
    min-inline-size: 0;
    color: var(--text);
    font: inherit;
    border-radius: 4px;
  }
  .mv.active {
    background: var(--accent);
    color: #1c1a17;
  }
  .mv sup {
    font-size: 0.7em;
  }
  .mv.blunder sup {
    color: #ff6b6b;
  }
  .mv.mistake sup {
    color: #ffa94d;
  }
  .mv.inaccuracy sup {
    color: #ffd43b;
  }
  .mv.best sup,
  .mv.good sup {
    color: #69db7c;
  }
  .nav {
    margin-top: 0;
  }
  .nav button {
    flex: 1;
  }
  .review {
    border-left: 4px solid var(--muted);
  }
  .review.blunder,
  .review.mistake,
  .review.inaccuracy {
    border-color: #ff8787;
  }
  .review.best,
  .review.good {
    border-color: #69db7c;
  }
  .review :global(p) {
    margin: 0.2rem 0;
  }
  progress {
    width: 100%;
    accent-color: var(--accent);
  }
  .err {
    color: #ff8787;
  }
  .small {
    font-size: 0.85rem;
  }
  .back {
    justify-self: start;
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .og {
      grid-template-columns: min(calc(var(--board-max) - 5.2rem), 55%) minmax(0, 1fr);
      align-items: start;
    }
    .player {
      padding: 0.15rem 0.2rem;
    }
  }
</style>
