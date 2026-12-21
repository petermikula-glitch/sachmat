<script lang="ts">
  import { recordUse } from '../lib/usage.svelte';
  import EvalQuiz from '../components/EvalQuiz.svelte';
  import { loadPositions, pickFresh, type EvalPosition } from '../content/positions';
  import { evalStats, recordEval } from '../lib/drills.svelte';
  import { FACTORS, type FactorId } from '../lib/evaluate';
  import { bumpDay } from '../lib/store.svelte';

  const SESSION = 10;
  let round = $state<{ item: EvalPosition; index: number }[]>([]);
  let i = $state(0);
  let points = $state(0);
  let hits = $state(0);
  let finished = $state(false);
  let loading = $state(false);
  let error = $state('');

  const cur = $derived(round[i]);
  const weakest = $derived.by(() => {
    const e = Object.entries(evalStats.missed) as [FactorId, number][];
    e.sort((a, b) => b[1] - a[1]);
    return e.slice(0, 2).map(([id, n]) => ({ label: FACTORS.find((f) => f.id === id)?.label ?? id, n }));
  });

  async function start() {
    loading = true;
    error = '';
    const data = await loadPositions();
    loading = false;
    if (!data.eval.length) {
      error = 'Pozice se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.';
      return;
    }
    round = pickFresh(data.eval, new Set(evalStats.seen), SESSION);
    i = 0;
    points = 0;
    hits = 0;
    finished = false;
  }

  function onresult(r: { ok: boolean; points: number; key: { id: FactorId }[]; chosen: FactorId[] }) {
    points += r.points;
    if (r.ok) hits++;
    const missed = r.key.filter((k) => !r.chosen.includes(k.id)).map((k) => k.id);
    recordEval(cur.index, r.ok, r.points, missed);
    recordUse('hodnoceni');
  }

  function next() {
    if (i + 1 >= round.length) {
      finished = true;
      bumpDay('drills');
      return;
    }
    i++;
  }
</script>

{#if cur && !finished}
  <a class="back" href="#/trenink/hodnoceni" onclick={() => (round = [])}>← Hodnocení pozice</a>
  <p class="muted small">Pozice {i + 1} / {round.length} · body {points} / {round.length * 3}</p>
  <EvalQuiz fen={cur.item.fen} cp={cur.item.cp} best={cur.item.best} {onresult} onnext={next} nextLabel={i + 1 >= round.length ? 'Výsledek →' : 'Další pozice →'} />
{:else}
  <a class="back" href="#/trenink">← Trénink</a>
  <section class="narrow">
    <h1>Hodnocení pozice</h1>
    {#if finished}
      <div class="card">
        <h2>Hotovo: {points} / {round.length * 3} bodů</h2>
        <p>Dobře odhadnuto {hits} z {round.length} pozic.</p>
        <p class="muted small">
          Za správný verdikt dostaneš 2 body (o stupeň vedle 1 bod), za trefený hlavní důvod 1 bod navíc.
        </p>
      </div>
    {/if}
    <p>
      Silní hráči si nejdřív udělají obrázek o pozici a teprve potom počítají. Uvidíš klidnou pozici ze skutečné partie
      a odhadneš, kdo stojí lépe a proč: materiál, aktivita figur, bezpečnost krále, pěšcová struktura, volný pěšec,
      vývin. Pak to porovnáme s hodnocením Stockfishe.
    </p>
    <div class="row">
      <button class="primary" disabled={loading} onclick={start}>{loading ? 'Načítám…' : `Začít (${SESSION} pozic)`}</button>
    </div>
    {#if error}<p class="bad-text">{error}</p>{/if}
    {#if evalStats.total}
      <div class="card stats">
        <h2>Tvoje statistika</h2>
        <p>
          Ohodnoceno {evalStats.total} pozic, dobře {Math.round((evalStats.ok / evalStats.total) * 100)} %, průměr
          {(evalStats.points / evalStats.total).toFixed(1).replace('.', ',')} bodu.
        </p>
        {#if weakest.length}
          <p class="muted small">
            Nejčastěji přehlížíš: {weakest.map((w) => `${w.label.toLowerCase()} (${w.n}×)`).join(', ')}.
          </p>
        {/if}
      </div>
    {/if}
    <p class="muted small">
      Pozice pocházejí z otevřené databáze Lichess (CC0) s hodnocením Stockfishe. Teorii najdeš v knížce v kapitole
      <a href="#/knizka/strategie">Strategie</a>.
    </p>
  </section>
{/if}

<style>
  .stats {
    margin-top: 1rem;
  }
</style>
