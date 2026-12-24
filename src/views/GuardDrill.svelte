<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { keepAwake } from '../lib/device';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { engine } from '../lib/engine';
  import { loadPuzzles, type Puzzle } from '../content/puzzles';
  import { THEME, mainTheme } from '../content/themes';
  import { cz, parseUci, tryMove, winPct } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { stats, today, bumpDay } from '../lib/store.svelte';
  import { drill, recordDrill, saveDrill } from '../lib/training.svelte';

  // Cvičení pozornosti nad pozicemi z databáze Lichess. Tah „pre“ z úlohy je skutečná chyba,
  // kterou udělal člověk – tady ji dostaneš jako svůj kandidátní tah a máš ji odhalit.

  interface Round {
    p: Puzzle;
    mode: 'safe?' | 'threat';
    /** pozice, kde je hráč na tahu (před kandidátním tahem) */
    fen: string;
    candidate: string;
    candidateSan: string;
    safe: boolean;
    /** pozice po chybném tahu – na tahu soupeř */
    afterPre: string;
    refutation: string;
    refutationSan: string;
  }

  const ROUNDS = 10;

  let puzzles: Puzzle[] = [];
  let round = $state<Round | null>(null);
  let upcoming: Promise<Round> | null = null;
  let phase = $state<'loading' | 'decide' | 'refute' | 'result' | 'summary'>('loading');
  let fen = $state('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  let lastMove = $state<[string, string] | null>(null);
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let feedback = $state<{ ok: boolean; text: string[] } | null>(null);
  let shownAt = 0;
  let n = $state(0);
  let correct = $state(0);
  let streak = $state(0);
  let times: number[] = [];
  let error = $state('');

  const myColor = $derived(round ? (round.fen.split(' ')[1] as 'w' | 'b') : 'w');
  const orientation = $derived<'white' | 'black'>(myColor === 'w' ? 'white' : 'black');
  const todayStats = $derived(drill.days[today()]);

  function pick(): Puzzle {
    const near = puzzles.filter((p) => p.pre && Math.abs(p.rating - stats.puzzleRating) <= 350);
    const src = near.length > 50 ? near : puzzles.filter((p) => p.pre);
    return src[Math.floor(Math.random() * src.length)];
  }

  async function prepare(): Promise<Round> {
    for (let attempt = 0; attempt < 6; attempt++) {
      const p = pick();
      const pre = tryMove(p.fen, p.pre!);
      const ref = pre && tryMove(pre.chess.fen(), p.moves[0]);
      if (!pre || !ref) continue;
      const base = {
        p,
        fen: p.fen,
        afterPre: pre.chess.fen(),
        refutation: p.moves[0],
        refutationSan: cz(ref.move.san),
      };
      if (Math.random() < 0.3) {
        return { ...base, mode: 'threat', candidate: p.pre!, candidateSan: cz(pre.move.san), safe: false };
      }
      const color = p.fen.split(' ')[1] as 'w' | 'b';
      const a = await engine.analyse(p.fen, { depth: 12, movetime: 700 });
      const bestLine = a.lines[0];
      if (!a.bestmove || !bestLine) continue;
      const wantUnsafe = Math.random() < 0.55;
      if (wantUnsafe && a.bestmove !== p.pre) {
        const after = await engine.analyse(pre.chess.fen(), { depth: 12, movetime: 700 });
        const drop = winPct(bestLine.score, color) - (after.lines[0] ? winPct(after.lines[0].score, color) : 50);
        if (drop >= 15) return { ...base, mode: 'safe?', candidate: p.pre!, candidateSan: cz(pre.move.san), safe: false };
      }
      // bezpečný tah: nejlepší tah enginu, pokud pozice není beznadějná
      if (winPct(bestLine.score, color) < 25) continue;
      const best = tryMove(p.fen, a.bestmove);
      if (!best) continue;
      return { ...base, mode: 'safe?', candidate: a.bestmove, candidateSan: cz(best.move.san), safe: true };
    }
    throw new Error('Nepodařilo se připravit pozici.');
  }

  async function nextRound() {
    if (n >= ROUNDS) {
      phase = 'summary';
      bumpDay('drills');
      recordUse('strazce');
      if (correct > drill.best) {
        drill.best = correct;
        saveDrill();
      }
      return;
    }
    phase = 'loading';
    feedback = null;
    shapes = [];
    try {
      const r = await (upcoming ?? prepare());
      upcoming = prepare();
      upcoming.catch(() => {});
      round = r;
      n++;
      if (r.mode === 'threat') {
        fen = r.afterPre;
        const m = parseUci(r.candidate);
        lastMove = [m.from, m.to];
        phase = 'refute';
      } else {
        fen = r.fen;
        lastMove = null;
        const m = parseUci(r.candidate);
        shapes = [{ orig: m.from, dest: m.to, brush: 'blue' }];
        phase = 'decide';
      }
      shownAt = performance.now();
    } catch (e) {
      if ((e as Error).message !== 'zrušeno') error = (e as Error).message;
    }
  }

  function themeTip(r: Round): string {
    const t = mainTheme(r.p.tags);
    return t && THEME[t].tip ? `${THEME[t].name}: ${THEME[t].tip}` : '';
  }

  function score(ok: boolean) {
    const ms = performance.now() - shownAt;
    times.push(ms);
    recordDrill(ok, ms);
    if (ok) {
      correct++;
      streak++;
      sound.good();
    } else {
      streak = 0;
      sound.warn();
    }
  }

  function showRefutation(r: Round) {
    fen = r.afterPre;
    const c = parseUci(r.candidate);
    const m = parseUci(r.refutation);
    lastMove = [c.from, c.to];
    shapes = [{ orig: m.from, dest: m.to, brush: 'red' }];
  }

  function decide(saysSafe: boolean) {
    if (!round || phase !== 'decide') return;
    const r = round;
    if (saysSafe === r.safe) {
      if (r.safe) {
        score(true);
        const m = parseUci(r.candidate);
        shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
        feedback = { ok: true, text: [`Ano, ${r.candidateSan} je bezpečný tah – dokonce nejlepší v pozici.`] };
        phase = 'result';
      } else {
        // správně odhaleno – teď najdi, jak by to soupeř potrestal
        score(true);
        showRefutation(r);
        shapes = [];
        feedback = { ok: true, text: [`Správně, ${r.candidateSan} je chyba! Teď ukaž, jak by ji soupeř potrestal.`] };
        phase = 'refute';
      }
    } else if (r.safe) {
      score(false);
      feedback = {
        ok: false,
        text: [
          `${r.candidateSan} byl ve skutečnosti nejlepší tah. Opatrnost je dobrá, ale tady žádná hrozba nebyla.`,
          'Zkontroluj vždy: šachy, braní a útoky soupeře po mém tahu. Když nic z toho nevychází, tah je v pořádku.',
        ],
      };
      phase = 'result';
    } else {
      score(false);
      showRefutation(r);
      feedback = {
        ok: false,
        text: [`Pozor! Po ${r.candidateSan} přijde ${r.refutationSan}.`, themeTip(r)].filter(Boolean),
      };
      phase = 'result';
    }
  }

  function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!round || phase !== 'refute') return;
    const r = round;
    const uci = from + to + (promotion ?? '');
    const t = tryMove(r.afterPre, uci);
    if (!t) return;
    fen = t.chess.fen();
    lastMove = [from, to];
    t.move.captured ? sound.capture() : sound.move();
    const ok = uci === r.refutation || t.chess.isCheckmate() || (r.p.accept?.includes(uci) ?? false);
    const firstStep = r.mode === 'threat';
    if (firstStep) score(ok);
    else if (ok) sound.good();
    else sound.warn();
    const m = parseUci(r.refutation);
    if (!ok) {
      setTimeout(() => {
        if (round === r) {
          fen = r.afterPre;
          lastMove = null;
          shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
        }
      }, 600);
    }
    feedback = {
      ok,
      text: [
        ok
          ? `Přesně – ${r.refutationSan}!`
          : `Nejsilnější bylo ${r.refutationSan}.`,
        firstStep && ok ? 'Tohle je přesně ten pohled, který před tahem potřebuješ: co může soupeř udělat teď?' : '',
        themeTip(r),
      ].filter(Boolean),
    };
    phase = 'result';
  }

  function restart() {
    n = 0;
    correct = 0;
    streak = 0;
    times = [];
    nextRound();
  }

  const avgTime = $derived.by(() => {
    void n;
    return times.length ? (times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1).replace('.', ',') : '–';
  });

  onMount(async () => {
    try {
      puzzles = (await loadPuzzles()).filter((p) => p.pre);
      nextRound();
    } catch (e) {
      error = (e as Error).message;
    }
  });
  onDestroy(() => engine.cancelAll());

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
</script>

<a class="back" href="#/trenink">← Trénink</a>
<section class="trainer">
  <div class="board-col">
    <Board
      {fen}
      {orientation}
      movable={phase === 'refute' ? (orientation === 'white' ? 'black' : 'white') : 'none'}
      {lastMove}
      {shapes}
      onmove={onMove}
    />
  </div>
  <div class="side">
    <div class="card">
      <div class="top">
        <span class="chip">Pozice {Math.min(n, ROUNDS)}/{ROUNDS}</span>
        <span class="chip">Správně {correct}</span>
        <span class="chip">Série {streak}</span>
        <span class="chip"><Icon name="clock" size={18} /> {avgTime} s</span>
      </div>
      {#if error}
        <p class="bad-text">{error}</p>
      {:else if phase === 'loading'}
        <p>Připravuji pozici…</p>
      {:else if phase === 'summary'}
        <h2>Hotovo: {correct} z {ROUNDS}</h2>
        <p>
          Průměrně {avgTime} s na rozhodnutí.
          {correct >= 8 ? 'Výborná pozornost!' : correct >= 6 ? 'Dobře, kontrola funguje.' : 'Ještě to chce trénink – zpomal a projdi šachy, braní a hrozby.'}
        </p>
        {#if todayStats}<p class="muted small">Cvičení pozornosti dnes: {todayStats.ok} správně, {todayStats.fail} chybně. Nejlepší kolo Strážce: {drill.best}/{ROUNDS}.</p>{/if}
        <button class="primary" onclick={restart}>Další kolo</button>
      {:else if round}
        {#if round.mode === 'safe?' && phase === 'decide'}
          <h2>Chceš zahrát {round.candidateSan}. Je to bezpečné?</h2>
          <p class="muted">Hraješ {myColor === 'w' ? 'bílými' : 'černými'}. Modrá šipka ukazuje tah, který zvažuješ. Než ho zahraješ, zkontroluj: co může soupeř udělat potom?</p>
          <div class="choices">
            <button class="primary" onclick={() => decide(true)}>✓ Bezpečné</button>
            <button class="danger" onclick={() => decide(false)}>✗ Chyba</button>
          </div>
        {:else if phase === 'refute' && !feedback}
          <h2>Co hrozí?</h2>
          <p>
            Zahrál jsi <strong>{round.candidateSan}</strong> a soupeř je na tahu. Podívej se jeho očima: co teď hrozí?
            Zahraj za soupeře jeho nejsilnější tah.
          </p>
        {:else if phase === 'refute' && feedback}
          <p class="good-text"><strong>{feedback.text[0]}</strong></p>
          <p>Zahraj za soupeře jeho nejsilnější odpověď.</p>
        {:else if feedback}
          <p class={feedback.ok ? 'good-text' : 'bad-text'}><strong>{feedback.text[0]}</strong></p>
          {#each feedback.text.slice(1) as t}<CoachText text={t} />{/each}
          <button class="primary" onclick={nextRound}>{n >= ROUNDS ? 'Výsledek' : 'Další pozice'}</button>
        {/if}
      {/if}
    </div>
    <p class="muted small">
      Pozice pochází z databáze úloh Lichess (CC0): kandidátní tahy označené jako chyba opravdu zahrál člověk
      v partii. Trénuješ návyk, který chrání před přehlédnutím: před každým tahem se podívat očima soupeře.
    </p>
  </div>
</section>

<style>
  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-bottom: 0.6rem;
  }
  h2 {
    margin: 0.3rem 0 0.5rem;
    font-size: var(--fs-md);
  }
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }
  .choices button {
    font-size: var(--fs-md);
    padding: 0.8rem;
  }
  .danger {
    border-color: var(--bad);
    /* o něco tmavší než --bad, aby byl text čitelný i na šedém tlačítku ve světlém režimu */
    color: color-mix(in srgb, var(--bad) 78%, var(--text));
  }
</style>
