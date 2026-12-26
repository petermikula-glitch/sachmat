<script lang="ts">
  import { materialOf } from '../lib/material';
  import { onlineEndBanner } from '../lib/mate';
  import Icon from '../components/Icon.svelte';
  import { shareWithImage, APP_URL } from '../lib/shareImage';
  import Face from '../components/Face.svelte';
  import { avatarImage } from '../lib/faces';
  import { onMount, onDestroy, untrack } from 'svelte';
  import { partie } from '../lib/plural';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import {
    api,
    myTurn,
    resultText,
    isAborted,
    ratedNote,
    inviteUrl,
    formatLeft,
    formatClock,
    clockLeft,
    clockLabel,
    REACTIONS,
    QUICK_MESSAGES,
    MOVE_LIMITS,
    identity,
    points,
    type OnlineGame,
    type OnlineEvent,
  } from '../lib/online';
  import { cz, parseUci, tryMove } from '../lib/chessutil';
  import { CLASS_ICON, CLASS_LABEL, type MoveReview } from '../lib/coach';
  import { reviewGameFull } from '../lib/review';
  import { shareOf } from '../lib/sharedReview';
  import SharedReviewCard from '../components/SharedReviewCard.svelte';
  import GameReport from '../components/GameReport.svelte';
  import WalkPanel from '../components/WalkPanel.svelte';
  import { go, settings, saveSettings, bumpDay, persist } from '../lib/store.svelte';
  import { sound } from '../lib/sound';
  import { haptic, keepAwake, isTyping } from '../lib/device';
  import { addMistakes, addGameRecord, history } from '../lib/training.svelte';
  import { archiveGame } from '../lib/archive.svelte';
  import HumanShare from '../components/HumanShare.svelte';
  import { recordOnlineTime, onlineTimes } from '../lib/onlineTimes';
  import { logOpening } from '../lib/openingLog.svelte';
  import AiCoach from '../components/AiCoach.svelte';
  import ShareGame from '../components/ShareGame.svelte';
  import { gameContext } from '../lib/aicoach';

  let { gameId }: { gameId: string } = $props();

  let game = $state<OnlineGame | null>(null);
  let error = $state('');
  /** tah se nepodařilo odeslat – hláška u šachovnice, dokud hráč nezahraje znovu nebo nepřijde nový stav */
  let moveError = $state('');
  let failedAtPly = 0;
  /** místní stav se může lišit od serveru (neodeslaný tah) → příští načtený stav se použije vždy */
  let stale = false;
  /** kolikrát jsme převzali stav ze serveru (pozná se, že mezitím přišel novější) */
  let applied = 0;
  let sending = $state(false);
  /** jak dlouho se čeká na potvrzení tahu, než se zeptáme serveru na skutečný stav (mobilní síť umí požadavek „spolknout“) */
  const MOVE_TIMEOUT_MS = 12_000;
  let viewPly = $state<number | null>(null);
  let copied = $state(false);
  let reviews = $state<(MoveReview | null)[] | null>(null);
  let savedMistakes = $state(0);
  let reviewProgress = $state<[number, number] | null>(null);
  let evals = $state<(number | null)[] | null>(null);
  /** průchod dohranou partií s trenérem */
  let walk = $state(false);
  let alive = true;
  let ctrl: AbortController | null = null;
  // ---- zápas / turnaj, do kterého partie patří ----
  let eventInfo = $state<OnlineEvent | null>(null);
  let eventKey = '';
  $effect(() => {
    const ev = game?.event;
    const key = ev ? `${ev.id}:${game!.status}` : '';
    if (key === eventKey) return;
    eventKey = key;
    if (!ev) {
      eventInfo = null;
      return;
    }
    api
      .event(ev.id)
      .then((e) => (eventInfo = e))
      .catch(() => {});
  });
  const eventLabel = $derived.by(() => {
    const ev = game?.event;
    if (!ev) return '';
    const e = eventInfo;
    if (!e) return `${ev.round ? `${ev.round}. partie` : 'Partie'} – tabulka →`;
    if (e.kind === 'match') {
      const score = e.standings.map((s) => `${s.name} ${points(s.points)}`).join(' : ');
      return `${ev.round ?? '?'}. partie z ${e.gamesCount} · ${score} →`;
    }
    return `${e.name} · ${ev.round ?? '?'}. kolo – tabulka →`;
  });
  // ---- společný rozbor po partii ----
  type Shape = { orig: string; dest?: string; brush: string };
  let together = $state(false);
  let sharedShapes = $state<Shape[]>([]);
  let arrowFrom = $state<string | null>(null);
  let brush = $state<'green' | 'red' | 'blue' | 'yellow'>('green');
  /** poslední stav rozboru, který známe od serveru (abychom ho neposílali zpět) */
  let syncedKey = '';
  let seenAnalysisAt = 0;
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
  /** soupeřovy reakce a rychlé zprávy se neukazují (platí pro všechny partie na tomto zařízení) */
  let muted = $state(localStorage.getItem('sachmat.muteReactions') === '1');
  function toggleMute() {
    muted = !muted;
    if (muted) localStorage.setItem('sachmat.muteReactions', '1');
    else localStorage.removeItem('sachmat.muteReactions');
  }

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
      // ztlumené reakce: soupeřovy se neukazují (vlastní ano – ať hráč vidí, co poslal)
      if (muted && c !== g.myColor) continue;
      if (Date.now() + clockOffset - Number(ts) < 60_000) showBubble(c, emoji);
    }
  }

  const deadlineLeft = $derived(game?.deadline ? new Date(game.deadline).getTime() - (now + clockOffset) : null);

  // ---- partie, která ještě nezačala: zrušení a limit na první tah ----
  /** oba hráči ještě nemají odehraný první tah */
  const notStarted = $derived(!!game && game.status === 'active' && game.moves.length < 2);
  /** partie na hodiny: kolik zbývá hráči na tahu na první tah (null = bez limitu) */
  const firstLeft = $derived(game?.firstMoveDeadline ? new Date(game.firstMoveDeadline).getTime() - (now + clockOffset) : null);
  /**
   * Soupeř nestihl táhnout v limitu a já si můžu vzít výhru. Volná partie, která ještě nezačala, se místo toho
   * ruší (sama, nebo tlačítkem „Zrušit partii“) – výhru si z ní vzít nejde.
   */
  const overdue = $derived(notStarted ? (game?.event ? (firstLeft ?? deadlineLeft) : null) : deadlineLeft);
  const canClaim = $derived(!!game && game.status === 'active' && !!game.myColor && !myTurn(game) && overdue !== null && overdue <= 0);
  /** věta, jestli se partie počítá do ratingu a skóre */
  const rated = $derived(game ? ratedNote(game) : null);

  function abort() {
    if (!game) return;
    const ask = game.event
      ? 'Zrušit partii? Bude se hrát znovu se stejnými barvami. Každý ji může zrušit jen jednou.'
      : 'Zrušit partii? Ještě se nezačalo, nic se nepočítá.';
    if (confirm(ask)) act(() => api.abort(gameId));
  }

  // ---- odveta: nabídka, kterou soupeř přijme nebo odmítne ----
  /** stav odvety (starší server posílá jen kód partie) */
  const rematchOf = (g: OnlineGame | null) => g?.rematch ?? (g?.rematchId ? { id: g.rematchId, status: 'active' as const, mine: false } : null);
  const rematchInfo = $derived(rematchOf(game));
  /** soupeř moji nabídku nepřijal (jen do příští změny) */
  let rematchDeclined = $state(false);

  async function offerRematch() {
    sending = true;
    rematchDeclined = false;
    try {
      await api.rematch(gameId);
      // zůstáváme u dohrané partie (rozbor) – nová začne, až soupeř nabídku přijme
      apply(await api.get(gameId));
      error = '';
    } catch (e) {
      error = (e as Error).message;
    }
    sending = false;
  }

  async function acceptRematch() {
    const id = rematchInfo?.id;
    if (!id) return;
    sending = true;
    try {
      await api.join(id);
      go(`/online/${id}`);
    } catch (e) {
      error = (e as Error).message;
    }
    sending = false;
  }

  /** odmítnutí cizí nabídky nebo stažení vlastní */
  async function dropRematch() {
    const id = rematchInfo?.id;
    if (!id) return;
    sending = true;
    try {
      await api.cancel(id);
      apply(await api.get(gameId));
      // „soupeř nabídku nepřijal“ patří jen k nabídce, kterou odmítl on – ne k té, kterou jsem stáhl sám
      rematchDeclined = false;
      error = '';
    } catch (e) {
      error = (e as Error).message;
    }
    sending = false;
  }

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
  /**
   * Počet tahů partie včetně mého tahu, který se právě odesílá (null = nic se neodesílá). Hrát znovu nejde jen do
   * chvíle, než partie pokročí dál. Dřív blokoval tahy jakýkoli rozdělaný požadavek (`sending`): když se odpověď
   * na můj tah zdržela nebo ztratila a soupeř mezitím odpověděl, figurky nereagovaly, i když mi už běžel čas.
   * Stejně tak tahy nesmí blokovat odesílaná reakce nebo nabídka remízy.
   */
  let sentPly = $state<number | null>(null);
  const canMove = $derived(!!game && myTurn(game) && viewPly === null && !(sentPly !== null && game.moves.length <= sentPly));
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
  /** partie zrušená před začátkem (bez výsledku) */
  const aborted = $derived(!!game && isAborted(game));
  const viewReview = $derived(reviews && viewPly ? reviews[viewPly - 1] : null);
  // po skončení partie ji trenér rozebere sám (hodnocení tahů a průchod partií)
  let autoReviewed = '';
  $effect(() => {
    if (!game || game.status !== 'finished' || !game.myColor || game.moves.length < 2) return;
    if (reviews || reviewProgress || autoReviewed === game.id) return;
    autoReviewed = game.id;
    void runReview();
  });

  // dohraná online partie se počítá do dnešního plánu a série dní – každá jen jednou (i po znovunačtení)
  const COUNTED = 'sachmat.onlineCounted';
  function countFinished(g: OnlineGame) {
    if (g.status !== 'finished' || !g.myColor || g.moves.length < 2) return;
    let ids: string[] = [];
    try {
      const v = JSON.parse(localStorage.getItem(COUNTED) ?? '[]');
      if (Array.isArray(v)) ids = v;
    } catch {
      /* poškozený záznam – začneme znovu */
    }
    if (ids.includes(g.id)) return;
    persist(COUNTED, [...ids, g.id].slice(-300));
    // jen partie, která skončila nedávno – ne stará partie otevřená ze seznamu
    if (Date.now() + clockOffset - new Date(g.updatedAt).getTime() < 24 * 3600_000) bumpDay('games');
  }
  $effect(() => {
    const g = game;
    if (g?.status === 'finished') untrack(() => countFinished(g));
  });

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
  const material = $derived(materialOf(fen));

  function half(n: number): string {
    const whole = Math.floor(n);
    return n - whole >= 0.5 ? (whole ? `${whole}½` : '½') : String(whole);
  }

  // ---- vrácení tahu se souhlasem soupeře ----
  /** krátká zpráva o výsledku mé žádosti (do příští změny partie) */
  let takebackNote = $state('');
  const takebackMine = $derived(!!game?.takeback && game.takeback.by === game.myColor);
  const takebackTheirs = $derived(!!game?.takeback && !!game.myColor && game.takeback.by !== game.myColor);
  /** požádat jde, když partie běží, mám co vracet, není to zápas ani turnaj a žádost ještě nevisí */
  const canAskTakeback = $derived(
    !!game && game.status === 'active' && !!game.myColor && !game.event && !game.takeback && (game.takebacksLeft ?? 0) > 0 && game.moves.length >= (myTurn(game) ? 2 : 1),
  );

  // ---- chat s soupeřem ----
  let chatText = $state('');
  let chatError = $state('');
  let chatBusy = $state(false);
  let chatBox = $state<HTMLElement | null>(null);
  const chatOn = $derived(settings.onlineChat !== false);
  async function sendChat() {
    const text = chatText.trim();
    if (!text || chatBusy) return;
    chatBusy = true;
    chatError = '';
    try {
      const res = await api.chat(gameId, text);
      if (!game || res.version >= game.version) game = res;
      chatText = '';
      ctrl?.abort();
    } catch (e) {
      chatError = (e as Error).message;
    }
    chatBusy = false;
  }
  // nová zpráva → seznam sjede dolů
  $effect(() => {
    void game?.chat?.length;
    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
  });
  const clock2 = (iso: string) => new Date(iso).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

  function apply(g: OnlineGame) {
    const prev = game;
    // výsledek mé žádosti o vrácení tahu: partie se zkrátila = povoleno, žádost zmizela = odmítnuto
    if (prev && prev.id === g.id && prev.takeback && prev.takeback.by === prev.myColor && !g.takeback) {
      if (g.moves.length < prev.moves.length) {
        takebackNote = 'Soupeř ti povolil vrátit tah.';
        viewPly = null;
      } else if (g.moves.length === prev.moves.length && g.status === 'active') takebackNote = 'Soupeř vrácení tahu nepovolil – partie pokračuje.';
    } else if (prev && g.moves.length !== prev.moves.length) takebackNote = '';
    // soupeř napsal zprávu
    if (prev && prev.id === g.id && (g.chat?.length ?? 0) > (prev.chat?.length ?? 0) && g.chat!.at(-1)!.c !== g.myColor && chatOn) sound.move();
    checkReactions(prev, g);
    game = g;
    applied++;
    // moje nabídka odvety: soupeř ji přijal → rovnou do nové partie; odmítl → krátká zpráva
    const offered = rematchOf(prev);
    if (prev && prev.id === g.id && offered?.mine && offered.status === 'waiting') {
      const nowR = rematchOf(g);
      if (nowR?.status === 'active') go(`/online/${nowR.id}`);
      else if (!nowR) rematchDeclined = true;
    }
    // tah, který se „neodeslal“, na serveru nakonec je (ztratila se jen odpověď) nebo partie pokročila
    if (moveError && (g.moves.length > failedAtPly || g.status !== 'active')) moveError = '';
    applyAnalysis(g);
    // zvuk a vibrace, když soupeř táhl
    if (prev && g.moves.length > prev.moves.length && myTurn(g)) {
      const r = tryMove(positions.fens[positions.fens.length - 2] ?? g.startFen, g.moves[g.moves.length - 1]);
      if (r?.chess.inCheck()) sound.check();
      else if (r?.move.captured) sound.capture();
      else sound.move();
    }
    if (prev && g.status === 'finished' && prev.status !== 'finished') sound.warn();
  }

  /**
   * Dohraná partie se po dvou minutách přestane dotazovat serveru – čtení rozboru nemá stát tolik co hraní
   * (docs/audit-2026-12/online.md A7). Dotazování běží dál, dokud je otevřený společný rozbor nebo čeká nabídka
   * odvety, a obnoví se, když se stránka znovu ukáže nebo hráč zapne společný rozbor.
   */
  const IDLE_AFTER_MS = 120_000;
  let finishedAt = 0;
  let pollIdle = $state(false);
  function shouldIdle(g: OnlineGame): boolean {
    if (g.status !== 'finished') {
      finishedAt = 0;
      return false;
    }
    finishedAt ||= Date.now();
    return !together && !(g.rematch && g.rematch.status === 'waiting') && Date.now() - finishedAt > IDLE_AFTER_MS;
  }
  function wakePoll() {
    if (!pollIdle || !alive) return;
    pollIdle = false;
    finishedAt = Date.now();
    void poll();
  }
  $effect(() => {
    if (together) untrack(wakePoll);
  });

  async function poll() {
    while (alive) {
      if (document.visibilityState !== 'visible') {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      ctrl = new AbortController();
      try {
        // po neodeslaném tahu se neptáme „od verze“ – chceme hned skutečný stav a použijeme ho vždy
        const force = stale;
        const g = await api.get(gameId, force ? -1 : (game?.version ?? -1), ctrl.signal);
        if (!alive) return;
        const changed = !game || force || stale || g.version !== game.version;
        if (changed) {
          apply(g);
          lastChange = Date.now();
        }
        stale = false;
        error = '';
        if (shouldIdle(g)) {
          pollIdle = true;
          return;
        }
        if (g.status === 'finished' && g.rematchId === null && !together) {
          // po konci partie stačí kontrolovat zřídka (kvůli odvetě)
          await new Promise((r) => setTimeout(r, 4000));
        } else if (!changed) await quietPause(g);
      } catch (e) {
        if (!alive) return;
        if ((e as Error).name === 'AbortError') continue;
        error = (e as Error).message;
        // partie neexistuje (zrušená pozvánka) nebo zařízení už není přihlášené: další dotazy nic nezmění
        const st = (e as { status?: number }).status;
        if (st === 401 || st === 403 || st === 404) return;
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  /**
   * Partie bez hodin, ve které se dlouho nic neděje (soupeř přemýšlí hodiny): mezi dotazy na server pauza.
   * Po 3 minutách klidu 15 s, po čtvrt hodině minuta. O tahu soupeře se hráč dozví nejpozději za tu dobu – a hned
   * upozorněním, pokud je má zapnuté. Partie na hodiny se ptá dál bez pauzy.
   */
  let lastChange = Date.now();
  async function quietPause(g: OnlineGame) {
    if (g.status !== 'active' || g.clock) return;
    const quiet = Date.now() - lastChange;
    const pause = quiet > 15 * 60_000 ? 60_000 : quiet > 3 * 60_000 ? 15_000 : 0;
    const until = Date.now() + pause;
    // po kouscích: návrat na stránku nebo vlastní tah (lastChange) pauzu ukončí
    while (alive && Date.now() < until && Date.now() - lastChange > 3 * 60_000) await new Promise((r) => setTimeout(r, 1000));
  }

  function onVisibility() {
    if (document.visibilityState === 'visible') lastChange = Date.now();
    if (document.visibilityState === 'hidden') ctrl?.abort();
    // návrat na stránku s dohranou partií: jedno kolo dotazů navíc (mohla mezitím přijít nabídka odvety)
    else wakePoll();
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

  /** z hodnocení partie: ukáže tah na šachovnici */
  function showMove(p: number) {
    viewPly = p;
    document.querySelector('.board-col, .board-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!game || !canMove) return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(game.fen, uci);
    if (!r) return;
    r.move.captured ? sound.capture() : sound.move();
    // okamžitě ukázat tah, server ho potvrdí
    const before = game;
    const version = game.version;
    let clock = game.clock ?? null;
    // partie na hodiny: čas nad tahem (kolik chyb vzniká ze spěchu)
    if (clock && clock.running === game.myColor && clock.turnStartedAt) {
      recordOnlineTime(gameId, game.moves.length, serverNow - Date.parse(clock.turnStartedAt));
    }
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
    const appliedAt = applied;
    const mine = before.moves.length + 1;
    sending = true;
    sentPly = mine;
    moveError = '';
    try {
      const res = await api.move(gameId, uci, version, before.moves.length, MOVE_TIMEOUT_MS);
      // odpověď, která přišla až po novějším stavu (soupeř mezitím táhl), ho nesmí přepsat starším
      if (!game || res.version >= game.version) game = res;
      ctrl?.abort();
      error = '';
    } catch (e) {
      error = (e as Error).message;
      let fresh: OnlineGame | null = null;
      try {
        fresh = await api.get(gameId);
      } catch {
        /* server se neozval */
      }
      if (fresh) {
        // server odpověděl: platí jeho stav (tah odmítl, nebo ho má a ztratila se jen odpověď)
        apply(fresh);
        stale = false;
      } else {
        // Tah neodešel a server se neozval: vrátíme pozici před tahem, jinak by tah na šachovnici
        // zůstal „zahraný“, i když o něm server neví (a hráči by běžel čas).
        if (applied === appliedAt) game = before;
        stale = true;
        ctrl?.abort();
      }
      if (game && game.status === 'active' && game.moves.length <= before.moves.length) {
        failedAtPly = before.moves.length;
        moveError = 'Tah se neodeslal – zkus to znovu.';
      }
    }
    if (sentPly === mine) sentPly = null;
    sending = false;
  }

  async function act(fn: () => Promise<OnlineGame>) {
    sending = true;
    try {
      const res = await fn();
      if (!game || res.version >= game.version) game = res;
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

  /** vyzvaný hráč pozvánku (i nabídku odvety) odmítne */
  async function declineInvite() {
    try {
      await api.cancel(gameId);
      go('/online');
    } catch (e) {
      error = (e as Error).message;
    }
  }

  async function share() {
    const url = inviteUrl(gameId);
    const text = `Zahraj si se mnou šachy v aplikaci Šachmat! Kód partie: ${gameId}`;
    // s obrázkem pozvánky; kde to prohlížeč neumí, jen text s odkazem nebo schránka
    if ((await shareWithImage('pozvanka', { title: 'Šachová partie', text, url })) !== 'copied') return;
    copied = true;
    setTimeout(() => (copied = false), 2500);
  }

  /** po odchodu z partie rozbor nepokračuje na pozadí (nezdržuje engine jiné obrazovce) */
  const reviewSignal = { cancelled: false };
  async function runReview() {
    if (!game?.myColor) return;
    reviewProgress = [0, 1];
    try {
      const full = await reviewGameFull(game.startFen, game.moves, game.myColor, (d, t) => (reviewProgress = [d, t]), reviewSignal);
      reviews = full.reviews;
      evals = full.evals;
      const opp = (game.myColor === 'w' ? game.black : game.white)?.name ?? 'soupeř';
      savedMistakes = addMistakes(reviews, 'online', `online proti ${opp}`);
      void sendShared();
      const res = game.result;
      const outcome = res === '1/2-1/2' ? 'draw' : (res === '1-0') === (game.myColor === 'w') ? 'win' : 'loss';
      const times = onlineTimes(game.id);
      addGameRecord(reviews, { source: 'online', outcome, label: `proti ${opp}`, key: `online-${game.id}` }, times);
      logOpening(new Chess().fen(), game.moves, game.myColor ?? 'w');
      archiveGame({
        id: `online-${game.id}`,
        source: 'online',
        startFen: new Chess().fen(),
        moves: [...game.moves],
        myColor: game.myColor ?? 'w',
        result: outcome === 'win' ? 'Vyhrál jsi.' : outcome === 'loss' ? 'Prohrál jsi.' : 'Remíza.',
        outcome,
        opponent: `Online · ${opp}`,
        reviews: $state.snapshot(reviews) as (MoveReview | null)[],
        evals: full.evals,
        times,
      });
    } catch (e) {
      // přerušený rozbor (odchod z partie) není chyba
      if ((e as Error).message !== 'zrušeno') error = (e as Error).message;
    }
    reviewProgress = null;
  }

  /** Pošle shrnutí vlastního rozboru soupeři (jednou; chyba sítě nevadí – zkusí se při příštím otevření partie). */
  let sharedSent = '';
  async function sendShared() {
    const g = game;
    if (!g?.myColor || !g.result || !reviews || sharedSent === g.id) return;
    const mine = shareOf(reviews);
    if (!mine || g.shared?.[g.myColor]) return;
    sharedSent = g.id;
    try {
      apply(await api.shareReview(g.id, mine));
    } catch {
      sharedSent = '';
    }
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

  const shapes = $derived(
    together
      ? sharedShapes
      : viewReview
        ? viewReview.arrows.map((a) => ({ orig: a.orig, dest: a.dest, brush: a.brush }))
        : [],
  );
  const analysisKey = (p: number, sh: Shape[]) => `${p}|${JSON.stringify(sh)}`;
  /** partner v rozboru: soupeř poslal pozici v posledních 3 minutách */
  /** kdy soupeř naposledy něco v rozboru udělal (čas serveru) */
  let partnerSeenAt = $state(0);
  /** kdy jsme naposledy rozbor poslali nebo přijali (čas zařízení) */
  let lastSync = 0;
  const partnerHere = $derived(partnerSeenAt > 0 && now + clockOffset - partnerSeenAt < 3 * 60_000);

  function applyAnalysis(g: OnlineGame) {
    const a = g.analysis;
    if (!a || a.at <= seenAnalysisAt) return;
    seenAnalysisAt = a.at;
    if (a.by !== identity()?.id) partnerSeenAt = a.at;
    if (!together || a.by === identity()?.id) return;
    lastSync = Date.now();
    syncedKey = analysisKey(a.ply, a.shapes);
    viewPly = a.ply >= g.moves.length ? null : a.ply;
    sharedShapes = a.shapes;
  }

  // místní změna pozice nebo šipek → pošleme ji druhému hráči
  let sendTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!together || !game || game.status !== 'finished' || !game.myColor) return;
    const key = analysisKey(ply, sharedShapes);
    if (key === syncedKey) return;
    const p = ply;
    const sh = $state.snapshot(sharedShapes);
    clearTimeout(sendTimer);
    sendTimer = setTimeout(() => sendAnalysis(p, sh, key), 250);
  });

  function sendAnalysis(p: number, sh: Shape[], key = analysisKey(p, sh)) {
    syncedKey = key;
    lastSync = Date.now();
    api.analysis(gameId, p, sh).catch((e) => (error = (e as Error).message));
  }

  // občas dáme vědět, že jsme pořád v rozboru (jen když se nic neděje)
  $effect(() => {
    if (!together) return;
    const t = setInterval(() => {
      if (!game || game.status !== 'finished' || Date.now() - lastSync < 50_000) return;
      sendAnalysis(ply, $state.snapshot(sharedShapes));
    }, 20_000);
    return () => clearInterval(t);
  });

  async function startTogether() {
    together = true;
    sharedShapes = [];
    // samotné připojení nic neposílá – jinak bychom soupeři smazali jeho šipky
    syncedKey = analysisKey(ply, []);
    // když už soupeř v rozboru je, naskočíme na jeho pozici (podle čerstvého stavu ze serveru)
    let g = game;
    try {
      g = await api.get(gameId, -1);
      if (game && g.version !== game.version) apply(g);
    } catch {
      // offline – vezmeme, co známe
    }
    const a = g?.analysis;
    if (a && a.by !== identity()?.id) {
      seenAnalysisAt = 0;
      applyAnalysis(g!);
    }
    // ohlásíme se – posíláme stejnou pozici a šipky, jaké soupeř právě má
    if (together) sendAnalysis(ply, $state.snapshot(sharedShapes));
  }

  function selectSquare(sq: string) {
    if (!together) return;
    if (!arrowFrom) {
      arrowFrom = sq;
      return;
    }
    const from = arrowFrom;
    arrowFrom = null;
    const shape: Shape = from === sq ? { orig: sq, brush } : { orig: from, dest: sq, brush };
    const same = (x: Shape) => x.orig === shape.orig && x.dest === shape.dest;
    sharedShapes = sharedShapes.some(same) ? sharedShapes.filter((x) => !same(x)) : [...sharedShapes, shape].slice(-12);
  }

  onMount(() => {
    document.addEventListener('visibilitychange', onVisibility);
    poll();
  });
  onDestroy(() => {
    alive = false;
    reviewSignal.cancelled = true;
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

  const wonOnline = $derived(!!game && game.status === 'finished' && !!game.myColor && game.result === (game.myColor === 'w' ? '1-0' : '0-1'));
  let winNote = $state('');
  async function shareWin() {
    const opp = (game?.myColor === 'w' ? game?.black : game?.white)?.name ?? 'soupeř';
    const r = await shareWithImage('vyhra', { title: 'Šachmat – vyhraná partie', text: `Vyhrál jsem online partii proti hráči ${opp}.`, url: APP_URL });
    winNote = r === 'copied' ? 'Zkopírováno do schránky.' : '';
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
    {#if avatarImage(p?.avatar)}<Face name={avatarImage(p?.avatar)!} size={24} eager />{/if}
    <span class="pname">{p?.name ?? '…'}{#if p?.rating}<span class="rating">{p.rating}</span>{/if}</span>
    {#if bubbles[color]}<span class="bubble" class:text={bubbles[color]!.length > 3} aria-live="polite">{bubbles[color]}</span>{/if}
    <span class="taken" role="img" aria-label="Sebrané figury{material.count[color] ? '' : ': žádné'}">{material.taken[color]}{#if lead > 0}<span class="lead">+{lead}</span>{/if}</span>
    {#if !top && game?.myColor && game.status !== 'waiting'}
      <span class="react">
        <button class="react-btn" aria-label="Poslat reakci" aria-expanded={showReactions} onclick={() => (showReactions = !showReactions)}><Icon name="smile" size={18} /></button>
        {#if showReactions}
          <span class="react-pick" role="group" aria-label="Reakce">
            <span class="emojis">
              {#each REACTIONS as e}<button onclick={() => react(e)} aria-label="Reakce {e}">{e}</button>{/each}
            </span>
            {#each QUICK_MESSAGES as m}<button class="msg" onclick={() => react(m)}>{m}</button>{/each}
            <button class="msg mute" aria-pressed={muted} onclick={toggleMute}><Icon name={muted ? 'bell' : 'bellOff'} size={16} /> {muted ? 'Zase ukazovat reakce soupeře' : 'Ztlumit reakce soupeře'}</button>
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
      marked={arrowFrom ? [arrowFrom] : []}
      celebrate={{
        myColor: game?.myColor === 'w' || game?.myColor === 'b' ? game.myColor : null,
        active: viewPly === null && !!game,
        ending: !game ? undefined : game.status === 'finished' ? onlineEndBanner(resultText(game), game.result, game.myColor === 'w' || game.myColor === 'b' ? game.myColor : null) : game.status === 'active' ? null : undefined,
      }}
      onmove={onMove}
      onswipe={step}
      onselect={selectSquare}
    />
    {@render bar(orientation === 'white' ? 'w' : 'b', false)}
    {#if moveError}<p class="err move-err" role="alert">{moveError}</p>{/if}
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
        <div class="row">
          <button class="primary" onclick={join} disabled={sending}>Přijmout a hrát</button>
          {#if game.invited?.me}<button onclick={declineInvite} disabled={sending}>Odmítnout</button>{/if}
        </div>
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
          <button class="primary" onclick={share}><Icon name="share" size={18} /> Poslat pozvánku</button>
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
          <span class="spect"><Icon name="eye" size={18} /> Sleduješ partii{#if game.status === 'active'}{' '}naživo{/if}.</span>
          <span class="muted small">Tahy se ukazují průběžně, šipkami nebo přejetím po šachovnici procházíš zápis.</span>
        {/if}
        {#if sending}<span class="muted small">odesílám…</span>{/if}
        {#if game.event}
          <a class="limit small" href="#/online/z/{game.event.id}">
            <Icon name={eventInfo?.kind === 'match' ? 'swords' : 'trophy'} size={16} /> {eventLabel}
          </a>
        {/if}
        {#if game.clock && game.status === 'active'}
          <span class="limit small muted">
            <Icon name="clock" size={18} /> {clockLabel(game.clock)}{#if !game.clock.running}{' · '}hodiny se spustí po prvním tahu obou hráčů{/if}
          </span>
        {/if}
        {#if firstLeft !== null && game.myColor}
          <span class="limit small first-move" class:urgent={firstLeft < 2 * 60_000}>
            {#if firstLeft > 0}
              {myTurn(game) ? 'Na první tah máš ještě' : 'Soupeř má na první tah ještě'} {formatLeft(firstLeft)}.
            {:else if game.event}
              {myTurn(game) ? 'Čas na první tah vypršel – zahraj hned, jinak partii prohraješ.' : 'Soupeř nezačal hrát včas.'}
            {:else}
              První tah nepřišel včas – partie se ruší.
            {/if}
          </span>
        {/if}
        {#if game.h2h && game.h2h.games > 0 && opponent}
          <span class="limit small">
            Vzájemné skóre: <strong>Ty {half(game.h2h.me)} : {half(game.h2h.opp)} {opponent.name}</strong>
            <span class="muted">({game.h2h.games} {partie(game.h2h.games)})</span>
          </span>
        {/if}
        {#if game.status === 'active' && deadlineLeft !== null}
          <span class="limit small" class:urgent={deadlineLeft < 3 * 3600_000}>
            <Icon name="clock" size={18} /> {#if deadlineLeft <= 0}{myTurn(game) ? 'Tvůj čas na tah vypršel – zahraj co nejdřív' : 'Soupeři vypršel čas na tah'}{:else}{myTurn(game) ? 'Na tvůj tah zbývá' : 'Soupeři na tah zbývá'} {formatLeft(deadlineLeft)}{/if}
            <span class="muted">(limit {MOVE_LIMITS.find((l) => l.hours === game!.moveLimitHours)?.label ?? `${game.moveLimitHours} h`})</span>
          </span>
        {/if}
        {#if rated}<span class="limit small muted rated-note">{rated}</span>{/if}
      </div>

      {#if canClaim}
        <div class="card offer">
          <p>{opponent?.name ?? 'Soupeř'} {notStarted ? 'nezačal hrát včas' : 'nestihl táhnout v časovém limitu'}.</p>
          <div class="row">
            <button class="primary" onclick={claim} disabled={sending}><Icon name="trophy" size={18} /> Ukončit a vzít si výhru</button>
          </div>
          <p class="muted small">Nebo počkej – jakmile soupeř zahraje, partie normálně pokračuje.</p>
        </div>
      {/if}

      {#if game.status === 'active' && takebackTheirs}
        <div class="card offer" data-testid="takeback-ask">
          <p><strong>{opponent?.name}</strong> se spletl(a) a žádá o vrácení {game.takeback!.plies === 2 ? 'svého posledního tahu (i s tvou odpovědí)' : 'svého posledního tahu'}.</p>
          <div class="row">
            <button class="primary" disabled={sending} onclick={() => act(() => api.takeback(gameId, 'accept'))}>Povolit</button>
            <button disabled={sending} onclick={() => act(() => api.takeback(gameId, 'decline'))}>Nepovolit</button>
          </div>
        </div>
      {:else if game.status === 'active' && takebackMine}
        <div class="card offer" data-testid="takeback-wait">
          <p>Čekám, jestli ti <strong>{opponent?.name}</strong> povolí vrátit tah. Když nepovolí, partie pokračuje.</p>
          <div class="row"><button disabled={sending} onclick={() => act(() => api.takeback(gameId, 'decline'))}>Stáhnout žádost</button></div>
        </div>
      {:else if takebackNote && game.status === 'active'}
        <p class="muted small" role="status" data-testid="takeback-note">{takebackNote}</p>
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

      {#if game.status === 'finished' && !game.event && game.myColor && rematchInfo?.status === 'waiting' && !rematchInfo.mine}
        <!-- odveta je nabídka: nová partie začne, až ji přijmu (nahoře, ať ji pod rozborem nepřehlédnu) -->
        <div class="card offer">
          <p class="rematch"><strong>{opponent?.name ?? 'Soupeř'}</strong> nabízí {aborted ? 'novou partii' : 'odvetu (barvy se prohodí)'}.</p>
          <div class="row">
            <button class="primary" onclick={acceptRematch} disabled={sending}>Přijmout {aborted ? 'partii' : 'odvetu'}</button>
            <button onclick={dropRematch} disabled={sending}>Teď ne</button>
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
                  <button class="mv {r ? r.cls : ''}" class:only={r?.only} class:active={ply === i + 1} title={r?.only ? 'Skvělý tah' : undefined} onclick={() => (viewPly = i + 1 === game!.moves.length ? null : i + 1)}>
                    {positions.sans[i]}{#if r && r.cls !== 'ok'}<sup>{r.only ? '!' : CLASS_ICON[r.cls]}</sup>{/if}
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

      {#if walk && reviews && game.myColor}
        <WalkPanel
          {reviews}
          sans={positions.sans}
          {ply}
          myColor={game.myColor}
          startFen={game.startFen}
          {evals}
          onply={(p) => (viewPly = Math.max(0, Math.min(game!.moves.length, p)))}
          onclose={() => ((walk = false), (viewPly = null))}
        />
      {:else if viewReview}
        <article class="card review {viewReview.cls}">
          <h3>{viewReview.san} – {CLASS_LABEL[viewReview.cls]}</h3>
          {#each viewReview.lines as l}<CoachText text={l} />{/each}
          <HumanShare startFen={game.startFen} moves={game.moves} review={viewReview} />
        </article>
      {/if}

      {#if game.myColor}
        <div class="card chat" data-testid="chat">
          <div class="chat-head">
            <h3><Icon name="mail" size={18} /> Chat se soupeřem</h3>
            <button class="link small" onclick={() => ((settings.onlineChat = !chatOn), saveSettings())}>{chatOn ? 'skrýt' : 'zobrazit'}</button>
          </div>
          {#if chatOn}
            {#if game.chat?.length}
              <ul class="chat-list" bind:this={chatBox} aria-live="polite">
                {#each game.chat as m (m.id)}
                  <li class:mine={m.c === game.myColor}><span class="bubble-msg">{m.t}</span><span class="muted when">{clock2(m.at)}</span></li>
                {/each}
              </ul>
            {:else}
              <p class="muted small">Zatím žádné zprávy. Vidíte je jen vy dva.</p>
            {/if}
            <form
              class="chat-form"
              onsubmit={(e) => {
                e.preventDefault();
                void sendChat();
              }}
            >
              <input bind:value={chatText} maxlength="200" placeholder="Napiš zprávu…" aria-label="Zpráva soupeři" enterkeyhint="send" autocomplete="off" />
              <button class="primary" disabled={chatBusy || !chatText.trim()} aria-label="Odeslat zprávu"><Icon name="play" size={18} /></button>
            </form>
            {#if chatError}<p class="err small">{chatError}</p>{/if}
          {:else}
            <p class="muted small">Chat je skrytý{game.chat?.length ? ` (${game.chat.length} zpráv)` : ''}.</p>
          {/if}
        </div>
      {/if}

      {#if game.status === 'active' && game.myColor}
        <div class="row">
          {#if notStarted}
            <!-- partie ještě nezačala: místo remízy a vzdání ji jde zrušit (v zápase jen jednou, pak zbývá vzdát) -->
            {#if game.canAbort !== false}<button onclick={abort} disabled={sending}>✕ Zrušit partii</button>{/if}
            {#if game.event || game.canAbort === false}<button onclick={resign} disabled={sending}><Icon name="flag" size={18} /> Vzdát</button>{/if}
          {:else}
            <button onclick={() => act(() => api.draw(gameId, 'offer'))} disabled={sending || game.drawOffer === game.myColor}>
              {game.drawOffer === game.myColor ? 'Remíza nabídnuta' : '½ Nabídnout remízu'}
            </button>
            <button onclick={resign} disabled={sending}><Icon name="flag" size={18} /> Vzdát</button>
            {#if canAskTakeback}
              <button onclick={() => act(() => api.takeback(gameId, 'ask'))} disabled={sending} data-testid="takeback-btn"><Icon name="skipStart" size={18} /> Požádat o vrácení tahu</button>
            {/if}
          {/if}
        </div>
        {#if notStarted && game.canAbort !== false}
          <p class="muted small abort-hint">
            {game.event
              ? 'Než oba zahrajete první tah, jde partie jednou zrušit – hraje se pak znovu.'
              : 'Než oba zahrajete první tah, jde partie zrušit – nic se nepočítá.'}
          </p>
        {/if}
      {/if}

      {#if game.status === 'finished'}
        <div class="card">
          {#if wonOnline}
            <p><button data-testid="share-win" onclick={shareWin}><Icon name="trophy" size={18} /> Pochlubit se výhrou</button>{#if winNote}{' '}<span class="muted small">{winNote}</span>{/if}</p>
          {/if}
          {#if summary && reviews}
            {#if !walk}<GameReport rulesActive={history.find((h) => h.key === `online-${game?.id}`)?.rules} {reviews} times={onlineTimes(game.id)} outcome={game.result === '1/2-1/2' ? 'draw' : (game.result === '1-0') === (game.myColor === 'w') ? 'win' : 'loss'} onTime={game.reason === 'flag' || game.reason === 'timeout'} onwalk={() => ((walk = true), (viewPly = 0))} onpick={showMove} />{/if}
            {#if savedMistakes}
              <p class="muted">
                {savedMistakes === 1 ? 'Jedna chyba se uložila' : savedMistakes < 5 ? `${savedMistakes} chyby se uložily` : `${savedMistakes} chyb se uložilo`} do
                <a href="#/trenink/chyby">Mých chyb</a> – vrátí se ti jako úlohy.
              </p>
            {/if}
          {:else if reviewProgress}
            <GameReport reviews={[]} progress={reviewProgress} />
          {:else if game.myColor && game.moves.length >= 2}
            <button class="primary" onclick={runReview}><Icon name="search" size={18} /> Rozebrat partii s trenérem</button>
          {/if}
          {#if !game.event && game.myColor && rematchInfo?.status === 'waiting' && rematchInfo.mine}
            <!-- moje nabídka: nová partie začne, až ji soupeř přijme -->
            <p class="rematch" role="status"><span class="dotpulse"></span> {aborted ? 'Nová partie' : 'Odveta'} nabídnuta – čekám, až ji {opponent?.name ?? 'soupeř'} přijme.</p>
          {:else if rematchDeclined}
            <p class="rematch muted" role="status">{opponent?.name ?? 'Soupeř'} nabídku nepřijal.</p>
          {/if}
          <div class="row">
            {#if game.event}
              {#if aborted && rematchInfo}<button class="primary" onclick={() => go(`/online/${rematchInfo!.id}`)}>Hraje se znovu →</button>{/if}
              <a class="button" class:primary={!(aborted && rematchInfo)} href="#/online/z/{game.event.id}">{eventInfo?.kind === 'match'
                  ? eventInfo.status === 'finished'
                    ? 'Výsledek zápasu →'
                    : aborted
                      ? 'Přehled zápasu →'
                      : 'Další partie zápasu →'
                  : eventInfo?.kind === 'tournament'
                    ? 'Tabulka turnaje →'
                    : 'Zpět na zápas / turnaj →'}</a>
            {:else if rematchInfo?.status === 'waiting' && game.myColor}
              <!-- cizí nabídka má vlastní kartu nahoře (přijmout / teď ne) -->
              {#if rematchInfo.mine}<button onclick={dropRematch} disabled={sending}>Stáhnout nabídku</button>{/if}
            {:else if rematchInfo}
              <button class="primary" onclick={() => go(`/online/${rematchInfo!.id}`)}>{rematchInfo.status === 'active' ? 'Odveta se hraje →' : 'Odveta →'}</button>
            {:else if game.myColor}
              <button onclick={offerRematch} disabled={sending}><Icon name="repeat" size={18} /> {aborted ? 'Nabídnout novou partii' : 'Nabídnout odvetu (barvy se prohodí)'}</button>
            {/if}
          </div>
        </div>
        {#if game.myColor && !aborted}
          <div class="card together" class:on={together}>
            <h2><Icon name="users" size={18} /> Společný rozbor</h2>
            {#if !together}
              <p class="muted small">
                Projděte partii spolu: oba uvidíte stejnou pozici a šipky. Domluvte se třeba po telefonu, co jste v partii viděli.
                {#if partnerHere}<strong class="good-text">{opponent?.name ?? 'Soupeř'} už v rozboru je.</strong>{/if}
              </p>
              <button class="primary" onclick={startTogether}>Spustit společný rozbor</button>
            {:else}
              <p class="muted small">
                Listuj tahy (šipky ◀ ▶ nebo přejetím) – soupeř uvidí totéž. Šipku nakreslíš ťuknutím na dvě pole, kroužek dvojím
                ťuknutím na jedno.
                {#if partnerHere}<span class="good-text">● {opponent?.name ?? 'Soupeř'} je s tebou.</span>{:else}Čekám, až se připojí {opponent?.name ?? 'soupeř'}…{/if}
              </p>
              <div class="row brushes">
                {#each [['green', 'Zelená'], ['red', 'Červená'], ['blue', 'Modrá'], ['yellow', 'Žlutá']] as [b, label]}
                  <button class="brush {b}" class:sel={brush === b} aria-label={label} aria-pressed={brush === b} onclick={() => (brush = b as typeof brush)}></button>
                {/each}
                <button onclick={() => (sharedShapes = [])} disabled={!sharedShapes.length}>Smazat šipky</button>
                <button class="link" onclick={() => ((together = false), (arrowFrom = null))}>Ukončit</button>
              </div>
            {/if}
          </div>
        {/if}
        {#if !aborted}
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
        {/if}
        {#if game.shared && game.myColor && game.result && (game.shared.w || game.shared.b)}
          <SharedReviewCard
            shared={game.shared}
            myColor={game.myColor}
            names={{ w: game.white?.name ?? 'Bílý', b: game.black?.name ?? 'Černý' }}
            whiteStarts={game.startFen.split(' ')[1] === 'w'}
            times={game.moveTimes ?? []}
            clocked={!!game.clock}
            sans={positions.sans}
            onpick={showMove}
          />
        {/if}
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
    /* jeden sloupec přesně na šířku obrazovky – obsah (dlouhý text) ho nesmí roztáhnout (Safari) */
    grid-template-columns: minmax(0, 1fr);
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
    font-size: var(--fs-base);
    letter-spacing: -0.18em;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    min-width: 0;
  }
  .lead {
    letter-spacing: 0;
    margin-left: 0.35rem;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--text);
  }
  .clock {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-md);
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
    color: var(--on-accent);
  }
  .clock.low.running,
  .clock.out {
    background: #e03131;
    color: #fff;
  }
  .bubble {
    font-size: var(--fs-xl);
    line-height: 1;
    animation: pop 0.35s ease-out;
  }
  .bubble.text {
    font-size: var(--fs-sm);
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
    font-size: var(--fs-sm);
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
    font-size: var(--fs-md);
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
    font-size: var(--fs-lg);
    padding: 0.2rem 0.3rem;
    background: none;
    border: 0;
    min-width: 2.4rem;
    min-height: 2.4rem;
  }
  .react-pick button.msg {
    font-size: var(--fs-sm);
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
  .rematch {
    margin: 0 0 0.6rem;
  }
  .abort-hint {
    margin: 0.4rem 0 0;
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
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
    align-content: start;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: var(--fs-md);
  }
  h3 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-base);
  }
  .code {
    font-size: var(--fs-2xl);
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
  .chat-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .chat-head h3 {
    margin: 0;
    font-size: var(--fs-md, 1rem);
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .chat-list {
    list-style: none;
    margin: 0.5rem 0;
    padding: 0;
    display: grid;
    gap: 0.3rem;
    max-height: 11rem;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .chat-list li {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
  }
  .chat-list li.mine {
    flex-direction: row-reverse;
  }
  .bubble-msg {
    max-width: 80%;
    padding: 0.3rem 0.6rem;
    border-radius: 12px;
    background: var(--panel-2);
    overflow-wrap: anywhere;
  }
  .chat-list li.mine .bubble-msg {
    background: color-mix(in srgb, var(--accent) 22%, var(--panel-2));
  }
  .when {
    font-size: var(--fs-xs, 0.75rem);
    flex: none;
  }
  .chat-form {
    display: flex;
    gap: 0.4rem;
  }
  .chat-form input {
    flex: 1;
    min-width: 0;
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
    font-size: var(--fs-sm);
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
    color: var(--on-accent);
  }
  .mv sup {
    font-size: 0.7em;
  }
  .mv.blunder sup {
    color: var(--bad);
  }
  .mv.mistake sup {
    color: var(--warn);
  }
  .mv.inaccuracy sup {
    color: var(--c-yellow);
  }
  .mv.best sup,
  .mv.good sup {
    color: var(--good);
  }
  /* skvělý tah (jediný dobrý v pozici) */
  .mv.only sup {
    color: var(--c-blue);
    font-weight: 800;
    font-size: 0.85em;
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
    border-color: var(--bad);
  }
  .review.best,
  .review.good {
    border-color: var(--good);
  }
  .review :global(p) {
    margin: 0.2rem 0;
  }
  .err {
    color: var(--bad);
  }
  .move-err {
    margin: 0.4rem 0 0;
    font-weight: 650;
  }
  .small {
    font-size: var(--fs-sm);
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
  .together.on {
    border-color: var(--good);
  }
  .brushes .brush {
    width: 2.2rem;
    height: 2.2rem;
    min-inline-size: 0;
    padding: 0;
    border-radius: 50%;
    border: 3px solid transparent;
  }
  .brushes .brush.sel {
    border-color: var(--text);
  }
  .brush.green {
    background: #15781b;
  }
  .brush.red {
    background: #882020;
  }
  .brush.blue {
    background: #003088;
  }
  .brush.yellow {
    background: #e68f00;
  }
</style>
