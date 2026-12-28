<script lang="ts">
  import { reportLive } from '../lib/todayPlan.svelte';
  import { recordUse } from '../lib/usage.svelte';
  // Cvičení „Ubraň horší pozici“: zřetelně horší, ale udržitelná pozice proti Stockfishi.
  // Logika verdiktu, zlomu obrany a výběru pozic je v lib/defend.ts – tady jen průběh partie.
  import { onDestroy } from 'svelte';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import Illustration from '../components/Illustration.svelte';
  import { engine, LEVELS, BASE_LEVELS, ENGINE_UNAVAILABLE, type Score } from '../lib/engine';
  import { cz, tryMove, parseUci } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { keepAwake } from '../lib/device';
  import { stats, bumpDay } from '../lib/store.svelte';
  import { loadDefendPositions } from '../content/positions';
  import { defendStats, saveDefend } from '../lib/linedrills.svelte';
  import { tbProbe, pieceCount, forPlayer } from '../lib/tablebase';
  import {
    DEFEND_GOAL,
    breakText,
    breakingPoint,
    defendLevel,
    defendVerdict,
    evalText,
    gameEnd,
    pickDefend,
    progressText,
    recordDefend,
    defendSummary,
    type DefendEnd,
    type DefendPosition,
    type DefendStep,
    type DefendVerdict,
  } from '../lib/defend';

  type Phase = 'menu' | 'loading' | 'play' | 'thinking' | 'over';
  type Shape = { orig: string; dest?: string; brush?: string };

  let phase = $state<Phase>('menu');
  let pos = $state<DefendPosition | null>(null);
  let fens = $state<string[]>([]);
  let sans = $state<string[]>([]);
  let lastMoves = $state<([string, string] | null)[]>([]);
  /** hodnocení z mého pohledu (null = neznámé) a nejlepší obrana v pozici, kde jsem na tahu */
  let cp = $state<number | null>(null);
  let best: string | null = null;
  let steps = $state<DefendStep[]>([]);
  let result = $state<DefendVerdict | null>(null);
  let broke = $state<DefendStep | null>(null);
  /** ukazuje se chvíle zlomu (šachovnice v pozici před chybou) */
  let showBreak = $state(false);
  let error = $state('');
  /** číslo běhu – odpověď enginu z předchozí pozice se zahodí */
  let run = 0;

  const rating = $derived((stats.ratedGames ?? 0) >= 3 ? stats.gameRating : stats.puzzleRating);
  // soupeř z původních osmi úrovní: úrovně 9–10 počítají několik vteřin na tah a cvičení by se vleklo
  const level = $derived(defendLevel(rating, LEVELS.slice(0, BASE_LEVELS).map((l) => l.rating)));
  const me = $derived<'w' | 'b'>((pos?.fen.split(' ')[1] as 'w' | 'b') ?? 'w');
  const orientation = $derived<'white' | 'black'>(me === 'w' ? 'white' : 'black');
  const myMoves = $derived(steps.length);
  const boardFen = $derived(showBreak && broke ? broke.fen : (fens[fens.length - 1] ?? '8/8/8/8/8/8/8/K6k w - - 0 1'));
  const lastMove = $derived(showBreak ? null : (lastMoves[lastMoves.length - 1] ?? null));
  const shapes = $derived.by<Shape[]>(() => {
    if (!showBreak || !broke) return [];
    const out: Shape[] = [];
    const p = parseUci(broke.played);
    out.push({ orig: p.from, dest: p.to, brush: 'red' });
    if (broke.best && broke.best !== broke.played) {
      const b = parseUci(broke.best);
      out.push({ orig: b.from, dest: b.to, brush: 'green' });
    }
    return out;
  });
  const brokeMsg = $derived(broke ? breakText(broke, me) : null);
  const recent = $derived([...defendStats.attempts].reverse().slice(0, 5));

  /** hodnocení enginu převedené na můj pohled (mat = ±(10000 − tahy)) */
  function mine(s: Score | undefined): number | null {
    if (!s) return null;
    const v = s.mate !== undefined ? (s.mate > 0 ? 10000 - s.mate : -10000 - s.mate) : (s.cp ?? 0);
    return me === 'w' ? v : -v;
  }

  async function start() {
    engine.cancelAll();
    error = '';
    phase = 'loading';
    const list = await loadDefendPositions();
    const p = pickDefend(list, defendStats.seen);
    if (!p) {
      error = 'Pozice se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.';
      phase = 'menu';
      return;
    }
    pos = p;
    restart();
  }

  function restart() {
    if (!pos) return;
    engine.cancelAll();
    run++;
    fens = [pos.fen];
    sans = [];
    lastMoves = [null];
    cp = pos.cp;
    best = pos.best || null;
    steps = [];
    result = null;
    broke = null;
    showBreak = false;
    error = '';
    phase = 'play';
  }

  function finish(v: DefendVerdict) {
    result = v;
    phase = 'over';
    v.ok ? sound.good() : sound.warn();
    if (!v.ok) broke = breakingPoint(steps);
    if (pos) saveDefend(recordDefend(defendStats, { id: pos.id, at: new Date().toISOString(), ok: v.ok, status: v.status, moves: steps.length }));
    bumpDay('drills');
    recordUse('obrana');
  }

  function push(fen: string, uci: string, san: string) {
    fens = [...fens, fen];
    sans = [...sans, cz(san)];
    lastMoves = [...lastMoves, [uci.slice(0, 2), uci.slice(2, 4)]];
  }

  /** remíza podle databáze koncovek (do 7 figur); bez připojení null */
  async function tbDraw(fen: string): Promise<DefendEnd | null> {
    if (pieceCount(fen) > 7) return null;
    const v = await tbProbe(fen, 2000).catch(() => null);
    return v && forPlayer(v, fen.split(' ')[1] as 'w' | 'b', me) === 'draw' ? { kind: 'draw', reason: 'tablebase' } : null;
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (phase !== 'play' || !pos) return;
    const uci = from + to + (promotion ?? '');
    const before = fens[fens.length - 1];
    const r = tryMove(before, uci);
    if (!r) return;
    // stav před tahem – kdyby engine neodpověděl, tah se vrátí
    const snap = { fens, sans, lastMoves, steps, cp, best };
    push(r.chess.fen(), uci, r.move.san);
    r.move.captured ? sound.capture() : sound.move();
    const step: DefendStep = { n: steps.length + 1, fen: before, played: uci, before: cp, after: null, best };
    const id = run;
    const end = gameEnd(fens, me);
    if (end) {
      steps = [...steps, step];
      finish(defendVerdict({ myMoves: steps.length, cp, end }));
      return;
    }
    phase = 'thinking';
    try {
      // 1) jak dobrý byl můj tah (plná síla)
      const a = await engine.analyse(r.chess.fen(), { depth: 14, movetime: 900 });
      if (id !== run) return;
      const after = mine(a.lines[0]?.score);
      steps = [...steps, { ...step, after, reply: a.bestmove }];
      if (after !== null) cp = after;
      const tb = await tbDraw(r.chess.fen());
      if (id !== run) return;
      let v = defendVerdict({ myMoves: steps.length, cp: after, end: tb });
      if (v.over) return finish(v);

      // 2) soupeř táhne (silnější než hráč, ale ne v plné síle)
      const p = await engine.play(r.chess.fen(), LEVELS[level].strength);
      if (id !== run) return;
      const reply = p.bestmove ?? a.bestmove;
      const e = reply ? tryMove(r.chess.fen(), reply) : null;
      if (!e) throw new Error('engine');
      push(e.chess.fen(), reply!, e.move.san);
      e.move.captured ? sound.capture() : sound.move();
      const end2 = gameEnd(fens, me);
      if (end2) return finish(defendVerdict({ myMoves: steps.length, cp, end: end2 }));

      // 3) hodnocení pozice, ve které jsem na tahu (a nejlepší obrana pro případný rozbor)
      const b = await engine.analyse(e.chess.fen(), { depth: 14, movetime: 900 });
      if (id !== run) return;
      const now = mine(b.lines[0]?.score);
      if (now !== null) cp = now;
      best = b.bestmove;
      v = defendVerdict({ myMoves: steps.length, cp: now, end: await tbDraw(e.chess.fen()) });
      if (id !== run) return;
      if (v.over) return finish(v);
      phase = 'play';
    } catch (err) {
      if (id !== run) return;
      const msg = (err as Error).message;
      if (msg === 'zrušeno') return;
      error =
        msg === ENGINE_UNAVAILABLE || engine.unavailable
          ? 'Šachový motor se nepodařilo spustit. Zkus obrazovku otevřít znovu.'
          : 'Šachový motor neodpověděl. Zkus tah zahrát znovu.';
      // tah, na který engine neodpověděl, vrátíme
      ({ fens, sans, lastMoves, steps, cp, best } = snap);
      phase = 'play';
    }
  }

  function resign() {
    if (phase !== 'play') return;
    run++;
    engine.cancelAll();
    finish({ status: 'lost', over: true, ok: false, text: 'Vzdal jsi. Podívej se, kde se obrana zlomila, a zkus to znovu.' });
  }

  function backToMenu() {
    run++;
    engine.cancelAll();
    phase = 'menu';
    pos = null;
  }

  const moveText = $derived.by(() => {
    if (!pos) return '';
    const black = me === 'b';
    const out: string[] = [];
    sans.forEach((s, i) => {
      const ply = i + (black ? 1 : 0);
      const n = Math.floor(ply / 2) + 1;
      if (ply % 2 === 0) out.push(`${n}. ${s}`);
      else out.push(i === 0 ? `${n}… ${s}` : s);
    });
    return out.join(' ');
  });

  const when = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}. ${d.getMonth() + 1}.`;
  };
  const STATUS: Record<string, string> = {
    held: 'vydržel',
    equal: 'vyrovnal',
    draw: 'remíza',
    won: 'výhra',
    lost: 'prohra',
    collapsed: 'pozice se zhroutila',
  };

  onDestroy(() => engine.cancelAll());
  $effect(() => keepAwake());
  // průběh pro lištu dnešního plánu (kolik tahů z cíle hráč vydržel)
  $effect(() => {
    reportLive(Math.min(DEFEND_GOAL, steps.length), phase === 'play' || phase === 'thinking' ? DEFEND_GOAL : 0, 'tahů');
  });
</script>

{#if phase === 'menu' || phase === 'loading' || !pos}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow">
    <div class="ilu-head">
      <h1>Ubraň horší pozici</h1>
      <Illustration name="obrana" size={56} decorative />
    </div>
    <p>
      Opak techniky: stojíš zřetelně hůř (asi o jednoho až dva a půl pěšce), ale pozice se dá držet. Hraješ proti
      Stockfishi, který je silnější než ty – jde o houževnatost, ne o pohodlí.
    </p>
    <div class="card goal">
      <strong>Cíl: přežít</strong>
      <ul>
        <li>vydrž <strong>{DEFEND_GOAL} tahů</strong>, aniž by hodnocení kleslo pod −4, nebo</li>
        <li>vyrovnej pozici (hodnocení aspoň −0,5), nebo</li>
        <li>dosáhni remízy – pat, opakování, nedostatek materiálu, 50 tahů.</li>
      </ul>
      <span class="muted small">Soupeř: {LEVELS[level].label}.</span>
    </div>
    <button class="primary wide" disabled={phase === 'loading'} onclick={start}>{phase === 'loading' ? 'Načítám pozici…' : 'Začít'}</button>
    {#if error}<p class="bad-text">{error}</p>{/if}
    <aside class="card tips">
      <strong>Jak se bránit</strong>
      <ul>
        <li><strong>Aktivita:</strong> pasivní obrana se většinou prolomí. Hledej figurám aktivní pole, věž patří za volného pěšce (svého i soupeřova) nebo na otevřený sloupec.</li>
        <li><strong>Výměny vedoucí k remíze:</strong> vyměňuj pěšce (každý vyměněný pěšec je krok k remíze), hledej nestejnopolné střelce a remízové koncovky.</li>
        <li><strong>Pevnost:</strong> kryj slabá pole a krále, nenechávej figury bez ochrany a nespěchej.</li>
        <li><strong>Pevná pěšcová struktura:</strong> zbytečně netáhni pěšci – každý tah pěšcem může vytvořit nové slabiny.</li>
        <li><strong>Hledání protihry:</strong> volný pěšec, útok na krále nebo slabého pěšce – soupeř se pak nemůže soustředit jen na svůj plán.</li>
      </ul>
    </aside>
    {#if defendStats.tries}
      <div class="card">
        <strong>Tvoje obrany: {defendSummary(defendStats)}</strong>
        <ul class="recent">
          {#each recent as a}
            <li class:good-text={a.ok} class:bad-text={!a.ok}>{when(a.at)} – {STATUS[a.status] ?? a.status}, {a.moves} tahů</li>
          {/each}
        </ul>
      </div>
    {/if}
    <p class="muted small">
      Pozice jsou z otevřené databáze ohodnocení Lichess (CC0), ověřené Stockfishem: střední hry i koncovky. Výhodu
      dotahuješ v cvičení <a href="#/trenink/technika">Technika</a>.
    </p>
  </section>
{:else}
  <a class="back" href="#/trenink/obrana" onclick={backToMenu}>← Ubraň horší pozici</a>
  <section class="trainer">
    <div class="board-col">
      <Board fen={boardFen} {orientation} movable={phase === 'play' && !showBreak ? orientation : 'none'} {lastMove} {shapes} onmove={onMove} />
    </div>
    <div class="side">
      <div class="card">
        <h2>Ubraň horší pozici</h2>
        <p>
          Hraješ za {me === 'w' ? 'bílého' : 'černého'} · {pos.phase === 'koncovka' ? 'koncovka' : 'střední hra'} · soupeř {LEVELS[level].label}.
        </p>
        <p class="progress-text" aria-live="polite"><strong>{progressText(myMoves, cp)}</strong></p>
        <progress max={DEFEND_GOAL} value={Math.min(myMoves, DEFEND_GOAL)}></progress>
        {#if phase === 'thinking'}<p class="muted">Soupeř přemýšlí…</p>{/if}
        {#if error}<p class="bad-text">{error}</p>{/if}
        {#if phase === 'over' && result}
          <p class={result.ok ? 'good-text' : 'bad-text'}><strong>{result.text}</strong></p>
          {#if brokeMsg && broke}
            <div class="break">
              <h3>{brokeMsg.title}</h3>
              <p>{brokeMsg.text}</p>
              <button onclick={() => (showBreak = !showBreak)}>{showBreak ? 'Zpět na konec partie' : 'Ukaž to na šachovnici'}</button>
              {#if showBreak}<p class="muted small">Červeně tvůj tah, zeleně lepší obrana.</p>{/if}
            </div>
          {:else if !result.ok}
            <p class="muted small">Jeden rozhodující zlom se nenašel – pozice se horšila postupně.</p>
          {/if}
          <div class="row">
            <button class="primary" onclick={start}>Další pozice</button>
            <button onclick={restart}>Znovu stejnou</button>
          </div>
        {:else}
          <p class="muted small">Uspěješ i remízou nebo vyrovnáním (hodnocení aspoň −0,5). Neuspěješ, když hodnocení klesne pod −4 nebo dostaneš mat.</p>
          <div class="row">
            <button class="link" onclick={resign} disabled={phase !== 'play'}>Vzdát</button>
            <button class="link" onclick={restart}>Začít znovu</button>
          </div>
        {/if}
      </div>
      {#if moveText}<p class="muted small">{moveText}</p>{/if}
      <p class="muted small">Výchozí hodnocení pozice: {evalText(pos.cp)} (z tvého pohledu).</p>
    </div>
  </section>
{/if}

<style>
  .wide {
    width: 100%;
    min-height: 48px;
    font-size: var(--fs-base);
    margin: 0.5rem 0;
  }
  .goal ul,
  .tips ul {
    padding-left: 1.2rem;
    margin: 0.4rem 0;
  }
  .tips li {
    margin: 0.25rem 0;
  }
  .recent {
    margin: 0.4rem 0 0;
    padding-left: 1.2rem;
  }
  h2 {
    margin: 0 0 0.4rem;
    font-size: var(--fs-md);
  }
  h3 {
    margin: 0 0 0.3rem;
    font-size: var(--fs-base);
  }
  p {
    margin: 0 0 0.5rem;
  }
  progress {
    width: 100%;
    margin: 0 0 0.5rem;
  }
  .break {
    border-left: 4px solid var(--bad);
    padding: 0.2rem 0 0.2rem 0.7rem;
    margin: 0.5rem 0;
  }
  .break button {
    margin-top: 0.2rem;
  }
</style>
