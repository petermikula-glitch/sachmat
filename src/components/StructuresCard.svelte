<script lang="ts">
  // Karta v profilu: ve kterých pěšcových strukturách hráč hraje nejčastěji (podrobně v #/trenink/struktury).
  import { archive } from '../lib/archive.svelte';
  import { summarizeCached, scoreText, MIN_GAMES } from '../lib/structures';
  import { STRUCTURES } from '../content/structures';
  import { gamesWord } from '../lib/archiveList';

  // přepočítá se jen při změně archivu (mezipaměť podle id partií)
  const sum = $derived(summarizeCached(archive));
  const top = $derived(sum.rows.slice(0, 3));
</script>

<div class="card structs">
  <h2>Moje typické pozice</h2>
  {#if sum.usable < MIN_GAMES || !top.length}
    <p class="muted small">
      Až budeš mít v Mých partiích aspoň {MIN_GAMES} partií delších než 12 tahů, ukážu ti, ve kterých pěšcových strukturách hraješ
      nejčastěji a jaké plány se v nich hodí. Zatím jich tam je {sum.usable}.
    </p>
    <p class="small"><a href="#/trenink/import">Přidat partie z Lichess nebo Chess.com</a> · <a href="#/hra">Zahrát partii</a></p>
  {:else}
    <p>
      Nejčastěji hraješ pozice typu <strong>{STRUCTURES[top[0].id].name}</strong>
      ({gamesWord(top[0].games)}, výsledky {scoreText(top[0])}).
    </p>
    {#if top.length > 1}
      <ul class="muted small">
        {#each top.slice(1) as r}
          <li>{STRUCTURES[r.id].name}: {gamesWord(r.games)}, {scoreText(r)}</li>
        {/each}
      </ul>
    {/if}
    <a class="more" href="#/trenink/struktury">Plány a tvoje partie →</a>
  {/if}
</div>

<style>
  h2 {
    margin: 0 0 0.4rem;
  }
  p {
    margin: 0 0 0.4rem;
  }
  ul {
    margin: 0 0 0.4rem;
    padding-left: 1.1rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
