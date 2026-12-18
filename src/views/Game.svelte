<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { keepAwake, isTyping } from '../lib/device';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import CoachPopup from '../components/CoachPopup.svelte';
  import EvalBar from '../components/EvalBar.svelte';
  import { engine, LEVELS, type Analysis } from '../lib/engine';
  import { bookBand, bookMove, chooseHumanMove, loadBook } from '../lib/human';
  import {
    reviewMove,
    describeThreat,
    hint,
    openingTip,
    CLASS_ICON,
    CLASS_LABEL,
    type MoveReview,
    type Arrow,
  } from '../lib/coach';
  import { cz, nullMoveFen, parseUci, tryMove, formatScore, winPct } from '../lib/chessutil';
  import { settings, saveSettings, stats, saveStats, bumpDay, persist, pending } from '../lib/store.svelte';
  import { sound } from '../lib/sound';
  import { addMistake, addGameRecord } from '../lib/training.svelte';
  import AiCoach from '../components/AiCoach.svelte';
  import ShareGame from '../components/ShareGame.svelte';
  import { pgnResult } from '../lib/pgn';
  import { positionContext, gameContext } from '../lib/aicoach';
  import EvalGraph from '../components/EvalGraph.svelte';
  import { openingOf, type Opening } from '../lib/openings';

  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  interface SavedGame {
    startFen: string;
    moves: string[];
    myColor: 'w' | 'b';
    level: number;
    reviews: (MoveReview | null)[];
    result: string | null;
    tips: string[];
    counted: boolean;
    /** šance bílého (0–100) po každém tahu – graf partie */
    evals?: (number | null)[];
    /** styl soupeře: Stockfish s omezenou silou, nebo „lidský“ */
    style?: 'engine' | 'human';
  }

  interface Msg {
    id: number;
    kind: 'coach' | 'tip' | 'warn' | 'info' | 'good';
    title?: string;
    lines: string[];
    ply?: number;
    action?: 'threat';
  }

  function loadGame(): SavedGame | null {
    try {
      const raw = localStorage.getItem('sachmat.game');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  let game = $state<SavedGame>(
    loadGame() ?? {
      startFen: START,
      moves: [],
      myColor: 'w',
      level: settings.level,
      reviews: [],
      result: null,
      tips: [],
      counted: false,
    },
  );

  let messages = $state<Msg[]>([]);
  let msgId = 0;
  /** rady, které na telefonu vyskočí v okně (feed pod šachovnicí by nebyl vidět) */
  let popups = $state<Msg[]>([]);
  let popupsSeen = $state(0);
  let popupView = $state(false);
  const popMq =
    typeof matchMedia === 'function'
      ? matchMedia('(max-width: 899px), (orientation: landscape) and (max-height: 560px)')
      : null;
  let gameNo = $state(0);
  let busy = $state<'none' | 'coach' | 'engine'>('none');
  let guard = $state<{ review: MoveReview; step: number } | null>(null);
  let hintLevel = $state(0);
  let extraArrows = $state<Arrow[]>([]);
  let marked = $state<string[]>([]);
  let viewPly = $state<number | null>(null);
  let showNew = $state(false);
  let flipped = $state(false);
  let liveScore = $state<Analysis | null>(null);
  let newColor = $state<'w' | 'b' | 'random'>(settings.color);
  let newLevel = $state(settings.level);
  let newStyle = $state<'engine' | 'human'>(settings.opponentStyle ?? 'human');

  /** rozbor pozice, kde je hráč na tahu (počítá se, zatímco přemýšlí) */
  let beforeFen = '';
  let beforePromise: Promise<Analysis> | null = null;

  const positions = $derived.by(() => {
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
    return { fens, sans, lasts, over: c.isGameOver(), chess: c };
  });

  const ply = $derived(viewPly ?? game.moves.length);
  const fen = $derived(positions.fens[ply]);
  const liveFen = $derived(positions.fens[positions.fens.length - 1]);
  const turn = $derived(liveFen.split(' ')[1] as 'w' | 'b');
  const myTurn = $derived(turn === game.myColor && !game.result && busy === 'none' && !guard);
  const orientation = $derived<'white' | 'black'>(
    (game.myColor === 'w') !== flipped ? 'white' : 'black',
  );
  const viewReview = $derived(viewPly !== null && viewPly > 0 ? game.reviews[viewPly - 1] : null);

  const shapes = $derived.by(() => {
    const a: Arrow[] = viewReview ? viewReview.arrows : extraArrows;
    return a.map((x) => ({ orig: x.orig, dest: x.dest, brush: x.brush }));
  });

  function save() {
    persist('sachmat.game', game);
  }

  function say(kind: Msg['kind'], lines: string[], title?: string, ply?: number, pop = false, action?: Msg['action']) {
    const m: Msg = { id: ++msgId, kind, lines, title, ply, action };
    messages = [m, ...messages].slice(0, 30);
    if (pop && settings.coachPopup && popMq?.matches) {
      if (popupsSeen >= popups.length) {
        popups = [];
        popupsSeen = 0;
      }
      popups = [...popups, m].slice(-5);
    }
  }

  const popup = $derived(popups.length > popupsSeen ? popups[popupsSeen] : null);

  function nextPopup() {
    if (popupView) viewPly = null;
    popupView = false;
    popupsSeen++;
    if (popupsSeen >= popups.length) {
      popups = [];
      popupsSeen = 0;
    }
  }

  function clearPopups() {
    if (popupView) viewPly = null;
    popupView = false;
    popups = [];
    popupsSeen = 0;
  }

  function togglePopupView() {
    if (!popup?.ply) return;
    if (popupView) {
      viewPly = null;
      popupView = false;
    } else {
      selectPly(popup.ply);
      popupView = true;
    }
  }

  function analyseBefore() {
    if (game.result) return;
    if (turn !== game.myColor) return;
    beforeFen = liveFen;
    beforePromise = engine.analyse(liveFen, { depth: 14, movetime: 1500 });
    beforePromise.then((a) => (liveScore = a)).catch(() => {});
  }

  function getBefore(fenNow: string): Promise<Analysis> {
    if (beforePromise && beforeFen === fenNow) return beforePromise;
    beforeFen = fenNow;
    beforePromise = engine.analyse(fenNow, { depth: 14, movetime: 1500 });
    return beforePromise;
  }

  function resetHelpers() {
    hintLevel = 0;
    extraArrows = [];
    marked = [];
  }

  async function onUserMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!myTurn) return;
    const fenBefore = liveFen;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fenBefore, uci);
    if (!r) return;
    clearPopups();
    resetHelpers();
    viewPly = null;
    game.moves.push(uci);
    if (r.move.captured) sound.capture();
    else sound.move();
    busy = 'coach';
    try {
      const before = await getBefore(fenBefore);
      const after = await engine.analyse(r.chess.fen(), { depth: 14, movetime: 1500 });
      liveScore = after;
      const review = reviewMove(game.moves.length, fenBefore, uci, before, after);
      const guarded =
        (settings.guard === 'blunder' && review.cls === 'blunder') ||
        (settings.guard === 'mistake' && (review.cls === 'blunder' || review.cls === 'mistake'));
      if (guarded && !r.chess.isCheckmate()) {
        // i chyba, kterou strážce zachytil, ukazuje slepé místo – vrátí se jako úloha
        addMistake(review, 'hra', 'partie s trenérem');
        busy = 'none';
        clearPopups();
        guard = { review, step: 0 };
        sound.warn();
        return;
      }
      await accept(review, r.chess.fen());
    } catch (e) {
      busy = 'none';
      if ((e as Error).message !== 'zrušeno') console.error(e);
    }
  }

  async function accept(review: MoveReview, fenAfter: string) {
    game.reviews[game.moves.length - 1] = review;
    const myMoveNo = Math.ceil(game.moves.length / 2);
    if (review.cls === 'blunder') stats.blundersPlayed++;
    addMistake(review, 'hra', 'partie s trenérem');
    const kind: Msg['kind'] =
      review.cls === 'best' || review.cls === 'good'
        ? 'good'
        : review.cls === 'ok'
          ? 'coach'
          : 'warn';
    // Hratelné tahy nekomentujeme dlouze, aby trenér nebyl otravný.
    if (review.cls !== 'ok' || review.lines.length > 1)
      say(
        kind,
        review.lines,
        `${review.san} – ${review.title}`,
        game.moves.length,
        kind === 'warn' || (kind === 'good' && review.lines.length > 1),
      );
    if (review.cls === 'best' && review.lines.length > 1) sound.good();
    const shown = new Set(game.tips);
    const tip = openingTip(review.fenBefore, review.uci, myMoveNo, shown);
    if (tip) {
      game.tips = [...shown];
      say('tip', [tip], 'Tip trenéra', undefined, true);
    }
    save();
    if (checkEnd()) return;
    await engineMove(fenAfter);
  }

  /** Tah soupeře podle zvoleného stylu. */
  async function opponentMove(fenNow: string): Promise<{ bestmove: string | null }> {
    if (game.style !== 'human') return engine.play(fenNow, LEVELS[game.level].strength);
    const rating = LEVELS[game.level].rating;
    // 1) zahájení podle partií lidí té síly (Lichess)
    if (game.moves.length < 16) {
      const book = await loadBook(bookBand(rating));
      const m = book ? bookMove(book, game.startFen, game.moves) : null;
      if (m) return { bestmove: m };
    }
    // 2) výběr z kandidátů enginu jako člověk
    const a = await engine.analyse(fenNow, { depth: rating >= 2000 ? 14 : 10, movetime: 700, multipv: 6 });
    const last = game.moves.at(-1);
    const turn = fenNow.split(' ')[1] as 'w' | 'b';
    return { bestmove: chooseHumanMove(fenNow, a.lines, turn, rating, last?.slice(2, 4)) ?? a.bestmove };
  }

  async function engineMove(fenNow: string) {
    busy = 'engine';
    try {
      const [a] = await Promise.all([opponentMove(fenNow), new Promise((r) => setTimeout(r, 350))]);
      if (!a.bestmove || liveFen !== fenNow) {
        busy = 'none';
        return;
      }
      const r = tryMove(fenNow, a.bestmove)!;
      game.moves.push(a.bestmove);
      game.reviews[game.moves.length - 1] = null;
      if (r.chess.inCheck()) sound.check();
      else if (r.move.captured) sound.capture();
      else sound.move();
      save();
      busy = 'none';
      if (checkEnd()) return;
      analyseBefore();
      if (settings.threatPrompt) maybePromptThreat();
    } catch (e) {
      busy = 'none';
      if ((e as Error).message !== 'zrušeno') console.error(e);
    }
  }

  /** Po soupeřově tahu: zkontrolujeme, jestli něco hrozí, a hráče na to upozorníme otázkou. */
  async function maybePromptThreat() {
    const fenNow = liveFen;
    const nf = nullMoveFen(fenNow);
    if (!nf) {
      say('info', ['Jsi v šachu! Nejdřív se musíš bránit.'], 'Šach');
      return;
    }
    try {
      const base = await getBefore(fenNow);
      const a = await engine.analyse(nf, { depth: 10, movetime: 600 });
      if (liveFen !== fenNow) return;
      const t = describeThreat(nf, a, game.myColor, baseWin(base));
      if (t.arrow) {
        threatReady = { fen: fenNow, text: t.text, arrow: t.arrow };
        say('info', ['Soupeř něco chystá. Než potáhneš: co hrozí? Šachy, braní, útoky…'], 'Pozor, dívej se!', undefined, true, 'threat');
      }
    } catch {
      /* zrušeno */
    }
  }
  function baseWin(a: Analysis): number {
    const sc = a.lines[0]?.score;
    return sc ? winPct(sc, game.myColor) : 50;
  }
  let threatReady = $state<{ fen: string; text: string; arrow: Arrow } | null>(null);

  async function showThreat() {
    clearPopups();
    const fenNow = liveFen;
    if (threatReady && threatReady.fen === fenNow) {
      extraArrows = [threatReady.arrow];
      say('warn', [threatReady.text], 'Co hrozí', undefined, true);
      threatReady = null;
      return;
    }
    const nf = nullMoveFen(fenNow);
    if (!nf) {
      say('info', ['Jsi v šachu – hrozba je jasná: musíš se bránit.']);
      return;
    }
    busy = 'coach';
    try {
      const base = await getBefore(fenNow);
      const a = await engine.analyse(nf, { depth: 12, movetime: 900 });
      const t = describeThreat(nf, a, game.myColor, baseWin(base));
      extraArrows = t.arrow ? [t.arrow] : [];
      say(t.arrow ? 'warn' : 'info', [t.text], 'Co hrozí', undefined, true);
    } catch {
      /* zrušeno */
    }
    busy = 'none';
  }

  async function askHint() {
    if (!myTurn) return;
    clearPopups();
    busy = 'coach';
    try {
      const a = await getBefore(liveFen);
      hintLevel = Math.min(3, hintLevel + 1);
      const h = hint(liveFen, a, hintLevel);
      extraArrows = h.arrows;
      marked = h.squares;
      say('coach', [h.text], `Nápověda ${hintLevel}/3`, undefined, true);
    } catch {
      /* zrušeno */
    }
    busy = 'none';
  }

  function guardTakeBack() {
    if (!guard) return;
    game.moves.pop();
    stats.blundersSaved++;
    saveStats();
    say('info', ['Dobře, že ses zastavil. Podívej se znovu: co může soupeř udělat po tvém tahu?'], 'Tah vrácen');
    guard = null;
    save();
    analyseBefore();
  }

  async function guardPlayAnyway() {
    if (!guard) return;
    const g = guard;
    guard = null;
    busy = 'coach';
    const fenAfter = positions.fens[positions.fens.length - 1];
    await accept(g.review, fenAfter);
  }

  function checkEnd(): boolean {
    const c = new Chess(liveFen);
    if (!c.isGameOver()) return false;
    let result: string;
    let outcome: 'win' | 'loss' | 'draw';
    if (c.isCheckmate()) {
      const loser = c.turn();
      outcome = loser === game.myColor ? 'loss' : 'win';
      result = outcome === 'win' ? 'Vyhrál jsi matem!' : 'Prohrál jsi – mat.';
    } else {
      outcome = 'draw';
      result = c.isStalemate()
        ? 'Remíza – pat.'
        : c.isThreefoldRepetition()
          ? 'Remíza – trojí opakování pozice.'
          : c.isInsufficientMaterial()
            ? 'Remíza – nedostatek materiálu.'
            : 'Remíza.';
    }
    finish(result, outcome);
    return true;
  }

  function finish(result: string, outcome: 'win' | 'loss' | 'draw') {
    game.result = result;
    if (!game.counted) {
      game.counted = true;
      stats.games++;
      if (outcome === 'win') stats.wins++;
      else if (outcome === 'loss') stats.losses++;
      else stats.draws++;
      const mine = game.reviews.filter((r): r is MoveReview => !!r);
      if (mine.length >= 5) {
        stats.accuracySum += accuracy(mine);
        stats.accuracyGames++;
      }
      addGameRecord(game.reviews, { source: 'hra', outcome, label: LEVELS[game.level]?.label });
      ratingNote = updateRating(outcome);
      saveStats();
      bumpDay('games');
    }
    save();
    void computeEvals();
    const s = summary();
    say(
      'info',
      [
        result,
        `Přesnost: ${s.acc} %. Nepřesnosti: ${s.inacc}, chyby: ${s.mist}, hrubé chyby: ${s.blund}.`,
        'Klepni na své tahy v seznamu a projdi si, co šlo lépe.',
        ...(ratingNote ? [ratingNote] : []),
      ],
      'Konec partie',
      undefined,
      true,
    );
  }

  let ratingNote = '';
  /**
   * Odhad ratingu z partií s trenérem (Elo proti síle soupeře) a případně
   * přizpůsobení síly soupeře. Počítají se jen partie od začátku s aspoň 10 tahy.
   */
  function updateRating(outcome: 'win' | 'loss' | 'draw'): string {
    if (game.startFen !== START || game.moves.length < 20) return '';
    const opp = LEVELS[game.level]?.rating ?? 1200;
    const score = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
    const expected = 1 / (1 + Math.pow(10, (opp - stats.gameRating) / 400));
    const k = stats.games <= 10 ? 60 : 30;
    const delta = Math.round(k * (score - expected));
    stats.gameRating = Math.max(400, stats.gameRating + delta);
    let note = `Odhad tvého ratingu: ${stats.gameRating} (${delta >= 0 ? '+' : ''}${delta}).`;
    if (settings.adaptive) {
      const before = settings.level;
      if (outcome === 'win') settings.level = Math.min(LEVELS.length - 1, settings.level + 1);
      else if (outcome === 'loss') settings.level = Math.max(0, settings.level - 1);
      if (settings.level !== before) {
        newLevel = settings.level;
        saveSettings();
        note += ` Příští soupeř: ${LEVELS[settings.level].label} (${LEVELS[settings.level].elo}).`;
      }
    }
    return note;
  }

  // ---------- graf průběhu partie ----------
  let evalBusy = $state(false);
  async function computeEvals() {
    if (evalBusy || game.moves.length < 4) return;
    const fens = positions.fens;
    const ev: (number | null)[] = game.evals?.length === fens.length ? [...game.evals] : fens.map(() => null);
    ev[0] ??= 50;
    // hodnocení z rozboru mých tahů už máme
    game.reviews.forEach((r, i) => {
      if (r?.scoreAfter && ev[i + 1] === null) ev[i + 1] = winPct(r.scoreAfter, 'w');
    });
    game.evals = ev;
    evalBusy = true;
    const no = gameNo;
    try {
      for (let i = 1; i < fens.length; i++) {
        if (ev[i] !== null) continue;
        const c = new Chess(fens[i]);
        if (c.isCheckmate()) ev[i] = c.turn() === 'w' ? 0 : 100;
        else if (c.isGameOver()) ev[i] = 50;
        else {
          const a = await engine.analyse(fens[i], { depth: 10, movetime: 250 });
          const sc = a.lines[0]?.score;
          ev[i] = sc ? winPct(sc, 'w') : 50;
        }
        if (no !== gameNo) return;
        game.evals = [...ev];
      }
      save();
    } catch {
      /* zrušeno */
    } finally {
      evalBusy = false;
    }
  }
  const evalMarks = $derived(
    game.reviews.flatMap((r, i) =>
      r && (r.cls === 'blunder' || r.cls === 'mistake') ? [{ ply: i + 1, kind: r.cls as 'blunder' | 'mistake' }] : [],
    ),
  );

  // ---------- název zahájení ----------
  let opening = $state<Opening | null>(null);
  $effect(() => {
    const f = positions.fens.slice(0, Math.min(ply, 40) + 1);
    if (game.startFen !== START) {
      opening = null;
      return;
    }
    const atStart = f.length <= 2;
    openingOf(f).then((o) => {
      if (o) opening = o;
      else if (atStart) opening = null;
    });
  });

  // ---------- pomalé myšlení: kontrola před odesláním tahu ----------
  let tentative = $state<{ from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n'; fen: string; san: string } | null>(null);
  let checklist = $state([false, false, false]);
  let showReplies = $state(false);
  const replies = $derived.by(() => {
    if (!tentative) return null;
    const ms = new Chess(tentative.fen).moves({ verbose: true });
    return {
      checks: ms.filter((m) => /[+#]/.test(m.san)).map((m) => cz(m.san)),
      captures: ms.filter((m) => m.captured).map((m) => cz(m.san)),
    };
  });
  function onBoardMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!settings.slowThink) return onUserMove(from, to, promotion);
    if (!myTurn) return;
    const r = tryMove(liveFen, from + to + (promotion ?? ''));
    if (!r) return;
    tentative = { from, to, promotion, fen: r.chess.fen(), san: cz(r.move.san) };
    checklist = [false, false, false];
    showReplies = false;
  }
  function confirmTentative() {
    if (!tentative) return;
    const t = tentative;
    tentative = null;
    void onUserMove(t.from, t.to, t.promotion);
  }

  function accuracy(list: MoveReview[]): number {
    if (!list.length) return 0;
    return Math.round(list.reduce((s, r) => s + r.accuracy, 0) / list.length);
  }

  function summary() {
    const mine = game.reviews.filter((r): r is MoveReview => !!r);
    return {
      acc: accuracy(mine),
      inacc: mine.filter((r) => r.cls === 'inaccuracy').length,
      mist: mine.filter((r) => r.cls === 'mistake').length,
      blund: mine.filter((r) => r.cls === 'blunder').length,
    };
  }

  function resign() {
    if (game.result || !game.moves.length) return;
    if (!confirm('Opravdu se vzdát?')) return;
    engine.cancelAll();
    busy = 'none';
    finish('Vzdal ses.', 'loss');
  }

  function undo() {
    if (busy !== 'none' || guard) return;
    engine.cancelAll();
    // vrátit až po poslední vlastní tah
    let n = game.moves.length;
    if (!n) return;
    const startTurn = game.startFen.split(' ')[1];
    const colorOf = (i: number) => ((i % 2 === 0) === (startTurn === 'w') ? 'w' : 'b');
    do {
      n--;
    } while (n > 0 && colorOf(n) !== game.myColor);
    if (colorOf(n) !== game.myColor) return;
    clearPopups();
    game.moves = game.moves.slice(0, n);
    game.reviews = game.reviews.slice(0, n);
    game.result = null;
    viewPly = null;
    resetHelpers();
    save();
    say('info', ['Tah vrácen. Zkus to znovu.']);
    analyseBefore();
  }

  function startNew(fenStart = START) {
    engine.newGame();
    const color = newColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : newColor;
    settings.color = newColor;
    settings.level = newLevel;
    settings.opponentStyle = newStyle;
    saveSettings();
    game = {
      startFen: fenStart,
      moves: [],
      myColor: color,
      level: newLevel,
      style: newStyle,
      reviews: [],
      result: null,
      tips: [],
      counted: false,
    };
    messages = [];
    clearPopups();
    gameNo++;
    guard = null;
    viewPly = null;
    flipped = false;
    liveScore = null;
    threatReady = null;
    tentative = null;
    opening = null;
    resetHelpers();
    busy = 'none';
    save();
    showNew = false;
    say(
      'coach',
      [
        `Hraješ ${color === 'w' ? 'bílými' : 'černými'} proti soupeři: ${LEVELS[newLevel].label} (${LEVELS[newLevel].elo})${newStyle === 'human' ? ', hraje jako člověk' : ''}.`,
        settings.guard !== 'off'
          ? 'Strážce pozornosti je zapnutý: když uděláš hrubou chybu, zastavím tě a dám ti šanci to opravit.'
          : 'Strážce pozornosti je vypnutý – chyby rozebereme po tahu.',
        'Před každým tahem si projdi: Co chtěl soupeř? Šachy, braní, hrozby – jeho i moje.',
      ],
      'Nová partie',
      undefined,
      true,
    );
    const turnNow = fenStart.split(' ')[1];
    if (turnNow !== color) engineMove(fenStart);
    else analyseBefore();
  }

  function selectPly(p: number) {
    viewPly = p === game.moves.length ? null : p;
  }

  function step(d: number) {
    const p = Math.max(0, Math.min(game.moves.length, ply + d));
    selectPly(p);
  }

  function playFromHere() {
    if (viewPly === null) return;
    const f = positions.fens[viewPly];
    newColor = f.split(' ')[1] as 'w' | 'b';
    startNew(f);
  }

  onMount(() => {
    // engine se načte v klidové chvíli, ať je první tah soupeře hned
    engine.warmup();
    if (pending.fen) {
      const f = pending.fen;
      const note = pending.lines?.length ? { title: pending.title, lines: pending.lines } : null;
      pending.fen = null;
      pending.lines = undefined;
      pending.title = undefined;
      newColor = f.split(' ')[1] as 'w' | 'b';
      startNew(f);
      if (note) say('tip', note.lines, note.title ?? 'Plán', undefined, true);
      return;
    }
    if (!loadGame()) {
      showNew = true;
      return;
    }
    say('info', ['Pokračujeme v rozehrané partii.'], 'Vítej zpět');
    if (game.result) void computeEvals();
    if (!game.result) {
      if (turn !== game.myColor) engineMove(liveFen);
      else analyseBefore();
    }
  });

  onDestroy(() => engine.cancelAll());

  const movePairs = $derived.by(() => {
    const out: { no: number; w?: number; b?: number }[] = [];
    const startBlack = game.startFen.split(' ')[1] === 'b';
    const startNo = +game.startFen.split(' ')[5] || 1;
    positions.sans.forEach((_, i) => {
      const idx = i + (startBlack ? 1 : 0);
      const no = startNo + Math.floor(idx / 2);
      if (idx % 2 === 0) out.push({ no, w: i });
      else {
        if (!out.length || out[out.length - 1].no !== no) out.push({ no });
        out[out.length - 1].b = i;
      }
    });
    return out;
  });

  /** poslední hodnocený vlastní tah – krátce ve stavovém řádku */
  const lastVerdict = $derived.by(() => {
    for (let i = game.reviews.length - 1; i >= 0; i--) {
      const r = game.reviews[i];
      if (r) return r;
    }
    return null;
  });

  let movesEl: HTMLDivElement | undefined = $state();
  $effect(() => {
    void [positions.sans.length, ply];
    const el = movesEl;
    if (!el) return;
    queueMicrotask(() => {
      const act = el.querySelector('.mv.active') as HTMLElement | null;
      if (el.scrollWidth <= el.clientWidth + 2) {
        if (act && el.scrollHeight > el.clientHeight) el.scrollTop = act.offsetTop - el.clientHeight / 2;
        else if (!act) el.scrollTop = el.scrollHeight;
        return;
      }
      // jeden vodorovný řádek (telefon): posunout na aktivní nebo poslední tah
      el.scrollLeft = act ? act.offsetLeft - el.clientWidth / 2 : el.scrollWidth;
    });
  });

  const scoreForBar = $derived(viewReview?.scoreAfter ?? liveScore?.lines[0]?.score);

  /** kontext pro AI trenéra: pozice, na kterou se hráč právě dívá */
  function aiPositionContext() {
    const lastMine = [...game.reviews.slice(0, ply)].reverse().find((r) => r) ?? null;
    return positionContext({
      fen,
      myColor: game.myColor,
      startFen: game.startFen,
      moves: game.moves.slice(0, ply),
      lastReview: viewReview ?? lastMine,
      note: `Soupeř: počítač, síla ${LEVELS[game.level]?.label ?? ''}.${game.result ? ` Partie skončila: ${game.result}.` : ''}`,
    });
  }
  function aiGameContext() {
    return gameContext({
      startFen: game.startFen,
      moves: game.moves,
      myColor: game.myColor,
      reviews: game.reviews,
      result: game.result,
      opponent: `počítač (${LEVELS[game.level]?.label ?? ''})`,
    });
  }

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());

  // klávesnice (iPad, počítač): ←/→ tahy, Home/End začátek/konec, H nápověda, T co hrozí, U zpět, F otočit, Esc zavřít
  function onKey(e: KeyboardEvent) {
    if (isTyping(e)) return;
    if (e.key === 'Escape') {
      if (popup) nextPopup();
      else if (showNew && loadGame()) showNew = false;
      else if (viewPly !== null) viewPly = null;
      return;
    }
    if (showNew || guard) return;
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'Home') viewPly = 0;
    else if (e.key === 'End') viewPly = null;
    else if (k === 'h' && myTurn && viewPly === null) askHint();
    else if (k === 't' && myTurn && viewPly === null) showThreat();
    else if (k === 'u' && busy === 'none') undo();
    else if (k === 'f') flipped = !flipped;
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

<section class="game">
  <div class="board-col">
    <div class="board-row">
      {#if settings.evalBar}
        <EvalBar score={scoreForBar} {orientation} />
      {/if}
      <div class="board-box">
        <Board
          fen={tentative ? tentative.fen : fen}
          {orientation}
          movable={viewPly === null && myTurn && !tentative ? (game.myColor === 'w' ? 'white' : 'black') : 'none'}
          lastMove={tentative ? [tentative.from, tentative.to] : positions.lasts[ply]}
          {shapes}
          {marked}
          onmove={onBoardMove}
          onswipe={(d) => !tentative && step(d)}
        />
      </div>
    </div>
    <div class="status" aria-live="polite">
      {#if game.result}
        <strong>{game.result}</strong>
      {:else if viewPly !== null}
        Prohlížíš tah {viewPly}. <button class="link" onclick={() => (viewPly = null)}>Zpět do hry</button>
      {:else if busy === 'coach'}
        <span class="dot"></span> Trenér se dívá na tah…
      {:else if busy === 'engine'}
        <span class="dot"></span> Soupeř přemýšlí…
      {:else if myTurn}
        Jsi na tahu ({game.myColor === 'w' ? 'bílý' : 'černý'}).
        {#if lastVerdict && lastVerdict.cls !== 'ok'}
          <button class="verdict {lastVerdict.cls}" onclick={() => selectPly(lastVerdict.ply)} title="Ukázat tah">
            {lastVerdict.san}<sup>{CLASS_ICON[lastVerdict.cls]}</sup>
          </button>
        {/if}
      {/if}
      {#if settings.evalBar && scoreForBar}
        <span class="score">{formatScore(scoreForBar, game.myColor)}</span>
      {/if}
      {#if opening}<span class="opening" title="{opening.eco} {opening.name}">{opening.name}</span>{/if}
    </div>
    <div class="toolbar">
      <button onclick={askHint} disabled={!myTurn || viewPly !== null} title="Nápověda (H)"><span class="ti" aria-hidden="true">💡</span><span class="tl">Nápověda</span></button>
      <button onclick={showThreat} disabled={!myTurn || viewPly !== null} class:pulse={!!threatReady} title="Co hrozí? (T)"><span class="ti" aria-hidden="true">⚠️</span><span class="tl">Co hrozí?</span></button>
      <button onclick={undo} disabled={busy !== 'none' || !game.moves.length} title="Vrátit tah (U)"><span class="ti" aria-hidden="true">↶</span><span class="tl">Zpět</span></button>
      <button onclick={() => (flipped = !flipped)} title="Otočit šachovnici (F)"><span class="ti" aria-hidden="true">⇅</span><span class="tl">Otočit</span></button>
      <button class="nav" onclick={() => step(-1)} aria-label="Předchozí tah">◀</button>
      <button class="nav" onclick={() => step(1)} aria-label="Další tah">▶</button>
    </div>
  </div>

  <div class="side">
    {#if game.result && game.moves.length >= 4}
      {#if game.evals?.some((v) => v !== null)}
        <EvalGraph values={game.evals} current={ply} marks={evalMarks} onselect={selectPly} />
      {/if}
      {#if evalBusy}<p class="muted small">Počítám graf partie…</p>{/if}
    {/if}
    {#if movePairs.length}
    <div class="moves" role="list" aria-label="Zápis partie" bind:this={movesEl}>
      {#each movePairs as pair}
        <div class="pair" role="listitem">
          <span class="no">{pair.no}.</span>
          {#each [pair.w, pair.b] as i}
            {#if i !== undefined}
              {@const r = game.reviews[i]}
              <button class="mv {r ? r.cls : ''}" class:active={ply === i + 1} onclick={() => selectPly(i + 1)}>
                {positions.sans[i]}{#if r && r.cls !== 'ok'}<sup>{CLASS_ICON[r.cls]}</sup>{/if}
              </button>
            {:else}
              <span class="mv empty">…</span>
            {/if}
          {/each}
        </div>
      {/each}
    </div>
    {/if}

    {#if viewReview}
      <article class="msg {viewReview.cls === 'best' || viewReview.cls === 'good' ? 'good' : viewReview.cls === 'ok' ? 'coach' : 'warn'}">
        <h3>{viewReview.san} – {CLASS_LABEL[viewReview.cls]}</h3>
        {#each viewReview.lines as l}<CoachText text={l} />{/each}
        {#if viewReview.bestSan && viewReview.cls !== 'best'}
          <p class="muted">Nejlepší pokračování: <CoachText tag="span" text={viewReview.bestLine.join(' ')} /></p>
        {/if}
        <button class="link" onclick={playFromHere}>Zahrát si tuto pozici znovu</button>
      </article>
    {/if}

    <div class="feed">
      {#each messages as m (m.id)}
        <article class="msg {m.kind}">
          {#if m.title}<h3>{m.title}</h3>{/if}
          {#each m.lines as l}<CoachText text={l} />{/each}
          {#if m.ply}<button class="link" onclick={() => selectPly(m.ply!)}>Ukázat na šachovnici</button>{/if}
        </article>
      {/each}
    </div>

    {#if game.result && game.moves.length >= 10}
      <AiCoach
        kind="game"
        title="Rozbor partie s AI trenérem"
        context={aiGameContext}
        resetKey={`g${gameNo}`}
        suggestions={['Shrň mi partii', 'Co byl můj hlavní problém?', 'Na co se zaměřit v tréninku?']}
      />
    {:else}
      <AiCoach
        context={aiPositionContext}
        resetKey={`p${gameNo}`}
        suggestions={['Jaký je tady plán?', 'Co hrozí?', 'Ohodnoť můj poslední tah']}
      />
    {/if}

    {#if game.moves.length >= 2}
      <ShareGame
        game={() => ({
          startFen: game.startFen,
          moves: game.moves,
          white: game.myColor === 'w' ? 'Já' : `${game.style === 'human' ? 'Lidský soupeř' : 'Stockfish'} (${LEVELS[game.level]?.label ?? ''})`,
          black: game.myColor === 'b' ? 'Já' : `${game.style === 'human' ? 'Lidský soupeř' : 'Stockfish'} (${LEVELS[game.level]?.label ?? ''})`,
          result: pgnResult(game.result, game.myColor),
          event: 'Partie s trenérem',
        })}
      />
    {/if}

    <div class="actions">
      <button class="primary" onclick={() => (showNew = true)}>Nová partie</button>
      {#if !game.result && game.moves.length}<button onclick={resign}>Vzdát</button>{/if}
    </div>
  </div>
</section>

{#if popup && !guard && !showNew}
  {#key popup.id}
    <CoachPopup
      kind={popup.kind}
      title={popup.title}
      lines={popup.lines}
      index={popupsSeen + 1}
      total={popups.length}
      anchor=".game .board-row"
      showLabel={popup.ply ? 'Ukázat tah' : undefined}
      showing={popupView}
      onshow={popup.ply ? togglePopupView : undefined}
      onclose={nextPopup}
      actionLabel={popup.action === 'threat' ? '⚠️ Co hrozí?' : undefined}
      onaction={popup.action === 'threat' && myTurn && viewPly === null ? showThreat : undefined}
    />
  {/key}
{/if}

{#if tentative}
  <div class="overlay sheet" role="dialog" aria-modal="true" aria-labelledby="slow-h">
    <div class="card slow">
      <h2 id="slow-h">Pomalé myšlení: {tentative.san}</h2>
      <p class="muted">Než tah pošleš, projdi si kontrolu. Odpověz si poctivě v hlavě.</p>
      <label class="switch"
        ><input type="checkbox" bind:checked={checklist[0]} /> <span><strong>Šachy:</strong> jaké šachy bude mít soupeř po mém tahu?</span></label
      >
      <label class="switch"
        ><input type="checkbox" bind:checked={checklist[1]} /> <span><strong>Braní:</strong> co mi může sebrat? Nezůstane něco nekryté?</span></label
      >
      <label class="switch"
        ><input type="checkbox" bind:checked={checklist[2]} /> <span><strong>Hrozby:</strong> co soupeř chystá a řeší to můj tah?</span></label
      >
      {#if replies}
        <button class="link" onclick={() => (showReplies = !showReplies)}>
          {showReplies ? 'Skrýt' : 'Ukázat'} šachy a braní soupeře po tomto tahu
        </button>
        {#if showReplies}
          <p class="small">
            Šachy: {replies.checks.length ? replies.checks.join(', ') : 'žádné'}<br />
            Braní: {replies.captures.length ? replies.captures.join(', ') : 'žádné'}
          </p>
        {/if}
      {/if}
      <div class="row">
        <button class="primary" disabled={!checklist.every(Boolean)} onclick={confirmTentative}>Zahrát {tentative.san}</button>
        <button onclick={() => (tentative = null)}>Vymyslím jiný tah</button>
      </div>
    </div>
  </div>
{/if}

{#if guard}
  <div class="overlay sheet" role="dialog" aria-modal="true" aria-labelledby="guard-title">
    <div class="dialog guard">
      <h2 id="guard-title">✋ Zastav se!</h2>
      <p>Tah <strong>{guard.review.san}</strong> je {guard.review.cls === 'blunder' ? 'hrubá chyba' : 'chyba'}.</p>
      {#if guard.step === 0}
        <p>Podívej se na pozici očima soupeře: jaký má šach, braní nebo hrozbu?</p>
        <button class="link" onclick={() => guard && (guard.step = 1)}>Nevidím to – ukaž proč</button>
      {:else}
        {#each guard.review.lines as l}<p>{l}</p>{/each}
      {/if}
      <div class="row">
        <button class="primary" onclick={guardTakeBack}>Vrátit tah a přemýšlet</button>
        <button onclick={guardPlayAnyway}>Hrát přesto</button>
      </div>
    </div>
  </div>
{/if}

{#if showNew}
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="new-title">
    <div class="dialog">
      <h2 id="new-title">Nová partie</h2>
      <fieldset>
        <legend>Hraju za</legend>
        <div class="seg">
          <label><input type="radio" bind:group={newColor} value="w" /> Bílé</label>
          <label><input type="radio" bind:group={newColor} value="b" /> Černé</label>
          <label><input type="radio" bind:group={newColor} value="random" /> Náhodně</label>
        </div>
      </fieldset>
      <label class="field">
        Síla soupeře: <strong>{LEVELS[newLevel].label}</strong> <span class="muted">({LEVELS[newLevel].elo})</span>
        <input type="range" min="0" max={LEVELS.length - 1} bind:value={newLevel} />
      </label>
      <fieldset>
        <legend>Styl soupeře</legend>
        <div class="seg">
          <label><input type="radio" bind:group={newStyle} value="human" /> Jako člověk</label>
          <label><input type="radio" bind:group={newStyle} value="engine" /> Počítač</label>
        </div>
        <p class="muted small hint">
          {newStyle === 'human'
            ? 'Zahájení hraje podle statistik partií hráčů té síly na Lichess a chybuje jako člověk – bere zpět, přehlédne tichý tah.'
            : 'Stockfish s omezenou silou – hraje přesně a pak náhle udělá „počítačovou“ chybu.'}
        </p>
      </fieldset>
      <label class="field">
        Strážce pozornosti
        <select bind:value={settings.guard} onchange={saveSettings}>
          <option value="blunder">Zastavit mě u hrubých chyb</option>
          <option value="mistake">Zastavit mě i u chyb</option>
          <option value="off">Vypnuto</option>
        </select>
      </label>
      <div class="row">
        <button class="primary" onclick={() => startNew()}>Začít</button>
        {#if loadGame()}<button onclick={() => (showNew = false)}>Zrušit</button>{/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .game {
    display: grid;
    gap: 0.75rem;
    container: game / inline-size;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .game {
      grid-template-columns: minmax(0, min(78vh, 62%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  .board-row {
    display: flex;
    gap: 2px;
  }
  /* ukazatel hodnocení končí se šachovnicí, ne s řádkem písmen pod ní */
  .board-row > :global(.bar) {
    margin-bottom: var(--cpad);
  }
  .board-box {
    flex: 1;
    min-width: 0;
  }
  .status {
    min-height: 2rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.25rem 0;
  }
  .score {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .dot {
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
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .toolbar button {
    flex: 1 1 auto;
  }
  .pulse {
    border-color: var(--warn);
    box-shadow: 0 0 0 2px var(--warn);
    animation: glow 1.4s infinite;
  }
  @keyframes glow {
    50% {
      box-shadow: 0 0 0 5px color-mix(in srgb, var(--warn) 30%, transparent);
    }
  }
  .side {
    display: grid;
    gap: 0.75rem;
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
    margin-left: 1px;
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
  .mv.empty {
    color: var(--muted);
  }
  .feed {
    display: grid;
    gap: 0.5rem;
    max-height: 40vh;
    overflow-y: auto;
  }
  .msg {
    background: var(--panel);
    border-left: 4px solid var(--muted);
    border-radius: var(--radius);
    padding: 0.6rem 0.8rem;
  }
  .msg h3 {
    margin: 0 0 0.25rem;
    font-size: 1rem;
  }
  .msg :global(p) {
    margin: 0.2rem 0;
  }
  .msg.good {
    border-color: #69db7c;
  }
  .msg.warn {
    border-color: #ff8787;
  }
  .msg.tip {
    border-color: #74c0fc;
  }
  .msg.coach {
    border-color: var(--accent);
  }
  .actions {
    display: flex;
    gap: 0.5rem;
  }
  .guard h2 {
    color: #ff8787;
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
  .field {
    display: grid;
    gap: 0.35rem;
    margin-bottom: 0.9rem;
  }
  .verdict {
    background: none;
    border: 0;
    padding: 0 0.3rem;
    min-block-size: 28px;
    font-weight: 600;
    color: var(--text);
  }
  .verdict sup {
    font-size: 0.75em;
  }
  .verdict.blunder sup {
    color: #ff6b6b;
  }
  .verdict.mistake sup {
    color: #ffa94d;
  }
  .verdict.inaccuracy sup {
    color: #e0b000;
  }
  .verdict.best sup,
  .verdict.good sup {
    color: #40a050;
  }
  /* úzký displej (telefon na výšku): lišta v jednom řádku, zápis tahů v jednom řádku */
  @container game (max-width: 620px) {
    .toolbar {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr)) repeat(2, minmax(0, 0.7fr));
      gap: 0.3rem;
    }
    .toolbar button {
      flex-direction: column;
      gap: 0;
      padding: 0.2rem 0.1rem;
      min-block-size: 48px;
      font-size: 0.72rem;
      line-height: 1.15;
    }
    .toolbar .ti {
      font-size: 1.15rem;
      line-height: 1.2;
    }
    .toolbar .nav {
      font-size: 1rem;
    }
    .moves {
      flex-wrap: nowrap;
      overflow-x: auto;
      overflow-y: hidden;
      max-height: none;
      padding: 0.1rem 0.4rem;
      gap: 0 0.45rem;
      scrollbar-width: none;
      overscroll-behavior-x: contain;
    }
    .moves::-webkit-scrollbar {
      display: none;
    }
    .pair {
      flex: none;
    }
    .status {
      min-height: 1.8rem;
      padding-top: 0;
    }
  }
  @media (max-width: 899px) {
    .game,
    .side {
      gap: 0.5rem;
    }
  }
  /* nízký telefon na výšku (např. iPhone SE): šachovnici trochu zmenšit, aby pod ní zbylo místo */
  @media (max-width: 899px) and (orientation: portrait) {
    .board-row {
      max-width: max(16rem, calc(100dvh - var(--nav-h) - env(safe-area-inset-bottom, 0px) - env(safe-area-inset-top, 0px) - 13rem));
      margin-inline: auto;
      width: 100%;
    }
  }
  /* Strážce na telefonu: okno dole, šachovnice zůstane vidět */
  @media (max-width: 899px) and (orientation: portrait) {
    .overlay.sheet {
      place-items: end center;
      background: rgba(0, 0, 0, 0.3);
      padding-bottom: calc(var(--nav-h) + env(safe-area-inset-bottom, 0px) + 0.5rem);
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .overlay.sheet {
      place-items: end end;
      background: rgba(0, 0, 0, 0.3);
    }
    .overlay.sheet .dialog {
      width: min(26rem, 44vw);
    }
  }
  /* telefon na šířku: šachovnice vlevo na celou výšku, stav a tlačítka vpravo */
  @media (orientation: landscape) and (max-height: 560px) {
    .game {
      grid-template-columns: min(var(--board-max), 58%) minmax(0, 1fr);
      grid-template-rows: auto auto 1fr;
      align-items: start;
    }
    .board-col {
      display: contents;
    }
    .board-row {
      grid-column: 1;
      grid-row: 1 / span 3;
    }
    .status,
    .toolbar,
    .side {
      grid-column: 2;
    }
    .status {
      padding-top: 0;
    }
  }
  .opening {
    font-size: 0.78rem;
    color: var(--muted);
    margin-left: auto;
    max-width: 55%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .slow {
    max-width: 30rem;
    display: grid;
    gap: 0.5rem;
  }
  .slow .switch {
    align-items: flex-start;
  }
  .slow .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .small {
    font-size: 0.85rem;
  }
</style>
