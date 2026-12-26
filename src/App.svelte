<script lang="ts">
  import { stopAutoImport } from './lib/autoImport.svelte';
  import { route } from './lib/store.svelte';
  import { updateState } from './lib/pwa.svelte';
  import Home from './views/Home.svelte';
  import Training from './views/Training.svelte';
  import Onboarding from './components/Onboarding.svelte';
  import Lazy from './components/Lazy.svelte';
  import SessionBar from './components/SessionBar.svelte';
  import SegNav from './components/SegNav.svelte';
  import Icon, { type IconName } from './components/Icon.svelte';
  import { settings, stats } from './lib/store.svelte';
  import { initTheme } from './lib/theme';
  import { prefetchEngine } from './lib/prefetchEngine';
  import { onStorageProblem, type StorageProblem } from './lib/kv';
  import { setBadgePart } from './lib/badge';
  import { sayAway } from './lib/online';
  import { dueMistakes } from './lib/training.svelte';

  // číslo na ikoně: kolik chyb čeká na zopakování (přepočítá se při startu a při odchodu z aplikace)
  $effect(() => {
    const upd = () => setBadgePart('due', settings.badgeDue === false ? 0 : dueMistakes().length);
    upd();
    document.addEventListener('visibilitychange', upd);
    return () => document.removeEventListener('visibilitychange', upd);
  });

  // odchod z aplikace: server zase smí posílat upozornění (dokud je hráč u online partie, neposílá je)
  $effect(() => {
    const away = () => {
      if (document.visibilityState === 'hidden') sayAway();
    };
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', away);
    return () => {
      document.removeEventListener('visibilitychange', away);
      window.removeEventListener('pagehide', away);
    };
  });

  /** potíž s ukládáním (plné úložiště) – hráč ji musí vidět, jinak o postup přijde potichu */
  let storageProblem = $state<StorageProblem | null>(null);
  $effect(() => onStorageProblem((k) => (storageProblem = k)));

  initTheme();
  // šachový motor do mezipaměti, až má prohlížeč klid (není součástí instalace – viz lib/prefetchEngine)
  prefetchEngine();

  // obrazovky se načítají až při otevření (menší první načtení); partie a úlohy (i se šachovnicí a rozborem)
  // se navíc stáhnou na pozadí chvíli po startu, ať karty „Hra“ a „Úlohy“ naskočí hned
  const V = {
    Game: () => import('./views/Game.svelte'),
    Puzzles: () => import('./views/Puzzles.svelte'),
    Book: () => import('./views/Book.svelte'),
    Settings: () => import('./views/Settings.svelte'),
    Report: () => import('./views/Report.svelte'),
    Duel: () => import('./views/Duel.svelte'),
    WhatsNew: () => import('./views/WhatsNew.svelte'),
    DeviceCheck: () => import('./views/DeviceCheck.svelte'),
    Online: () => import('./views/Online.svelte'),
    Mistakes: () => import('./views/Mistakes.svelte'),
    GuardDrill: () => import('./views/GuardDrill.svelte'),
    Endgames: () => import('./views/Endgames.svelte'),
    Progress: () => import('./views/Progress.svelte'),
    ImportGames: () => import('./views/ImportGames.svelte'),
    Drills: () => import('./views/Drills.svelte'),
    Storm: () => import('./views/Storm.svelte'),
    PlanPuzzles: () => import('./views/PlanPuzzles.svelte'),
    Typical: () => import('./views/Typical.svelte'),
    OpeningTrainer: () => import('./views/OpeningTrainer.svelte'),
    Editor: () => import('./views/Editor.svelte'),
    FamousGames: () => import('./views/FamousGames.svelte'),
    Glossary: () => import('./views/Glossary.svelte'),
    Evaluation: () => import('./views/Evaluation.svelte'),
    Technique: () => import('./views/Technique.svelte'),
    Defend: () => import('./views/Defend.svelte'),
    GuessMove: () => import('./views/GuessMove.svelte'),
    Woodpecker: () => import('./views/Woodpecker.svelte'),
    Course: () => import('./views/Course.svelte'),
    Diagnostic: () => import('./views/Diagnostic.svelte'),
    OnlineEvent: () => import('./views/OnlineEvent.svelte'),
    Profile: () => import('./views/Profile.svelte'),
    MonthReport: () => import('./views/MonthReport.svelte'),
    HowLevel: () => import('./views/HowLevel.svelte'),
    Path: () => import('./views/Path.svelte'),
    FirstSteps: () => import('./views/FirstSteps.svelte'),
    Archive: () => import('./views/Archive.svelte'),
    ChangedDrill: () => import('./views/ChangedDrill.svelte'),
    TacticOrNot: () => import('./views/TacticOrNot.svelte'),
    FullLine: () => import('./views/FullLine.svelte'),
    ScanDrill: () => import('./views/ScanDrill.svelte'),
    LineEnd: () => import('./views/LineEnd.svelte'),
    Rules: () => import('./views/Rules.svelte'),
    Replay: () => import('./views/Replay.svelte'),
    MasterPlans: () => import('./views/MasterPlans.svelte'),
    Structures: () => import('./views/Structures.svelte'),
    Admin: () => import('./views/Admin.svelte'),
  };

  $effect(() => {
    const t = setTimeout(() => void Promise.all([V.Game(), V.Puzzles()]).catch(() => {}), 2500);
    return () => clearTimeout(t);
  });

  const parts = $derived(route.path.split('?')[0].split('/').filter(Boolean));
  const section = $derived(parts[0] ?? '');
  /** kam která obrazovka patří v dolní liště: pět záložek (Online je část Hrát; profil, pokrok a nastavení část Já) */
  const JA = ['profil', 'pokrok', 'nastaveni', 'problem', 'novinky', 'zarizeni', 'sprava'];
  // automatický rozbor nových partií (lib/autoImport) běží na pozadí; kde hráč potřebuje motor sám
  // (partie, online, cvičení), ustoupí – rozebrané partie zůstanou a zbytek se dodělá příště
  $effect(() => {
    if (section === 'hra' || section === 'online' || section === 'trenink' || section === 'partie') stopAutoImport();
  });
  const navKey = $derived(JA.includes(section) ? 'ja' : section === 'partie' || section === 'online' ? 'hra' : section === 'ulohy' || section === 'kurz' || section === 'cesta' || section === 'prvni-kroky' ? 'trenink' : section);

  const NAV: { href: string; key: string; label: string; icon: IconName }[] = [
    { href: '#/', key: '', label: 'Domů', icon: 'home' },
    { href: '#/hra', key: 'hra', label: 'Hrát', icon: 'knight' },
    { href: '#/trenink', key: 'trenink', label: 'Trénink', icon: 'bolt' },
    { href: '#/knizka', key: 'knizka', label: 'Knížka', icon: 'book' },
    { href: '#/profil', key: 'ja', label: 'Já', icon: 'user' },
  ];
  const PLAY_SEG = [
    { href: '#/hra', key: 'hra', label: 'S počítačem' },
    { href: '#/online', key: 'online', label: 'S kamarádem' },
    { href: '#/partie', key: 'partie', label: 'Moje partie' },
  ];
  const ME_SEG = [
    { href: '#/profil', key: 'profil', label: 'Přehled' },
    { href: '#/pokrok', key: 'pokrok', label: 'Podrobnosti' },
    { href: '#/nastaveni', key: 'nastaveni', label: 'Nastavení' },
  ];
  /** přepínač částí záložky se ukazuje jen na jejích hlavních obrazovkách (ne v rozehrané online partii, měsíční zprávě…) */
  const seg = $derived(
    !parts[1] && (section === 'hra' || section === 'online' || section === 'partie')
      ? { items: PLAY_SEG, label: 'Hrát' }
      : !parts[1] && ME_SEG.some((x) => x.key === section)
        ? { items: ME_SEG, label: 'Já' }
        : null,
  );
</script>

<div class="shell">
  <main>
    {#if updateState.justUpdated}
      <div class="toast" role="status">
        <span>{updateState.justUpdated} <a href="#/novinky" onclick={() => (updateState.justUpdated = '')}>Co je nového →</a></span>
        <button class="link" onclick={() => (updateState.justUpdated = '')}>OK</button>
      </div>
    {/if}
    {#if storageProblem}
      <div class="toast warn" role="alert">
        <span>
          {storageProblem === 'full'
            ? 'Úložiště prohlížeče je plné – poslední změny se neuložily.'
            : 'Ukládání do zařízení se nepovedlo.'}
          <a href="#/nastaveni">Stáhni si zálohu</a> a uvolni místo (třeba smazáním starých partií v Mých partiích).
        </span>
        <button class="link" onclick={() => (storageProblem = null)}>Rozumím</button>
      </div>
    {/if}
    <SessionBar />
    {#if seg}<SegNav items={seg.items} current={section} label={seg.label} />{/if}
    {#key section}
      {#if section === 'hra'}
        <Lazy load={V.Game} />
      {:else if section === 'ulohy'}
        {#key route.path}<Lazy load={V.Puzzles} props={{ daily: parts[1] === 'dnes' }} />{/key}
      {:else if section === 'trenink'}
        {#if parts[1] === 'chyby'}
          <Lazy load={V.Mistakes} />
        {:else if parts[1] === 'strazce'}
          <Lazy load={V.GuardDrill} />
        {:else if parts[1] === 'koncovky'}
          <Lazy load={V.Endgames} props={{ id: parts[2] }} />
        {:else if parts[1] === 'import'}
          <Lazy load={V.ImportGames} props={{ tab: parts[2] }} />
        {:else if parts[1] === 'jetu'}
          <Lazy load={V.TacticOrNot} />
        {:else if parts[1] === 'propocet' && parts[2] === 'varianta'}
          <Lazy load={V.FullLine} />
        {:else if parts[1] === 'propocet' && parts[2] === 'konec'}
          <Lazy load={V.LineEnd} />
        {:else if parts[1] === 'sken'}
          <Lazy load={V.ScanDrill} />
        {:else if parts[1] === 'propocet'}
          {#key parts[2]}<Lazy load={V.Drills} props={{ type: parts[2] }} />{/key}
        {:else if parts[1] === 'bourka'}
          <Lazy load={V.Storm} />
        {:else if parts[1] === 'plany'}
          <Lazy load={V.PlanPuzzles} props={{ theme: parts[2] }} />
        {:else if parts[1] === 'typicke'}
          <Lazy load={V.Typical} />
        {:else if parts[1] === 'najdi-plan'}
          {#key parts[2]}<Lazy load={V.MasterPlans} props={{ structure: parts[2] }} />{/key}
        {:else if parts[1] === 'struktury'}
          <Lazy load={V.Structures} />
        {:else if parts[1] === 'repertoar'}
          {#key parts[2]}<Lazy load={V.OpeningTrainer} props={{ id: parts[2] }} />{/key}
        {:else if parts[1] === 'editor'}
          <Lazy load={V.Editor} />
        {:else if parts[1] === 'hodnoceni'}
          <Lazy load={V.Evaluation} />
        {:else if parts[1] === 'technika'}
          <Lazy load={V.Technique} />
        {:else if parts[1] === 'obrana'}
          <Lazy load={V.Defend} />
        {:else if parts[1] === 'hadej'}
          {#key parts[2]}<Lazy load={V.GuessMove} props={{ id: parts[2] }} />{/key}
        {:else if parts[1] === 'zmena'}
          <Lazy load={V.ChangedDrill} />
        {:else if parts[1] === 'datel'}
          <Lazy load={V.Woodpecker} />
        {:else if parts[1] === 'zasady'}
          <Lazy load={V.Rules} />
        {:else}
          <Training />
        {/if}
      {:else if section === 'kurz'}
        {#if parts[1] === 'test'}
          <Lazy load={V.Diagnostic} />
        {:else}
          {#key parts[1] + (parts[2] ?? '')}<Lazy load={V.Course} props={{ id: parts[1], sub: parts[2] }} />{/key}
        {/if}
      {:else if section === 'partie' && parts[2] === 'zlom'}
        {#key route.path}<Lazy load={V.Replay} props={{ id: parts[1], ply: Number(parts[3]) }} />{/key}
      {:else if section === 'partie'}
        {#key parts[1]}<Lazy load={V.Archive} props={{ id: parts[1] }} />{/key}
      {:else if section === 'profil' && parts[1] === 'mesic'}
        {#key parts[2]}<Lazy load={V.MonthReport} props={{ month: parts[2] }} />{/key}
      {:else if section === 'profil' && parts[1] === 'vypocet'}
        <Lazy load={V.HowLevel} />
      {:else if section === 'profil'}
        <Lazy load={V.Profile} />
      {:else if section === 'prvni-kroky'}
        {#key parts[1]}<Lazy load={V.FirstSteps} props={{ id: parts[1] }} />{/key}
      {:else if section === 'cesta'}
        <Lazy load={V.Path} />
      {:else if section === 'pokrok'}
        <Lazy load={V.Progress} />
      {:else if section === 'knizka'}
        {#if parts[1] === 'partie'}
          {#key parts[2]}<Lazy load={V.FamousGames} props={{ id: parts[2] }} />{/key}
        {:else if parts[1] === 'slovnicek'}
          <Lazy load={V.Glossary} props={{ term: parts[2] }} />
        {:else}
          {#key parts[1]}<Lazy load={V.Book} props={{ id: parts[1] }} />{/key}
        {/if}
      {:else if section === 'online'}
        {#if parts[1] === 'z' && parts[2]}
          {#key parts[2]}<Lazy load={V.OnlineEvent} props={{ id: parts[2].toUpperCase() }} />{/key}
        {:else if parts[1] === 's'}
          {#key parts[2]}<Lazy load={V.Duel} props={{ id: parts[2]?.toUpperCase() }} />{/key}
        {:else if parts[1] === 'p' && parts[2]}
          <!-- pozvánka od kamaráda: přehled Online s kartou „zve tě …“ -->
          <Lazy load={V.Online} props={{ invite: parts[2].toLowerCase() }} />
        {:else}
          {#key parts[1]}<Lazy load={V.Online} props={{ id: parts[1] }} />{/key}
        {/if}
      {:else if section === 'nastaveni'}
        <Lazy load={V.Settings} />
      {:else if section === 'problem'}
        <Lazy load={V.Report} />
      {:else if section === 'novinky'}
        <Lazy load={V.WhatsNew} />
      {:else if section === 'zarizeni'}
        <Lazy load={V.DeviceCheck} />
      {:else if section === 'sprava'}
        <!-- správa hráčů: jen pro správce (klíč ADMIN_KEY), z aplikace se na ni nevede žádný odkaz -->
        <Lazy load={V.Admin} />
      {:else}
        <Home />
      {/if}
    {/key}
  </main>
  <nav class="bottom" aria-label="Navigace">
    {#each NAV as n}
      <a href={n.href} class:active={navKey === n.key} aria-current={navKey === n.key ? 'page' : undefined}>
        <span class="i"><Icon name={n.icon} /></span>
        <span>{n.label}</span>
      </a>
    {/each}
  </nav>
</div>
{#if !settings.onboarded && stats.games + stats.puzzlesSolved === 0}
  <Onboarding />
{/if}
