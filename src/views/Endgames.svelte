<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import { recordUse } from '../lib/usage.svelte';
  import { onDestroy, untrack } from 'svelte';
  import { keepAwake } from '../lib/device';
  import { Chess, type Square } from 'chess.js';
  import Board from '../components/Board.svelte';
  import Illustration from '../components/Illustration.svelte';
  import CoachText from '../components/CoachText.svelte';
  import { engine } from '../lib/engine';
  import { cz, parseUci, tryMove } from '../lib/chessutil';
  import { BAND, scoreFor } from '../lib/winband';
  import { sound } from '../lib/sound';
  import { ENDGAMES } from '../content/endgames';
  import { endgameProgress, recordEndgame } from '../lib/training.svelte';
  import { tbProbe, forPlayer, type TbVerdict } from '../lib/tablebase';
  import { archive } from '../lib/archive.svelte';
  import { DONE, findOwn, formatDay, ownRoute, ownSummary, ownTask, type EndgameTask, type OwnEndgame } from '../lib/ownEndgames';
  import { own, scan, scanArchive, recordOwnEndgame, unscanned } from '../lib/ownEndgames.svelte';

  let { id }: { id?: string } = $props();

  /** cvičení z vlastní partie (adresa „moje-<id>“), jinak připravená koncovka */
  const mine = $derived<OwnEndgame | undefined>(findOwn(own.items, id));
  // zadání se počítá jen z pozice a tahů – zápis pokusu ho nesmí přepočítat (rozehrané cvičení by začalo znovu)
  const mineKey = $derived(mine ? `${mine.id}|${mine.fen}|${mine.played}|${mine.keep}` : '');
  const eg = $derived.by<EndgameTask | undefined>(() => {
    void mineKey;
    const m = untrack(() => mine);
    return m ? ownTask($state.snapshot(m)) : ENDGAMES.find((e) => e.id === id);
  });

  let fens = $state<string[]>([]);
  let lastMoves = $state<([string, string] | null)[]>([]);
  let status = $state<'play' | 'thinking' | 'won' | 'lost'>('play');
  let message = $state('');
  let warning = $state('');
  let shapes = $state<{ orig: string; dest: string; brush: string }[]>([]);
  let hints = $state(0);
  let recorded = false;
  /** poslední tah posoudila databáze koncovek (přesně), ne jen motor */
  let exact = $state(false);
  /** limit tahů se jednou prodlužuje, když je pozice podle databáze pořád vyhraná */
  let extended = $state(false);
  const limit = $derived(eg ? eg.moves + (extended ? Math.ceil(eg.moves / 2) : 0) : 0);

  const fen = $derived(fens[fens.length - 1] ?? eg?.fen ?? '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  const lastMove = $derived(lastMoves[lastMoves.length - 1] ?? null);
  const myColor = $derived(eg ? (eg.fen.split(' ')[1] as 'w' | 'b') : 'w');
  const orientation = $derived<'white' | 'black'>(myColor === 'w' ? 'white' : 'black');
  const myMoves = $derived(Math.floor((fens.length - 1 + 1) / 2));
  const LEVEL = ['', 'základ', 'pokročilé', 'mistrovské'];
  /** jak se v hláškách jmenuje rozbalovací nápověda pod zadáním */
  const ideaRef = $derived(mine ? 'část „Jak to mělo být“' : 'myšlenku úlohy');

  function reset() {
    if (!eg) return;
    engine.cancelAll();
    fens = [eg.fen];
    lastMoves = [null];
    status = 'play';
    message = '';
    warning = '';
    shapes = [];
    hints = 0;
    recorded = false;
    exact = false;
    extended = false;
  }

  $effect(() => {
    void id;
    untrack(reset);
  });

  // seznam koncovek: potichu prohledat nové partie (jen s připojením, omezený počet dotazů)
  $effect(() => {
    if (!id) untrack(() => void scanArchive(false));
  });

  function end(won: boolean, text: string) {
    status = won ? 'won' : 'lost';
    message = text;
    warning = '';
    won ? sound.good() : sound.warn();
    if (!recorded && eg) {
      recorded = true;
      if (mine) recordOwnEndgame(mine.id, won);
      else recordEndgame(eg.id, won, myMoves);
      recordUse('koncovky');
    }
  }

  /** Vrací true, když je úloha rozhodnutá. */
  function judge(c: Chess, promotedNow: boolean, scoreForMe: number | null, tb: TbVerdict | null = null): boolean {
    if (!eg) return true;
    if (c.isCheckmate()) {
      const iWon = c.turn() !== myColor;
      if (eg.goal === 'draw') end(false, 'Mat – tentokrát to neprošlo. Zkus to znovu.');
      else end(iWon, iWon ? `Mat! Zvládnuto za ${myMoves} tahů.` : 'Dostal jsi mat.');
      return true;
    }
    if (c.isDraw() || c.isStalemate()) {
      const why = c.isStalemate() ? 'pat' : c.isInsufficientMaterial() ? 'nedostatek materiálu' : 'remíza';
      if (eg.goal === 'draw') end(true, `Remíza (${why}) – ubránil ses!`);
      else end(false, `Remíza (${why}). ${c.isStalemate() ? 'Pozor na pat – soupeřův král musí mít kam táhnout.' : ''}`);
      return true;
    }
    // databáze koncovek má přednost před odhadem motoru
    const winning = tb ? tb === 'win' : scoreForMe !== null && scoreForMe >= BAND.won;
    if ((eg.goal === 'promote' || eg.goal === 'win') && promotedNow && winning) {
      end(true, 'Pěšec se proměnil a výhra je jistá. Výborně!');
      return true;
    }
    if (eg.goal === 'draw') {
      if (tb ? tb === 'loss' : scoreForMe !== null && scoreForMe <= BAND.lost) {
        end(false, `Pozice je teď ${tb ? 'podle databáze koncovek ' : ''}prohraná. Podívej se na ${ideaRef} a zkus to znovu.`);
        return true;
      }
      if (myMoves >= eg.moves) {
        end(true, `Vydržel jsi ${eg.moves} tahů a pozice je pořád remízová. Ubráněno!`);
        return true;
      }
    } else if (eg.goal === 'win') {
      // cvičení z vlastní partie s dlouhou cestou k matu: stačí výhru po daný počet tahů nepustit
      if (myMoves >= eg.moves && c.turn() !== myColor) {
        if (winning) end(true, `Udržel jsi výhru ${eg.moves} tahů a pozice je ${tb ? 'podle databáze koncovek ' : ''}pořád vyhraná. Tentokrát jsi ji nepustil!`);
        else end(false, `Po ${eg.moves} tazích už pozice vyhraná není. Zkus to znovu – podívej se na ${ideaRef}.`);
        return true;
      }
    } else if (myMoves >= limit && c.turn() !== myColor) {
      // Výhra je pořád na šachovnici (ví to databáze) – třeba proto, že soupeř zvolil delší obranu.
      // Jednou limit prodloužíme, ať cvičení neskončí neúspěchem ve vyhrané pozici.
      if (tb === 'win' && !extended) {
        extended = true;
        warning = `Limit ${eg.moves} tahů vypršel, ale pozice je pořád vyhraná – máš ještě ${Math.ceil(eg.moves / 2)} tahů na dotažení.`;
        return false;
      }
      end(false, `Limit ${limit} tahů vypršel. Zkus to rychleji – podívej se na ${ideaRef}.`);
      return true;
    }
    return false;
  }

  async function onMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (status !== 'play' || !eg) return;
    const uci = from + to + (promotion ?? '');
    const r = tryMove(fen, uci);
    if (!r) return;
    shapes = [];
    fens = [...fens, r.chess.fen()];
    lastMoves = [...lastMoves, [from, to]];
    r.move.captured ? sound.capture() : sound.move();
    // konec partie (mat, pat) se pozná hned; limit tahů až s verdiktem databáze
    if (r.chess.isGameOver() && judge(r.chess, false, null)) return;
    status = 'thinking';
    const base = fens.length;
    try {
      // motor (tah soupeře) a databáze koncovek (přesný výsledek) souběžně
      const [a, tbSide] = await Promise.all([engine.analyse(r.chess.fen(), { depth: 16, movetime: 900 }), tbProbe(r.chess.fen())]);
      if (fens.length !== base) return;
      const tb = tbSide ? forPlayer(tbSide, r.chess.turn(), myColor) : null;
      exact = !!tb;
      const score = scoreFor(a, myColor) ?? 50;
      const promotedNow = !!r.move.promotion;
      warning = '';
      if (judge(r.chess, promotedNow, score, tb)) return;
      if (warning) {
        /* judge prodloužil limit a nechal vlastní hlášku */
      } else if (eg.goal !== 'draw' && (tb ? tb !== 'win' : score < BAND.winning))
        warning = tb
          ? `Pozor, výhra utekla – podle databáze koncovek je to teď ${tb === 'draw' ? 'remíza' : 'prohra'}. Vrať tah a zkus jinou cestu.`
          : 'Pozor, výhra utekla – vrať tah a zkus jinou cestu.';
      else if (eg.goal === 'draw' && !tb && score < BAND.slipping) warning = 'Pozor, pozice se kazí – zvaž vrácení tahu.';
      if (!a.bestmove) return;
      const e = tryMove(r.chess.fen(), a.bestmove)!;
      fens = [...fens, e.chess.fen()];
      const m = parseUci(a.bestmove);
      lastMoves = [...lastMoves, [m.from, m.to]];
      e.move.captured ? sound.capture() : sound.move();
      status = 'play';
      judge(e.chess, false, null);
    } catch (err) {
      if ((err as Error).message !== 'zrušeno') console.error(err);
      status = 'play';
    }
  }

  function undo() {
    if (status === 'thinking' || fens.length < 3) return;
    engine.cancelAll();
    fens = fens.slice(0, -2);
    lastMoves = lastMoves.slice(0, -2);
    status = 'play';
    message = '';
    warning = '';
    shapes = [];
  }

  async function hint() {
    if (status !== 'play') return;
    hints++;
    const f = fen;
    if (mine && fens.length === 1) {
      // první tah cvičení z vlastní partie zná databáze koncovek přesně
      const k = parseUci(mine.keep);
      shapes = [{ orig: k.from, dest: k.to, brush: 'green' }];
      return;
    }
    const a = await engine.analyse(f, { depth: 16, movetime: 900 }).catch(() => null);
    if (!a?.bestmove || fen !== f) return;
    const m = parseUci(a.bestmove);
    shapes = [{ orig: m.from, dest: m.to, brush: 'green' }];
  }

  const sanList = $derived.by(() => {
    if (!eg) return [];
    const c = new Chess(eg.fen);
    const out: string[] = [];
    for (let i = 1; i < fens.length; i++) {
      const moves = c.moves({ verbose: true });
      const next = moves.find((m) => {
        const t = new Chess(c.fen());
        t.move(m);
        return t.fen() === fens[i];
      });
      if (!next) break;
      out.push(cz(c.move(next).san));
    }
    return out;
  });

  /** zápis odehraných tahů s čísly podle výchozí pozice (cvičení z partie může začínat tahem černého) */
  const moveText = $derived.by(() => {
    const p = (eg?.fen ?? '').split(' ');
    let n = Number(p[5]) || 1;
    let white = p[1] !== 'b';
    const out: string[] = [];
    sanList.forEach((san, i) => {
      out.push(white ? `${n}. ${san}` : i === 0 ? `${n}… ${san}` : san);
      if (!white) n++;
      white = !white;
    });
    return out.join(' ');
  });

  onDestroy(() => engine.cancelAll());

  // ---------- seznam: koncovky z vlastních partií ----------
  /** nezkoušené a nevyřešené napřed, vyřešené na konec */
  const ownList = $derived([...own.items].sort((a, b) => Number(a.solved > 0) - Number(b.solved > 0)));
  const ownNew = $derived(own.items.filter((e) => e.tries === 0).length);
  let showAllOwn = $state(false);
  const OWN_SHOWN = 5;
  const count = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
  const partie = (n: number) => count(n, 'partie', 'partie', 'partií');
  /** výsledek prohledávání řečený hráči (jen když o něj požádal) */
  const scanText = $derived.by(() => {
    const n = scan.note;
    if (!n || !scan.manual) return '';
    const found = n.found ? `Našel jsem ${count(n.found, 'novou koncovku', 'nové koncovky', 'nových koncovek')}. ` : '';
    switch (n.end) {
      case 'offline':
        return `${found}Bez připojení to nejde – databáze koncovek je jen na internetu. Zkus to, až budeš připojený.`;
      case 'limit':
        return `${found}Databáze koncovek je teď vytížená. Zkus to za chvíli, navážu tam, kde jsem skončil.`;
      case 'error':
        return `${found}Databáze koncovek teď neodpovídá. Zkus to později, navážu tam, kde jsem skončil.`;
      case 'cap':
      case 'stopped':
        return `${found}Pro tentokrát stačí – zbývá prohledat ${partie(n.left)}. Pokračovat můžeš hned, jinak to příště doběhne samo.`;
      default:
        if (found) return `${found}Všechny partie jsou prohledané.`;
        if (!archive.length) return 'Zatím tu nemáš žádnou dohranou partii. Až nějakou dohraješ do koncovky, podívám se na ni.';
        if (own.items.length) return 'Všechny partie už mám prohledané, nic nového jsem nenašel.';
        return Object.values(own.scanned).some((v) => v === DONE)
          ? 'V tvých partiích jsem zatím nenašel koncovku, kde bys pustil výhru nebo remízu.'
          : 'Žádná z tvých partií zatím nedošla do koncovky se sedmi a méně figurami – není co kontrolovat.';
    }
  });

  // během tréninku nezhasínat displej
  $effect(() => keepAwake());
</script>

{#if !eg}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow">
    <div class="ilu-head">
      <h1>Koncovky</h1>
      <Illustration name="koncovky" size={56} decorative />
    </div>
    <p>
      Koncovky se nedají jen přečíst – musí se umět zahrát. Tady je dohráváš proti Stockfishi v plné síle. Když se
      pozice pokazí, upozorním tě a můžeš vrátit tah.
    </p>
    <section class="own" aria-labelledby="own-h">
      <h2 id="own-h">Z tvých partií</h2>
      <p class="muted small">
        Koncovky se sedmi a méně figurami zná databáze koncovek přesně. Najdu v tvých partiích místa, kde jsi jedním tahem
        pustil výhru nebo remízu, a můžeš si je dohrát líp.
      </p>
      {#if ownNew}
        <p class="new">
          {ownNew === 1
            ? 'Čeká tu 1 koncovka z tvých partií, kterou jsi ještě nezkusil'
            : `${ownNew < 5 ? 'Čekají' : 'Čeká'} tu ${count(ownNew, 'koncovka', 'koncovky', 'koncovek')} z tvých partií, které jsi ještě nezkusil`} dohrát líp.
        </p>
      {/if}
      {#if ownList.length}
        <ul class="list">
          {#each showAllOwn ? ownList : ownList.slice(0, OWN_SHOWN) as e (e.id)}
            <li>
              <a class="card item" href="#/trenink/koncovky/{ownRoute(e)}">
                <span class="state" class:done={e.solved > 0}>{#if e.solved > 0}✓{:else if e.from === 'draw'}<Icon name="shield" size={18} />{:else}<Icon name="crown" size={18} />{/if}</span>
                <span class="txt">
                  <strong>{ownSummary(e)}</strong>
                  <span class="muted small">{formatDay(e.date)} · {e.opponent} · {e.from === 'draw' ? 'udrž remízu' : 'dotáhni výhru'}{e.tries ? ` · pokusů ${e.tries}` : ' · nové'}</span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
        {#if ownList.length > OWN_SHOWN && !showAllOwn}
          <button class="link" onclick={() => (showAllOwn = true)}>Ukázat všech {ownList.length}</button>
        {/if}
      {/if}
      <div class="row">
        <button onclick={() => scanArchive(true)} disabled={scan.running && scan.manual}>Prohledat mé partie</button>
        {#if !scan.running && unscanned() > 0}<span class="muted small">neprohledáno: {partie(unscanned())}</span>{/if}
      </div>
      <p class="muted small scan" aria-live="polite">
        {#if scan.running && scan.manual}Prohledávám tvé partie… ({scan.done} z {scan.total}){:else}{scanText}{/if}
      </p>
    </section>
    <h2>Základní koncovky</h2>
    <ul class="list">
      {#each ENDGAMES as e}
        {@const p = endgameProgress[e.id]}
        <li>
          <a class="card item" href="#/trenink/koncovky/{e.id}">
            <span class="state" class:done={p?.solved}>{#if p?.solved}✓{:else if e.goal === 'draw'}<Icon name="shield" size={18} />{:else}<Icon name="crown" size={18} />{/if}</span>
            <span class="txt">
              <strong>{e.title}</strong>
              <span class="muted small">{e.goal === 'draw' ? 'udrž remízu' : e.goal === 'mate' ? 'dej mat' : 'proměň pěšce'} · {LEVEL[e.level]}{p ? ` · pokusů ${p.tries}` : ''}{p?.bestMoves ? ` · nejlépe ${p.bestMoves} tahů` : ''}</span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
    <p class="muted small">Teorii najdeš v knížce v kapitole <a href="#/knizka/koncovky">Koncovky</a>.</p>
  </section>
{:else}
  <a class="back" href="#/trenink/koncovky">← Koncovky</a>
  <section class="trainer">
    <div class="board-col">
      <Board {fen} {orientation} movable={status === 'play' ? orientation : 'none'} {lastMove} {shapes} onmove={onMove} />
    </div>
    <div class="side">
      <div class="card">
        <h2>{eg.title}</h2>
        <CoachText text={eg.intro} />
        <p class="muted small">
          {eg.goal === 'draw' ? `Vydrž ${eg.moves} tahů` : eg.goal === 'win' ? `Udrž výhru ${eg.moves} tahů` : `Limit ${limit} tahů`} · tvoje tahy: {myMoves}
          {#if hints} · nápověd: {hints}{/if}
          {#if exact} · <span title="Výsledek pozice se ověřuje v databázi koncovek Lichess">ověřeno databází koncovek</span>{/if}
        </p>
        {#if status === 'thinking'}<p class="muted">Soupeř přemýšlí…</p>{/if}
        {#if warning}<p class="warn">{warning}</p>{/if}
        {#if message}<p class={status === 'won' ? 'good-text' : 'bad-text'}><strong>{message}</strong></p>{/if}
        <div class="row">
          {#if status === 'won' || status === 'lost'}
            <button class="primary" onclick={reset}>Znovu</button>
          {:else}
            <button onclick={hint} disabled={status !== 'play'}><Icon name="bulb" size={18} /> Nápověda</button>
            <button onclick={undo} disabled={status !== 'play' || fens.length < 3}>↶ Zpět</button>
            <button class="link" onclick={reset}>Začít znovu</button>
          {/if}
        </div>
      </div>
      <details class="card" open={status === 'lost'}>
        <summary>{mine ? 'Jak to mělo být' : 'Myšlenka úlohy'}</summary>
        <ul>
          {#each eg.idea as t}<CoachText tag="li" text={t} />{/each}
        </ul>
        {#if mine && archive.some((g) => g.id === mine.gameId)}
          <p class="small"><a href="#/partie/{mine.gameId}">Otevřít celou partii v Mých partiích</a></p>
        {/if}
      </details>
      {#if sanList.length}
        <p class="muted small moves">{moveText}</p>
      {/if}
    </div>
  </section>
{/if}

<style>
  .narrow {
    max-width: 40rem;
    margin: 0 auto;
    display: grid;
    gap: 0.75rem;
  }
  h1 {
    margin-bottom: 0;
  }
  h2 {
    margin: 0 0 0.4rem;
    font-size: var(--fs-md);
  }
  .narrow > h2 {
    margin: 0.5rem 0 0;
  }
  .own {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .own h2,
  .own p {
    margin: 0;
  }
  .new {
    font-weight: 600;
  }
  .scan:empty {
    display: none;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
  .item {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    text-decoration: none;
    color: inherit;
  }
  .txt {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .state {
    font-size: var(--fs-lg);
    width: 2rem;
    text-align: center;
  }
  .state.done {
    color: var(--good);
  }
  .warn {
    color: var(--warn);
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  details ul {
    padding-left: 1.2rem;
    margin-bottom: 0;
  }
  details :global(li + li) {
    margin-top: 0.35rem;
  }
</style>
