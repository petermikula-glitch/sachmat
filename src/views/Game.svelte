<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { keepAwake, isTyping } from '../lib/device';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import CoachPopup from '../components/CoachPopup.svelte';
  import EvalBar from '../components/EvalBar.svelte';
  import { engine, LEVELS, ENGINE_UNAVAILABLE, type Analysis } from '../lib/engine';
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
  import { addMistake, addGameRecord, history } from '../lib/training.svelte';
  import { fatigueAdvice } from '../lib/fatigue';
  import AiCoach from '../components/AiCoach.svelte';
  import ShareGame from '../components/ShareGame.svelte';
  import { pgnResult } from '../lib/pgn';
  import { positionContext, gameContext } from '../lib/aicoach';
  import EvalGraph from '../components/EvalGraph.svelte';
  import { openingOf, type Opening } from '../lib/openings';
  import SocraticPanel from '../components/SocraticPanel.svelte';
  import CoachSheet from '../components/CoachSheet.svelte';
  import {
    threatQuiz,
    threatAnswerOk,
    moveFacts,
    whyFeedback,
    compareReflection,
    turningPoint,
    REASONS,
    SURPRISES,
    type ThreatQuiz,
    type MoveFacts,
    type Reason,
    type Surprise,
    type ReflectionResult,
  } from '../lib/why';
  import { recordThinking, addJournal, rememberOpeningMistake, openingReminder } from '../lib/memory.svelte';
  import GameReport from '../components/GameReport.svelte';
  import { modal } from '../lib/modal';
  import { archiveGame } from '../lib/archive.svelte';
  import { logOpening } from '../lib/openingLog.svelte';
  import WalkPanel from '../components/WalkPanel.svelte';
  import { reviewGameFull } from '../lib/review';
  import { addMistakes } from '../lib/training.svelte';
  import { MAX_MOVE_MS, hastyNudge } from '../lib/tempo';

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
    style?: 'engine' | 'human' | 'maia';
    /** s trenérem (rady, varování), nebo naostro (bez pomoci, rozbor až po partii) */
    mode?: 'coach' | 'real';
    outcome?: 'win' | 'loss' | 'draw';
    /** naostro: rozbor celé partie po skončení je hotový */
    reviewed?: boolean;
    /** přesnost a historie partie už jsou zapsané ve statistikách */
    recorded?: boolean;
    /** čas posledního uložení (ms) */
    at?: number;
    /** naostro na čas: zbývající čas (ms) a přídavek za tah */
    clock?: { me: number; opp: number; inc: number; label: string };
    /** čas nad vlastními tahy (ms, podle půltahu; soupeřovy tahy null) */
    times?: (number | null)[];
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
  /** rada k přestávce (série proher, klesající přesnost) – počítá se při otevření okna nové partie */
  const tired = $derived(showNew ? fatigueAdvice(history, Date.now(), new Date().getHours()) : null);
  let flipped = $state(false);
  let liveScore = $state<Analysis | null>(null);
  let newColor = $state<'w' | 'b' | 'random'>(settings.color);
  let newLevel = $state(settings.level);
  let newStyle = $state<'engine' | 'human' | 'maia'>(settings.opponentStyle ?? 'human');
  let newMode = $state<'coach' | 'real'>(settings.gameMode ?? 'coach');
  /** partie naostro: během hry žádné rady, nápovědy ani hodnocení */
  const real = $derived(game.mode === 'real');
  const live = $derived(real && !game.result);

  // ---------- hodiny (jen naostro) ----------
  const CLOCKS: { id: string; label: string; min: number; inc: number }[] = [
    { id: 'none', label: 'Bez hodin', min: 0, inc: 0 },
    { id: '5+3', label: '5 + 3', min: 5, inc: 3 },
    { id: '10+5', label: '10 + 5', min: 10, inc: 5 },
    { id: '15+10', label: '15 + 10', min: 15, inc: 10 },
    { id: '30+0', label: '30 min', min: 30, inc: 0 },
  ];
  let newClock = $state(settings.realClock ?? '15+10');
  /** můj zbývající čas v ms (běží jen, když jsem na tahu a aplikace je vidět) */
  let myMs = $state(0);
  let oppMs = $state(0);
  const fmtClock = (ms: number) => {
    const t = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };
  /** průchod dohranou partií s trenérem */
  let walk = $state(false);
  /** naostro: průběh rozboru celé partie [hotovo, celkem] */
  let reviewProgress = $state<[number, number] | null>(null);
  let reviewFailed = $state(false);
  /** šachový motor se nepodařilo spustit – partie čeká a hráč to vidí */
  let engineDown = $state(false);
  async function retryEngine() {
    engineDown = false;
    try {
      await engine.retry();
    } catch {
      engineDown = true;
      return;
    }
    if (!game.result && turn !== game.myColor) void engineMove(liveFen);
    else if (game.result && game.mode === 'real' && !game.reviewed) void runFullReview();
  }
  let reviewSignal = { cancelled: false };

  // ---- úkoly od trenéra: navádění otázkami, „Co hrozí?“, „Proč tento tah?“ ----
  type Task =
    | { kind: 'socratic'; fen: string; best: string }
    | { kind: 'threat'; fen: string; quiz: ThreatQuiz; arrow: Arrow; result?: { ok: boolean; text: string } }
    | { kind: 'why'; review: MoveReview; facts: MoveFacts; answer?: { ok: boolean; text: string } };
  let task = $state<Task | null>(null);
  let picked = $state<string[]>([]);
  let taskShapes = $state<{ orig: string; dest?: string; brush: string }[]>([]);
  /** kolikrát se trenér v partii zeptal (nejvýš 4×) a u kterého tahu naposledy */
  let asked = 0;
  let lastAskPly = -99;
  /** kritický okamžik: po tahu se zeptáme „proč?“ */
  let critical = false;
  let reminded = false;
  const MAX_ASK = 4;

  function tapSquare(sq: string) {
    if (!task || task.kind === 'why') return;
    if (task.kind === 'threat' && task.result) return;
    picked = picked.includes(sq) ? picked.filter((x) => x !== sq) : [...picked, sq];
    // „Co hrozí?“ – stačí jedno ťuknutí, hned vyhodnotíme
    if (task.kind === 'threat') answerThreat();
  }

  function closeTask() {
    task = null;
    picked = [];
    taskShapes = [];
  }

  function answerThreat(giveUp = false) {
    if (!task || task.kind !== 'threat') return;
    const ok = !giveUp && threatAnswerOk(task.quiz, picked);
    recordThinking('threat', ok);
    task.result = {
      ok,
      text: (ok ? 'Správně, vidíš to! ' : giveUp ? '' : 'Tohle to není. ') + task.quiz.text,
    };
    taskShapes = [
      { orig: task.arrow.orig, dest: task.arrow.dest, brush: 'red' },
      ...task.quiz.answer.map((s) => ({ orig: s, brush: 'red' })),
    ];
  }

  function answerWhy(reason: Reason) {
    if (!task || task.kind !== 'why' || task.answer) return;
    const fb = whyFeedback(task.review, reason, task.facts);
    recordThinking('why', fb.ok);
    task.answer = fb;
  }

  function finishWhy() {
    if (!task || task.kind !== 'why') return;
    closeTask();
  }

  function revealSocratic(uci: string) {
    const m = parseUci(uci);
    extraArrows = [{ orig: m.from, dest: m.to, brush: 'green' }];
    hintLevel = 3;
  }

  function moveLabel(i: number): string {
    const startB = game.startFen.split(' ')[1] === 'b';
    const k = i + (startB ? 1 : 0);
    return `${Math.floor(k / 2) + 1}.${k % 2 ? '..' : ''} ${positions.sans[i] ?? ''}`;
  }

  // ---- sebereflexe po partii ----
  let reflect = $state<{ guess: number | null | undefined; surprise: Surprise | null; note: string; result: ReflectionResult | null } | null>(null);

  function submitReflection() {
    if (!reflect || reflect.guess === undefined) return;
    const res = compareReflection(game.reviews, positions.sans, reflect.guess, reflect.surprise);
    reflect.result = res;
    recordThinking('reflect', res.verdict === 'exact' || res.verdict === 'near' || (res.verdict === 'none' && reflect.guess === null));
    if (reflect.note.trim()) addJournal(reflect.note, 'partie');
    say('coach', res.lines, 'Tvůj rozbor vs. engine', undefined, false);
  }

  const myMoveIdx = $derived(
    game.reviews.map((r, i) => (r ? i : -1)).filter((i) => i >= 0),
  );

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

  // ---- čas na tah: kolik chyb vzniká ze spěchu ----
  /** kdy jsem přišel na tah (ms); 0 = neměří se */
  let turnStartAt = 0;
  let hiddenAt = 0;
  $effect(() => {
    // nový půltah (nebo vrácení tahu) a jsem na tahu → začíná se měřit znovu
    void game.moves.length;
    turnStartAt = turn === game.myColor && !game.result ? Date.now() : 0;
  });
  $effect(() => {
    // čas, kdy aplikace není vidět, se do přemýšlení nepočítá
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt) {
        if (turnStartAt) turnStartAt += Date.now() - hiddenAt;
        hiddenAt = 0;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  });
  /** kolikrát už trenér v této partii řekl „zpomal“ */
  let hastyCount = 0;
  function stampMoveTime() {
    const i = game.moves.length - 1;
    // pozor: přiřazení vrací obyčejné pole, ne reaktivní – zapisovat se musí přes game.times
    game.times ??= [];
    const t = game.times;
    if (t.length > i) t.splice(i);
    while (t.length < i) t.push(null);
    t[i] = turnStartAt ? Math.min(Date.now() - turnStartAt, MAX_MOVE_MS) : null;
    turnStartAt = 0;
  }
  const orientation = $derived<'white' | 'black'>(
    (game.myColor === 'w') !== flipped ? 'white' : 'black',
  );
  const viewReview = $derived(viewPly !== null && viewPly > 0 ? game.reviews[viewPly - 1] : null);

  const shapes = $derived.by(() => {
    let a: Arrow[] = viewReview ? viewReview.arrows : extraArrows;
    // při procházení: u slušných, ale ne nejlepších tahů ukázat i nejpřesnější tah
    if (viewReview && (viewReview.cls === 'good' || viewReview.cls === 'ok') && viewReview.bestUci && !a.some((x) => x.brush === 'green')) {
      const b = parseUci(viewReview.bestUci);
      a = [...a, { orig: b.from, dest: b.to, brush: 'green' }];
    }
    return a.map((x) => ({ orig: x.orig, dest: x.dest, brush: x.brush }));
  });

  function save() {
    // čas poslední změny: podle něj synchronizace pozná, která ze dvou různých partií je novější
    game.at = Date.now();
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
    getBefore(liveFen)
      .then((a) => (liveScore = a))
      .catch(() => {});
  }

  function getBefore(fenNow: string): Promise<Analysis> {
    if (beforePromise && beforeFen === fenNow) return beforePromise;
    beforeFen = fenNow;
    const p = engine.analyse(fenNow, { depth: 14, movetime: 1500, multipv: 2 });
    beforePromise = p;
    // zrušený nebo selhaný výpočet si nepamatujeme – příště se spočítá znovu
    p.catch(() => {
      if (beforePromise === p) {
        beforePromise = null;
        beforeFen = '';
      }
    });
    return p;
  }

  function resetHelpers() {
    hintLevel = 0;
    extraArrows = [];
    marked = [];
  }

  async function onUserMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!myTurn) return;
    if (task?.kind === 'threat') closeTask();
    const fenBefore = liveFen;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fenBefore, uci);
    if (!r) return;
    clearPopups();
    resetHelpers();
    viewPly = null;
    game.moves.push(uci);
    stampMoveTime();
    if (r.move.captured) sound.capture();
    else sound.move();
    if (game.mode === 'real') {
      // naostro: žádný rozbor během hry – trenér se podívá až po partii
      game.reviews[game.moves.length - 1] = null;
      if (game.clock) {
        myMs += game.clock.inc;
        game.clock.me = myMs;
      }
      save();
      if (!checkEnd()) await engineMove(r.chess.fen());
      return;
    }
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
      if (critical && settings.askWhy && !r.chess.isGameOver()) {
        critical = false;
        const facts = moveFacts(fenBefore, uci);
        if (facts) {
          clearPopups();
          // otázka zůstane otevřená, ale soupeř mezitím normálně táhne
          task = { kind: 'why', review, facts };
        }
      }
      critical = false;
      await accept(review, r.chess.fen());
    } catch (e) {
      busy = 'none';
      if ((e as Error).message !== 'zrušeno') console.error(e);
      // rozbor se nepovedl (zrušen, engine spadl) – partie ale musí pokračovat
      if (!destroyed && !game.result && !guard && game.moves.at(-1) === uci && liveFen === r.chess.fen()) {
        save();
        if (!checkEnd()) void engineMove(liveFen);
      }
    }
  }

  async function accept(review: MoveReview, fenAfter: string) {
    game.reviews[game.moves.length - 1] = review;
    const myMoveNo = Math.ceil(game.moves.length / 2);
    if (review.cls === 'blunder') stats.blundersPlayed++;
    addMistake(review, 'hra', 'partie s trenérem');
    if (opening && review.kind && (review.cls === 'mistake' || review.cls === 'blunder') && myMoveNo <= 20)
      rememberOpeningMistake(opening.name, { kind: review.kind, san: review.san, moveNo: myMoveNo });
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
    // „Zpomal“: slabší tah zahraný téměř bez rozmyslu – trenér to řekne, dokud je to čerstvé (nejvýš párkrát za partii)
    const spent = game.times?.[game.moves.length - 1];
    const hasty = hastyNudge(review.cls, spent, myMoveNo, hastyCount);
    if (settings.slowNudge !== false && hasty) {
      hastyCount++;
      say('tip', [hasty], 'Zpomal', undefined, true);
    }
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

  // Zkušební soupeř Maia (neuronová síť, lib/maia.ts) – kód se načte, až když je potřeba.
  const maia = () => import('../lib/maia');
  /** číslo partie, ve které už zazněla poznámka „Maia teď nehraje“ (ukazuje se jednou za partii) */
  let maiaNoted = -1;
  // rozehraná partie proti Maie: model se načítá (z mezipaměti) hned, ne až při prvním tahu soupeře
  $effect(() => {
    if (game.style === 'maia' && !game.result) void maia().then((m) => m.loadMaia()).catch(() => {});
  });

  /** Tah soupeře podle zvoleného stylu. */
  async function opponentMove(fenNow: string): Promise<{ bestmove: string | null }> {
    if (game.style === 'maia') {
      // když Maia hrát nemůže (stahuje se, chyba), zahraje tento tah „lidský“ soupeř níže
      const m = await maia()
        .then((x) => x.maiaGameMove(game.startFen, $state.snapshot(game.moves), LEVELS[game.level].rating))
        .catch(() => ({ uci: null, note: 'Maia teď není k dispozici – hraje běžný „lidský“ soupeř.' }));
      if (m.uci) return { bestmove: m.uci };
      if (maiaNoted !== gameNo) say('info', [m.note], 'Maia');
      maiaNoted = gameNo;
    } else if (game.style !== 'human') return engine.play(fenNow, LEVELS[game.level].strength);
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
      engineDown = false;
      // partie mezitím skončila (vzdání, čas) → soupeř už netáhne
      if (destroyed || game.result || !a.bestmove || liveFen !== fenNow) {
        busy = 'none';
        return;
      }
      const r = tryMove(fenNow, a.bestmove)!;
      game.moves.push(a.bestmove);
      game.reviews[game.moves.length - 1] = null;
      if (game.clock) {
        // soupeř „přemýšlí“ úměrně zbývajícímu času, ale na čas neprohrává
        const used = (oppMs / 35) * (0.5 + Math.random());
        oppMs = Math.max(15_000, oppMs - used) + game.clock.inc;
        game.clock.opp = oppMs;
        game.clock.me = myMs;
      }
      if (r.chess.inCheck()) sound.check();
      else if (r.move.captured) sound.capture();
      else sound.move();
      save();
      busy = 'none';
      if (checkEnd()) return;
      if (game.mode === 'real') return;
      analyseBefore();
      if (settings.threatPrompt || settings.askWhy) maybePromptThreat();
    } catch (e) {
      busy = 'none';
      if ((e as Error).message === ENGINE_UNAVAILABLE || engine.unavailable) engineDown = true;
      else if ((e as Error).message !== 'zrušeno') console.error(e);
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
      // po mé chybě se neptáme – vysvětlení chyby hrozbu už ukazuje a otázka by ho zakryla
      const myLast = game.reviews[game.moves.length - 2];
      const afterMyError = !!myLast && (myLast.cls === 'inaccuracy' || myLast.cls === 'mistake' || myLast.cls === 'blunder');
      const canAsk =
        settings.askWhy && !afterMyError && asked < MAX_ASK && game.moves.length >= 8 && game.moves.length - lastAskPly >= 6;
      if (t.arrow && canAsk && !task) {
        const quiz = threatQuiz(fenNow, `${t.arrow.orig}${t.arrow.dest}`);
        if (quiz) {
          asked++;
          lastAskPly = game.moves.length;
          critical = true;
          clearPopups();
          picked = [];
          task = { kind: 'threat', fen: fenNow, quiz, arrow: t.arrow };
          return;
        }
      }
      if (t.arrow && settings.threatPrompt && !afterMyError) {
        threatReady = { fen: fenNow, text: t.text, arrow: t.arrow };
        say('info', ['Soupeř něco chystá. Než potáhneš: co hrozí? Šachy, braní, útoky…'], 'Pozor, dívej se!', undefined, true, 'threat');
        return;
      }
      // jediný dobrý tah: velký rozdíl mezi nejlepším a druhým nejlepším tahem
      const [l1, l2] = base.lines;
      if (canAsk && l1 && l2 && winPct(l1.score, game.myColor) - winPct(l2.score, game.myColor) >= 20) {
        asked++;
        lastAskPly = game.moves.length;
        critical = true;
        say(
          'tip',
          ['Kritická chvíle: tady je jen jeden dobrý tah. Než táhneš – co chce soupeř? Jaké mám šachy, braní a hrozby?'],
          'Pozor, důležitý tah',
          undefined,
          true,
        );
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
      if (settings.socraticHints && a.bestmove && !task && hintLevel === 0) {
        picked = [];
        taskShapes = [];
        task = { kind: 'socratic', fen: liveFen, best: a.bestmove };
        busy = 'none';
        return;
      }
      // 1. ťuknutí: myšlenka + figura, kterou táhnout; 2. ťuknutí: tah šipkou
      hintLevel = hintLevel >= 1 ? 3 : 1;
      if (hintLevel === 1) {
        const idea = hint(liveFen, a, 1);
        const piece = hint(liveFen, a, 2);
        extraArrows = [];
        marked = piece.squares;
        say('coach', [`${idea.text} ${piece.text}`.trim()], 'Nápověda', undefined, true);
      } else {
        const h = hint(liveFen, a, 3);
        extraArrows = h.arrows;
        marked = [];
        say('coach', [h.text], 'Nejlepší tah', undefined, true);
      }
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
    // instance s celou historií tahů – jinak by se nepoznalo trojí opakování pozice
    const c = positions.chess;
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
            : 'Remíza – 50 tahů bez braní a tahu pěšcem.';
    }
    finish(result, outcome);
    return true;
  }

  function finish(result: string, outcome: 'win' | 'loss' | 'draw') {
    game.result = result;
    game.outcome = outcome;
    if (!game.counted) {
      game.counted = true;
      stats.games++;
      if (outcome === 'win') stats.wins++;
      else if (outcome === 'loss') stats.losses++;
      else stats.draws++;
      ratingNote = updateRating(outcome);
      saveStats();
      bumpDay('games');
    }
    save();
    closeTask();
    if (game.mode === 'real' && !game.reviewed) {
      say('info', [result, ...(ratingNote ? [ratingNote] : []), 'Teď partii rozeberu tah po tahu – hodnocení najdeš pod šachovnicí.'], 'Konec partie', undefined, true);
      void runFullReview();
      return;
    }
    afterReview(outcome);
    say(
      'info',
      [result, ...(ratingNote ? [ratingNote] : []), 'Hodnocení partie najdeš pod šachovnicí – můžeš si ji projít s trenérem.'],
      'Konec partie',
      undefined,
      true,
    );
  }

  /** Po rozboru: přesnost, historie partií, (naostro) chyby do opakování, sebereflexe. */
  function afterReview(outcome: 'win' | 'loss' | 'draw') {
    if (!game.recorded) {
      game.recorded = true;
      const mine = game.reviews.filter((r): r is MoveReview => !!r);
      if (mine.length >= 5) {
        stats.accuracySum += accuracy(mine);
        stats.accuracyGames++;
      }
      if (game.mode === 'real') {
        stats.blundersPlayed += mine.filter((r) => r.cls === 'blunder').length;
        addMistakes(game.reviews, 'hra', 'partie naostro');
      }
      addGameRecord(
        game.reviews,
        { source: 'hra', outcome, label: LEVELS[game.level]?.label, mode: game.mode ?? 'coach' },
        game.times ? $state.snapshot(game.times) : undefined,
      );
      saveToArchive();
      saveStats();
      save();
    }
    void computeEvals();
    if (settings.reflect && myMoveIdx.length >= 8 && !reflect) reflect = { guess: undefined, surprise: null, note: '', result: null };
  }

  /** Dohraná partie do archivu (Moje partie); volá se znovu, až je hotový graf – záznam se jen doplní. */
  function saveToArchive() {
    if (!game.result || game.startFen !== START) return;
    logOpening(game.startFen, game.moves, game.myColor);
    archiveGame({
      source: 'hra',
      mode: game.mode ?? 'coach',
      startFen: game.startFen,
      moves: $state.snapshot(game.moves),
      myColor: game.myColor,
      result: game.result,
      outcome: game.outcome ?? 'draw',
      opponent: `${game.style === 'engine' ? 'Počítač' : game.style === 'maia' ? 'Maia' : 'Lidský soupeř'} · ${LEVELS[game.level]?.label ?? ''}`,
      opening: opening?.name,
      reviews: $state.snapshot(game.reviews) as (MoveReview | null)[],
      evals: game.evals ? $state.snapshot(game.evals) : undefined,
      times: game.times ? $state.snapshot(game.times) : undefined,
    });
  }

  /** Naostro: po partii trenér rozebere všechny tahy (dá se přerušit a dokončí se při návratu). */
  async function runFullReview() {
    const no = gameNo;
    reviewSignal.cancelled = true;
    const sig = (reviewSignal = { cancelled: false });
    reviewFailed = false;
    reviewProgress = [0, 1];
    try {
      const res = await reviewGameFull(
        game.startFen,
        game.moves,
        game.myColor,
        (d, t) => {
          if (no === gameNo) reviewProgress = [d, t];
        },
        sig,
      );
      if (no !== gameNo || destroyed) return;
      game.reviews = res.reviews;
      game.evals = res.evals;
      game.reviewed = true;
      reviewProgress = null;
      save();
      afterReview(game.outcome ?? 'draw');
    } catch (e) {
      if (no === gameNo) {
        reviewProgress = null;
        // přerušení (odchod ze stránky, nová partie) není chyba; pád motoru ano
        if ((e as Error).message !== 'zrušeno' && !sig.cancelled) reviewFailed = true;
      }
    }
  }

  function startWalk() {
    clearPopups();
    walk = true;
    viewPly = 0;
  }
  function walkTo(p: number) {
    viewPly = Math.max(0, Math.min(game.moves.length, p));
  }
  function endWalk() {
    walk = false;
    viewPly = null;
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
    // kolik partií se do odhadu opravdu započítalo (krátké partie a partie z pozic se nepočítají)
    stats.ratedGames = (stats.ratedGames ?? Math.max(0, stats.games - 1)) + 1;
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
      if (game.recorded) saveToArchive();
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

  // trenér si pamatuje: minulá chyba ve stejném zahájení
  $effect(() => {
    if (!opening || reminded || game.result || game.moves.length > 16 || game.mode === 'real') return;
    const text = openingReminder(opening.name);
    reminded = true;
    if (text) say('tip', [text], 'Trenér si pamatuje', undefined, true);
  });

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
    if (busy !== 'none' || guard || game.mode === 'real') return;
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

  function confirmNew() {
    if (reviewProgress && !confirm('Trenér ještě rozebírá poslední partii. Když začneš novou, její hodnocení se nezapíše. Začít novou?')) return;
    startNew();
  }

  function startNew(fenStart = START, fromPosition = false) {
    // pozice z knížky či cvičení se hraje vždy s trenérem a nemění výchozí nastavení
    const mode = fromPosition ? 'coach' : newMode;
    engine.newGame();
    const color = newColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : newColor;
    if (!fromPosition) {
      settings.color = newColor;
      settings.level = newLevel;
      settings.opponentStyle = newStyle;
      settings.gameMode = newMode;
      settings.realClock = newClock;
      saveSettings();
    }
    const ck = mode === 'real' ? CLOCKS.find((c) => c.id === newClock && c.min > 0) : undefined;
    reviewSignal.cancelled = true;
    reviewProgress = null;
    reviewFailed = false;
    engineDown = false;
    walk = false;
    game = {
      startFen: fenStart,
      moves: [],
      myColor: color,
      level: newLevel,
      style: newStyle,
      mode: mode,
      reviews: [],
      result: null,
      tips: [],
      counted: false,
      ...(ck ? { clock: { me: ck.min * 60_000, opp: ck.min * 60_000, inc: ck.inc * 1000, label: ck.label } } : {}),
    };
    myMs = game.clock?.me ?? 0;
    oppMs = game.clock?.opp ?? 0;
    messages = [];
    clearPopups();
    gameNo++;
    hastyCount = 0;
    guard = null;
    viewPly = null;
    flipped = false;
    liveScore = null;
    threatReady = null;
    opening = null;
    closeTask();
    reflect = null;
    asked = 0;
    lastAskPly = -99;
    critical = false;
    reminded = false;
    resetHelpers();
    busy = 'none';
    save();
    showNew = false;
    const vs = `Hraješ ${color === 'w' ? 'bílými' : 'černými'} proti soupeři: ${LEVELS[newLevel].label} (${LEVELS[newLevel].elo})${newStyle === 'human' ? ', hraje jako člověk' : newStyle === 'maia' ? ', hraje Maia (zkušební)' : ''}.`;
    say(
      'coach',
      mode === 'real'
        ? [
            vs,
            'Hraješ naostro: žádné nápovědy, varování ani vracení tahů. Hraj s tím, co ses naučil.',
            'Po partii ti ohodnotím každý tah a můžeš si ji se mnou projít.',
          ]
        : [
            vs,
            settings.guard !== 'off'
              ? 'Strážce pozornosti je zapnutý: když uděláš hrubou chybu, zastavím tě a dám ti šanci to opravit.'
              : 'Strážce pozornosti je vypnutý – chyby rozebereme po tahu.',
            'Před každým tahem si projdi: Co chtěl soupeř? Šachy, braní, hrozby – jeho i moje.',
          ],
      mode === 'real' ? 'Partie naostro' : 'Partie s trenérem',
      undefined,
      true,
    );
    const turnNow = fenStart.split(' ')[1];
    if (turnNow !== color) engineMove(fenStart);
    else if (mode !== 'real') analyseBefore();
  }

  function selectPly(p: number) {
    viewPly = p === game.moves.length ? null : p;
  }

  /** z hodnocení partie: ukáže tah na šachovnici (na telefonu je šachovnice nad hodnocením → posun nahoru) */
  function showMove(p: number) {
    viewPly = p;
    document.querySelector('.board-col')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      // rozehranou (nebo ještě nerozebranou) partii nepřepíšeme bez zeptání
      const unfinished = game.moves.length >= 2 && (!game.result || (game.mode === 'real' && !game.recorded));
      if (
        !unfinished ||
        confirm(
          game.result
            ? 'Poslední partie naostro ještě není rozebraná. Začít novou pozici a o její hodnocení přijít?'
            : 'Máš rozehranou partii. Zahrát si tuto pozici a rozehranou partii zahodit?',
        )
      ) {
        newColor = f.split(' ')[1] as 'w' | 'b';
        startNew(f, true);
        if (note) say('tip', note.lines, note.title ?? 'Plán', undefined, true);
        return;
      }
    }
    if (!loadGame()) {
      showNew = true;
      return;
    }
    myMs = game.clock?.me ?? 0;
    oppMs = game.clock?.opp ?? 0;
    if (game.result && game.mode === 'real' && !game.reviewed) void runFullReview();
    else if (game.result) void computeEvals();
    if (!game.result) {
      if (turn !== game.myColor) engineMove(liveFen);
      else if (game.mode !== 'real') analyseBefore();
    }
  });

  let destroyed = false;
  onDestroy(() => {
    destroyed = true;
    reviewSignal.cancelled = true;
    engine.cancelAll();
  });

  // Hodiny naostro: běží jen na mém tahu a jen když je aplikace vidět (telefonát partii neprohraje).
  $effect(() => {
    if (!game.clock || game.result || showNew || turn !== game.myColor || busy !== 'none' || !game.moves.length) return;
    let last = performance.now();
    let sinceSave = 0;
    const t = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (document.hidden || dt > 2000) return;
      myMs -= dt;
      sinceSave += dt;
      if (myMs <= 0) {
        myMs = 0;
        if (game.clock) game.clock.me = 0;
        engine.cancelAll();
        finish('Prohrál jsi na čas.', 'loss');
        return;
      }
      // stav hodin držíme v partii průběžně; na disk se ukládá jednou za 5 s a při každém tahu
      if (game.clock) game.clock.me = myMs;
      if (sinceSave > 5000) {
        sinceSave = 0;
        save();
      }
    }, 250);
    // Úklid jen zastaví tikání. Čas se tu nezapisuje: úklidová funkce vidí hodnoty z doby před změnou,
    // takže by po pádu praporku (nebo po tahu s přídavkem) vrátila do partie starý čas.
    return () => clearInterval(t);
  });

  // Pojistka proti zaseknutí: je na tahu soupeř a nic se nepočítá → po chvilce táhne.
  $effect(() => {
    if (busy !== 'none' || guard || showNew || game.result || turn === game.myColor || engine.unavailable || engineDown) return;
    const f = liveFen;
    const t = setTimeout(() => {
      if (!destroyed && busy === 'none' && !guard && !game.result && liveFen === f && turn !== game.myColor) void engineMove(f);
    }, 1200);
    return () => clearTimeout(t);
  });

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

  /** šance bílého (0–100) → přibližné hodnocení v centipěšcích (pro ukazatel z grafu partie) */
  function cpFromWin(w: number): number {
    const x = Math.max(-0.999, Math.min(0.999, (w - 50) / 50));
    return Math.round(-Math.log(2 / (x + 1) - 1) / 0.00368208);
  }
  const scoreForBar = $derived.by(() => {
    if (live) return undefined;
    const sc = viewReview?.scoreAfter ?? (viewPly === null ? liveScore?.lines[0]?.score : undefined);
    if (sc) return sc;
    const w = game.evals?.[ply];
    return w === null || w === undefined ? undefined : { cp: cpFromWin(w) };
  });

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
    if (showNew || guard || reflect) return;
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'Home') viewPly = 0;
    else if (e.key === 'End') viewPly = null;
    else if (k === 'h' && myTurn && viewPly === null && !live) askHint();
    else if (k === 't' && myTurn && viewPly === null && !live) showThreat();
    else if (k === 'u' && busy === 'none' && !real) undo();
    else if (k === 'f') flipped = !flipped;
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

<section class="game">
  <div class="board-col">
    <div class="board-row">
      {#if settings.evalBar && !live}
        <EvalBar score={scoreForBar} {orientation} />
      {/if}
      <div class="board-box">
        <Board
          {fen}
          {orientation}
          movable={viewPly === null && myTurn && !(task && task.kind !== 'threat') && !(task?.kind === 'threat' && !task.result) ? (game.myColor === 'w' ? 'white' : 'black') : 'none'}
          lastMove={positions.lasts[ply]}
          shapes={task ? taskShapes : shapes}
          marked={task ? picked : marked}
          onmove={onUserMove}
          onselect={tapSquare}
          onswipe={(d) => step(d)}
        />
      </div>
    </div>
    {#if real && game.clock}
      <div class="clocks" aria-label="Hodiny">
        <span class="clock" class:run={!game.result && turn !== game.myColor}>Soupeř <strong>{fmtClock(oppMs)}</strong></span>
        <span class="clock" class:run={!game.result && turn === game.myColor} class:low={myMs < 30_000 && !game.result}>Ty <strong>{fmtClock(myMs)}</strong></span>
      </div>
    {/if}
    {#if engineDown && !game.result}
      <div class="engine-down" role="alert">
        Šachový motor se nepodařilo spustit, soupeř proto netáhne. Zkontroluj připojení.
        <button class="primary" onclick={retryEngine}>Zkusit znovu</button>
      </div>
    {/if}
    <div class="status" aria-live="polite">
      {#if game.result}
        <strong>{game.result}</strong>
      {:else if viewPly !== null}
        Prohlížíš tah {viewPly}. <button class="link" onclick={() => (viewPly = null)}>Zpět do hry</button>
      {:else if task?.kind === 'why'}
        Odpověz trenérovi pod šachovnicí.
      {:else if busy === 'coach'}
        <span class="dot"></span> Trenér se dívá na tah…
      {:else if busy === 'engine'}
        <span class="dot"></span> Soupeř přemýšlí…
      {:else if myTurn}
        <span class="turn">Jsi na tahu ({game.myColor === 'w' ? 'bílý' : 'černý'}).</span>
        {#if live}<span class="real-chip" title="Bez nápověd a hodnocení – rozbor po partii">naostro</span>{/if}
        {#if lastVerdict && lastVerdict.cls !== 'ok' && !live}
          <button class="verdict {lastVerdict.cls}" onclick={() => selectPly(lastVerdict.ply)} title="Ukázat tah">
            {lastVerdict.san}<sup>{lastVerdict.only ? '!' : CLASS_ICON[lastVerdict.cls]}</sup>
          </button>
        {/if}
      {/if}
      {#if settings.evalBar && scoreForBar}
        <span class="score">{formatScore(scoreForBar, game.myColor)}</span>
      {/if}
      {#if opening && !live}<span class="opening" title="{opening.eco} {opening.name}">{opening.name}</span>{/if}
    </div>
    <div class="toolbar" class:real>
      {#if !real}
      <button onclick={askHint} disabled={!myTurn || viewPly !== null} title="Nápověda (H)"><span class="ti" aria-hidden="true">💡</span><span class="tl">{hintLevel >= 1 ? 'Ukaž tah' : 'Nápověda'}</span></button>
      <button onclick={showThreat} disabled={!myTurn || viewPly !== null} class:pulse={!!threatReady && myTurn} title="Co hrozí? (T)"><span class="ti" aria-hidden="true">⚠️</span><span class="tl">Co hrozí?</span></button>
      <button onclick={undo} disabled={busy !== 'none' || !game.moves.length} title="Vrátit tah (U)"><span class="ti" aria-hidden="true">↶</span><span class="tl">Zpět</span></button>
      {/if}
      <button onclick={() => (flipped = !flipped)} title="Otočit šachovnici (F)"><span class="ti" aria-hidden="true">⇅</span><span class="tl">Otočit</span></button>
      <button class="nav" onclick={() => step(-1)} aria-label="Předchozí tah">◀</button>
      <button class="nav" onclick={() => step(1)} aria-label="Další tah">▶</button>
    </div>
  </div>

  <div class="side">
    {#if walk && game.result}
      <WalkPanel
        reviews={game.reviews}
        sans={positions.sans}
        {ply}
        myColor={game.myColor}
        startFen={game.startFen}
        evals={game.evals}
        onply={walkTo}
        onclose={endWalk}
        onplayhere={playFromHere}
      />
    {:else if game.result && game.moves.length >= 2}
      <GameReport reviews={game.reviews} times={game.times} progress={reviewProgress} failed={reviewFailed} onretry={runFullReview} onwalk={reviewProgress ? undefined : startWalk} onpick={showMove} />
    {/if}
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
              <button class="mv {r ? r.cls : ''}" class:only={r?.only} class:active={ply === i + 1} title={r?.only ? 'Skvělý tah' : undefined} onclick={() => selectPly(i + 1)}>
                {positions.sans[i]}{#if r && r.cls !== 'ok'}<sup>{r.only ? '!' : CLASS_ICON[r.cls]}</sup>{/if}
              </button>
            {:else}
              <span class="mv empty">…</span>
            {/if}
          {/each}
        </div>
      {/each}
    </div>
    {/if}

    {#if viewReview && !walk}
      <article class="msg {viewReview.cls === 'best' || viewReview.cls === 'good' ? 'good' : viewReview.cls === 'ok' ? 'coach' : 'warn'}">
        <h3>{viewReview.san} – {viewReview.only ? 'Skvělý tah!' : CLASS_LABEL[viewReview.cls]}</h3>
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

    {#if live}
      <!-- naostro: bez AI trenéra během partie -->
    {:else if game.result && game.moves.length >= 10}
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
          white: game.myColor === 'w' ? 'Já' : `${game.style === 'human' ? 'Lidský soupeř' : game.style === 'maia' ? 'Maia' : 'Stockfish'} (${LEVELS[game.level]?.label ?? ''})`,
          black: game.myColor === 'b' ? 'Já' : `${game.style === 'human' ? 'Lidský soupeř' : game.style === 'maia' ? 'Maia' : 'Stockfish'} (${LEVELS[game.level]?.label ?? ''})`,
          result: pgnResult(game.result, game.myColor),
          event: game.mode === 'real' ? 'Partie naostro' : 'Partie s trenérem',
        })}
      />
    {/if}

    <div class="actions">
      <button class="primary" onclick={() => (showNew = true)}>Nová partie</button>
      <a class="button" href="#/partie">Moje partie</a>
      {#if !game.result && game.moves.length}<button onclick={resign}>Vzdát</button>{/if}
    </div>
  </div>
</section>

{#if popup && !guard && !showNew && !reflect && !task}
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

{#if task && !guard && !showNew}
  <CoachSheet
    title={task.kind === 'socratic' ? 'Naveď mě' : task.kind === 'threat' ? 'Co ti hrozí?' : 'Proč tento tah?'}
    anchor=".game .board-row"
  >
    {#if task.kind === 'socratic'}
      <SocraticPanel plain fen={task.fen} best={task.best} bind:picked bind:shapes={taskShapes} onclose={closeTask} onreveal={revealSocratic} />
    {:else if task.kind === 'threat'}
      {#if !task.result}
        <p>Soupeř zahrál <strong>{positions.sans[positions.sans.length - 1]}</strong>. Co ti teď hrozí? Ťukni na ohroženou figuru nebo na pole, kam soupeř chce táhnout.</p>
        <div class="row">
          <button onclick={() => answerThreat(true)}>Nevím</button>
        </div>
      {:else}
        <p class={task.result.ok ? 'good-text' : 'bad-text'}>{task.result.text}</p>
        <p class="muted small">Teď najdi tah, který hrozbu řeší – nebo něco ještě silnějšího.</p>
        <div class="row"><button class="primary" onclick={closeTask}>Jdu táhnout</button></div>
      {/if}
    {:else}
      {#if !task.answer}
        <p>Kritická chvíle. Proč jsi zahrál <strong>{task.review.san}</strong>?</p>
        <div class="reasons">
          {#each REASONS as r}<button onclick={() => answerWhy(r.id)}>{r.label}</button>{/each}
        </div>
      {:else}
        <p class={task.answer.ok ? 'good-text' : 'bad-text'}>{task.answer.text}</p>
        <div class="row"><button class="primary" onclick={finishWhy}>Pokračovat</button></div>
      {/if}
    {/if}
  </CoachSheet>
{/if}

{#if reflect && !showNew}
  <div class="overlay sheet" role="dialog" aria-modal="true" aria-labelledby="refl-h" use:modal>
    <div class="dialog reflect">
      <h2 id="refl-h">Nejdřív ty, pak engine</h2>
      {#if !reflect.result}
        <p class="muted">Než se podíváš na rozbor: jak jsi partii viděl ty? Tak pracují silní hráči – nejdřív vlastní rozbor.</p>
        <h3>1. Kde byl podle tebe zlom partie?</h3>
        <div class="pick moves-pick">
          {#each myMoveIdx as i}
            <button class:sel={reflect.guess === i} aria-pressed={reflect.guess === i} onclick={() => reflect && (reflect.guess = i)}>{moveLabel(i)}</button>
          {/each}
          <button class:sel={reflect.guess === null} aria-pressed={reflect.guess === null} onclick={() => reflect && (reflect.guess = null)}>Žádný zlom</button>
        </div>
        <h3>2. Co tě u soupeře nejvíc překvapilo?</h3>
        <div class="pick">
          {#each SURPRISES as o}
            <button class:sel={reflect.surprise === o.id} aria-pressed={reflect.surprise === o.id} onclick={() => reflect && (reflect.surprise = o.id)}>{o.label}</button>
          {/each}
        </div>
        <label class="field">
          <span>3. Co si z partie odnáším <span class="muted">(nepovinné, uloží se do deníku)</span></span>
          <textarea bind:value={reflect.note} rows="2" maxlength="280" placeholder="např. Před výměnou dám se podívám na šachy soupeře."></textarea>
        </label>
        <div class="row">
          <button class="primary" disabled={reflect.guess === undefined} onclick={submitReflection}>Porovnat s rozborem</button>
          <button class="link" onclick={() => (reflect = null)}>Přeskočit</button>
        </div>
      {:else}
        {#each reflect.result.lines as l}<CoachText text={l} />{/each}
        <div class="row">
          {#if turningPoint(game.reviews)}
            <button
              class="primary"
              onclick={() => {
                const tp = turningPoint(game.reviews);
                reflect = null;
                if (tp) selectPly(tp.index + 1);
              }}>Ukázat zlom</button
            >
          {/if}
          <button onclick={() => (reflect = null)}>Zavřít</button>
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if guard}
  <div class="overlay sheet" role="dialog" aria-modal="true" aria-labelledby="guard-title" use:modal>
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
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="new-title" use:modal>
    <div class="dialog">
      <h2 id="new-title">Nová partie</h2>
      {#if tired}
        <div class="tired" role="note">
          <strong>☕ Chvilku počkej</strong>
          <p>{tired.text}</p>
          <a class="button" href="#/trenink/chyby">Projít své chyby</a>
        </div>
      {/if}
      <fieldset>
        <legend>Jak chceš hrát?</legend>
        <div class="modes">
          <label class="mode" class:sel={newMode === 'coach'}>
            <input type="radio" bind:group={newMode} value="coach" />
            <strong>🎓 S trenérem</strong>
            <span class="muted small">Nápovědy, „Co hrozí?“, varování před chybou a komentář ke každému tahu.</span>
          </label>
          <label class="mode" class:sel={newMode === 'real'}>
            <input type="radio" bind:group={newMode} value="real" />
            <strong>⚔️ Naostro</strong>
            <span class="muted small">Bez rad a vracení tahů. Po partii hodnocení všech tahů a průchod s trenérem.</span>
          </label>
        </div>
      </fieldset>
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
          <label><input type="radio" bind:group={newStyle} value="maia" /> Maia (zkušební)</label>
        </div>
        <p class="muted small hint">
          {#if newStyle === 'maia'}{#await import('../components/MaiaHint.svelte') then m}<m.default />{/await}{:else}{newStyle === 'human'
            ? 'Zahájení hraje podle statistik partií hráčů té síly na Lichess a chybuje jako člověk – bere zpět, přehlédne tichý tah.'
            : 'Stockfish s omezenou silou – hraje přesně a pak náhle udělá „počítačovou“ chybu.'}{/if}
        </p>
      </fieldset>
      {#if newMode === 'real'}
        <fieldset>
          <legend>Hodiny</legend>
          <div class="seg">
            {#each CLOCKS as c}
              <label><input type="radio" bind:group={newClock} value={c.id} /> {c.label}</label>
            {/each}
          </div>
          <p class="muted small hint">Minuty na partii + sekundy za každý tah. Čas běží jen tobě na tahu; když aplikaci opustíš, hodiny se zastaví.</p>
        </fieldset>
      {/if}
      {#if newMode === 'coach'}
      <label class="field">
        Strážce pozornosti
        <select bind:value={settings.guard} onchange={saveSettings}>
          <option value="blunder">Zastavit mě u hrubých chyb</option>
          <option value="mistake">Zastavit mě i u chyb</option>
          <option value="off">Vypnuto</option>
        </select>
      </label>
      {/if}
      <div class="row">
        <button class="primary start" onclick={confirmNew}>Začít</button>
        {#if loadGame()}<button onclick={() => (showNew = false)}>Zrušit</button>{/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .game {
    display: grid;
    /* jeden sloupec přesně na šířku obrazovky – obsah (dlouhý text) ho nesmí roztáhnout (Safari) */
    grid-template-columns: minmax(0, 1fr);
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
  .board-col {
    min-width: 0;
  }
  .status {
    min-width: 0;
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
    padding: 0.15rem 0.45rem;
    min-block-size: 40px;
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
  /* skvělý tah (jediný dobrý v pozici): modrý vykřičník jako v hodnocení partie */
  .mv.only sup {
    color: var(--c-blue);
    font-weight: 800;
    font-size: 0.85em;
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
    border-color: var(--good);
  }
  .msg.warn {
    border-color: var(--bad);
  }
  .msg.tip {
    border-color: var(--c-blue);
  }
  .msg.coach {
    border-color: var(--accent);
  }
  .actions {
    display: flex;
    gap: 0.5rem;
  }
  .guard h2 {
    color: var(--bad);
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0 0 0.75rem;
  }
  .modes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .mode {
    position: relative;
    display: grid;
    gap: 0.2rem;
    align-content: start;
    padding: 0.6rem 0.7rem;
    border: 2px solid var(--panel-2);
    border-radius: var(--radius);
    background: var(--panel-2);
    cursor: pointer;
  }
  .mode.sel {
    border-color: var(--accent);
  }
  .mode input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .mode:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .engine-down {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    margin-top: 0.4rem;
    padding: 0.5rem 0.75rem;
    border-radius: 12px;
    border: 1px solid var(--bad);
    background: color-mix(in srgb, var(--bad) 10%, var(--panel));
    font-size: 0.9rem;
  }
  .row .start {
    flex: 1 1 8rem;
  }
  .clocks {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.3rem 0.25rem 0;
  }
  .clock {
    display: inline-flex;
    align-items: baseline;
    gap: 0.4rem;
    padding: 0.15rem 0.7rem;
    border-radius: 99px;
    background: var(--panel-2);
    color: var(--muted);
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
  }
  .clock strong {
    font-size: 1.05rem;
    color: var(--text);
  }
  .clock.run {
    outline: 2px solid var(--accent);
  }
  .clock.low strong {
    color: var(--bad);
  }
  .real-chip {
    font-size: 0.75rem;
    font-weight: 700;
    padding: 0.05rem 0.5rem;
    border-radius: 99px;
    background: var(--accent);
    color: var(--on-accent, #fff);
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
  .turn {
    white-space: nowrap;
  }
  .verdict {
    white-space: nowrap;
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
    color: var(--bad);
  }
  .verdict.mistake sup {
    color: var(--warn);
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
    .toolbar.real {
      grid-template-columns: minmax(0, 1fr) repeat(2, minmax(0, 0.7fr));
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
      /* hodnocení je vodorovně nad šachovnicí */
      flex-direction: column;
      gap: 4px;
      /* čísla řad vlevo by šachovnici posunula doprava – o polovinu jejich šířky ji vrátíme,
         takže pole stojí přesně uprostřed displeje */
      position: relative;
      left: calc(var(--cpad) / -2);
    }
    .board-row > :global(.bar) {
      margin: 0 0 0 var(--cpad);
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
    /* dlouhý název zahájení se zkrátí „…“ a nikdy nerozšíří řádek */
    flex: 0 1 auto;
    min-width: 0;
    max-width: 55%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .reasons {
    display: grid;
    gap: 0.35rem;
  }
  .reasons button {
    text-align: left;
    justify-content: flex-start;
  }
  .reflect {
    display: grid;
    gap: 0.5rem;
  }
  .reflect h3 {
    margin: 0.3rem 0 0;
    font-size: 0.98rem;
  }
  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .moves-pick {
    max-height: 9.5rem;
    overflow-y: auto;
  }
  .pick button {
    min-block-size: 2.2rem;
    padding: 0.25rem 0.6rem;
    font-size: 0.9rem;
  }
  .pick button.sel {
    background: var(--accent-2);
    color: var(--bg);
    border-color: var(--accent-2);
  }
  .reflect textarea {
    width: 100%;
    font: inherit;
    padding: 0.45rem 0.6rem;
    border-radius: 10px;
    border: 1px solid var(--panel-2);
    background: var(--bg);
    color: var(--text);
  }
  .reflect .field {
    display: grid;
    gap: 0.3rem;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .small {
    font-size: 0.85rem;
  }
  .tired {
    margin: 0 0 0.8rem;
    padding: 0.7rem 0.8rem;
    border-radius: 0.7rem;
    border: 1px solid var(--warn, #c98a1b);
    background: color-mix(in srgb, var(--warn, #c98a1b) 12%, transparent);
  }
  .tired p {
    margin: 0.3rem 0 0.6rem;
    line-height: 1.4;
  }
</style>
