<script lang="ts">
  // Úvodní průvodce při prvním spuštění: co aplikace umí a jak silně hraješ.
  import Icon, { type IconName } from './Icon.svelte';
  import { settings, saveSettings, stats, go } from '../lib/store.svelte';
  import { setRatedStart } from '../lib/ratedLog.svelte';
  import { modal } from '../lib/modal';
  import { ONBOARD_ALL, onboardRatings } from '../lib/onboarding';
  import LoginPanel from './account/LoginPanel.svelte';
  import Illustration from './Illustration.svelte';
  import type { IllustrationName } from '../content/illustrations';

  const LEVELS = ONBOARD_ALL;

  /** první kroky mají ilustraci (je v offline mezipaměti), další jen ikonu */
  const STEPS: { icon: IconName; ilu?: { name: IllustrationName; alt: string }; title: string; text: string }[] = [
    {
      icon: 'knight',
      ilu: { name: 'pozornost', alt: 'Lupa nad výřezem šachovnice odhaluje nenápadnou hrozbu na nekrytou figuru' },
      title: 'Hra s trenérem',
      text: 'Hraješ proti počítači a trenér ti po každém tahu řekne, co bylo dobře a co ne. **Strážce pozornosti** tě zastaví, když se chystáš udělat hrubou chybu.',
    },
    {
      icon: 'bolt',
      ilu: { name: 'kazdy-den', alt: 'Šachové hodiny vedle kalendáře se zlatě označenými dny tréninku' },
      title: 'Trénink každý den',
      text: 'Taktické úlohy podle tvé úrovně, cvičení propočtu, strategické úlohy a trenažér zahájení. Chyby z tvých partií se ti vrátí jako úlohy.',
    },
    {
      icon: 'book',
      title: 'Knížka a slavné partie',
      text: 'Krátké kapitoly s diagramy a kvízem na konci. Slavné partie mistrů s komentářem – na klíčových místech hádáš tah.',
    },
    {
      icon: 'users',
      title: 'Online s přáteli',
      text: 'Pozvi kamaráda kódem nebo odkazem. Hrát můžete v klidu (tah za den) nebo na hodiny. Partie přátel můžeš i sledovat.',
    },
  ];

  let step = $state(0);
  let level = $state<number | null>(null);
  /** „Už mám účet“: přihlášení místo průvodce (nastavení i postup přijdou s účtem) */
  let loggingIn = $state(false);

  function finish() {
    if (level !== null) {
      const l = LEVELS[level];
      settings.level = l.level;
      // odhady jen tam, kde ještě nejsou data (partie / úlohy); úroveň „Učím se“ sníží i obtížnost úloh
      const r = onboardRatings(l, stats);
      if (r.gameRating !== undefined) setRatedStart('game', r.gameRating, true);
      if (r.puzzleRating !== undefined) setRatedStart('puzzle', r.puzzleRating, true);
    }
    settings.onboarded = true;
    saveSettings();
  }

  function startFirstSteps() {
    finish();
    go('/prvni-kroky');
  }

  function startPlaying() {
    finish();
    go('/hra');
  }
</script>

<div class="overlay ob" role="dialog" aria-modal="true" aria-labelledby="ob-h" use:modal>
  <div class="card box">
    {#if loggingIn}
      <h2 id="ob-h">Přihlášení k účtu</h2>
      <p>Přihlas se jménem a heslem, které sis zvolil na jiném zařízení. Načtou se tvoje data a nastavení.</p>
      <LoginPanel idPrefix="ob-li" />
      <button class="link" onclick={() => (loggingIn = false)}>← Zpět na úvod</button>
    {:else if step === 0}
      <Illustration class="ob-ilu" name="vitej" size={112} eager alt="Jezdec na výřezu šachovnice vedle otevřeného zápisníku, hrnku čaje a rozsvícené lampy" />
      <h2 id="ob-h">Vítej v Šachmatu!</h2>
      <p>Tvůj osobní šachový trenér. Pomůže ti méně přehlížet, lépe počítat a rozumět plánům.</p>
      <p><strong>Jak silně hraješ?</strong> Podle toho nastavím soupeře a úlohy.</p>
      <div class="levels">
        {#each LEVELS as l, i}
          <button class:on={level === i} onclick={() => (level = i)}>
            <strong>{l.label}</strong>
            <span class="muted small">{l.sub}</span>
          </button>
        {/each}
      </div>
      <div class="row">
        {#if level !== null && LEVELS[level].novice}
          <!-- úplný začátečník: žádná prohlídka aplikace, rovnou první kroky s figurami -->
          <button class="primary" onclick={startFirstSteps}>Naučit se tahy figur</button>
        {:else}
          <button class="primary" onclick={() => (step = 1)}>Pokračovat</button>
        {/if}
        <button class="link" onclick={finish}>Přeskočit</button>
      </div>
      <p class="account-link"><button class="link" onclick={() => (loggingIn = true)}>Už mám účet – přihlásit se</button></p>
    {:else}
      {@const s = STEPS[step - 1]}
      {#if s.ilu}
        {#key s.ilu.name}<Illustration class="ob-ilu" name={s.ilu.name} size={140} eager alt={s.ilu.alt} />{/key}
      {:else}
        <div class="ico"><Icon name={s.icon} size={40} /></div>
      {/if}
      <h2 id="ob-h">{s.title}</h2>
      <p>{@html s.text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>
      <div class="dots" aria-hidden="true">
        {#each STEPS as _, i}<span class:on={i === step - 1}></span>{/each}
      </div>
      <div class="row">
        {#if step < STEPS.length}
          <button class="primary" onclick={() => step++}>Dál</button>
          <button class="link" onclick={finish}>Přeskočit</button>
        {:else}
          <button class="primary" onclick={startPlaying}>Zahrát první partii</button>
          <button onclick={finish}>Rozhlédnu se sám</button>
        {/if}
      </div>
      <p class="muted small">Tip: v Nastavení si můžeš vybrat barvy šachovnice, figury i světlý nebo tmavý vzhled.</p>
    {/if}
  </div>
</div>

<style>
  .ob {
    z-index: 60;
  }
  .box {
    max-width: 28rem;
    width: 100%;
    display: grid;
    /* široký obsah (formulář přihlášení) nesmí rozšířit sloupec přes okraj */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
    max-height: 90dvh;
    overflow-y: auto;
  }
  h2 {
    margin: 0;
  }
  p {
    margin: 0;
    line-height: 1.5;
  }
  .levels {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .levels button {
    display: grid;
    justify-items: start;
    justify-content: stretch;
    text-align: left;
    gap: 0.1rem;
  }
  .levels button.on {
    outline: 2px solid var(--accent);
  }
  .row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .ico {
    color: var(--accent);
  }
  .box :global(.ob-ilu) {
    justify-self: center;
  }
  .dots {
    display: flex;
    gap: 0.35rem;
  }
  .dots span {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--panel-2);
  }
  .dots span.on {
    background: var(--accent);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .account-link {
    border-top: 1px solid var(--line);
    padding-top: 0.4rem;
  }
</style>
