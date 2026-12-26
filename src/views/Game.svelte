<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { shareWithImage, APP_URL } from '../lib/shareImage';
  import Face from '../components/Face.svelte';
  import { opponentFace, opponentFaceAlt } from '../lib/faces';
  import { onMount, onDestroy } from 'svelte';
  import { keepAwake, isTyping } from '../lib/device';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import NewGameDialog from '../components/NewGameDialog.svelte';
  import GuardDialog from '../components/GuardDialog.svelte';
  import TaskSheet from '../components/TaskSheet.svelte';
  import MoveList from '../components/MoveList.svelte';
  import GameToolbar from '../components/GameToolbar.svelte';
  import GameStatus from '../components/GameStatus.svelte';
  import GameClocks from '../components/GameClocks.svelte';
  import GameFeed from '../components/GameFeed.svelte';
  import GameExtras from '../components/GameExtras.svelte';
  import { CoachTasks } from '../lib/coachTasks.svelte';
  import { CoachFeed, type CoachMsg } from '../lib/coachFeed.svelte';
  import { GameClock, MoveTimer } from '../lib/gameClock.svelte';
  import ReflectDialog, { type Reflection } from '../components/ReflectDialog.svelte';
  import CoachPopup from '../components/CoachPopup.svelte';
  import { materialOf } from '../lib/material';
  import { endBanner } from '../lib/mate';
  import EvalBar from '../components/EvalBar.svelte';
  import { engine, LEVELS, ENGINE_UNAVAILABLE, type Analysis } from '../lib/engine';
  import { opponentMove, preloadMaia } from '../lib/opponent';
  import {
    reviewMove,
    describeThreat,
    hint,
    openingTip,
    type MoveReview,
    type Arrow,
  } from '../lib/coach';
  import { cz, nullMoveFen, parseUci, sanOf, tryMove, winPct } from '../lib/chessutil';
  import { settings, saveSettings, stats, saveStats, bumpDay, persist, pending, route } from '../lib/store.svelte';
  import { recordRatedGame } from '../lib/ratedLog.svelte';
  import { styleMaxLevel } from '../lib/ratedLog';
  import { clampLevel, measuredClock, playerBotRating, proposeLevel, weakerStyle } from '../lib/measured';
  import { estimateRating } from '../lib/level';
  import { levelInput } from '../lib/profileData.svelte';
  import { dialogMode } from '../lib/gameMode';
  import { sound } from '../lib/sound';
  import { addMistake, addGameRecord, history } from '../lib/training.svelte';
  import { rules } from '../lib/rules.svelte';
  import EvalGraph from '../components/EvalGraph.svelte';
  import { openingOf, type Opening } from '../lib/openings';
  import { threatQuiz, moveFacts, compareReflection } from '../lib/why';
  import { recordThinking, addJournal, rememberOpeningMistake, openingReminder } from '../lib/memory.svelte';
  import OpeningChecklist from '../components/OpeningChecklist.svelte';
  import { FIRST_GAME_MOVES } from '../lib/firstGame';
  import GameReport from '../components/GameReport.svelte';
  import { lostOnTime } from '../lib/verdict';
  import { archiveGame, gameId as archiveId } from '../lib/archive.svelte';
  import { logOpening } from '../lib/openingLog.svelte';
  import WalkPanel from '../components/WalkPanel.svelte';
  import { reviewGameFull } from '../lib/review';
  import { addMistakes } from '../lib/training.svelte';
  import { hastyNudge } from '../lib/tempo';
  import { isCritical, critSignalNeeded, type PrevMove } from '../lib/critical';
  import PrecheckPanel from '../components/PrecheckPanel.svelte';
  import TiltGate from '../components/TiltGate.svelte';
  import {
    precheckEnabled,
    precheckDue,
    logPrecheck,
    judgeGuess,
    isDanger,
    precheckResult,
    precheckAdvice,
    threatLines,
    replaysRejected,
    type PrecheckResult,
    type RejectedMove,
  } from '../lib/precheck';
  import {
    tiltTrigger,
    tiltReason,
    tiltGamesOf,
    isScreenGame,
    gateRestorable,
    gamePositions,
    pickGatePositions,
    pickGeneral,
    TILT_PUZZLES,
    type TiltGame,
    type GateState,
  } from '../lib/tilt';
  import { recordPrecheck, gate, saveGate, closeGate, bumpTilt } from '../lib/attention.svelte';
  import { currentHelpLevel } from '../lib/teacher.svelte';
  import { MAX_HELP } from '../lib/teacher';
  import { loadBasePuzzles } from '../content/puzzles';
  import { mistakes } from '../lib/training.svelte';
  import type { Score } from '../lib/engine';
  import {
    START,
    loadGame,
    clockFor,
    putMoveTime,
    buildPositions,
    moveLabel as labelMove,
    undoTarget,
    gameOverResult,
    isRated,
    accuracy,
    seedEvals,
    finalEval,
    cpFromWin,
    archiveOpponent,
    introMessage,
    type SavedGame,
    type Outcome,
  } from '../lib/game';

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

  /** slova trenéra: feed pod šachovnicí a vyskakovací rady na telefonu */
  const feed = new CoachFeed();
  const say: CoachFeed['say'] = (...a) => feed.say(...a);
  const popup = $derived(feed.popup);
  /** vyskakovací rada právě ukazuje „svůj“ tah na šachovnici */
  let popupView = $state(false);
  let gameNo = $state(0);
  let busy = $state<'none' | 'coach' | 'engine'>('none');
  let guard = $state<{ review: MoveReview; step: number } | null>(null);
  /** rozdělaná „Kontrola před tahem“ (viz níže) */
  let pc = $state.raw<Precheck | null>(null);
  /** tah, o kterém se teprve rozhoduje, jestli ho kontrolovat (čeká se na rozbor pozice) */
  let candidate = $state.raw<{ fen: string; last: [string, string] } | null>(null);
  let hintLevel = $state(0);
  let extraArrows = $state<Arrow[]>([]);
  let marked = $state<string[]>([]);
  let viewPly = $state<number | null>(null);
  let showNew = $state(false);
  let flipped = $state(false);
  let liveScore = $state<Analysis | null>(null);
  let newColor = $state<'w' | 'b' | 'random'>(settings.color);
  let newLevel = $state(settings.level);
  let newStyle = $state<'engine' | 'human' | 'maia'>(settings.opponentStyle ?? 'human');
  /**
   * Režim v okně nové partie: pokaždé začíná na výchozím z Nastavení (nebo na tom, který jmenuje adresa –
   * `#/hra?rezim=naostro`); volba pro jednu partii výchozí režim nepřepisuje.
   */
  let newMode = $state<'coach' | 'real'>(dialogMode(route.path, settings.gameMode));
  function openNew() {
    newMode = dialogMode(route.path, settings.gameMode);
    showNew = true;
  }
  /** partie naostro: během hry žádné rady, nápovědy ani hodnocení */
  const real = $derived(game.mode === 'real');
  const live = $derived(real && !game.result);

  // ---------- hodiny (jen naostro) ----------
  let newClock = $state(settings.realClock ?? '15+10');
  /** naostro: měřená partie (počítá se do úrovně), nebo tréninková */
  let newMeasured = $state(true);
  /** soupeř navržený pro měřenou partii podle síly hráče a zvoleného stylu */
  /** síla hráče na stupnici soupeřů (u nového hráče opatrný odhad) */
  const botRating = $derived.by(() => {
    const est = estimateRating(levelInput());
    return playerBotRating({ gameRating: stats.gameRating, ratedGames: stats.ratedGames ?? 0, estimate: est.confidence > 0 ? est.rating : null, level: settings.level });
  });
  const proposal = $derived(proposeLevel(botRating, newStyle));
  /** i nejslabší soupeř zvoleného stylu je nad silou hráče → nabídneme slabší styl */
  const easier = $derived(weakerStyle(botRating, newStyle));
  const clock = new GameClock();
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
  const tasks = new CoachTasks();
  /** kolikrát se trenér v partii zeptal (nejvýš 4×) a u kterého tahu naposledy */
  let asked = 0;
  let lastAskPly = -99;
  /** kritický okamžik: po tahu se zeptáme „proč?“ */
  let critical = false;
  let reminded = false;
  const MAX_ASK = 4;

  function revealSocratic(uci: string) {
    const m = parseUci(uci);
    extraArrows = [{ orig: m.from, dest: m.to, brush: 'green' }];
    hintLevel = 3;
  }

  const moveLabel = (i: number) => labelMove(game.startFen, i, positions.sans[i]);

  // ---- sebereflexe po partii ----
  let reflect = $state<Reflection | null>(null);

  function submitReflection() {
    if (!reflect || reflect.guess === undefined) return;
    const res = compareReflection(game.reviews, positions.sans, reflect.guess, reflect.surprise);
    reflect.result = res;
    recordThinking('reflect', res.verdict === 'exact' || res.verdict === 'near' || (res.verdict === 'none' && reflect.guess === null));
    if (reflect.note.trim()) addJournal(reflect.note, 'partie');
    say('coach', res.lines, 'Tvůj rozbor vs. motor', undefined, false);
  }

  /** první vedená partie z Prvních kroků: živý seznam tří zásad zahájení; po dohrané partii se vypne */
  let firstGame = $state(localStorage.getItem('sachmat.firstGame') === '1');
  $effect(() => {
    if (firstGame && game.result && game.moves.length >= 2) {
      firstGame = false;
      localStorage.removeItem('sachmat.firstGame');
    }
  });
  const myMoveIdx = $derived(
    game.reviews.map((r, i) => (r ? i : -1)).filter((i) => i >= 0),
  );

  /** rozbor pozice, kde je hráč na tahu (počítá se, zatímco přemýšlí) */
  let beforeFen = '';
  let beforePromise: Promise<Analysis> | null = null;

  const positions = $derived(buildPositions(game.startFen, game.moves));

  const ply = $derived(viewPly ?? game.moves.length);
  const fen = $derived(positions.fens[ply]);
  const liveFen = $derived(positions.fens[positions.fens.length - 1]);
  const turn = $derived(liveFen.split(' ')[1] as 'w' | 'b');
  const myTurn = $derived(turn === game.myColor && !game.result && busy === 'none' && !guard && !pc && !candidate);

  // ---- čas na tah: kolik chyb vzniká ze spěchu ----
  const moveTimer = new MoveTimer(() => {
    // nový půltah (nebo vrácení tahu) a jsem na tahu → začíná se měřit znovu
    void game.moves.length;
    return turn === game.myColor && !game.result;
  });
  /** kolikrát už trenér v této partii řekl „zpomal“ */
  let hastyCount = 0;
  function stampMoveTime() {
    // pozor: přiřazení vrací obyčejné pole, ne reaktivní – zapisovat se musí přes game.times
    game.times ??= [];
    putMoveTime(game.times, game.moves.length - 1, moveTimer.take());
  }
  const orientation = $derived<'white' | 'black'>(
    (game.myColor === 'w') !== flipped ? 'white' : 'black',
  );
  const viewReview = $derived(viewPly !== null && viewPly > 0 ? game.reviews[viewPly - 1] : null);

  const shapes = $derived.by(() => {
    // Strážce: dokud hráč hledá sám, nic nenapovídat; po „ukaž proč“ šipky rozboru (červeně hrozba, zeleně lepší tah)
    if (guard) return guard.step >= 1 ? guard.review.arrows.map((x) => ({ orig: x.orig, dest: x.dest, brush: x.brush })) : [];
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

  function nextPopup() {
    if (popupView) viewPly = null;
    popupView = false;
    feed.nextPopup();
  }

  function clearPopups() {
    if (popupView) viewPly = null;
    popupView = false;
    feed.clearPopups();
  }

  function togglePopupView() {
    if (!popup?.ply) return;
    if (popupView) {
      viewPly = null;
      popupView = false;
    } else {
      // přímo daný půltah: selectPly by u posledního tahu (soupeř ještě neodpověděl) šachovnici nechalo „ve hře“
      viewPly = popup.ply;
      popupView = true;
    }
  }

  function analyseBefore() {
    if (game.result) return;
    if (turn !== game.myColor) return;
    const f = liveFen;
    const prev = prevMove(game.moves.length);
    getBefore(f)
      .then((a) => {
        liveScore = a;
        critFen = isCritical(f, a, prev) ? f : '';
      })
      .catch(() => {});
  }
  /** pozice, kterou trenér posoudil jako rozhodující (signál „Tady se rozhoduje“) */
  let critFen = $state('');
  /** ubývající pomoc: signál svítí, dokud hráč v rozhodujících chvílích chybuje (critical.ts) */
  const critHelp = $derived(critSignalNeeded(history));
  const critFlag = $derived(!real && settings.critSignal !== false && critHelp && critFen === liveFen && myTurn && viewPly === null);

  /** soupeřův tah před půltahem `i` (pozice před ním a tah) – pro posouzení rozhodující chvíle */
  function prevMove(i: number): PrevMove | null {
    return i >= 1 && positions.fens[i - 1] ? { fen: positions.fens[i - 1], uci: game.moves[i - 1] } : null;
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

  // ---------- „Kontrola před tahem“ (lib/precheck.ts) ----------

  interface Precheck {
    /** partie, ve které kontrola začala */
    no: number;
    fenBefore: string;
    uci: string;
    san: string;
    fenAfter: string;
    last: [string, string];
    /** čas nad zvažovaným tahem (ms) */
    ms: number | null;
    before: Analysis;
    step: 'guess' | 'eval' | 'result';
    /** odpověď, kterou hráč zahrál za soupeře (null = „Nic nebezpečného“) */
    guess: string | null;
    guessSan?: string;
    guessFen?: string;
    guessLast?: [string, string];
    after?: Analysis;
    review?: MoveReview;
    result?: PrecheckResult;
    lines?: string[];
    advice?: string;
    arrows?: Arrow[];
    /** trenér pozici neposoudil (engine) */
    failed?: boolean;
  }
  /** rozbor pozice po zvažovaném tahu – počítá se, zatímco hráč hledá soupeřovu odpověď */
  let pcAfter: Promise<Analysis> | null = null;
  const precheckOn = $derived(precheckEnabled(settings.precheck, currentHelpLevel(), MAX_HELP));
  /** tišší trenér: od úrovně „Menší pomoc“ (výchozí pro sílu 1500+) bez vyskakovacích pochval a zásad zahájení */
  const QUIET_FROM = 2;
  const quietCoach = $derived(currentHelpLevel() >= QUIET_FROM);

  const boardFen = $derived(pc ? (pc.step === 'eval' && pc.guessFen ? pc.guessFen : pc.fenAfter) : (candidate?.fen ?? fen));
  const boardLast = $derived(
    pc ? (pc.step === 'eval' && pc.guessLast ? pc.guessLast : pc.last) : (candidate?.last ?? positions.lasts[ply]),
  );

  function startPrecheck(fenBefore: string, uci: string, r: NonNullable<ReturnType<typeof tryMove>>, before: Analysis, ms: number | null) {
    game.precheck = logPrecheck(game.precheck, game.moves.length);
    save();
    clearPopups();
    resetHelpers();
    viewPly = null;
    // otázka „Proč tento tah?“ by byla druhá otázka ke stejnému tahu
    critical = false;
    const fenAfter = r.chess.fen();
    pcAfter = engine.analyse(fenAfter, { depth: 14, movetime: 1500, multipv: 3 });
    pcAfter.catch(() => {});
    pc = {
      no: gameNo,
      fenBefore,
      uci,
      san: cz(r.move.san),
      fenAfter,
      last: [r.move.from, r.move.to],
      ms,
      before,
      step: 'guess',
      guess: null,
    };
    sound.warn();
  }

  /** hráč zahrál za soupeře jeho (domnělou) nejlepší odpověď */
  function onGuess(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    const p = pc;
    if (!p || p.step !== 'guess') return;
    const g = from + to + (promotion ?? '');
    const rr = tryMove(p.fenAfter, g);
    if (!rr) return;
    if (rr.move.captured) sound.capture();
    else sound.move();
    pc = { ...p, step: 'eval', guess: g, guessSan: cz(rr.move.san), guessFen: rr.chess.fen(), guessLast: [from, to] };
    void evaluatePrecheck();
  }

  function precheckNone() {
    const p = pc;
    if (!p || p.step !== 'guess') return;
    pc = { ...p, step: 'eval', guess: null };
    void evaluatePrecheck();
  }

  async function evaluatePrecheck() {
    const p = pc;
    if (!p || !pcAfter) return;
    const opp = p.fenAfter.split(' ')[1] as 'w' | 'b';
    try {
      const after = await pcAfter;
      let gs: Score | null = null;
      if (p.guess && p.guess !== after.bestmove && !after.lines.some((l) => l.pv[0] === p.guess) && p.guessFen) {
        const g = tryMove(p.fenAfter, p.guess);
        if (g?.chess.isCheckmate()) gs = { mate: opp === 'w' ? 1 : -1 };
        else if (g?.chess.isDraw()) gs = { cp: 0 };
        else gs = (await engine.analyse(p.guessFen, { depth: 12, movetime: 800 })).lines[0]?.score ?? null;
      }
      if (pc !== p || destroyed) return;
      const kind = judgeGuess(p.guess, after, gs, opp);
      const review = reviewMove(game.moves.length + 1, p.fenBefore, p.uci, p.before, after, prevMove(game.moves.length));
      const danger = isDanger(review.cls);
      const bestSan = after.bestmove ? sanOf(p.fenAfter, after.bestmove) : '–';
      const result = precheckResult(kind, danger, bestSan);
      const arrows: Arrow[] = [];
      if (after.bestmove) {
        const b = parseUci(after.bestmove);
        arrows.push({ orig: b.from, dest: b.to, brush: danger ? 'red' : 'blue' });
      }
      if (p.guess && p.guess !== after.bestmove) {
        const g = parseUci(p.guess);
        arrows.push({ orig: g.from, dest: g.to, brush: 'yellow' });
      }
      liveScore = after;
      pc = {
        ...p,
        step: 'result',
        after,
        review,
        result,
        arrows,
        lines: danger ? threatLines(review.lines) : [],
        advice: precheckAdvice(result, review.cls),
      };
      if (result.tone === 'warn') sound.warn();
      else if (result.found) sound.good();
    } catch (e) {
      if (pc !== p) return;
      if ((e as Error).message !== 'zrušeno') console.error(e);
      pc = { ...p, step: 'result', failed: true };
    }
  }

  /** „Zahrát tah“: zvažovaný tah platí (Strážce se už neptá – hráč hrozbu právě viděl) */
  async function precheckCommit() {
    const p = pc;
    if (!p || p.step !== 'result') return;
    pc = null;
    pcAfter = null;
    if (p.no !== gameNo || game.result || liveFen !== p.fenBefore) return;
    const r = tryMove(p.fenBefore, p.uci);
    if (!r) return;
    settleRejected(p.fenBefore, p.uci);
    if (p.result) recordPrecheck(p.result, false);
    if (!p.review || !p.after) {
      // trenér tah neposoudil – běžná cesta (rozbor, Strážce)
      await playMove(p.fenBefore, p.uci, r, p.ms);
      return;
    }
    game.moves.push(p.uci);
    game.times ??= [];
    putMoveTime(game.times, game.moves.length - 1, p.ms);
    moveTimer.take();
    if (r.move.captured) sound.capture();
    else sound.move();
    busy = 'coach';
    liveScore = p.after;
    try {
      await accept(p.review, r.chess.fen(), true);
    } catch (e) {
      busy = 'none';
      if ((e as Error).message !== 'zrušeno') console.error(e);
    }
  }

  /**
   * Hrubá chyba odmítnutá při kontrole („Vybrat jiný tah“), za kterou se už připsala záchrana. Když hráč ve
   * stejné pozici přesto zahraje týž tah, záchrana se odečte (počítá ho Strážce, nebo hodnocení tahu).
   */
  let rejected: RejectedMove | null = null;
  function settleRejected(fenBefore: string, uci: string) {
    const r = rejected;
    rejected = null;
    if (!replaysRejected(r, fenBefore, uci)) return;
    game.guarded = Math.max(0, (game.guarded ?? 0) - 1);
    stats.blundersSaved = Math.max(0, stats.blundersSaved - 1);
    saveStats();
  }

  /** „Vybrat jiný tah“: zpátky do pozice před tahem */
  function precheckChange() {
    const p = pc;
    if (!p) return;
    pc = null;
    pcAfter = null;
    // ukazatel hodnocení: zpátky na pozici před odmítnutým tahem
    liveScore = p.before;
    if (p.result && p.review) {
      recordPrecheck(p.result, true);
      // míra pomoci: hrubá chyba zachráněná kontrolou se počítá jako zachráněná Strážcem (teacher.ts)
      if (p.review.cls === 'blunder') {
        game.guarded = (game.guarded ?? 0) + 1;
        stats.blundersSaved++;
        rejected = { fen: p.fenBefore, uci: p.uci };
        saveStats();
        save();
      }
    }
    if (p.step === 'result' && p.result?.danger)
      say('info', ['Dobře, že ses zastavil. Najdi tah, po kterém soupeř takovou odpověď nemá.'], 'Vyber jiný tah');
  }

  async function onUserMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (pc) return onGuess(from, to, promotion);
    if (!myTurn) return;
    if (tasks.task?.kind === 'threat') tasks.close();
    const fenBefore = liveFen;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fenBefore, uci);
    if (!r) return;
    const ply = game.moves.length;
    // kontrola před tahem: jen v rozhodující chvíli – o té rozhodne rozbor pozice (počítá se od soupeřova tahu)
    const may =
      game.mode !== 'real' &&
      precheckDue({ real, enabled: precheckOn, critical: true, needed: critHelp, log: game.precheck, ply, gameOver: r.chess.isGameOver() });
    let ms: number | null | undefined;
    if (may) {
      ms = moveTimer.peek();
      const no = gameNo;
      candidate = { fen: r.chess.fen(), last: [from, to] };
      let before: Analysis | null = null;
      try {
        before = await getBefore(fenBefore);
      } catch {
        /* bez rozboru se tah zahraje normálně */
      }
      candidate = null;
      if (destroyed || no !== gameNo || game.result || liveFen !== fenBefore || pc || guard) return;
      if (before && isCritical(fenBefore, before, prevMove(ply))) {
        startPrecheck(fenBefore, uci, r, before, ms);
        return;
      }
    }
    await playMove(fenBefore, uci, r, ms);
  }

  /** Tah platí: zápis, rozbor trenérem (Strážce, otázky) a odpověď soupeře. `ms` = čas nad tahem, když už je změřený. */
  async function playMove(fenBefore: string, uci: string, r: NonNullable<ReturnType<typeof tryMove>>, ms?: number | null) {
    clearPopups();
    resetHelpers();
    viewPly = null;
    settleRejected(fenBefore, uci);
    game.moves.push(uci);
    if (ms !== undefined) {
      game.times ??= [];
      putMoveTime(game.times, game.moves.length - 1, ms);
      moveTimer.take();
    } else stampMoveTime();
    if (r.move.captured) sound.capture();
    else sound.move();
    if (game.mode === 'real') {
      // naostro: žádný rozbor během hry – trenér se podívá až po partii
      game.reviews[game.moves.length - 1] = null;
      if (game.clock) {
        clock.myMs += game.clock.inc;
        game.clock.me = clock.myMs;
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
      const review = reviewMove(game.moves.length, fenBefore, uci, before, after, prevMove(game.moves.length - 1));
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
          tasks.task = { kind: 'why', review, facts };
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

  /** `prechecked` = tah prošel kontrolou před tahem: „Zpomal“ se už neozve (hráč se právě zastavil) */
  async function accept(review: MoveReview, fenAfter: string, prechecked = false) {
    game.reviews[game.moves.length - 1] = review;
    const myMoveNo = Math.ceil(game.moves.length / 2);
    if (review.cls === 'blunder') {
      stats.blundersPlayed++;
      // uložit hned – jinak by obnovení stránky před koncem partie hrubou chybu ze statistik ztratilo
      saveStats();
    }
    addMistake(review, 'hra', 'partie s trenérem');
    if (opening && review.kind && (review.cls === 'mistake' || review.cls === 'blunder') && myMoveNo <= 20)
      rememberOpeningMistake(opening.name, { kind: review.kind, san: review.san, moveNo: myMoveNo });
    const kind: CoachMsg['kind'] =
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
        // tišší trenér (menší pomoc a výš): pochvala za dobrý tah nevyskakuje, jen se zapíše do zpráv
        kind === 'warn' || (kind === 'good' && review.lines.length > 1 && !quietCoach),
      );
    if (review.cls === 'best' && review.lines.length > 1) sound.good();
    // „Zpomal“: slabší tah zahraný téměř bez rozmyslu – trenér to řekne, dokud je to čerstvé (nejvýš párkrát za partii)
    const spent = game.times?.[game.moves.length - 1];
    const hasty = hastyNudge(review.cls, spent, myMoveNo, hastyCount);
    if (settings.slowNudge !== false && hasty && !prechecked) {
      hastyCount++;
      say('tip', [hasty], 'Zpomal', undefined, true);
    }
    const shown = new Set(game.tips);
    // zásady zahájení pokročilému hráči nepřipomínáme
    const tip = quietCoach ? null : openingTip(review.fenBefore, review.uci, myMoveNo, shown);
    if (tip) {
      game.tips = [...shown];
      say('tip', [tip], 'Tip trenéra', undefined, true);
    }
    save();
    if (checkEnd()) return;
    await engineMove(fenAfter);
  }

  /** číslo partie, ve které už zazněla poznámka „Maia teď nehraje“ (ukazuje se jednou za partii) */
  let maiaNoted = -1;
  // rozehraná partie proti Maie: model se načítá (z mezipaměti) hned, ne až při prvním tahu soupeře
  $effect(() => {
    if (game.style === 'maia' && !game.result) preloadMaia();
  });
  function maiaDown(note: string) {
    // měřená partie proti Maie, za kterou zahrál jiný soupeř, se do úrovně nepočítá: její síla je jiná, než s jakou
    // by se výsledek započítal
    const wasMeasured = game.mode === 'real' && game.measured !== false && !game.result;
    if (wasMeasured) {
      game.measured = false;
      save();
    }
    if (maiaNoted !== gameNo) say('info', wasMeasured ? [note, 'Partie se proto nepočítá do úrovně – pokračuje jako tréninková.'] : [note], 'Maia');
    maiaNoted = gameNo;
  }

  async function engineMove(fenNow: string) {
    // hledání tahu patří partii, ve které začalo: když hráč mezitím založí novou, výsledek se zahodí
    // (ve stejné pozici – typicky výchozí – by jinak soupeř táhl do nové partie, třeba i za hráče)
    const no = gameNo;
    busy = 'engine';
    try {
      const [a] = await Promise.all([
        opponentMove(game, fenNow, (note) => {
          if (no === gameNo) maiaDown(note);
        }),
        new Promise((r) => setTimeout(r, 350)),
      ]);
      // nová partie má vlastní stav (kdo počítá, běžící motor) – staré hledání na něj nesahá
      if (no !== gameNo) return;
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
        clock.opponentMoved(game.clock.inc);
        game.clock.opp = clock.oppMs;
        game.clock.me = clock.myMs;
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
      if (no !== gameNo) return;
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
      // hráč už táhl (nebo právě kontroluje tah) – otázka by přišla pozdě
      if (liveFen !== fenNow || pc || candidate) return;
      const t = describeThreat(nf, a, game.myColor, baseWin(base));
      // po mé chybě se neptáme – vysvětlení chyby hrozbu už ukazuje a otázka by ho zakryla
      const myLast = game.reviews[game.moves.length - 2];
      const afterMyError = !!myLast && (myLast.cls === 'inaccuracy' || myLast.cls === 'mistake' || myLast.cls === 'blunder');
      const canAsk =
        settings.askWhy && !afterMyError && asked < MAX_ASK && game.moves.length >= 8 && game.moves.length - lastAskPly >= 6;
      if (t.arrow && canAsk && !tasks.task) {
        const quiz = threatQuiz(fenNow, `${t.arrow.orig}${t.arrow.dest}`);
        if (quiz) {
          asked++;
          lastAskPly = game.moves.length;
          critical = true;
          clearPopups();
          tasks.picked = [];
          tasks.task = { kind: 'threat', fen: fenNow, quiz, arrow: t.arrow };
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
      if (settings.socraticHints && a.bestmove && !tasks.task && hintLevel === 0) {
        tasks.picked = [];
        tasks.shapes = [];
        tasks.task = { kind: 'socratic', fen: liveFen, best: a.bestmove };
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
    // míra pomoci: hrubá chyba zachráněná Strážcem se počítá, jako by padla (zahraná „i tak“ je už v hodnocení tahů)
    if (guard.review.cls === 'blunder') game.guarded = (game.guarded ?? 0) + 1;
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
    const end = gameOverResult(positions.chess, game.myColor);
    if (!end) return false;
    finish(end.result, end.outcome);
    return true;
  }

  function finish(result: string, outcome: Outcome) {
    pc = null;
    pcAfter = null;
    game.result = result;
    game.outcome = outcome;
    game.endedAt = Date.now();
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
    tasks.close();
    if (game.mode === 'real' && !game.reviewed) {
      // když po rozboru přijde okno sebereflexe, tahle zpráva nevyskakuje (jen se zapíše) – jedno okno na konci partie stačí
      say('info', [result, ...(ratingNote ? [ratingNote] : []), 'Teď partii rozeberu tah po tahu – hodnocení najdeš pod šachovnicí.'], 'Konec partie', undefined, !willReflect());
      void runFullReview();
      return;
    }
    afterReview(outcome);
    // bez jediného ohodnoceného tahu není na co odkazovat (karta hodnocení to řekne sama)
    const reviewed = game.reviews.some((r) => r);
    say(
      'info',
      [result, ...(ratingNote ? [ratingNote] : []), ...(reviewed ? ['Hodnocení partie najdeš pod šachovnicí – můžeš si ji projít s trenérem.'] : [])],
      'Konec partie',
      undefined,
      // okno sebereflexe se právě otevřelo → výsledek se jen zapíše do zpráv, druhé okno nevyskočí
      !reflect,
    );
  }

  /** otevře se po rozboru okno sebereflexe? */
  const willReflect = () => !!settings.reflect && myMoveIdx.length >= 8;

  /** Po rozboru: přesnost, historie partií, (naostro) chyby do opakování, sebereflexe. */
  function afterReview(outcome: Outcome) {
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
        {
          source: 'hra',
          outcome,
          label: LEVELS[game.level]?.label,
          mode: game.mode ?? 'coach',
          rules: game.rules ?? [],
          ...(game.guarded ? { guarded: game.guarded } : {}),
          // čas konce partie (ne rozboru): brána po prohře tak i po rozboru naostro pozná stejnou partii
          ...(game.endedAt ? { at: game.endedAt } : {}),
        },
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
      opponent: archiveOpponent(game),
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
   * Rating z partií a případně přizpůsobení síly soupeře. Do ratingu se počítá jen měřená partie naostro
   * (lib/measured) od druhého tahu hráče – s trenérem (nápověda, braní tahů zpět, Strážce) ani ve volně
   * zvolených podmínkách by výsledek neodpovídal skutečné síle. Přizpůsobení soupeře platí pro partie
   * s aspoň 10 tahy v obou režimech.
   */
  function updateRating(outcome: Outcome, adapt = true, forfeited = false): string {
    if (game.startFen !== START) return '';
    const long = game.moves.length >= 20;
    let note = '';
    if (isRated(game)) {
      // partie se zapíše do záznamu měřených výkonů a rating se z něj přepočítá (lib/ratedLog)
      const { rating, delta } = recordRatedGame(
        {
          lvl: game.level,
          st: game.style ?? 'human',
          o: outcome === 'win' ? 'w' : outcome === 'draw' ? 'd' : 'l',
          n: game.moves.length,
          ...(game.clock ? { ck: game.clock.label } : {}),
          ...(forfeited ? { f: 1 as const } : {}),
        },
        game.endedAt ?? Date.now(),
      );
      note = `Měřená partie – rating z partií: ${rating} (${delta >= 0 ? '+' : ''}${delta}).`;
    } else if (game.mode === 'real') {
      if (game.measured === false) note = 'Tréninková partie naostro se do úrovně nepočítá – počítá se jen měřená partie.';
    } else if (long) {
      note = 'Partie s trenérem se do ratingu nepočítá – rating se mění jen v měřených partiích naostro.';
    }
    if (!long) return note;
    if (adapt && settings.adaptive) {
      const before = settings.level;
      if (outcome === 'win') settings.level = Math.min(LEVELS.length - 1, settings.level + 1);
      else if (outcome === 'loss') settings.level = Math.max(0, settings.level - 1);
      if (settings.level !== before) {
        newLevel = settings.level;
        saveSettings();
        note += `${note ? ' ' : ''}Příští soupeř: ${LEVELS[settings.level].label}.`;
      }
    }
    return note;
  }

  // ---------- graf průběhu partie ----------
  let evalBusy = $state(false);
  async function computeEvals() {
    if (evalBusy || game.moves.length < 4) return;
    const fens = positions.fens;
    // hodnocení z rozboru mých tahů už máme
    const ev = seedEvals(fens.length, game.evals, game.reviews);
    game.evals = ev;
    evalBusy = true;
    const no = gameNo;
    try {
      for (let i = 1; i < fens.length; i++) {
        if (ev[i] !== null) continue;
        ev[i] = finalEval(fens[i]);
        if (ev[i] === null) {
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

  function resign() {
    if (game.result || !game.moves.length) return;
    if (!confirm('Opravdu se vzdát?')) return;
    engine.cancelAll();
    busy = 'none';
    finish('Vzdal ses.', 'loss');
  }

  function undo() {
    if (busy !== 'none' || guard || pc || candidate || game.mode === 'real') return;
    engine.cancelAll();
    // vrátit až po poslední vlastní tah
    const n = undoTarget(game.startFen, game.moves.length, game.myColor);
    if (n === null) return;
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

  /** Rozehraná partie naostro, která by se počítala do ratingu – opuštění = prohra (jako vzdání). */
  const forfeitable = () => game.mode === 'real' && !game.result && !game.counted && isRated(game);
  /**
   * Opuštěná partie naostro se počítá jako prohra – jinak by šlo prohrávanou partii beztrestně zahodit
   * a do ratingu by se dostaly jen výhry. Bez rozboru a archivu; síla soupeře se nepřizpůsobuje
   * (hráč si ji právě vybral v okně nové partie).
   */
  function forfeit() {
    if (!forfeitable()) return;
    engine.cancelAll();
    busy = 'none';
    game.result = 'Partie opuštěna – počítá se jako prohra.';
    game.outcome = 'loss';
    game.endedAt = Date.now();
    game.counted = true;
    stats.games++;
    stats.losses++;
    updateRating('loss', false, true);
    saveStats();
    bumpDay('games');
    save();
  }

  function confirmNew() {
    if (reviewProgress && !confirm('Trenér ještě rozebírá poslední partii. Když začneš novou, její hodnocení se nezapíše. Začít novou?')) return;
    if (forfeitable()) {
      if (!confirm('Partie naostro ještě běží. Když začneš novou, rozehraná se počítá jako prohra (i do ratingu). Začít novou?')) return;
      forfeit();
    }
    // po prohře (nebo partii s víc hrubými chybami) nejdřív krátký rozbor
    const trig = gateOn ? tiltTrigger(tiltGames(), Date.now(), gate.done) : null;
    if (trig) {
      void openGate(trig);
      return;
    }
    startNew();
  }

  // ---------- brána „Po špatném výsledku nejdřív krátký rozbor“ (lib/tilt.ts) ----------

  type GateItem = NonNullable<GateState['open']>['items'][number];
  let gateShown = $state(false);
  let gateWhy = $state('');
  const gateOn = $derived(settings.tiltGate !== false);
  /** brána se otevře po „Začít“ – okno nové partie pak místo rady k přestávce řekne, co bude následovat */
  const gateAhead = $derived(showNew && gateOn && !!tiltTrigger(tiltGames(), Date.now(), gate.done));

  /** Dohrané partie pro bránu: historie a právě dohraná partie (naostro se do historie zapíše až po rozboru). */
  function tiltGames(): TiltGame[] {
    return tiltGamesOf(history, {
      result: game.result,
      moves: game.moves.length,
      endedAt: game.endedAt,
      at: game.at,
      outcome: game.outcome,
      blunders: game.reviews.filter((r) => r?.cls === 'blunder').length,
    });
  }

  // rada k přestávce (fatigue.ts) je v okně nové partie spolu s upozorněním na bránu (jedno okénko, viz NewGameDialog)
  function gateTexts(trig: TiltGame) {
    gateWhy = tiltReason(trig);
  }

  /** brána se právě sestavuje (načítají se úlohy) – druhé rychlé „Začít“ ji nesmí otevřít podruhé */
  let gateOpening = false;
  async function openGate(trig: TiltGame) {
    showNew = false;
    if (gateOpening) return;
    gateOpening = true;
    try {
      gateTexts(trig);
      // volby z okna nové partie (až po načtení úloh – platí poslední „Začít“)
      const opts = () => ({ mode: newMode, color: newColor, level: newLevel, style: newStyle, clock: newClock });
      if (gate.open && gate.open.for === trig.at) {
        gate.open.opts = opts();
      } else {
        // pozice z právě dohrané partie, jen když je to přesně ta, po které se brána otevřela
        const fromGame = game.result && isScreenGame(trig, game.endedAt ?? game.at) ? gamePositions(game.reviews) : [];
        const items: GateItem[] = pickGatePositions(fromGame, mistakes).map((pos) => ({ kind: 'pos', pos }));
        if (items.length < TILT_PUZZLES) {
          try {
            const skip = new Set<string>();
            for (const p of pickGeneral(await loadBasePuzzles(), stats.puzzleRating, TILT_PUZZLES - items.length, skip)) items.push({ kind: 'puzzle', id: p.id });
          } catch {
            /* bez úloh */
          }
        }
        if (destroyed) return;
        if (!items.length) {
          // není co řešit – partie začne hned
          closeGate();
          startNew();
          return;
        }
        gate.open = { for: trig.at ?? Date.now(), items, solved: 0, opts: opts() };
        bumpTilt('gates');
      }
      saveGate();
      gateShown = true;
      window.scrollTo(0, 0);
    } finally {
      gateOpening = false;
    }
  }

  function gateProgress(n: number) {
    if (!gate.open) return;
    gate.open.solved = n;
    saveGate();
  }

  function leaveGate(how: 'reviewed' | 'skipped') {
    const o = gate.open?.opts;
    bumpTilt(how);
    closeGate();
    gateShown = false;
    if (o) {
      newMode = o.mode;
      newColor = o.color;
      newLevel = o.level;
      newStyle = o.style;
      newClock = o.clock;
    }
    startNew();
  }

  /**
   * Po obnovení stránky: rozdělaná brána se otevře znovu (dokud k ní patří čerstvá partie) – ale jen nad
   * dohranou partií nebo partií bez tahů. Rozehranou partii by „Začít partii“ zahodilo; brána počká na „Nová partie“.
   */
  function restoreGate() {
    if (!gate.open) return;
    const trig = gateOn ? tiltTrigger(tiltGames(), Date.now(), gate.done) : null;
    if (trig && trig.at === gate.open.for) {
      if (!gateRestorable({ result: game.result, moves: game.moves.length })) return;
      const o = gate.open.opts;
      newMode = o.mode;
      newColor = o.color;
      newLevel = o.level;
      newStyle = o.style;
      newClock = o.clock;
      gateTexts(trig);
      gateShown = true;
    } else {
      delete gate.open;
      saveGate();
    }
  }

  function startNew(fenStart = START, fromPosition = false) {
    // pozice (z knížky, cvičení, Editoru i „Zahrát si tuto pozici znovu“) se hraje vždy s trenérem a za stranu,
    // která je v ní na tahu; nemění výchozí nastavení ani volby v okně nové partie
    const mode = fromPosition ? 'coach' : newMode;
    // měřená partie: barvu losuje aplikace, hraje se na čas a soupeř je nejvýš o úroveň vedle navrženého
    const measured = !fromPosition && mode === 'real' && newMeasured;
    const level = measured ? clampLevel(newLevel, proposal, newStyle) : Math.min(newLevel, styleMaxLevel(newStyle));
    const clockId = measured ? measuredClock(newClock) : newClock;
    engine.newGame();
    const color = fromPosition ? (fenStart.split(' ')[1] as 'w' | 'b') : measured || newColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : newColor;
    if (!fromPosition) {
      // vylosovaná barva měřené partie nepřepisuje barvu, kterou si hráč vybírá jinde
      if (!measured) settings.color = newColor;
      settings.level = level;
      settings.opponentStyle = newStyle;
      settings.realClock = clockId;
      saveSettings();
    }
    const ck = mode === 'real' ? clockFor(clockId) : undefined;
    // hra z pozice obchází bránu po prohře: rozdělaná brána by se jinak otevřela nad touto partií
    if (fromPosition && gate.open) {
      delete gate.open;
      saveGate();
      gateShown = false;
    }
    rejected = null;
    reviewSignal.cancelled = true;
    reviewProgress = null;
    reviewFailed = false;
    engineDown = false;
    walk = false;
    game = {
      startFen: fenStart,
      moves: [],
      myColor: color,
      level,
      style: newStyle,
      mode: mode,
      ...(mode === 'real' ? { measured } : {}),
      reviews: [],
      result: null,
      tips: [],
      counted: false,
      ...(ck ? { clock: ck } : {}),
      // Moje zásady platné pro tuhle partii (po partii se hodnotí právě tyhle, i když je hráč mezitím změní)
      ...(rules.active.length ? { rules: [...rules.active] } : {}),
    };
    clock.set(game.clock);
    feed.messages = [];
    clearPopups();
    gameNo++;
    hastyCount = 0;
    guard = null;
    pc = null;
    pcAfter = null;
    candidate = null;
    viewPly = null;
    flipped = false;
    liveScore = null;
    threatReady = null;
    opening = null;
    tasks.close();
    reflect = null;
    asked = 0;
    lastAskPly = -99;
    critical = false;
    reminded = false;
    resetHelpers();
    busy = 'none';
    save();
    showNew = false;
    const intro = introMessage(game, mode, settings.guard !== 'off');
    say('coach', intro.lines, intro.title, undefined, true);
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
    startNew(positions.fens[viewPly], true);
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
            : forfeitable()
              ? 'Máš rozehranou partii naostro. Když si zahraješ tuto pozici, rozehraná partie se počítá jako prohra (i do ratingu). Pokračovat?'
              : 'Máš rozehranou partii. Zahrát si tuto pozici a rozehranou partii zahodit?',
        )
      ) {
        forfeit();
        startNew(f, true);
        if (note) say('tip', note.lines, note.title ?? 'Plán', undefined, true);
        return;
      }
    }
    restoreGate();
    if (!loadGame()) {
      if (!gateShown) openNew();
      return;
    }
    clock.set(game.clock);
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
  clock.run(() => !!game.clock && !game.result && !showNew && turn === game.myColor && busy === 'none' && !!game.moves.length, {
    // stav hodin držíme v partii průběžně; na disk se ukládá jednou za 5 s a při každém tahu
    tick: (ms) => {
      if (game.clock) game.clock.me = ms;
    },
    save,
    flag: () => {
      if (game.clock) game.clock.me = 0;
      engine.cancelAll();
      finish('Prohrál jsi na čas.', 'loss');
    },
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

  const scoreForBar = $derived.by(() => {
    if (live) return undefined;
    const sc = viewReview?.scoreAfter ?? (viewPly === null ? liveScore?.lines[0]?.score : undefined);
    if (sc) return sc;
    const w = game.evals?.[ply];
    return w === null || w === undefined ? undefined : { cp: cpFromWin(w) };
  });

  // sebraný materiál v zobrazené pozici
  const material = $derived(materialOf(boardFen));
  const oppColor = $derived<'w' | 'b'>(game.myColor === 'w' ? 'b' : 'w');
  const myLead = $derived(game.myColor === 'w' ? material.diff : -material.diff);

  /** průběh hodnocení až po zobrazenou pozici (šance bílého) – malý graf u hodnocení ve stavovém řádku */
  const evalTrail = $derived.by(() => {
    if (live || !settings.evalBar) return [];
    const ev = seedEvals(positions.fens.length, game.evals, game.reviews).slice(0, ply + 1);
    if (scoreForBar && ev.length) ev[ev.length - 1] = winPct(scoreForBar, 'w');
    return ev;
  });

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());

  // klávesnice (iPad, počítač): ←/→ tahy, Home/End začátek/konec, H nápověda, T co hrozí, U zpět, F otočit, Esc zavřít
  function onKey(e: KeyboardEvent) {
    if (isTyping(e)) return;
    if (e.key === 'Escape') {
      if (gateShown) gateShown = false;
      else if (pc) {
        if (pc.step !== 'eval') precheckChange();
      } else if (popup) nextPopup();
      else if (showNew && loadGame()) showNew = false;
      else if (viewPly !== null) viewPly = null;
      return;
    }
    if (showNew || guard || reflect || pc || gateShown) return;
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

  // výhra jde poslat dál s obrázkem (systémové sdílení; kde není, zkopíruje se text)
  const iWon = $derived((game.result === '1-0' && game.myColor === 'w') || (game.result === '0-1' && game.myColor === 'b'));
  let winNote = $state('');
  async function shareWin() {
    const r = await shareWithImage('vyhra', { title: 'Šachmat – vyhraná partie', text: `Vyhrál jsem partii v šachovém tréninku (soupeř: ${archiveOpponent(game)}).`, url: APP_URL });
    winNote = r === 'copied' ? 'Zkopírováno do schránky.' : '';
  }
</script>

<svelte:window onkeydown={onKey} />

{#if gateShown && gate.open}
  <TiltGate
    items={gate.open.items}
    solved={gate.open.solved}
    reason={gateWhy}
    onprogress={gateProgress}
    ondone={() => leaveGate('reviewed')}
    onskip={() => leaveGate('skipped')}
    onclose={() => (gateShown = false)}
  />
{:else}
<section class="game">
  <div class="board-col">
    <p class="oppchip" data-testid="opp-chip">
      <Face name={opponentFace(game.style, game.level)} alt={opponentFaceAlt(game.style, game.level)} size={28} eager />
      <span class="oppname">{archiveOpponent(game)}</span>
      <!-- sebraný materiál: vedle soupeře, co sebral on; vpravo, co jsi sebral ty, a kdo vede -->
      {#if material.count.w + material.count.b > 0}
        <span class="taken" role="img" aria-label="Soupeř sebral {material.count[oppColor]} figur">{material.taken[oppColor]}</span>
        <span class="mine" data-testid="material">
          <span class="who">ty</span>
          <span class="taken" role="img" aria-label="Ty jsi sebral {material.count[game.myColor]} figur">{material.taken[game.myColor]}</span>
          {#if myLead !== 0}<strong class="lead" class:behind={myLead < 0} aria-label="Materiál: {myLead > 0 ? 'vedeš' : 'ztrácíš'} o {Math.abs(myLead)}">{myLead > 0 ? '+' : '−'}{Math.abs(myLead)}</strong>{/if}
        </span>
      {/if}
    </p>
    <div class="board-row">
      {#if settings.evalBar && !live}
        <EvalBar score={scoreForBar} {orientation} />
      {/if}
      <div class="board-box">
        <Board
          fen={boardFen}
          {orientation}
          movable={pc
            ? pc.step === 'guess'
              ? game.myColor === 'w'
                ? 'black'
                : 'white'
              : 'none'
            : viewPly === null && myTurn && !(tasks.task && tasks.task.kind !== 'threat') && !(tasks.task?.kind === 'threat' && !tasks.task.result)
              ? game.myColor === 'w'
                ? 'white'
                : 'black'
              : 'none'}
          lastMove={boardLast}
          shapes={pc ? (pc.step === 'result' ? (pc.arrows ?? []) : []) : tasks.task ? tasks.shapes : shapes}
          marked={tasks.task ? tasks.picked : marked}
          celebrate={{ myColor: game.myColor, active: viewPly === null && !pc, ending: game.result ? endBanner(game.result, game.outcome ?? 'draw') : null }}
          onmove={onUserMove}
          onselect={(sq) => tasks.tap(sq)}
          onswipe={(d) => step(d)}
        />
      </div>
    </div>
    {#if real && game.clock}
      <GameClocks myMs={clock.myMs} oppMs={clock.oppMs} myTurn={turn === game.myColor} over={!!game.result} />
    {/if}
    {#if engineDown && !game.result}
      <div class="engine-down" role="alert">
        Šachový motor se nepodařilo spustit, soupeř proto netáhne. Zkontroluj připojení.
        <button class="primary" onclick={retryEngine}>Zkusit znovu</button>
      </div>
    {/if}
    {#if critFlag}
      <p class="crit-flag" role="status"><Icon name="flag" size={18} /> Tady se rozhoduje – nespěchej</p>
    {/if}
    {#if pc}
      <PrecheckPanel
        step={pc.step}
        san={pc.san}
        guessSan={pc.guessSan}
        title={pc.result?.title}
        tone={pc.result?.tone}
        lines={pc.lines}
        advice={pc.advice}
        failed={pc.failed}
        onnone={precheckNone}
        oncommit={precheckCommit}
        onchange={precheckChange}
      />
    {:else}
    <GameStatus
      result={game.result}
      {viewPly}
      answering={tasks.task?.kind === 'why'}
      {busy}
      {myTurn}
      myColor={game.myColor}
      {live}
      reviews={game.reviews}
      score={settings.evalBar ? scoreForBar : undefined}
      trail={settings.evalBar ? evalTrail : undefined}
      opening={live ? null : opening}
      onlive={() => (viewPly = null)}
      onshow={selectPly}
    />
    {/if}
    <GameToolbar
      {real}
      canAsk={myTurn && viewPly === null}
      hintShown={hintLevel >= 1}
      threatPulse={!!threatReady && myTurn}
      canUndo={busy === 'none' && !pc && !candidate && !!game.moves.length}
      onhint={askHint}
      onthreat={showThreat}
      onundo={undo}
      onflip={() => (flipped = !flipped)}
      onstep={step}
    />
  </div>

  <div class="side">
    {#if guard}
      <GuardDialog review={guard.review} bind:step={guard.step} ontakeback={guardTakeBack} onplay={guardPlayAnyway} />
    {/if}
    <!-- sem se na širokém displeji přesouvají rady trenéra a úkoly („Naveď mě“), aby nic nepřekrývaly (lib/dock) -->
    <div class="coach-slot" data-coach-slot></div>
    {#if firstGame && !game.result && game.startFen === START && myMoveIdx.length < FIRST_GAME_MOVES}
      <OpeningChecklist startFen={game.startFen} moves={game.moves} color={game.myColor} />
    {/if}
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
      <GameReport rulesActive={game.rules} reviews={game.reviews} times={game.times} outcome={game.outcome} onTime={lostOnTime(game.result)} gameId={game.startFen === START ? archiveId(game.startFen, game.moves) : undefined} progress={reviewProgress} failed={reviewFailed} onretry={runFullReview} onwalk={reviewProgress ? undefined : startWalk} onpick={showMove} />
    {/if}
    {#if game.result && game.moves.length >= 4}
      {#if game.evals?.some((v) => v !== null)}
        <EvalGraph values={game.evals} current={ply} marks={evalMarks} onselect={selectPly} />
      {/if}
      {#if evalBusy}<p class="muted small">Počítám graf partie…</p>{/if}
    {/if}
    <MoveList startFen={game.startFen} sans={positions.sans} reviews={game.reviews} {ply} onselect={selectPly} />

    <GameFeed review={walk ? null : viewReview} messages={feed.messages} startFen={game.startFen} moves={game.moves} onshow={selectPly} onreplay={playFromHere} />

    {#if game.result && game.moves.length >= 2}
      <!-- po partii je jedna hlavní akce v kartě výsledku (klíčové momenty / projít partii); zbytek je sbalený -->
      <details class="more" data-testid="game-more">
        <summary>Další možnosti: AI trenér, sdílení a stažení partie</summary>
        {#if iWon}
          <p><button data-testid="share-win" onclick={shareWin}><Icon name="trophy" size={18} /> Pochlubit se výhrou</button>{#if winNote}{' '}<span class="muted small">{winNote}</span>{/if}</p>
        {/if}
        <GameExtras {game} {ply} {fen} {viewReview} {live} {gameNo} />
      </details>
    {:else}
      <GameExtras {game} {ply} {fen} {viewReview} {live} {gameNo} />
    {/if}

    <div class="actions">
      <!-- „Nová partie“ je hlavní akce jen před partií: rozehranou by zahodila a po partii je hlavní akcí rozbor -->
      <button class:primary={!game.moves.length || (!!game.result && game.moves.length < 2)} onclick={openNew}>Nová partie</button>
      <a class="button" href="#/partie">Moje partie</a>
      {#if !game.result && game.moves.length}<button onclick={resign}>Vzdát</button>{/if}
    </div>
  </div>
</section>
{/if}

{#if popup && !guard && !showNew && !reflect && !tasks.task && !pc && !gateShown}
  {#key popup.id}
    <CoachPopup
      kind={popup.kind}
      title={popup.title}
      lines={popup.lines}
      index={feed.seen + 1}
      total={feed.popups.length}
      anchor=".game .board-row"
      showLabel={popup.ply ? 'Ukázat tah' : undefined}
      showing={popupView}
      onshow={popup.ply ? togglePopupView : undefined}
      onclose={nextPopup}
      actionLabel={popup.action === 'threat' ? 'Co hrozí?' : undefined}
      onaction={popup.action === 'threat' && myTurn && viewPly === null ? showThreat : undefined}
    />
  {/key}
{/if}

{#if tasks.task && !guard && !showNew && !gateShown}
  <TaskSheet {tasks} task={tasks.task} anchor=".game .board-row" lastSan={positions.sans[positions.sans.length - 1]} onreveal={revealSocratic} />
{/if}

{#if reflect && !showNew && !gateShown}
  <ReflectDialog
    bind:form={reflect}
    moves={myMoveIdx}
    label={moveLabel}
    reviews={game.reviews}
    onsubmit={submitReflection}
    onclose={() => (reflect = null)}
    onshow={selectPly}
  />
{/if}

<!-- Strážce je panel ve sloupci vedle šachovnice (viz výše), ne okno přes ni -->

{#if showNew}
  <NewGameDialog
    bind:mode={newMode}
    bind:color={newColor}
    bind:level={newLevel}
    bind:style={newStyle}
    bind:clock={newClock}
    bind:measured={newMeasured}
    {proposal}
    {easier}
    canCancel={!!loadGame()}
    gated={gateAhead}
    onstart={confirmNew}
    oncancel={() => (showNew = false)}
  />
{/if}

<style>
  .coach-slot {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
  }
  .coach-slot:empty {
    display: none;
  }
  .oppchip {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0 0 0.35rem;
    font-size: var(--fs-sm);
    color: var(--muted);
    min-width: 0;
  }
  .oppname {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* sebrané figury: znaky těsně u sebe, ať se jich vejde i víc */
  .oppchip .taken {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    font-size: 1.2rem;
    letter-spacing: -0.16em;
    line-height: 1;
    color: var(--text);
    opacity: 0.85;
  }
  .oppchip .mine {
    flex: 0 1 auto;
    min-width: 0;
    margin-inline-start: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .oppchip .who {
    font-size: var(--fs-xs);
  }
  .oppchip .lead {
    flex: none;
    padding: 0.05rem 0.4rem;
    border-radius: 999px;
    font-variant-numeric: tabular-nums;
    color: var(--good);
    background: color-mix(in srgb, var(--good) 14%, transparent);
  }
  .oppchip .lead.behind {
    color: var(--bad);
    background: color-mix(in srgb, var(--bad) 14%, transparent);
  }
  .game {
    display: grid;
    /* jeden sloupec přesně na šířku obrazovky – obsah (dlouhý text) ho nesmí roztáhnout (Safari) */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
    container: game / inline-size;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .game {
      /* šachovnice jen tak velká, aby se pod ni na výšku vešel stavový řádek i tlačítka (bez posouvání stránky) */
      grid-template-columns: minmax(0, min(calc(100dvh - 17rem), 62%)) minmax(280px, 1fr);
      align-items: start;
    }
    /* při čtení dlouhého sloupce vpravo zůstává šachovnice na očích */
    .board-col {
      position: sticky;
      top: 0.5rem;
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
  .side {
    display: grid;
    gap: 0.75rem;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
  }
  .crit-flag {
    margin: 0.4rem 0 0;
    padding: 0.3rem 0.7rem;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--warn) 55%, transparent);
    background: color-mix(in srgb, var(--warn) 10%, var(--panel));
    font-size: var(--fs-sm);
    justify-self: start;
    width: fit-content;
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
    font-size: var(--fs-sm);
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
    .board-col > :global(.status),
    .board-col > :global(.toolbar),
    .side {
      grid-column: 2;
    }
  }
  .small {
    font-size: var(--fs-sm);
  }
  .more {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 0.5rem 0.75rem;
  }
  .more summary {
    cursor: pointer;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .more[open] summary {
    margin-bottom: 0.6rem;
  }
</style>
