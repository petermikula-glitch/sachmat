<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { untrack, tick } from 'svelte';
  import { Chess, type Square, type Move } from 'chess.js';
  import Board from '../components/Board.svelte';
  import Illustration from '../components/Illustration.svelte';
  import Icon from '../components/Icon.svelte';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { engine } from '../lib/engine';
  import { winPct } from '../lib/chessutil';
  import { stats, saveStats, bumpDay } from '../lib/store.svelte';
  import { notePlan } from '../lib/planDay.svelte';
  import { tryMove, cz, NAME } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { haptic } from '../lib/device';
  import { fullLineStats, lineEndStats } from '../lib/linedrills.svelte';
  import { FULLLINE_ROUNDS } from '../lib/fullline';
  import { LINEEND_ROUNDS } from '../lib/lineend';
  import {
    BALANCE_LABEL,
    BALANCE_ROUNDS,
    balanceExplain,
    balanceOptions,
    lineTokens,
    pickBalanceTasks,
    type BalanceOutcome,
    type BalanceTask,
    type LineToken,
  } from '../lib/balance';

  let { type }: { type?: string } = $props();

  const DRILLS = [
    {
      id: 'jezdec',
      title: 'Cesta jezdce',
      icon: 'map',
      text: 'Kolika nejméně tahy se jezdec dostane na cílové pole? Trénuje představivost – jezdec je nejzrádnější figura.',
    },
    {
      id: 'naslepo',
      title: 'Naslepo',
      icon: 'eye',
      text: 'Přečti si tahy, desku nech stát a v hlavě je přehraj. Pak ťukni, kde figura skončila. Přesně tohle děláš při propočtu.',
    },
    {
      id: 'sachy',
      title: 'Šachy a braní',
      icon: 'target',
      text: 'Spočítej všechny šachy a všechna braní strany na tahu. Návyk, který chrání před přehlédnutím.',
    },
    {
      id: 'zakryte',
      title: 'Kombinace naslepo',
      icon: 'brain',
      text: 'Pozici vidíš 10 sekund, pak figury zmizí. Celou kombinaci na 2–3 tahy zahraj zpaměti na prázdné desce.',
    },
    {
      id: 'kandidati',
      title: 'Kandidátní tahy',
      icon: 'list',
      text: 'Než si vybereš tah, najdi všechny vážné možnosti. Zadej své kandidáty a trenér ukáže, které silné tahy ti unikly.',
    },
    {
      id: 'bilance',
      title: 'Spočítej a ohodnoť',
      icon: 'scale',
      text: 'Přečti si vynucenou variantu, přehraj ji jen v hlavě a řekni, co po ní získáš. Propočet má končit tím, že víš, jak jsi na tom.',
    },
  ] as const;
  const ROUNDS = 10;
  /** délka série: „Spočítej a ohodnoť“ má 8 pozic, ostatní cvičení 10 kol */
  const roundsOf = (id?: string) => (id === 'bilance' ? BALANCE_ROUNDS : ROUNDS);

  const drill = $derived(DRILLS.find((d) => d.id === type));
  const rounds = $derived(roundsOf(type));

  // ---------- společný stav ----------
  let round = $state(0);
  let score = $state(0);
  let phase = $state<'ask' | 'show' | 'done'>('ask');
  let fen = $state(new Chess().fen());
  let orientation = $state<'white' | 'black'>('white');
  let shapes = $state<{ orig: string; dest?: string; brush: string }[]>([]);
  let marked = $state<string[]>([]);
  let lastMove = $state<[string, string] | null>(null);
  let feedback = $state<{ ok: boolean; text: string } | null>(null);
  let positions: string[] = [];

  async function positionsPool(): Promise<string[]> {
    if (positions.length) return positions;
    const all = await loadPuzzles();
    positions = all
      .filter((p) => p.pre && p.rating < 1900)
      .map((p) => tryMove(p.fen, p.pre!)?.chess.fen())
      .filter((f): f is string => !!f);
    return positions;
  }
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

  function startRound() {
    stopReplay();
    feedback = null;
    shapes = [];
    marked = [];
    lastMove = null;
    phase = 'ask';
    if (type === 'jezdec') knightRound();
    else if (type === 'naslepo') void blindRound();
    else if (type === 'sachy') void countRound();
    else if (type === 'zakryte') void hiddenRound();
    else if (type === 'kandidati') void candRound();
    else if (type === 'bilance') void balanceRound();
  }

  function restart() {
    round = 0;
    score = 0;
    startRound();
  }

  function answered(ok: boolean, text: string) {
    feedback = { ok, text };
    phase = 'show';
    if (ok) {
      score++;
      sound.good();
    } else {
      sound.warn();
      haptic('warn');
    }
  }

  function next() {
    stopReplay();
    round++;
    if (round >= rounds) {
      phase = 'done';
      const best = stats.drillBest[type!] ?? 0;
      if (score > best) stats.drillBest = { ...stats.drillBest, [type!]: score };
      saveStats();
      bumpDay('drills');
      recordUse('propocet');
      // krok plánu se plní jen svým typem cvičení (Šachy a braní, Kandidátní tahy, Spočítej a ohodnoť…)
      if (type) notePlan(`propocet:${type}`);
      return;
    }
    startRound();
  }

  // ---------- 1) cesta jezdce ----------
  let kFrom = $state<Square>('b1');
  let kTo = $state<Square>('c3');
  let kPath: Square[] = [];
  const FILES = 'abcdefgh';
  function knightDist(from: Square): Map<Square, Square | null> {
    // BFS: pro každé pole předchůdce na nejkratší cestě
    const prev = new Map<Square, Square | null>([[from, null]]);
    const q: Square[] = [from];
    while (q.length) {
      const s = q.shift()!;
      const f = FILES.indexOf(s[0]);
      const r = +s[1];
      for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
        const nf = f + df;
        const nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 1 || nr > 8) continue;
        const n = (FILES[nf] + nr) as Square;
        if (!prev.has(n)) {
          prev.set(n, s);
          q.push(n);
        }
      }
    }
    return prev;
  }
  function knightRound() {
    const sq = () => (FILES[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8))) as Square;
    kFrom = sq();
    // obtížnost: od 2 do 4–5 tahů
    const want = Math.min(5, 2 + Math.floor(round / 3));
    const prev = knightDist(kFrom);
    let best: Square = kFrom;
    for (let i = 0; i < 50; i++) {
      const t = sq();
      const p = pathTo(prev, t);
      if (p.length - 1 === want || (p.length - 1 >= 2 && i > 40)) {
        best = t;
        break;
      }
    }
    kTo = best;
    kPath = pathTo(prev, kTo);
    // jen jezdec na prázdné šachovnici (bez králů – chess.js by takovou pozici odmítl, deska ji ale ukáže)
    const file = kFrom.charCodeAt(0) - 97;
    const rank = Number(kFrom[1]);
    const rows = [];
    for (let r = 8; r >= 1; r--) rows.push(r === rank ? `${file || ''}N${7 - file || ''}` : '8');
    fen = `${rows.join('/')} w - - 0 1`;
    orientation = 'white';
    marked = [kTo];
  }
  function pathTo(prev: Map<Square, Square | null>, t: Square): Square[] {
    const out: Square[] = [];
    let s: Square | null | undefined = t;
    while (s) {
      out.unshift(s);
      s = prev.get(s);
    }
    return out;
  }
  function answerKnight(n: number) {
    const real = kPath.length - 1;
    shapes = kPath.slice(1).map((s, i) => ({ orig: kPath[i], dest: s, brush: 'green' }));
    answered(n === real, n === real ? `Ano, ${real} tahy: ${kPath.join(' → ')}.` : `Nejkratší cesta má ${real} tahů: ${kPath.join(' → ')}.`);
  }

  // ---------- 2) naslepo ----------
  let blindMoves = $state<string[]>([]);
  let blindTarget = $state<{ from: Square; to: Square; name: string; color: 'w' | 'b' } | null>(null);
  let blindFinal = '';
  async function blindRound() {
    const pool = await positionsPool();
    const plies = Math.min(6, 2 + Math.floor(round / 2));
    for (let attempt = 0; attempt < 30; attempt++) {
      const start = pick(pool);
      const c = new Chess(start);
      const san: string[] = [];
      const moved: Move[] = [];
      for (let i = 0; i < plies && !c.isGameOver(); i++) {
        const ms = c.moves({ verbose: true });
        // spíš „rozumné“ tahy: braní a šachy mají větší šanci
        const weighted = ms.flatMap((m) => (m.captured || m.san.includes('+') ? [m, m, m] : [m]));
        const m = pick(weighted);
        c.move(m.san);
        san.push(cz(m.san));
        moved.push(m);
      }
      if (moved.length < plies) continue;
      // sledujeme figuru z posledního tahu – odkud začínala na zobrazené desce?
      const last = moved.at(-1)!;
      let origin = last.from;
      for (let i = moved.length - 2; i >= 0; i--) if (moved[i].to === origin) origin = moved[i].from;
      const startPiece = new Chess(start).get(origin);
      if (!startPiece || last.promotion || last.isKingsideCastle?.() || last.isQueensideCastle?.()) continue;
      fen = start;
      orientation = start.split(' ')[1] === 'w' ? 'white' : 'black';
      blindMoves = san;
      blindTarget = { from: origin, to: last.to, name: NAME[startPiece.type], color: startPiece.color };
      blindFinal = c.fen();
      marked = [origin];
      return;
    }
  }
  function blindSelect(sq: Square) {
    if (type !== 'naslepo' || phase !== 'ask' || !blindTarget) return;
    const ok = sq === blindTarget.to;
    fen = blindFinal;
    marked = [blindTarget.to];
    shapes = ok ? [] : [{ orig: sq, brush: 'red' }];
    answered(ok, ok ? `Správně – ${blindTarget.name} stojí na ${blindTarget.to}.` : `${cap(blindTarget.name)} skončil(a) na ${blindTarget.to}. Teď vidíš výslednou pozici.`);
  }
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

  // ---------- 3) šachy a braní ----------
  let checks = $state(0);
  let captures = $state(0);
  let realChecks: Move[] = [];
  let realCaptures: Move[] = [];
  async function countRound() {
    const pool = await positionsPool();
    for (let i = 0; i < 30; i++) {
      const f = pick(pool);
      const ms = new Chess(f).moves({ verbose: true });
      realChecks = ms.filter((m) => m.san.includes('+') || m.san.includes('#'));
      realCaptures = ms.filter((m) => m.captured);
      // rozumný počet, ať se to dá spočítat
      if (realChecks.length + realCaptures.length <= 9 + Math.floor(round / 2)) {
        fen = f;
        orientation = f.split(' ')[1] === 'w' ? 'white' : 'black';
        checks = 0;
        captures = 0;
        return;
      }
    }
  }
  function answerCount() {
    const ok = checks === realChecks.length && captures === realCaptures.length;
    shapes = [
      ...realChecks.map((m) => ({ orig: m.from, dest: m.to, brush: 'red' })),
      ...realCaptures.filter((m) => !realChecks.includes(m)).map((m) => ({ orig: m.from, dest: m.to, brush: 'blue' })),
    ];
    const list = (ms: Move[]) => (ms.length ? ms.map((m) => cz(m.san)).join(', ') : 'žádné');
    answered(
      ok,
      `Šachy (${realChecks.length}): ${list(realChecks)}. Braní (${realCaptures.length}): ${list(realCaptures)}.` +
        (ok ? '' : ' Červené šipky jsou šachy, modré braní.'),
    );
  }

  // ---------- 4) kombinace naslepo ----------
  const LOOK_SECONDS = 10;
  let hPuzzle: Puzzle | null = null;
  let hStep = 0;
  let hidden = $state(false);
  let countdown = $state(0);
  let hMoves = $state<string[]>([]);
  let hTimer: ReturnType<typeof setInterval> | null = null;
  let tacticPool: Puzzle[] = [];
  const hMovable = $derived<'white' | 'black' | 'none'>(
    type === 'zakryte' && hidden && phase === 'ask' ? (fen.split(' ')[1] === 'w' ? 'white' : 'black') : 'none',
  );

  function stopTimer() {
    if (hTimer) clearInterval(hTimer);
    hTimer = null;
  }
  async function hiddenRound() {
    stopTimer();
    if (!tacticPool.length) {
      const all = await loadPuzzles();
      tacticPool = all.filter((p) => p.pre && p.moves.length >= 3 && p.moves.length <= 5);
    }
    // obtížnost roste s koly i s mým ratingem úloh
    const target = stats.puzzleRating - 250 + round * 40;
    const near = tacticPool.filter((p) => Math.abs(p.rating - target) < 250);
    hPuzzle = pick(near.length ? near : tacticPool);
    const start = tryMove(hPuzzle.fen, hPuzzle.pre!)!.chess.fen();
    fen = start;
    hStep = 0;
    hMoves = [];
    lastMove = [hPuzzle.pre!.slice(0, 2), hPuzzle.pre!.slice(2, 4)];
    orientation = start.split(' ')[1] === 'w' ? 'white' : 'black';
    hidden = false;
    countdown = LOOK_SECONDS;
    hTimer = setInterval(() => {
      countdown--;
      if (countdown <= 0) hideNow();
    }, 1000);
  }
  function hideNow() {
    stopTimer();
    countdown = 0;
    hidden = true;
  }
  function hiddenMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (type !== 'zakryte' || !hPuzzle || phase !== 'ask') return;
    const uci = from + to + (promotion ?? '');
    const want = hPuzzle.moves[hStep];
    const r = tryMove(fen, uci);
    if (!r) return;
    const lastOfSolution = hStep === hPuzzle.moves.length - 1;
    const ok = uci === want || (lastOfSolution && r.chess.isCheckmate());
    if (!ok) {
      revealHidden(false, `Tah ${cz(r.move.san)} to nebyl.`);
      return;
    }
    fen = r.chess.fen();
    lastMove = [from, to];
    hMoves = [...hMoves, cz(r.move.san)];
    hStep++;
    if (hStep >= hPuzzle.moves.length) {
      revealHidden(true, 'Celá kombinace zahraná zpaměti!');
      return;
    }
    // odpověď soupeře – deska zůstává prázdná, tah se jen napíše
    const reply = tryMove(fen, hPuzzle.moves[hStep])!;
    fen = reply.chess.fen();
    lastMove = [reply.move.from, reply.move.to];
    hMoves = [...hMoves, cz(reply.move.san)];
    hStep++;
  }
  function revealHidden(ok: boolean, text: string) {
    stopTimer();
    hidden = false;
    const p = hPuzzle!;
    const start = tryMove(p.fen, p.pre!)!.chess.fen();
    const c = new Chess(start);
    const sol = p.moves.map((u) => cz(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san));
    fen = start;
    lastMove = null;
    const first = p.moves[0];
    shapes = [{ orig: first.slice(0, 2), dest: first.slice(2, 4), brush: 'green' }];
    answered(ok, `${text} Řešení: ${sol.join(' ')}.`);
  }

  // ---------- 5) kandidátní tahy ----------
  type Cand = { uci: string; san: string };
  let cands = $state<Cand[]>([]);
  let candBusy = $state(false);
  let candStart = '';
  async function candRound() {
    const pool = await positionsPool();
    const f = pick(pool);
    candStart = f;
    fen = f;
    orientation = f.split(' ')[1] === 'w' ? 'white' : 'black';
    cands = [];
    shapes = [];
    // na pozadí si engine pozici rozebere, ať je vyhodnocení rychlé
    // (výsledek tu nikdo nečeká – zrušený výpočet při odchodu z obrazovky není chyba)
    engine.analyse(f, { depth: 12, movetime: 1200, multipv: 5 }).catch(() => {});
  }
  async function candMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (type !== 'kandidati' || phase !== 'ask') return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(candStart, uci);
    // deska se po každém tahu vrátí do výchozí pozice
    fen = candStart + ' ';
    await tick();
    fen = candStart;
    if (!r || cands.some((c) => c.uci === uci)) return;
    cands = [...cands, { uci, san: cz(r.move.san) }];
    shapes = cands.map((c) => ({ orig: c.uci.slice(0, 2), dest: c.uci.slice(2, 4), brush: 'blue' }));
  }
  function removeCand(uci: string) {
    cands = cands.filter((c) => c.uci !== uci);
    shapes = cands.map((c) => ({ orig: c.uci.slice(0, 2), dest: c.uci.slice(2, 4), brush: 'blue' }));
  }
  async function checkCands() {
    candBusy = true;
    const a = await engine.analyse(candStart, { depth: 12, movetime: 1200, multipv: 5 });
    candBusy = false;
    const me = candStart.split(' ')[1] as 'w' | 'b';
    const best = a.lines[0] ? winPct(a.lines[0].score, me) : 50;
    // „vážné“ tahy: nejlepší a ty, které ztrácejí nejvýš 8 % šance na výhru
    const strong = a.lines.filter((l) => l.pv[0] && best - winPct(l.score, me) <= 8).map((l) => l.pv[0]);
    const found = strong.filter((u) => cands.some((c) => c.uci === u));
    const missed = strong.filter((u) => !cands.some((c) => c.uci === u));
    const bestFound = !!a.bestmove && cands.some((c) => c.uci === a.bestmove);
    shapes = [
      ...strong.map((u) => ({ orig: u.slice(0, 2), dest: u.slice(2, 4), brush: found.includes(u) ? 'green' : 'red' })),
      ...cands.filter((c) => !strong.includes(c.uci)).map((c) => ({ orig: c.uci.slice(0, 2), dest: c.uci.slice(2, 4), brush: 'blue' })),
    ];
    const name = (u: string) => sanOfStart(u);
    answered(
      bestFound,
      (bestFound ? 'Nejlepší tah máš mezi kandidáty. ' : `Nejlepší tah ${name(a.bestmove ?? '')} ti utekl. `) +
        (missed.length ? `Další silné tahy, které chyběly (červeně): ${missed.map(name).join(', ')}.` : 'Našel jsi všechny silné tahy.') +
        (cands.length > strong.length + 3 ? ' Tip: kandidátů stačí 3–5, ale musí být mezi nimi šachy, braní a hrozby.' : ''),
    );
  }
  const sanOfStart = (u: string) => (tryMove(candStart, u) ? cz(tryMove(candStart, u)!.move.san) : u);

  // ---------- 6) spočítej a ohodnoť ----------
  const REPLAY_MS = 600;
  let bSession: BalanceTask[] = [];
  let bTask = $state<BalanceTask | null>(null);
  let bTokens = $state<LineToken[]>([]);
  let bOptions = $state<BalanceOutcome[]>([]);
  let bChosen = $state<BalanceOutcome | null>(null);
  let bStep = $state(0);
  let bPlaying = $state(false);
  let bFailed = $state(false);
  let bTimer: ReturnType<typeof setInterval> | null = null;

  function stopReplay() {
    if (bTimer) clearInterval(bTimer);
    bTimer = null;
    bPlaying = false;
  }
  async function balanceRound() {
    bTask = null;
    bChosen = null;
    bFailed = false;
    const r = round;
    if (r === 0) {
      // celá série se vybere najednou, aby se v ní výsledky neopakovaly pořád dokola
      const all = await loadPuzzles();
      if (type !== 'bilance' || round !== r) return;
      bSession = pickBalanceTasks(all, stats.puzzleRating, BALANCE_ROUNDS);
    }
    const t = bSession[r];
    if (!t) {
      bFailed = true;
      return;
    }
    bTokens = lineTokens(t.fen, t.moves) ?? [];
    bOptions = balanceOptions(t.result.outcome);
    bStep = 0;
    fen = t.fen;
    orientation = t.fen.split(' ')[1] === 'w' ? 'white' : 'black';
    lastMove = t.pre ? [t.pre.slice(0, 2), t.pre.slice(2, 4)] : null;
    bTask = t;
  }
  function answerBalance(o: BalanceOutcome) {
    if (type !== 'bilance' || phase !== 'ask' || !bTask) return;
    bChosen = o;
    const res = bTask.result;
    const ok = o === res.outcome;
    const right = BALANCE_LABEL[res.outcome];
    answered(ok, (ok ? 'Správně. ' : `Správná odpověď: ${right.label}${right.hint ? ` (${right.hint})` : ''}. `) + balanceExplain(res));
    playLine();
  }
  /** Ukáže pozici po `i` tazích varianty (0 = výchozí pozice). */
  function showStep(i: number) {
    if (!bTask) return;
    bStep = Math.max(0, Math.min(bTask.moves.length, i));
    fen = bTask.result.fens[bStep];
    const u = bStep > 0 ? bTask.moves[bStep - 1] : bTask.pre;
    lastMove = u ? [u.slice(0, 2), u.slice(2, 4)] : null;
  }
  function playLine() {
    stopReplay();
    if (!bTask) return;
    showStep(0);
    bPlaying = true;
    bTimer = setInterval(() => {
      showStep(bStep + 1);
      if (!bTask || bStep >= bTask.moves.length) stopReplay();
    }, REPLAY_MS);
  }
  function stepLine(d: -1 | 1) {
    stopReplay();
    showStep(bStep + d);
  }

  function boardMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (type === 'zakryte') hiddenMove(from, to, promotion);
    else if (type === 'kandidati') void candMove(from, to, promotion);
  }

  // jen při změně typu cvičení – restart sám čte i mění stav; při odchodu se zastaví časovače
  $effect(() => {
    if (type) untrack(restart);
    return () => {
      stopTimer();
      stopReplay();
    };
  });
  // průběh kola pro lištu dnešního plánu (kolik pozic je hotovo a kolik zbývá)
  $effect(() => {
    reportLive(phase === 'done' ? rounds : round, type ? rounds : 0, 'kol');
  });
</script>

{#if !drill}
  <section class="hub">
    <div class="ilu-head">
      <h1>Propočet a vizualizace</h1>
      <Illustration name="propocet" size={56} decorative />
    </div>
    <p class="muted">Krátká cvičení na 2–3 minuty. Trénují to, co při partii děláš v hlavě: představit si pozici a nic nepřehlédnout.</p>
    {#each DRILLS as d}
      <a class="card link-card" href="#/trenink/propocet/{d.id}">
        <span class="ic"><Icon name={d.icon} size={28} /></span>
        <span>
          <strong>{d.title}</strong>
          <span class="muted small">{d.text}</span>
          {#if stats.drillBest[d.id]}<span class="chip">rekord {stats.drillBest[d.id]} / {roundsOf(d.id)}</span>{/if}
        </span>
      </a>
    {/each}
    <a class="card link-card" href="#/trenink/propocet/varianta">
      <span class="ic"><Icon name="check" size={28} /></span>
      <span>
        <strong>Celá varianta zpaměti</strong>
        <span class="muted small">Zadej celou variantu – své tahy i odpovědi soupeře – a teprve pak ji nech zkontrolovat. Bez potvrzování po každém tahu, jako v partii.</span>
        {#if fullLineStats.best}<span class="chip">rekord {fullLineStats.best} / {FULLLINE_ROUNDS}</span>{/if}
      </span>
    </a>
    <a class="card link-card" href="#/trenink/propocet/konec">
      <span class="ic"><Icon name="eye" size={28} /></span>
      <span>
        <strong>Jak to skončí?</strong>
        <span class="muted small">Přečti vynucenou variantu a bez hýbání figurami řekni, jak to dopadne: materiál, šach nebo mat, co visí. Konečnou pozici uvidíš až po odpovědi.</span>
        {#if lineEndStats.best}<span class="chip">rekord {lineEndStats.best} / {LINEEND_ROUNDS}</span>{/if}
      </span>
    </a>
  </section>
{:else}
  <section class="drill">
    <div class="board-col">
      <Board
        {fen}
        {orientation}
        {shapes}
        {marked}
        {lastMove}
        coordinates={true}
        movable={type === 'zakryte' ? hMovable : type === 'kandidati' && phase === 'ask' ? orientation : 'none'}
        hidePieces={type === 'zakryte' && hidden}
        onmove={boardMove}
        onselect={blindSelect}
      />
    </div>
    <div class="side">
      <h1>{drill.title}</h1>
      {#if phase === 'done'}
        <div class="card">
          <h2>Hotovo: {score} / {rounds}</h2>
          <p class="muted">Rekord: {stats.drillBest[drill.id] ?? score} / {rounds}</p>
          <button class="primary" onclick={restart}>Znovu</button>
          <a class="button" href="#/trenink/propocet">Jiné cvičení</a>
        </div>
      {:else}
        <p class="muted small">Kolo {round + 1} / {rounds} · správně {score}</p>
        <div class="card">
          {#if type === 'jezdec'}
            <p>Kolika nejméně tahy se jezdec z <strong>{kFrom}</strong> dostane na <strong>{kTo}</strong> (žluté pole)?</p>
            <div class="nums">
              {#each [1, 2, 3, 4, 5, 6] as n}
                <button disabled={phase !== 'ask'} onclick={() => answerKnight(n)}>{n}</button>
              {/each}
            </div>
            <p class="muted small">Zkus to bez počítání na prstech – v duchu skákej jezdcem po desce.</p>
          {:else if type === 'naslepo'}
            {#if blindTarget}
              <p>Na tahu je {orientation === 'white' ? 'bílý' : 'černý'}. Zahraje se:</p>
              <p class="moves">{blindMoves.join('  ')}</p>
              <p>
                Kde po těchto tazích stojí {blindTarget.color === 'w' ? 'bílý' : 'černý'}
                {blindTarget.name}, který je teď na <strong>{blindTarget.from}</strong> (žluté pole)? Ťukni na pole.
              </p>
            {:else}
              <p>Připravuji pozici…</p>
            {/if}
          {:else if type === 'sachy'}
            <p>
              Na tahu je <strong>{orientation === 'white' ? 'bílý' : 'černý'}</strong>. Kolik má možností dát šach a kolik
              možností něco sebrat?
            </p>
            <div class="counter">
              <span>Šachy</span>
              <button disabled={phase !== 'ask'} onclick={() => (checks = Math.max(0, checks - 1))}>−</button>
              <strong>{checks}</strong>
              <button disabled={phase !== 'ask'} onclick={() => checks++}>+</button>
            </div>
            <div class="counter">
              <span>Braní</span>
              <button disabled={phase !== 'ask'} onclick={() => (captures = Math.max(0, captures - 1))}>−</button>
              <strong>{captures}</strong>
              <button disabled={phase !== 'ask'} onclick={() => captures++}>+</button>
            </div>
            {#if phase === 'ask'}<button class="primary" onclick={answerCount}>Zkontrolovat</button>{/if}
          {:else if type === 'zakryte'}
            {#if !hidden && phase === 'ask'}
              <p>Na tahu je <strong>{orientation === 'white' ? 'bílý' : 'černý'}</strong> a má vynucenou kombinaci. Zapamatuj si pozici.</p>
              <p class="count">{countdown} s</p>
              <button onclick={hideNow}>Už to mám – skrýt figury</button>
            {:else if phase === 'ask'}
              <p>Figury jsou skryté. Zahraj první tah kombinace (táhni z pole na pole). Odpovědi soupeře se napíšou sem:</p>
              <p class="moves">{hMoves.length ? hMoves.join('  ') : '…'}</p>
              <button onclick={() => revealHidden(false, 'Ukázal sis řešení.')}>Nevím – ukázat řešení</button>
            {/if}
          {:else if type === 'kandidati'}
            <p>
              Na tahu je <strong>{orientation === 'white' ? 'bílý' : 'černý'}</strong>. Zahraj na desce všechny tahy, které bys
              vážně zvažoval (deska se vždy vrátí). Pak je nech zkontrolovat.
            </p>
            <div class="cands">
              {#each cands as c (c.uci)}
                <button class="chip" disabled={phase !== 'ask'} onclick={() => removeCand(c.uci)} title="Odebrat">{c.san} ×</button>
              {:else}
                <span class="muted small">Zatím žádní kandidáti. Nezapomeň na šachy, braní a hrozby.</span>
              {/each}
            </div>
            {#if phase === 'ask'}
              <button class="primary" disabled={!cands.length || candBusy} onclick={checkCands}>
                {candBusy ? 'Trenér počítá…' : 'Zkontrolovat kandidáty'}
              </button>
            {/if}
          {:else if type === 'bilance'}
            {#if bTask}
              <p>
                Hraješ <strong>{orientation === 'white' ? 'bílými' : 'černými'}</strong>. Figurami nehýbej – tuhle vynucenou
                variantu si přehraj jen v hlavě:
              </p>
              <p class="moves line">
                {#each bTokens as t, i}
                  <span class="ply">
                    {#if t.num}<span class="num">{t.num}</span>{/if}
                    <span class:cur={phase === 'show' && i === bStep - 1}>{t.san}</span>
                  </span>
                {/each}
              </p>
              <p>
                <strong>Co po těchto tazích získáš?</strong>
                <span class="muted small">Počítej jen to, co se ve variantě opravdu sebere.</span>
              </p>
              <div class="opts">
                {#each bOptions as o (o)}
                  <button
                    class="opt"
                    class:right={phase === 'show' && o === bTask.result.outcome}
                    class:wrong={phase === 'show' && o === bChosen && o !== bTask.result.outcome}
                    disabled={phase !== 'ask'}
                    onclick={() => answerBalance(o)}
                  >
                    <strong>{BALANCE_LABEL[o].label}</strong>
                    {#if BALANCE_LABEL[o].hint}<span class="small">{BALANCE_LABEL[o].hint}</span>{/if}
                  </button>
                {/each}
              </div>
              {#if phase === 'show'}
                <div class="replay">
                  <button onclick={() => stepLine(-1)} disabled={bStep === 0} aria-label="O tah zpět">‹</button>
                  <button onclick={playLine} disabled={bPlaying}>{bPlaying ? 'Přehrávám…' : '▶ Přehrát'}</button>
                  <button onclick={() => stepLine(1)} disabled={bStep >= bTask.moves.length} aria-label="O tah dál">›</button>
                  <span class="muted small">tah {bStep} / {bTask.moves.length}</span>
                </div>
              {/if}
            {:else if bFailed}
              <p>Pozice se nepodařilo připravit – úlohy se nenačetly. Zkontroluj připojení a zkus to znovu.</p>
              <button onclick={restart}>Zkusit znovu</button>
            {:else}
              <p>Připravuji pozice…</p>
            {/if}
          {/if}
          {#if feedback}
            <p class:ok={feedback.ok} class:bad={!feedback.ok}>{feedback.ok ? '✓ ' : '✗ '}{feedback.text}</p>
            <button class="primary" onclick={next}>{round + 1 >= rounds ? 'Výsledek' : 'Další →'}</button>
          {/if}
        </div>
      {/if}
    </div>
  </section>
{/if}

<style>
  .hub {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
    max-width: 720px;
  }
  .link-card {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    text-decoration: none;
    color: inherit;
  }
  .link-card > span:last-child {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
  }
  .ic {
    color: var(--accent);
  }
  .drill {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 900px) and (orientation: landscape), (min-width: 1000px) {
    .drill {
      grid-template-columns: minmax(0, min(78vh, 62%)) minmax(260px, 1fr);
      align-items: start;
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .drill {
      grid-template-columns: min(var(--board-max), 58%) minmax(0, 1fr);
      align-items: start;
    }
  }
  h1 {
    margin: 0.2rem 0;
  }
  .nums {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .nums button {
    min-width: 3rem;
    font-size: var(--fs-md);
  }
  .moves {
    font-size: var(--fs-md);
    font-weight: 700;
    letter-spacing: 0.02em;
    word-spacing: 0.4em;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 0.6rem;
    word-spacing: normal;
    margin: 0.4rem 0;
  }
  .ply {
    white-space: nowrap;
  }
  .num {
    color: var(--muted);
    font-weight: 600;
  }
  .cur {
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .opts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    margin: 0.5rem 0;
  }
  .opt {
    flex-direction: column;
    gap: 0.1rem;
    min-height: 3.4rem;
    padding: 0.4rem 0.5rem;
    text-align: center;
    line-height: 1.2;
  }
  .opt strong {
    font-size: var(--fs-base);
  }
  .opt.right,
  .opt.wrong {
    opacity: 1;
    border-width: 2px;
  }
  .opt.right {
    border-color: var(--good);
    background: color-mix(in srgb, var(--good) 16%, var(--panel));
  }
  .opt.wrong {
    border-color: var(--bad);
    background: color-mix(in srgb, var(--bad) 16%, var(--panel));
  }
  .replay {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.5rem 0;
  }
  .replay button:first-child,
  .replay button:nth-child(3) {
    min-width: 2.9rem;
    font-size: var(--fs-lg);
    line-height: 1;
  }
  .count {
    font-size: var(--fs-2xl);
    font-weight: 800;
    margin: 0.2rem 0;
    color: var(--accent);
  }
  .cands {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.5rem 0;
  }
  .cands button.chip {
    min-height: 36px;
    border: none;
    cursor: pointer;
  }
  .counter {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin: 0.4rem 0;
  }
  .counter span {
    min-width: 4rem;
  }
  .counter strong {
    min-width: 2ch;
    text-align: center;
    font-size: var(--fs-lg);
  }
  .ok {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
