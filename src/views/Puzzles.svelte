<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onMount } from 'svelte';
  import { keepAwake } from '../lib/device';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import LineEntry from '../components/LineEntry.svelte';
  import { OWN_PUZZLES, loadPuzzles, loadChunk, dailyPuzzle, CHUNKED, HARD_SET, HARD_SET_FROM, PUZZLE_TOTAL_TEXT, type Puzzle } from '../content/puzzles';
  import { FILTERS, THEME, mainTheme, visibleThemes } from '../content/themes';
  import { stats, saveStats, bumpDay, persist, today, route, settings, saveSettings } from '../lib/store.svelte';
  import { notePlan } from '../lib/planDay.svelte';
  import { puzzleInRatedSpan } from '../lib/ratedLog';
  import { recordRatedPuzzle, rated } from '../lib/ratedLog.svelte';
  import { themePerformance, weakestProven } from '../lib/themePerf';

  /** témata, podle kterých se měří výkon proti průměru (jen ta, která patří do některé skupiny – ať je záznam malý) */
  import { SKILL_THEMES } from '../lib/skills';
  const GROUPED = new Set([...FILTERS.flatMap((f) => f.themes), ...SKILL_THEMES]);
  const ratedTags = (tags: string[]) => tags.filter((t) => GROUPED.has(t));
  import { session, todaySteps, sessionView, goNextStep } from '../lib/todayPlan.svelte';

  let { daily = false }: { daily?: boolean } = $props();
  // svelte-ignore state_referenced_locally
  let isDaily = $state(daily);
  import { parseUci, tryMove, cz } from '../lib/chessutil';
  import { explainPuzzle } from '../lib/puzzleExplain';
  import { sound } from '../lib/sound';
  import { recordThemes, themeStats } from '../lib/training.svelte';
  import { weakestTheme } from '../lib/plan';
  import { engine } from '../lib/engine';
  import { lineTokens } from '../lib/balance';
  import { FULLLINE_MAX_INPUT, canExtend, lineFens, pushMove } from '../lib/fullline';
  import { addLineVerdict, judgeLine, lineCalcLine, verdictText, type Evaluate, type LineVerdict } from '../lib/lineCalc';
  import { lineCalcStats, saveLineCalc } from '../lib/linedrills.svelte';

  interface Progress {
    [id: string]: { ok: number; fail: number; due: number };
  }

  let progress: Progress = (() => {
    try {
      return JSON.parse(localStorage.getItem('sachmat.puzzles') ?? '{}');
    } catch {
      return {};
    }
  })();
  let counter = Number(localStorage.getItem('sachmat.puzzleCounter') ?? '0');

  let all = $state<Puzzle[]>(OWN_PUZZLES);
  let loading = $state(true);
  // odkaz z osobního plánu může rovnou vybrat téma: #/ulohy?filtr=vidlicka
  const params = new URLSearchParams(route.path.split('?')[1] ?? '');
  const linkedRaw = params.get('filtr');
  const linked = linkedRaw && FILTERS.some((f) => f.id === linkedRaw) ? linkedRaw : null;
  // krátká série (např. 5 úloh na týdenní slepé místo): #/ulohy?filtr=vidlicka&serie=5
  const seriesLen = Math.min(20, Math.max(0, Number(params.get('serie')) || 0));
  // krátká série je jednorázová – trvale zvolené téma úloh nemění
  if (linked && !seriesLen) localStorage.setItem('sachmat.puzzleFilter', linked);
  let series = $state<{ ok: number; fail: number } | null>(seriesLen && linked ? { ok: 0, fail: 0 } : null);
  const seriesDone = $derived(!!series && series.ok + series.fail >= seriesLen);
  let filterId = $state(linked ?? localStorage.getItem('sachmat.puzzleFilter') ?? 'vse');

  /** nejslabší téma hráče – v mixu dostane víc úloh */
  // nejdřív slabina změřená na hodnocených úlohách proti průměru (lib/themePerf); dokud jich není dost, starší
  // pravidlo podle úspěšnosti
  const provenWeak = weakestProven(themePerformance(rated.log.puzzles, stats.puzzleRating));
  const weak = provenWeak ? { id: provenWeak.id, label: provenWeak.label, rate: 0 } : weakestTheme(themeStats);

  function pool(): Puzzle[] {
    const f = FILTERS.find((x) => x.id === filterId) ?? FILTERS[0];
    // výběr podle obtížnosti (těžké úlohy pro pokročilé)
    if (f.minRating) return all.filter((p) => p.rating >= f.minRating!);
    if (!f.themes.length) {
      // mix: zhruba každá třetí úloha z tématu, ve kterém chybuješ nejvíc
      const wf = weak ? FILTERS.find((x) => x.id === weak.id) : null;
      if (wf && Math.random() < 0.35) {
        const w = all.filter((p) => p.tags.some((t) => wf.themes.includes(t)));
        if (w.length > 50) return w;
      }
      return all;
    }
    return all.filter((p) => p.tags.some((t) => f.themes.includes(t)));
  }

  /** Mix bere ze všech sad: rozšířené sady se donačítají na pozadí (nejdřív slabé téma). */
  async function loadMixInBackground() {
    const order = [...CHUNKED].sort((a, b) => (a === weak?.id ? -1 : b === weak?.id ? 1 : Math.random() - 0.5));
    // silnému řešiteli by základní sady (do 2500) brzy došly – těžká sada jde napřed
    if (stats.puzzleRating >= HARD_SET_FROM) order.unshift(HARD_SET);
    for (const id of order) {
      await loadChunk(id);
      if (filterId !== 'vse') return;
      all = await loadPuzzles('vse');
    }
  }

  /** Výběr další úlohy: nejdřív chybné k zopakování, pak nové poblíž mého ratingu. */
  function nextPuzzle(exclude?: string): Puzzle {
    const list = pool().filter((p) => p.id !== exclude);
    const due = list.filter((p) => progress[p.id]?.fail && progress[p.id].due <= counter);
    if (due.length) return due[0];
    // úvodní vlastní úlohy (s podrobným vysvětlením) mají přednost
    const ownFresh = list.filter((p) => p.source === 'vlastni' && !progress[p.id] && p.rating <= stats.puzzleRating + 150);
    if (ownFresh.length) return ownFresh.sort((a, b) => a.rating - b.rating)[0];
    const fresh = list.filter((p) => !progress[p.id]);
    const src = fresh.length ? fresh : list;
    // náhodně z okna ±150 kolem ratingu; když je prázdné, okno rozšíříme
    // (těžká sada začíná na 2300: kdo má rating níž, dostává její lehčí konec, ne náhodně i úlohy přes 2800)
    const target = Math.max(stats.puzzleRating, (FILTERS.find((x) => x.id === filterId)?.minRating ?? 0) + 100);
    for (const w of [150, 300, 600, 5000]) {
      const near = src.filter((p) => Math.abs(p.rating - target) <= w);
      if (near.length) return near[Math.floor(Math.random() * near.length)];
    }
    return src[0] ?? OWN_PUZZLES[0];
  }

  let puzzle = $state<Puzzle>(OWN_PUZZLES[0]);
  let step = $state(0);
  let fen = $state(OWN_PUZZLES[0].fen);
  let lastMove = $state<[string, string] | null>(null);
  let status = $state<'intro' | 'write' | 'play' | 'wrong' | 'solved' | 'failed'>('intro');
  let failedOnce = $state(false);
  /** řešení této úlohy už je ukázané („Ukaž řešení“) – úloha je započítaná, i když ji hráč ještě dohrává */
  let revealed = $state(false);
  let marked = $state<string[]>([]);
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let ratingDelta = $state<number | null>(null);
  /** proč se úloha do ratingu nepočítá (opakovaná, téma zvolené předem, procvičování); null = počítá se */
  let unrated = $state<string | null>(null);
  /** úloha je nová (ještě nebyla řešena) – jen ta se počítá do ratingu */
  let firstSeen = $state(true);
  /** procvičování bez hodnocení: rating se nemění, nápověda a přeskočení nic nestojí */
  let practice = $state(!!settings.puzzlePractice);
  /** režim, ve kterém byla načtena tato úloha – přepnutí platí až od další (jinak by šlo hodnocenou úlohu „odhodnotit“) */
  let practiceNow = $state(!!settings.puzzlePractice);
  function togglePractice() {
    settings.puzzlePractice = practice;
    saveSettings();
    // nerozdělaná úloha se přepne hned
    if (status === 'intro' || done) practiceNow = practice;
  }
  /** v úloze byla použita nápověda (zvýraznění figury) */
  let usedHint = false;
  let preSan = $state('');
  let startFen = $state('');

  const solverColor = $derived(startFen ? (startFen.split(' ')[1] as 'w' | 'b') : 'w');
  const orientation = $derived<'white' | 'black'>(solverColor === 'w' ? 'white' : 'black');

  // ---------- režim „Zapiš celou variantu“ ----------
  // Před řešením hráč zapíše celé řešení (své tahy i odpovědi soupeře), variantu zamkne a pak úlohu
  // normálně vyřeší. Na konci se zapsaná varianta porovná s řešením (viz lib/lineCalc.ts).
  // odkaz z denního plánu „Zapiš variantu“ (&zapis=1) zapne režim jen pro tuto návštěvu
  let lineMode = $state(params.get('zapis') === '1' || !!settings.puzzleLine);
  /** rozepsaná varianta (UCI) */
  let written = $state<string[]>([]);
  /** zamčená varianta této úlohy (null = úloha bez zápisu) */
  let locked = $state<string[] | null>(null);
  let verdict = $state<LineVerdict | null>(null);
  /** poslední tah soupeře před úlohou – aby šel po zápisu varianty znovu ukázat */
  let preLast: [string, string] | null = null;
  const maxInput = $derived(Math.max(FULLLINE_MAX_INPUT, puzzle.moves.length + 2));
  const canWrite = $derived(status === 'write' && canExtend(startFen, written, maxInput));
  const writeSide = $derived<'white' | 'black'>(fen.split(' ')[1] === 'b' ? 'black' : 'white');
  const lockedTokens = $derived(locked && startFen ? (lineTokens(startFen, locked) ?? []) : []);
  const verdictMsg = $derived(verdict && locked ? verdictText(startFen, puzzle.moves, locked, verdict) : null);
  const calcLine = $derived(lineCalcLine(lineCalcStats));

  /** po tahu soupeře (nebo hned): zapisuje se varianta, nebo se rovnou řeší */
  function begin() {
    status = lineMode ? 'write' : 'play';
  }

  function setWritten(next: string[]) {
    if (status !== 'write') return;
    written = next;
    const f = lineFens(startFen, written) ?? [startFen];
    fen = f[f.length - 1];
    const last = written[written.length - 1];
    lastMove = last ? [last.slice(0, 2), last.slice(2, 4)] : preLast;
  }

  function lockLine() {
    if (status !== 'write' || !written.length) return;
    locked = [...written];
    fen = startFen;
    lastMove = preLast;
    status = 'play';
  }

  function skipLine() {
    if (status !== 'write') return;
    written = [];
    fen = startFen;
    lastMove = preLast;
    status = 'play';
  }

  function toggleLine() {
    settings.puzzleLine = lineMode;
    saveSettings();
    // rozřešenou úlohu nepřepínáme – režim platí od další
    if (lineMode && status === 'play' && step === 0 && !failedOnce && !hinted && !shapes.length) {
      written = [];
      status = 'write';
    } else if (!lineMode && status === 'write') skipLine();
  }

  /** posudek enginu pro porovnání odpovědí soupeře (hodnocení z pohledu bílého) */
  const evaluate: Evaluate = async (f) => {
    const c = new Chess(f);
    if (c.isCheckmate()) return { cp: c.turn() === 'w' ? -10000 : 10000 };
    if (c.isDraw()) return { cp: 0 };
    const a = await engine.analyse(f, { depth: 14, movetime: 800 });
    const sc = a.lines[0]?.score;
    if (!sc) return null;
    const cp = sc.mate !== undefined ? (sc.mate > 0 ? 10000 - sc.mate : -10000 - sc.mate) : (sc.cp ?? 0);
    return { cp, best: a.bestmove };
  };

  async function judge() {
    if (!locked || verdict) return;
    const p = puzzle;
    const sf = startFen;
    const line = locked;
    const record = !noRecord;
    const v = await judgeLine(sf, p.moves, line, { accept: p.accept, evaluate });
    // do statistiky se počítá, i když hráč mezitím přešel na další úlohu
    if (record) saveLineCalc(addLineVerdict(lineCalcStats, v));
    if (record) recordUse('zapis');
    if (puzzle.id !== p.id || locked !== line) return;
    verdict = v;
  }

  function load(p: Puzzle) {
    hinted = false;
    puzzle = p;
    step = 0;
    status = 'intro';
    failedOnce = false;
    revealed = false;
    marked = [];
    shapes = [];
    ratingDelta = null;
    unrated = null;
    firstSeen = !progress[p.id];
    usedHint = false;
    dayCounted = false;
    askHint = askSkip = false;
    practiceNow = practice;
    preSan = '';
    written = [];
    locked = null;
    verdict = null;
    preLast = null;
    if (p.pre) {
      const r = tryMove(p.fen, p.pre)!;
      startFen = r.chess.fen();
      fen = p.fen;
      lastMove = null;
      preSan = cz(r.move.san);
      // nejdřív ukážeme pozici, pak soupeř zahraje svůj tah
      setTimeout(() => {
        if (puzzle?.id !== p.id) return;
        fen = startFen;
        const m = parseUci(p.pre!);
        lastMove = preLast = [m.from, m.to];
        r.move.captured ? sound.capture() : sound.move();
        begin();
      }, 700);
    } else {
      startFen = p.fen;
      fen = p.fen;
      lastMove = null;
      begin();
    }
  }

  /**
   * Rating úloh (Elo proti ratingu úlohy). Počítá se jen první pokus o novou hodnocenou úlohu: opakovanou
   * úlohu (chybnou k zopakování nebo znovu nabídnutou) už hráč zná.
   */
  function updateRating(win: boolean) {
    if (!firstSeen) {
      unrated = 'opakovaná úloha – rating se nemění';
      return;
    }
    if (!rateable) {
      unrated = practiceNow ? 'procvičování – rating se nemění' : !inSpan ? 'úloha je daleko od tvé úrovně – rating se nemění' : 'téma znáš předem – rating se nemění';
      return;
    }
    // úloha se zapíše do záznamu měřených výkonů a rating se z něj přepočítá (lib/ratedLog)
    ratingDelta = recordRatedPuzzle({ id: puzzle.id, r: puzzle.rating, w: win ? 1 : 0, t: ratedTags(puzzle.tags) });
  }

  /** taktika dne vyřešená už dřív dnes: dá se zopakovat, ale znovu se nepočítá */
  let noRecord = $state(false);

  function record(win: boolean) {
    if (noRecord) return;
    counter++;
    localStorage.setItem('sachmat.puzzleCounter', String(counter));
    const pr = (progress[puzzle.id] ??= { ok: 0, fail: 0, due: 0 });
    if (win && usedHint) {
      // s nápovědou (jen bez hodnocení): ani úspěch napoprvé, ani chyba – úloha se brzy zopakuje (po 20 dalších)
      pr.due = counter + 20;
    } else if (win) {
      pr.ok++;
      pr.fail = 0;
      pr.due = counter + 1000;
      stats.puzzlesSolved++;
      stats.puzzleStreak++;
    } else {
      pr.fail++;
      // chybnou úlohu zopakujeme brzy (po 5 dalších)
      pr.due = counter + 5;
      stats.puzzlesFailed++;
      stats.puzzleStreak = 0;
    }
    persist('sachmat.puzzles', progress);
    if (series && !seriesDone) win && !usedHint ? series.ok++ : series.fail++;
    // úspěšnost v tématech jen z prvních pokusů: opakovanou úlohu už hráč zná, vyšla by lepší, než jaká je
    if (firstSeen && !(win && usedHint)) recordThemes(puzzle.tags, win);
    updateRating(win);
    saveStats();
    recordUse('ulohy');
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status === 'write') {
      const uci = from + to + (promotion ?? '');
      const next = pushMove(startFen, written, uci, maxInput);
      if (!next) return;
      const capture = tryMove(fen, uci)?.move.captured;
      setWritten(next);
      capture ? sound.capture() : sound.move();
      return;
    }
    if (status !== 'play' && status !== 'wrong') return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fen, uci);
    if (!r) return;
    countDay();
    const expected = puzzle.moves[step];
    const correct = uci === expected || r.chess.isCheckmate() || (step === 0 && puzzle.accept?.includes(uci));

    marked = [];
    shapes = [];
    hinted = false;
    if (!correct) {
      sound.warn();
      status = 'wrong';
      const prev = fen;
      const prevLast = lastMove;
      fen = r.chess.fen();
      lastMove = [from, to];
      setTimeout(() => {
        fen = prev;
        lastMove = prevLast;
      }, 600);
      if (!failedOnce) {
        failedOnce = true;
        record(false);
      }
      return;
    }

    fen = r.chess.fen();
    lastMove = [from, to];
    r.move.captured ? sound.capture() : sound.move();
    status = 'play';
    const altSolved = step === 0 && uci !== expected && !r.chess.isCheckmate();
    step++;
    if (altSolved || step >= puzzle.moves.length || r.chess.isCheckmate()) {
      solved();
      return;
    }
    const reply = puzzle.moves[step];
    const pid = puzzle.id;
    setTimeout(() => {
      if (puzzle?.id !== pid) return;
      const rr = tryMove(fen, reply);
      if (!rr) return;
      fen = rr.chess.fen();
      const m = parseUci(reply);
      lastMove = [m.from, m.to];
      rr.move.captured ? sound.capture() : sound.move();
      step++;
      if (step >= puzzle.moves.length) solved();
    }, 450);
  }

  function solved() {
    status = failedOnce ? 'failed' : 'solved';
    if (isDaily && !stats.dailyDone.includes(today())) {
      stats.dailyDone = [...stats.dailyDone.slice(-60), today()];
      saveStats();
    }
    if (!failedOnce) {
      sound.good();
      record(true);
    }
    void judge();
  }

  // nápověda: zvýrazní figuru, kterou se táhne (další krok je „Ukaž řešení“)
  let hinted = $state(false);
  /** v hodnocené úloze nápověda stojí body – první ťuknutí se jen zeptá */
  let askHint = $state(false);
  function showHint() {
    clearTimeout(askTimer);
    if (costly && !askHint) {
      askHint = true;
      askSkip = askReveal = false;
      askTimer = setTimeout(() => (askHint = false), 5000);
      return;
    }
    askHint = false;
    if (costly) {
      // hodnocená úloha s nápovědou = nevyřešená
      failedOnce = true;
      record(false);
    }
    marked = [parseUci(puzzle.moves[step]).from];
    hinted = true;
    usedHint = true;
  }
  /**
   * Úloha se do denního plánu a počtu úloh dne počítá, až když v ní hráč zahraje tah – samotné „Ukaž řešení“,
   * nápověda nebo přeskočení nestačí (jinak šel krok plánu „N úloh“ splnit bez jediného tahu).
   */
  let dayCounted = false;
  function countDay() {
    if (dayCounted || noRecord) return;
    dayCounted = true;
    bumpDay('puzzles');
    // do kroku plánu „N úloh: <výběr>“ patří jen úlohy z toho výběru; denní taktika a „Zapiš variantu“ mají vlastní kroky
    if (!isDaily && !lineMode) notePlan(`ulohy:${filterId}`);
  }

  /** „Ukaž řešení“ stojí body – první ťuknutí se jen zeptá */
  let askReveal = $state(false);
  let askTimer: ReturnType<typeof setTimeout> | undefined;
  function revealClick() {
    clearTimeout(askTimer);
    if (failedOnce || noRecord || askReveal) {
      askReveal = false;
      showSolution();
    } else {
      askReveal = true;
      askHint = askSkip = false;
      askTimer = setTimeout(() => (askReveal = false), 5000);
    }
  }

  function showSolution() {
    if (!failedOnce) {
      failedOnce = true;
      record(false);
    }
    revealed = true;
    const m = parseUci(puzzle.moves[step]);
    shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
  }

  async function changeFilter() {
    localStorage.setItem('sachmat.puzzleFilter', filterId);
    isDaily = false;
    noRecord = false;
    loading = true;
    all = await loadPuzzles(filterId);
    loading = false;
    load(nextPuzzle());
    if (filterId === 'vse') void loadMixInBackground();
  }

  /**
   * Řízený trénink: je-li krok plánu, který sem vede, splněný a tahle úloha už je započítaná (dořešená nebo
   * s ukázaným řešením), hlavní tlačítko pod úlohou vede na další krok; další úloha zůstává jako vedlejší volba.
   */
  const sess = $derived(session.on ? sessionView(todaySteps(), session.step, route.path) : null);
  const stepDone = $derived(!!sess && sess.here && sess.curDone);

  /** přeskočení rozdělané hodnocené úlohy stojí body – první ťuknutí se jen zeptá */
  let askSkip = $state(false);
  function next() {
    if (costly && status !== 'intro') {
      clearTimeout(askTimer);
      if (!askSkip) {
        askSkip = true;
        askHint = askReveal = false;
        askTimer = setTimeout(() => (askSkip = false), 5000);
        return;
      }
      failedOnce = true;
      record(false);
    }
    askSkip = askHint = false;
    isDaily = false;
    noRecord = false;
    clearTimeout(askTimer);
    askReveal = false;
    load(nextPuzzle(puzzle.id));
  }

  const solutionSan = $derived.by(() => {
    if (!startFen) return '';
    const c = new Chess(startFen);
    const out: string[] = [];
    for (const u of puzzle.moves) {
      try {
        out.push(cz(c.move(parseUci(u)).san));
      } catch {
        break;
      }
    }
    return out.join(' ');
  });

  const explanation = $derived.by(() => {
    if (puzzle.explain) return { title: puzzle.title ?? '', text: puzzle.explain };
    const t = mainTheme(puzzle.tags);
    const mate = puzzle.tags.find((x) => /^mateIn\d$/.test(x));
    const title = [t ? THEME[t].name : null, mate ? THEME[mate].name : null].filter(Boolean).join(' · ');
    return { title: title || 'Taktika', text: t ? (THEME[t].tip ?? '') : '' };
  });

  const done = $derived(status === 'solved' || status === 'failed');
  /**
   * Hodnocená úloha: nová úloha naslepo (mix nebo taktika dne), mimo režim procvičování. V ní se nápověda,
   * ukázané řešení i přeskočení počítají jako nevyřešená (pravidlo Lichess) – jinak by si hráč do ratingu
   * vybíral jen úlohy, kterými si je jistý. U zvoleného tématu hráč předem ví, co hledat, proto se nehodnotí.
   */
  /** výběr, ve kterém hráč téma úlohy předem nezná (mix a těžké úlohy) – jen ten se hodnotí */
  const blind = $derived(filterId === 'vse' || !!FILTERS.find((x) => x.id === filterId)?.minRating);
  /** úloha daleko nad nebo pod ratingem hráče ho neměří (viz RATED_PUZZLE_SPAN) */
  const inSpan = $derived(puzzleInRatedSpan(stats.puzzleRating, puzzle.rating));
  const rateable = $derived(firstSeen && !noRecord && !practiceNow && (isDaily || blind) && inSpan);
  /** nápověda / přeskočení v této úloze stojí body (ještě není započítaná) */
  const costly = $derived(rateable && !failedOnce && !done);

  /** úlohy z Lichess vysvětlené slovy z pozice a řešení (počítá se až po vyřešení) */
  const auto = $derived(done && !puzzle.explain && puzzle.source === 'lichess' ? explainPuzzle(puzzle) : null);

  onMount(async () => {
    if (isDaily) {
      noRecord = stats.dailyDone.includes(today());
      load(await dailyPuzzle(today()));
      all = await loadPuzzles(filterId);
      loading = false;
      return;
    }
    load(nextPuzzle());
    all = await loadPuzzles(filterId);
    loading = false;
    // když hráč ještě nezačal řešit, vybereme úlohu z celé sady
    if (step === 0 && !failedOnce && (!blind || progress[puzzle.id])) load(nextPuzzle());
    if (filterId === 'vse') void loadMixInBackground();
  });

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
</script>

<section class="puzzles">
  <div class="board-col">
    <Board
      {fen}
      {orientation}
      movable={status === 'write' ? (canWrite ? writeSide : 'none') : done || status === 'intro' ? 'none' : orientation}
      {lastMove}
      {marked}
      {shapes}
      onmove={onMove}
    />
  </div>
  <div class="side">
    {#if series}
      <div class="card series" class:done={seriesDone} aria-live="polite">
        {#if seriesDone}
          <strong>Série hotová: {series.ok} z {seriesLen} napoprvé správně.</strong>
          <span class="muted small">
            {series.ok >= seriesLen - 1 ? 'Výborně, tohle téma ti jde.' : 'Tohle téma si zaslouží víc pozornosti – zkus další sérii zítra.'}
          </span>
          <button class="link" onclick={() => (series = null)}>Řešit dál bez počítání</button>
        {:else}
          <strong>Série: {series.ok + series.fail + 1}. úloha z {seriesLen}</strong>
          <progress max={seriesLen} value={series.ok + series.fail}></progress>
        {/if}
      </div>
    {/if}
    <label class="filter">
      <span class="muted small">Téma</span>
      <select bind:value={filterId} onchange={changeFilter}>
        {#each FILTERS as f}<option value={f.id}>{f.label}</option>{/each}
      </select>
    </label>
    <div class="card">
      <div class="top">
        <span class="chip"
          >Rating úloh: <strong>{stats.puzzleRating}</strong>
          {#if ratingDelta !== null}<span class:up={ratingDelta >= 0} class:down={ratingDelta < 0}>
              {ratingDelta >= 0 ? '+' : ''}{ratingDelta}</span
            >{/if}</span
        >
        {#if unrated}<span class="chip muted small">{unrated}</span>
        {:else if !done && !failedOnce && !noRecord}<span class="chip muted small" data-testid="rated-mode">{rateable ? 'hodnocená úloha' : !firstSeen ? 'opakovaná – bez hodnocení' : practiceNow ? 'procvičování – bez hodnocení' : (isDaily || blind) && !inSpan ? 'daleko od tvé úrovně – bez hodnocení' : 'téma znáš předem – bez hodnocení'}</span>{/if}
        <span class="chip">Série: {stats.puzzleStreak}</span>
      </div>
      {#if isDaily}<p class="daily">Taktika dne · {new Date().toLocaleDateString('cs-CZ')}{noRecord ? ' · dnes už vyřešena, opakování se nepočítá' : ''}</p>{/if}
      {#if status === 'write'}
        <h2>Zapiš celou variantu za {solverColor === 'w' ? 'bílého' : 'černého'}</h2>
        {#if preSan}<p>Soupeř právě zahrál <strong>{preSan}</strong>.</p>{/if}
        <p class="muted small">
          Zahraj na šachovnici (nebo napiš) celé řešení – své tahy i odpovědi soupeře. Pak variantu zamkneš a úlohu
          vyřešíš jako obvykle.
        </p>
        <LineEntry fen={startFen} entered={written} max={maxInput} onchange={setWritten} />
        <button class="primary wide" disabled={!written.length} onclick={lockLine}>Zamknout variantu a hrát</button>
        <button class="link skip" onclick={skipLine}>Tuhle úlohu bez zápisu</button>
      {:else if status === 'intro' || status === 'play'}
        <h2>Najdi nejlepší tah za {solverColor === 'w' ? 'bílého' : 'černého'}</h2>
        {#if preSan && status === 'play'}
          <p>Soupeř právě zahrál <strong>{preSan}</strong>. Co tím chce? A co teď můžeš ty?</p>
        {/if}
        {#if locked}
          <p class="locked">
            <span class="muted small">Tvoje zamčená varianta</span>
            <span class="moves">{#each lockedTokens as t}<span class="ply">{#if t.num}<span class="num">{t.num}</span>{/if}{t.san}</span>{/each}</span>
          </p>
        {:else}
          <p class="muted">Než táhneš: šachy, braní, hrozby. Které figury nikdo nekryje? Propočítej řešení až do konce.</p>
        {/if}
      {:else if status === 'wrong'}
        <h2 class="bad">To není ono</h2>
        <p>Zkus to znovu. Co tvůj tah dovolí soupeři? Neexistuje něco silnějšího – šach, braní, hrozba?</p>
      {:else}
        <h2 class={status === 'solved' ? 'ok' : ''}>
          {#if status === 'solved'}
            <!-- zatržítko se „nakreslí“ – malá odměna za vyřešenou úlohu -->
            <svg class="tick" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><circle cx="12" cy="12" r="10.5" /><path d="M7 12.5 10.5 16 17 8.5" /></svg>
            Vyřešeno! 🎉
          {:else}Hotovo{/if}
        </h2>
        {#if locked}
          <div class="calc" class:hit={verdict?.ok} class:miss={verdict && !verdict.ok} aria-live="polite">
            {#if !verdictMsg}
              <p class="muted">Porovnávám tvůj výpočet s řešením…</p>
            {:else}
              <h3>{verdictMsg.title}</h3>
              <p>{verdictMsg.text}</p>
              <p class="cmp">
                <span class="muted small">Tvoje varianta</span>
                <span class="moves">
                  {#each lockedTokens as t, i}
                    <span class="ply" class:off={verdict && !verdict.ok && verdict.at !== undefined && i > verdict.at}>
                      {#if t.num}<span class="num">{t.num}</span>{/if}<span class:wrong={verdict && !verdict.ok && verdict.kind !== 'short' && i === verdict.at}>{t.san}</span>
                    </span>
                  {/each}
                </span>
              </p>
            {/if}
          </div>
        {/if}
        {#if explanation.title}<h3>{explanation.title}</h3>{/if}
        {#if auto?.concrete}
          <div class="explain">{#each auto.sentences as s}<CoachText text={s} />{/each}</div>
        {:else if explanation.text}<CoachText text={explanation.text} />{/if}
        <p class="muted">Řešení: {solutionSan}</p>
        <div class="chips">
          {#each visibleThemes(puzzle.tags) as t}<span class="chip">{t}</span>{/each}
          <span class="chip">obtížnost {puzzle.rating}</span>
        </div>
        {#if puzzle.source === 'lichess'}
          <p class="small">
            <a href="https://lichess.org/training/{puzzle.id}" target="_blank" rel="noopener">Úloha #{puzzle.id} na Lichess</a>
          </p>
        {/if}
      {/if}
      <div class="row">
        {#if !done && status !== 'write'}
          {#if !hinted}<button onclick={showHint} class:ask={askHint} disabled={status === 'intro'}>{#if askHint}Opravdu? Počítá se jako nevyřešená{:else}<Icon name="bulb" size={18} /> Nápověda{/if}</button>{/if}
          <button onclick={revealClick} class:ask={askReveal} disabled={status === 'intro'}>
            {askReveal ? 'Opravdu? Počítá se jako nevyřešená' : 'Ukaž řešení'}
          </button>
        {/if}
        {#if (done || revealed) && stepDone && sess}
          <button class="primary" onclick={() => goNextStep(sess)}>{sess.next ? 'Další krok →' : 'Hotovo'}</button>
        {/if}
        <button class:primary={done && !stepDone} class:ask={askSkip} onclick={next}>{askSkip ? 'Přeskočit? Počítá se jako nevyřešená' : 'Další úloha →'}</button>
      </div>
    </div>
    {#if isDaily || blind}
      <label class="switch">
        <input type="checkbox" bind:checked={practice} onchange={togglePractice} />
        <span>Procvičování bez hodnocení <span class="muted small">– rating se nemění, nápověda a přeskočení nic nestojí{practice !== practiceNow ? '; platí od další úlohy' : ''}</span></span>
      </label>
    {/if}
    <label class="switch">
      <input type="checkbox" bind:checked={lineMode} onchange={toggleLine} />
      <span>Zapiš celou variantu <span class="muted small">– nejdřív celý výpočet, pak tahy</span></span>
    </label>
    <p class="muted small">
      {#if loading}Načítám databázi úloh…{:else}Úloh v aplikaci: {PUZZLE_TOTAL_TEXT}.{#if filterId === 'vse' && weak}{' '}Víc úloh dostáváš z tématu, kde chybuješ: {weak.label}.{/if}{/if}
      Vyřešeno: {stats.puzzlesSolved}, nevyřešeno: {stats.puzzlesFailed}. Úlohy, ve kterých chybuješ, se ti vrátí.
      {#if (lineMode || lineCalcStats.total) && calcLine}<span class="calc-stat">Zapsané varianty – {calcLine.charAt(0).toLowerCase() + calcLine.slice(1)}.</span>{/if}
      Velká sada úloh pochází z otevřené databáze Lichess (CC0).
    </p>
  </div>
</section>

<style>
  .switch {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-block-size: 44px;
  }
  .switch input {
    width: 1.3rem;
    height: 1.3rem;
    flex: none;
    accent-color: var(--accent);
  }
  .wide {
    width: 100%;
    min-height: 48px;
    font-size: var(--fs-base);
  }
  .skip {
    display: block;
    margin: 0.4rem 0 0;
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.5rem;
    font-weight: 700;
  }
  .ply {
    white-space: nowrap;
  }
  .ply.off {
    opacity: 0.55;
  }
  .num {
    color: var(--muted);
    font-weight: 600;
    margin-right: 0.15rem;
  }
  .wrong {
    color: var(--bad);
    text-decoration: line-through;
  }
  .locked,
  .cmp {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
    margin: 0.4rem 0;
  }
  .calc {
    border-left: 4px solid var(--muted);
    padding: 0.2rem 0 0.2rem 0.7rem;
    margin: 0.5rem 0;
  }
  .calc.hit {
    border-color: var(--good);
  }
  .calc.miss {
    border-color: var(--bad);
  }
  .calc.hit h3 {
    color: var(--good);
  }
  .calc.miss h3 {
    color: var(--bad);
  }
  .calc h3 {
    margin: 0 0 0.3rem;
  }
  .calc p {
    margin: 0 0 0.4rem;
  }
  .calc-stat {
    display: block;
    margin-top: 0.3rem;
  }
  button.ask {
    border-color: var(--bad);
    color: var(--bad);
  }
  .series {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
    padding: 0.6rem 0.9rem;
  }
  .series progress {
    width: 100%;
  }
  .series .link {
    justify-self: start;
    background: none;
    border: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline;
  }
  .puzzles {
    display: grid;
    /* jeden sloupec přesně na šířku obrazovky – obsah (dlouhý text) ho nesmí roztáhnout (Safari) */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .puzzles {
      grid-template-columns: minmax(0, min(78vh, 62%)) minmax(280px, 1fr);
      align-items: start;
    }
  }
  .side {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  .filter {
    display: grid;
    gap: 0.25rem;
  }
  .top {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .daily {
    margin: 0.5rem 0 0;
    color: var(--accent);
    font-weight: 700;
  }
  .up {
    color: var(--good);
    margin-left: 0.3rem;
  }
  .down {
    color: var(--bad);
    margin-left: 0.3rem;
  }
  /* změna ratingu po úloze krátce poskočí, ať si jí hráč všimne */
  .up,
  .down {
    display: inline-block;
    font-weight: 700;
    animation: delta-pop 0.55s cubic-bezier(0.2, 1.6, 0.4, 1) both;
  }
  @keyframes delta-pop {
    0% {
      opacity: 0;
      transform: translateY(0.4rem) scale(0.6);
    }
    100% {
      opacity: 1;
      transform: none;
    }
  }
  .tick {
    vertical-align: -0.3em;
    margin-inline-end: 0.15rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .tick circle {
    stroke-dasharray: 66;
    stroke-dashoffset: 66;
    opacity: 0.45;
    animation: tick-draw 0.45s ease-out forwards;
  }
  .tick path {
    stroke-dasharray: 16;
    stroke-dashoffset: 16;
    animation: tick-draw 0.3s 0.35s ease-out forwards;
  }
  @keyframes tick-draw {
    to {
      stroke-dashoffset: 0;
    }
  }
  /* bez animací (omezený pohyb) musí být zatržítko rovnou vidět */
  @media (prefers-reduced-motion: reduce) {
    .tick circle,
    .tick path {
      stroke-dashoffset: 0;
    }
  }
  h2 {
    margin: 0.6rem 0 0.3rem;
    font-size: var(--fs-md);
  }
  h3 {
    margin: 0.4rem 0;
    font-size: var(--fs-base);
  }
  .ok {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin: 0.5rem 0;
  }
  .small {
    font-size: var(--fs-sm);
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .puzzles {
      grid-template-columns: min(var(--board-max), 58%) minmax(0, 1fr);
      align-items: start;
    }
  }
</style>
