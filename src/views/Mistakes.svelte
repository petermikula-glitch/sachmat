<script lang="ts">
  import { onDestroy } from 'svelte';
  import { keepAwake } from '../lib/device';
  import type { Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import Illustration from '../components/Illustration.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { engine, type Analysis } from '../lib/engine';
  import { CLASS_LABEL, KIND_INFO } from '../lib/coach';
  import KindIcon from '../components/KindIcon.svelte';
  import { cz, parseUci, tryMove, winPct } from '../lib/chessutil';
  import { sound } from '../lib/sound';
  import { today } from '../lib/store.svelte';
  import {
    mistakes,
    dueMistakes,
    gradeMistake,
    removeMistake,
    INTERVALS,
    type Mistake,
  } from '../lib/training.svelte';

  const SOURCE: Record<string, string> = { hra: 'partie s trenérem', online: 'online partie', import: 'importovaná partie' };

  /** úlohy na tuto relaci: nejdřív ty, které jsou na řadě */
  let queue = $state<Mistake[]>(dueMistakes());
  let extra = $state(false);
  let current = $state<Mistake | null>(null);
  let fen = $state('');
  let lastMove = $state<[string, string] | null>(null);
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let status = $state<'idle' | 'play' | 'checking' | 'ok' | 'fail'>('idle');
  let verdict = $state('');
  let sessionOk = $state(0);
  let sessionFail = $state(0);
  let before: Promise<Analysis> | null = null;

  const orientation = $derived<'white' | 'black'>(current?.fen.split(' ')[1] === 'b' ? 'black' : 'white');
  const nextDue = $derived(
    mistakes.length ? mistakes.map((m) => m.due).sort()[0] : null,
  );
  const byBox = $derived(
    INTERVALS.map((_, i) => mistakes.filter((m) => m.box === i).length),
  );

  function start(m: Mistake) {
    current = m;
    fen = m.fen;
    lastMove = null;
    shapes = [];
    verdict = '';
    status = 'play';
    // hodnocení pozice běží, zatímco hráč přemýšlí
    before = engine.analyse(m.fen, { depth: 14, movetime: 1200 });
    before.catch(() => {});
  }

  function next() {
    const m = queue.shift();
    queue = queue;
    if (m) start(m);
    else {
      current = null;
      status = 'idle';
    }
  }

  function practiseAll() {
    const t = today();
    queue = [...mistakes].filter((m) => m.due > t).sort((a, b) => a.box - b.box || a.due.localeCompare(b.due));
    extra = true;
    next();
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' || !current) return;
    const m = current;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(m.fen, uci);
    if (!r) return;
    fen = r.chess.fen();
    lastMove = [from, to];
    r.move.captured ? sound.capture() : sound.move();
    const color = m.fen.split(' ')[1] as 'w' | 'b';
    const best = parseUci(m.best);
    const played = parseUci(m.played);
    let ok = false;
    if (uci === m.best || r.chess.isCheckmate()) {
      ok = true;
      verdict = `Přesně tak! ${cz(r.move.san)} je nejlepší tah.`;
    } else if (uci === m.played) {
      verdict = `Stejný tah jako minule – ${m.playedSan}. Ten byl ${m.cls === 'blunder' ? 'hrubou chybou' : 'chybou'}.`;
    } else {
      status = 'checking';
      try {
        const a = await before!;
        const after = await engine.analyse(r.chess.fen(), { depth: 14, movetime: 1200 });
        const wb = a.lines[0] ? winPct(a.lines[0].score, color) : 50;
        const wa = after.lines[0] ? winPct(after.lines[0].score, color) : 50;
        const drop = wb - wa;
        if (drop < 5) {
          ok = true;
          verdict = `Dobře! ${cz(r.move.san)} je také v pořádku. Nejlepší byl ${m.bestSan}.`;
        } else {
          verdict = `${cz(r.move.san)} pozici zhoršuje (šance klesla o ${Math.round(drop)} %). Správně bylo ${m.bestSan}.`;
        }
      } catch {
        verdict = `Správně bylo ${m.bestSan}.`;
      }
    }
    if (current !== m) return;
    shapes = ok
      ? []
      : [
          { orig: best.from, dest: best.to, brush: 'green' },
          { orig: played.from, dest: played.to, brush: 'red' },
        ];
    if (!ok) {
      // ukážeme pozici před tahem se šipkami
      setTimeout(() => {
        if (current === m) {
          fen = m.fen;
          lastMove = null;
        }
      }, 700);
    }
    status = ok ? 'ok' : 'fail';
    ok ? sound.good() : sound.warn();
    if (ok) sessionOk++;
    else sessionFail++;
    gradeMistake(m.id, ok);
    // nevyřešenou úlohu zopakujeme ještě na konci této relace
    if (!ok && !queue.some((x) => x.id === m.id)) queue = [...queue, m];
  }

  function giveUp() {
    if (!current || status !== 'play') return;
    const m = current;
    const best = parseUci(m.best);
    shapes = [{ orig: best.from, dest: best.to, brush: 'green' }];
    verdict = `Správně bylo ${m.bestSan}.`;
    status = 'fail';
    sessionFail++;
    gradeMistake(m.id, false);
    if (!queue.some((x) => x.id === m.id)) queue = [...queue, m];
  }

  function remove() {
    if (!current) return;
    if (!confirm('Odstranit tuto pozici z Mých chyb?')) return;
    removeMistake(current.id);
    queue = queue.filter((x) => x.id !== current!.id);
    next();
  }

  function formatDate(d: string) {
    const [y, mo, da] = d.split('-').map(Number);
    return `${da}. ${mo}. ${y}`;
  }

  onDestroy(() => engine.cancelAll());

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
</script>

<a class="back" href="#/trenink">← Trénink</a>
{#if !current}
  <section class="narrow">
    <h1>Moje chyby</h1>
    <p>
      Každá chyba z tvých partií se sem uloží jako úloha. Vrací se v rostoucích rozestupech – napoprvé za pár dní,
      pak za týdny až měsíce. Co ti jde, vrací se méně často; co zkazíš, přijde hned zítra a pak častěji. Tak se slepá místa mění v jistotu.
    </p>
    {#if sessionOk + sessionFail}
      <div class="card">
        <strong>Hotovo!</strong> Dnes vyřešeno {sessionOk}, nevyřešeno {sessionFail}.
      </div>
    {/if}
    {#if !mistakes.length}
      <div class="card empty">
        <Illustration name="zadne-chyby" size={112} alt="Uklizený stůl se srovnanými figurami a zavřeným zápisníkem" />
        <p>Zatím tu nic není. Zahraj si <a href="#/hra">partii s trenérem</a>, rozeber online partii nebo
          <a href="#/trenink/import">importuj své partie</a> – chyby se sem uloží samy.</p>
      </div>
    {:else}
      <div class="card">
        {#if queue.length}
          <p><strong>Na řadě je {queue.length}</strong> {queue.length === 1 ? 'pozice' : queue.length < 5 ? 'pozice' : 'pozic'}.</p>
          <button class="primary" onclick={next}>Začít opakování</button>
        {:else}
          <div class="empty">
            <Illustration name="zadne-chyby" size={112} alt="Uklizený stůl se srovnanými figurami a zavřeným zápisníkem" />
            <p>Na dnes je vše zopakováno. {#if nextDue}Další pozice přijdou {formatDate(nextDue)}.{/if}</p>
          </div>
          {#if !extra}<button onclick={practiseAll}>Procvičit i ty, které ještě nejsou na řadě</button>{/if}
        {/if}
      </div>
      <div class="card">
        <h2>{mistakes.length === 1 ? 'Uložena 1 pozice' : mistakes.length < 5 ? `Uloženy ${mistakes.length} pozice` : `Uloženo ${mistakes.length} pozic`}</h2>
        <ul class="boxes">
          {#each byBox as n, i}
            <li>
              <span class="muted small">{i === 0 ? 'nové / zkažené' : `jistota ${i}`}</span>
              <span class="bar" style:--w={`${mistakes.length ? (n / mistakes.length) * 100 : 0}%`}></span>
              <strong>{n}</strong>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </section>
{:else}
  <section class="trainer">
    <div class="board-col">
      <Board {fen} {orientation} movable={status === 'play' ? orientation : 'none'} {lastMove} {shapes} onmove={onMove} />
    </div>
    <div class="side">
      <div class="card">
        <p class="muted small">
          {current.from ?? SOURCE[current.source]} · {formatDate(current.added)} · zbývá {queue.length}
        </p>
        <h2>{current.fen.split(' ')[1] === 'w' ? 'Bílý' : 'Černý'} na tahu</h2>
        {#if status === 'play'}
          <p>V této pozici ti minule utekl tah. Rozhlédni se: co hrozí, co je nekryté? Pak zahraj nejlepší tah.</p>
          <button class="link" onclick={giveUp}>Nevím – ukaž řešení</button>
        {:else if status === 'checking'}
          <p>Trenér posuzuje tvůj tah…</p>
        {:else}
          <p class={status === 'ok' ? 'good-text' : 'bad-text'}><strong>{verdict}</strong></p>
          <p>Minule jsi zahrál <strong>{current.playedSan}</strong> ({CLASS_LABEL[current.cls].toLowerCase()}).</p>
          {#if current.kind}<p class="small why"><KindIcon kind={current.kind} size={32} /><span><span class="chip">Proč: {KIND_INFO[current.kind].label.toLowerCase()}</span> {KIND_INFO[current.kind].tip}</span></p>{/if}
          {#each current.lines as l}<CoachText text={l} />{/each}
          {#if current.bestLine.length}
            <p class="muted small">Nejlepší pokračování: <CoachText tag="span" text={current.bestLine.join(' ')} /></p>
          {/if}
          <div class="row">
            <button class="primary" onclick={next}>{queue.length ? 'Další' : 'Hotovo'}</button>
            <button class="link" onclick={remove}>Odstranit</button>
          </div>
        {/if}
      </div>
    </div>
  </section>
{/if}

<style>
  .why {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .narrow {
    max-width: 40rem;
    margin: 0 auto;
    display: grid;
    gap: 1rem;
  }
  h1 {
    margin-bottom: 0;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.15rem;
  }
  /* prázdný stav: obrázek vlevo, text vedle něj */
  .empty {
    display: flex;
    align-items: center;
    gap: 0.9rem;
  }
  .empty p {
    margin: 0;
  }
  .card > .empty + button {
    margin-top: 0.75rem;
  }
  .boxes {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }
  .boxes li {
    display: grid;
    grid-template-columns: 8.5rem 1fr 2.5rem;
    align-items: center;
    gap: 0.5rem;
  }
  .boxes strong {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .bar {
    height: 0.6rem;
    border-radius: 999px;
    background: linear-gradient(to right, var(--accent) var(--w), var(--panel-2) var(--w));
  }
</style>
