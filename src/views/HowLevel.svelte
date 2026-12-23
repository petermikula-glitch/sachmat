<script lang="ts">
  // „Jak se to počítá“: z čeho je odhad síly, proč je to rozsah a co se do něj nepočítá.
  import { OUTSIDE_MIN_GAMES } from '../lib/outsideRating';
  import { levelInput } from '../lib/profileData.svelte';
  import { estimateRating, puzzleOffset, PUZZLE_OFFSET_SD, BOT_SCALE_SD } from '../lib/level';
  import { stats } from '../lib/store.svelte';

  const input = $derived(levelInput());
  const est = $derived(estimateRating(input));
  const r10 = (v: number) => Math.round(v / 10) * 10;
  const src = (id: string) => est.sources.find((s) => s.id === id);
  const games = $derived(src('games'));
  const puzzles = $derived(src('puzzles'));
  const test = $derived(src('test'));
  const outside = $derived(src('outside'));
</script>

<section class="how">
  <p class="small"><a href="#/profil">← Profil</a></p>
  <h1>Jak se počítá odhad síly</h1>

  <div class="card">
    {#if est.confidence === 0}
      <p><strong>Zatím žádný odhad nemám.</strong> Potřebuju aspoň jedno z toho: vstupní test, tři měřené partie nebo deset úloh naslepo.</p>
    {:else}
      <p>
        Tvůj odhad: <strong>{est.lo}–{est.hi}</strong>, nejspíš kolem {est.rating}. Je to rozsah, ve kterém tvoje síla s pravděpodobností
        asi 90 % leží.
      </p>
    {/if}
    <p>
      Číslo je na <strong>stupnici Lichess (rapid)</strong> – tedy zhruba rating, který bys měl v partiích 10 až 15 minut na Lichess. Není to
      ELO ČR ani FIDE; ta bývají u stejného hráče nižší.
    </p>
  </div>

  <div class="card">
    <h2>Z čeho se odhad skládá</h2>
    <p>Počítají se jen výkony bez pomoci. Každý zdroj dá vlastní odhad a k němu nejistotu; přesnější zdroj váží víc.</p>
    <dl>
      <dt>Rating z Lichess nebo Chess.com</dt>
      <dd data-testid="how-outside">
        {#if outside}{outside.label}: {outside.n} partií, to odpovídá síle kolem {r10(outside.mid)} ± {r10(1.64 * outside.sd)}.{:else}Zatím nemám. Zadej
          své jméno v <a href="#/trenink/import">Rozboru partií odjinud</a> – stačí veřejné jméno, žádné heslo.{/if}
        Je to jediný zdroj ze skutečných partií proti lidem, proto má největší váhu. Beru rapid, jinak klasické tempo nebo blesk, a aspoň
        {OUTSIDE_MIN_GAMES} partií. Rapid z Lichess je přímo stupnice odhadu; ostatní tempa a Chess.com převádím podle změřených rozdílů mezi hráči – blesk bývá
        níž, klasické tempo výš, Chess.com níž (u nízkých ratingů i o několik set bodů). Rozdíl se hráč od hráče liší, proto mají širší rozsah. Údaj se obnovuje jednou denně.
      </dd>
      <dt>Měřené partie</dt>
      <dd>
        {#if games}Započítáno {games.n}: rating z partií {stats.gameRating}, s nejistotou ± {r10(1.64 * games.sd)}.{:else}Zatím se nepočítají – je potřeba aspoň
          tři (máš {input.ratedGames}).{/if}
        Měřená partie je partie naostro s pevnými pravidly: barvu losuje aplikace, hraje se na čas a soupeře navrhuje aplikace podle tvé síly
        (můžeš o úroveň níž nebo výš). Kdyby sis podmínky vybíral sám, rating by měřil hlavně ten výběr. Rating se mění po každé partii podle
        síly soupeře a výsledku; od tvého druhého tahu je vzdání i opuštění partie prohra. Soupeři v aplikaci zatím nejsou změření proti lidem, jen mezi sebou – proto
        má tenhle zdroj velkou nejistotu (± {r10(1.64 * BOT_SCALE_SD)} navíc) a odhadem hýbe málo.
      </dd>
      <dt>Úlohy naslepo</dt>
      <dd>
        {#if puzzles}Započítáno {puzzles.n}: rating úloh {stats.puzzleRating}, to odpovídá síle kolem {r10(puzzles.mid)} ± {r10(1.64 * puzzles.sd)}.{:else}Zatím
          se nepočítají – je potřeba aspoň deset (máš {input.puzzlesDone}).{/if}
        Rating úloh bývá vyšší než síla v partii: nad úlohou máš čas a víš, že v pozici něco je. Odečítám proto {puzzleOffset(stats.puzzleRating)} bodů – tolik vychází průměrně u hráčů s tvým ratingem úloh (změřeno na 2 773 hráčích Lichess; u slabších je rozdíl kolem 190, u nejsilnějších přes 450). U každého
        hráče je ten rozdíl jiný (± {r10(1.64 * PUZZLE_OFFSET_SD)}), a tahle nejistota nezmizí, ani když vyřešíš tisíc úloh.
      </dd>
      <dt>Vstupní a kontrolní test</dt>
      <dd>
        {#if test}Poslední test: síla kolem {r10(test.mid)} ± {r10(1.64 * test.sd)}.{:else}Zatím žádný. <a href="#/kurz/test">Udělat test</a>.{/if}
        Test se ti přizpůsobuje (po vyřešené úloze těžší, po chybě lehčí) a měří na stupnici ratingu úloh, takže se převádí stejně jako úlohy. Má
        nejvýš 18 úloh, proto je hrubší než stovky úloh z tréninku – hodí se hlavně na začátku.
      </dd>
    </dl>
  </div>

  <div class="card">
    <h2>Co se nepočítá</h2>
    <ul>
      <li>Partie s trenérem (rady, varování, vracení tahů) a tréninkové partie naostro s volnými podmínkami.</li>
      <li>Úlohy na zvolené téma, opakované úlohy a úlohy v režimu procvičování.</li>
      <li>Cvičení, kvízy a čtení – ty tě učí, ale sílu neměří.</li>
    </ul>
    <p>V hodnocené úloze se nápověda, ukázané řešení a přeskočení počítají jako nevyřešená.</p>
  </div>

  <div class="card">
    <h2>Proč rozsah, a ne jedno číslo</h2>
    <p>
      Jedno číslo by tvrdilo víc, než vím. Rozsah se zužuje s každou měřenou partií a úlohou naslepo. Úplně úzký ale nebude, dokud nebudou
      soupeři změření proti skutečným hráčům nebo dokud si nepřipojíš účet z Lichess – na obojím se pracuje.
    </p>
    <p>
      Změnu v čase hlásím jako zlepšení, až když je větší než běžné kolísání. Menší posun nahoru nebo dolů neznamená nic – stejný hráč má
      jeden týden lepší výsledky a druhý horší.
    </p>
  </div>
</section>

<style>
  .how {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
  }
  dl {
    margin: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  dt {
    font-weight: 700;
    margin-top: 0.4rem;
  }
  dd {
    margin: 0;
  }
  ul {
    margin: 0.3rem 0;
    padding-left: 1.2rem;
  }
</style>
