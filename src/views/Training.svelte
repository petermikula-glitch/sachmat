<script lang="ts">
  import { stats, today } from '../lib/store.svelte';
  import { mistakes, drill, endgameProgress } from '../lib/training.svelte';
  import { ENDGAMES } from '../content/endgames';
  import Icon from '../components/Icon.svelte';

  const due = $derived(mistakes.filter((m) => m.due <= today()).length);
  const drillToday = $derived(drill.days[today()]);
  const egSolved = $derived(ENDGAMES.filter((e) => endgameProgress[e.id]?.solved).length);
</script>

<section class="narrow">
  <h1>Trénink</h1>
  <h2 class="sec">Pozornost a taktika</h2>
  <nav class="tiles" aria-label="Pozornost a taktika">
    <a class="tile card" href="#/trenink/chyby">
      <span class="ico"><Icon name="target" size={26} /></span>
      <strong>Moje chyby {#if due}<span class="chip turn">{due} na řadě</span>{/if}</strong>
      <span class="muted">Pozice, kde ti v partiích utekl tah. Vrací se, dokud je nezvládneš.</span>
    </a>
    <a class="tile card" href="#/trenink/strazce">
      <span class="ico"><Icon name="shield" size={26} /></span>
      <strong>Strážce: je tah bezpečný?</strong>
      <span class="muted">
        10 rychlých rozhodnutí. Trénuje kontrolu před tahem.
        {#if drillToday}Dnes {drillToday.ok}/{drillToday.ok + drillToday.fail}.{/if}
      </span>
    </a>
    <a class="tile card" href="#/ulohy">
      <span class="ico"><Icon name="puzzle" size={26} /></span>
      <strong>Taktické úlohy</strong>
      <span class="muted">Přes 40 000 úloh z Lichess podle tvého ratingu ({stats.puzzleRating}).</span>
    </a>
    <a class="tile card" href="#/trenink/bourka">
      <span class="ico"><Icon name="clock" size={26} /></span>
      <strong>Bouřka úloh {#if stats.stormBest}<span class="chip">rekord {stats.stormBest}</span>{/if}</strong>
      <span class="muted">3 minuty, co nejvíc úloh. Za chybu −10 s.</span>
    </a>
    <a class="tile card" href="#/trenink/propocet">
      <span class="ico"><Icon name="eye" size={26} /></span>
      <strong>Propočet a vizualizace</strong>
      <span class="muted">Cesta jezdce, tahy naslepo, šachy a braní, kombinace naslepo, kandidátní tahy.</span>
    </a>
  </nav>
  <h2 class="sec">Strategie a zahájení</h2>
  <nav class="tiles" aria-label="Strategie a zahájení">
    <a class="tile card" href="#/trenink/plany">
      <span class="ico"><Icon name="compass" size={26} /></span>
      <strong>Vyber nejlepší plán</strong>
      <span class="muted">Strategické úlohy: ze tří plánů vyber ten správný a zjisti proč.</span>
    </a>
    <a class="tile card" href="#/trenink/typicke">
      <span class="ico"><Icon name="brain" size={26} /></span>
      <strong>Typické pozice</strong>
      <span class="muted">Izolovaný pěšec, opačné rošády, útok na krále… zahraj si je s plánem proti enginu.</span>
    </a>
    <a class="tile card" href="#/trenink/repertoar">
      <span class="ico"><Icon name="book" size={26} /></span>
      <strong>Trenažér zahájení</strong>
      <span class="muted">Opakuj si svůj repertoár. Varianty, které nevíš, se vrací častěji.</span>
    </a>
    <a class="tile card" href="#/trenink/koncovky">
      <span class="ico"><Icon name="crown" size={26} /></span>
      <strong>Koncovky</strong>
      <span class="muted">Dohraj klíčové koncovky proti Stockfishi. Zvládnuto {egSolved}/{ENDGAMES.length}.</span>
    </a>
  </nav>
  <h2 class="sec">Rozbor</h2>
  <nav class="tiles" aria-label="Rozbor">
    <a class="tile card" href="#/trenink/editor">
      <span class="ico"><Icon name="edit" size={26} /></span>
      <strong>Editor pozice a analýza</strong>
      <span class="muted">Postav libovolnou pozici, nech ji ohodnotit enginem nebo si ji zahraj.</span>
    </a>
    <a class="tile card" href="#/trenink/import">
      <span class="ico"><Icon name="upload" size={26} /></span>
      <strong>Moje partie z Lichess / Chess.com</strong>
      <span class="muted">Načti své partie, nech je rozebrat a chyby se uloží do tréninku.</span>
    </a>
    <a class="tile card" href="#/pokrok">
      <span class="ico"><Icon name="chart" size={26} /></span>
      <strong>Můj pokrok</strong>
      <span class="muted">Přesnost, hrubé chyby, slabá témata, odhad ratingu a doporučení.</span>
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
    color: var(--accent);
  }
  .sec {
    font-size: 1rem;
    color: var(--muted);
    margin: 1.2rem 0 0.5rem;
  }
</style>
