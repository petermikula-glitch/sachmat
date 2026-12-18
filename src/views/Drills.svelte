<script lang="ts">
  import { untrack, tick } from 'svelte';
  import { Chess, type Square, type Move } from 'chess.js';
  import Board from '../components/Board.svelte';
  import Icon from '../components/Icon.svelte';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { engine } from '../lib/engine';
  import { winPct } from '../lib/chessutil';
  import { stats, saveStats, bumpDay } from '../lib/store.svelte';
  import { tryMove, cz, NAME } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { haptic } from '../lib/device';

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
  ] as const;
  const ROUNDS = 10;

  const drill = $derived(DRILLS.find((d) => d.id === type));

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
    round++;
    if (round >= ROUNDS) {
      phase = 'done';
      const best = stats.drillBest[type!] ?? 0;
      if (score > best) stats.drillBest = { ...stats.drillBest, [type!]: score };
      saveStats();
      bumpDay('drills');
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
    void engine.analyse(f, { depth: 12, movetime: 1200, multipv: 5 });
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

  function boardMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (type === 'zakryte') hiddenMove(from, to, promotion);
    else if (type === 'kandidati') void candMove(from, to, promotion);
  }

  $effect(() => () => stopTimer());

  // jen při změně typu cvičení – restart sám čte i mění stav
  $effect(() => {
    if (type) untrack(restart);
  });
</script>

{#if !drill}
  <section class="hub">
    <h1>Propočet a vizualizace</h1>
    <p class="muted">Krátká cvičení na 2–3 minuty. Trénují to, co při partii děláš v hlavě: představit si pozici a nic nepřehlédnout.</p>
    {#each DRILLS as d}
      <a class="card link-card" href="#/trenink/propocet/{d.id}">
        <span class="ic"><Icon name={d.icon} size={28} /></span>
        <span>
          <strong>{d.title}</strong>
          <span class="muted small">{d.text}</span>
          {#if stats.drillBest[d.id]}<span class="chip">rekord {stats.drillBest[d.id]} / {ROUNDS}</span>{/if}
        </span>
      </a>
    {/each}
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
          <h2>Hotovo: {score} / {ROUNDS}</h2>
          <p class="muted">Rekord: {stats.drillBest[drill.id] ?? score} / {ROUNDS}</p>
          <button class="primary" onclick={restart}>Znovu</button>
          <a class="button" href="#/trenink/propocet">Jiné cvičení</a>
        </div>
      {:else}
        <p class="muted small">Kolo {round + 1} / {ROUNDS} · správně {score}</p>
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
          {/if}
          {#if feedback}
            <p class:ok={feedback.ok} class:bad={!feedback.ok}>{feedback.ok ? '✓ ' : '✗ '}{feedback.text}</p>
            <button class="primary" onclick={next}>{round + 1 >= ROUNDS ? 'Výsledek' : 'Další →'}</button>
          {/if}
        </div>
      {/if}
    </div>
  </section>
{/if}

<style>
  .hub {
    display: grid;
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
    font-size: 1.1rem;
  }
  .moves {
    font-size: 1.25rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    word-spacing: 0.4em;
  }
  .count {
    font-size: 2.2rem;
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
    font-size: 1.3rem;
  }
  .ok {
    color: var(--good);
  }
  .bad {
    color: var(--bad);
  }
  .small {
    font-size: 0.85rem;
  }
</style>
