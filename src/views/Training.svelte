<script lang="ts">
  import { stats, today } from '../lib/store.svelte';
  import { mistakes, drill, endgameProgress } from '../lib/training.svelte';
  import { ENDGAMES } from '../content/endgames';

  const due = $derived(mistakes.filter((m) => m.due <= today()).length);
  const drillToday = $derived(drill.days[today()]);
  const egSolved = $derived(ENDGAMES.filter((e) => endgameProgress[e.id]?.solved).length);
</script>

<section class="narrow">
  <h1>Trénink</h1>
  <nav class="tiles" aria-label="Druhy tréninku">
    <a class="tile card" href="#/trenink/chyby">
      <span class="ico" aria-hidden="true">🔁</span>
      <strong>Moje chyby {#if due}<span class="chip turn">{due} na řadě</span>{/if}</strong>
      <span class="muted">Pozice, kde ti v partiích utekl tah. Vrací se, dokud je nezvládneš.</span>
    </a>
    <a class="tile card" href="#/trenink/strazce">
      <span class="ico" aria-hidden="true">🛡</span>
      <strong>Strážce: je tah bezpečný?</strong>
      <span class="muted">
        10 rychlých rozhodnutí. Trénuje kontrolu před tahem.
        {#if drillToday}Dnes {drillToday.ok}/{drillToday.ok + drillToday.fail}.{/if}
      </span>
    </a>
    <a class="tile card" href="#/ulohy">
      <span class="ico" aria-hidden="true">⚡</span>
      <strong>Taktické úlohy</strong>
      <span class="muted">Přes 5 000 úloh z Lichess podle tvého ratingu ({stats.puzzleRating}).</span>
    </a>
    <a class="tile card" href="#/trenink/koncovky">
      <span class="ico" aria-hidden="true">♔</span>
      <strong>Koncovky</strong>
      <span class="muted">Dohraj klíčové koncovky proti Stockfishi. Zvládnuto {egSolved}/{ENDGAMES.length}.</span>
    </a>
    <a class="tile card" href="#/trenink/import">
      <span class="ico" aria-hidden="true">📥</span>
      <strong>Moje partie z Lichess / Chess.com</strong>
      <span class="muted">Načti své partie, nech je rozebrat a chyby se uloží do tréninku.</span>
    </a>
    <a class="tile card" href="#/pokrok">
      <span class="ico" aria-hidden="true">📈</span>
      <strong>Můj pokrok</strong>
      <span class="muted">Přesnost, hrubé chyby, slabá témata a doporučení, co trénovat.</span>
    </a>
  </nav>
</section>

<style>
  .narrow {
    max-width: 44rem;
    margin: 0 auto;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    gap: 0.6rem;
  }
  .tile {
    display: grid;
    gap: 0.25rem;
    text-decoration: none;
    color: inherit;
  }
  .tile strong {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .ico {
    font-size: 1.6rem;
  }
</style>
