<script lang="ts">
  import WhyAsk from '../components/WhyAsk.svelte';
  import { onDestroy } from 'svelte';
  import { untrack } from 'svelte';
  import BlindSpotCard from '../components/BlindSpotCard.svelte';
  import { plural, count, dny } from '../lib/plural';
  import WeekCard from '../components/WeekCard.svelte';
  import WeekReport from '../components/WeekReport.svelte';
  import { importState, checkNewGames } from '../lib/importCheck.svelte';
  import { autoImport, runAutoImport } from '../lib/autoImport.svelte';
  import { course } from '../lib/course.svelte';
  import { retestDue, DIAG_MINUTES } from '../lib/courseutil';
  import { unseenWeekReport } from '../lib/weekReportState';
  import { stats, today, streak, settings, saveSettings } from '../lib/store.svelte';
  import { BOOK_INDEX } from '../content/contentIndex';
  import { planProgress, PLAN_LENGTHS, type PlanLength } from '../lib/plan';
  import { todayPlan, startSession, session, stepHint, canSwap, swapTodayStep, daySummary } from '../lib/todayPlan.svelte';
  import { levelInput, snapshotProfile, playerName } from '../lib/profileData.svelte';
  import { estimateRating, tierLabel, tierOf, tierBadge } from '../lib/level';
  import { initMilestones, newMilestones, markMilestonesSeen } from '../lib/milestonesState.svelte';
  import { milestoneImage } from '../lib/milestones';
  import InstallCard from '../components/InstallCard.svelte';
  import JournalCard from '../components/JournalCard.svelte';
  import Icon from '../components/Icon.svelte';
  import Illustration from '../components/Illustration.svelte';
  import { dailyPuzzle, type Puzzle } from '../content/puzzles';
  import { tryMove } from '../lib/chessutil';
  import { help, evaluateHelp, dismissHelpNotice, undoHelpNotice, cycle } from '../lib/teacher.svelte';
  import { HELP_LEVELS, cycleDue } from '../lib/teacher';
  import { monthNoticeNow } from '../lib/coachProgress.svelte';
  import { monthName } from '../lib/monthReport';
  import { account, wipeHere } from '../lib/account.svelte';

  const days = $derived(streak());
  const R = 34;
  const CIRC = 2 * Math.PI * R;

  // malá šachovnice (chessground) se načte až spolu s úlohou dne – první vykreslení úvodu nezdržuje
  let daily = $state<{ p: Puzzle; fen: string; Board: typeof import('../components/Board.svelte').default } | null>(null);
  const dailyDone = $derived(stats.dailyDone.includes(today()));
  Promise.all([dailyPuzzle(today()), import('../components/Board.svelte')]).then(([p, { default: Board }]) => {
    const r = p.pre ? tryMove(p.fen, p.pre) : null;
    daily = { p, fen: r ? r.chess.fen() : p.fen, Board };
  });

  const day = $derived(stats.days[today()] ?? { puzzles: 0, games: 0 });
  const nextChapter = $derived(BOOK_INDEX.find((c) => !stats.chaptersRead.includes(c.id)));
  const avgAcc = $derived(stats.accuracyGames ? Math.round(stats.accuracySum / stats.accuracyGames) : null);
  const hasGame = (() => {
    try {
      const g = JSON.parse(localStorage.getItem('sachmat.game') ?? 'null');
      return g && !g.result && g.moves.length > 0;
    } catch {
      return false;
    }
  })();
  const plan = $derived(todayPlan());
  const steps = $derived(plan.steps);
  const extra = $derived(plan.extra && plan.extra.done < plan.extra.goal ? plan.extra : undefined);
  const minutesWord = (n: number) => plural(n, 'minutu', 'minuty', 'minut');
  function setLength(v: string) {
    settings.planMinutes = (v === 'auto' ? 'auto' : Number(v)) as PlanLength;
    saveSettings();
  }

  // zapamatovaný účet na Lichess / Chess.com: jednou denně zjistit nové partie (na pozadí)
  // … a nové partie rovnou rozebrat (nejvýš dvě denně). Rozbor běží dál i po odchodu z této obrazovky;
  // přeruší ho až vstup tam, kde je motor potřeba pro hráče (partie, cvičení) – hlídá App.svelte.
  void checkNewGames().then((n) => {
    if (n > 0) autoTimer = setTimeout(() => void runAutoImport(), 2500);
  });
  let autoTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(autoTimer));

  // profil: týdenní záznam vývoje + úroveň do záhlaví
  snapshotProfile();
  const strength = $derived(estimateRating(levelInput()));
  const tier = $derived(tierOf(strength.rating));
  const tierName = $derived(tierLabel(strength));
  const name = playerName();

  function runSession() {
    const href = startSession(steps);
    if (href) location.hash = href.slice(1);
  }
  const progress = $derived(planProgress(steps));
  // kolečko plánu se po otevření plynule doplní od nuly (a dál sleduje skutečný stav)
  let ringShown = $state(0);
  $effect(() => {
    const p = progress;
    const id = requestAnimationFrame(() => (ringShown = p));
    return () => cancelAnimationFrame(id);
  });
  // Kroky splněné od poslední návštěvy úvodní obrazovky: jejich zatržítko poskočí (jednou – pamatuje si to jen tato relace).
  const SEEN_DONE = 'sachmat.planDoneSeen';
  let freshDone = $state<string[]>([]);
  $effect(() => {
    const day = today();
    const done = steps.filter((x) => x.done >= x.goal).map((x) => x.id);
    let seen: string[] = [];
    try {
      const raw = JSON.parse(sessionStorage.getItem(SEEN_DONE) ?? 'null') as { day: string; ids: string[] } | null;
      if (raw?.day === day && Array.isArray(raw.ids)) seen = raw.ids;
      // první otevření v relaci nic neslaví – jen si zapamatuje výchozí stav
      else {
        sessionStorage.setItem(SEEN_DONE, JSON.stringify({ day, ids: done }));
        return;
      }
      const fresh = done.filter((id) => !seen.includes(id));
      if (fresh.length) {
        freshDone = fresh;
        sessionStorage.setItem(SEEN_DONE, JSON.stringify({ day, ids: done }));
      }
    } catch {
      /* bez úložiště relace se nic neanimuje */
    }
  });
  /** krok plánu, který je právě na řadě (je rozbalený, dokud si hráč nerozbalí jiný) */
  const nextStepId = $derived(steps.find((x) => x.done < x.goal)?.id);
  /** krok, který si hráč rozbalil sám (null = ten na řadě, '' = žádný) */
  let opened = $state<string | null>(null);
  const openId = $derived(opened ?? nextStepId ?? '');
  /** splněné kroky se od tří sbalí do jednoho řádku, ať seznam nezabírá celou obrazovku (čerstvě splněný zůstane vidět) */
  const doneCount = $derived(steps.filter((x) => x.done >= x.goal).length);
  let showDone = $state(false);
  const foldDone = $derived(doneCount >= 2 && doneCount < steps.length && !showDone);
  /** shrnutí dne po splněném plánu */
  const summaryLines = $derived(progress >= 1 ? daySummary() : []);
  function swap(id: string) {
    if (swapTodayStep(id)) opened = id;
  }
  /** nejvýš jedno upozornění najednou – podle důležitosti */
  // učitel: podle posledních partií s trenérem ubere pomoc, nebo navrhne ji vrátit
  // odhad síly je potřeba kvůli výchozí míře pomoci pro pokročilé
  evaluateHelp(untrack(() => (strength.confidence > 0 ? strength.rating : null)));
  /** měsíc, za který je nepřečtená měsíční zpráva (jen v prvních dnech nového měsíce) */
  const monthReport = $derived(monthNoticeNow());
  // medaile: při prvním spuštění se dřív získané neohlašují zpětně (viz firstRunSeen)
  initMilestones();
  const medals = $derived(newMilestones());
  const moreMedals = (n: number) => (n <= 0 ? '' : n === 1 ? 'Přibyla i jedna další. ' : n < 5 ? `Přibyly i ${n} další. ` : `Přibylo i ${n} dalších. `);
  // pořadí: nové partie, pomoc, zprávy (týden, měsíc), nová medaile (jedním ťuknutím pryč, proto před dlouhodobými
  // výzvami), konec měsíčního plánu, kontrolní test
  const notice = $derived<'games' | 'help' | 'report' | 'month' | 'medal' | 'cycle' | 'retest' | null>(
    importState.fresh
      ? 'games'
      : help.notice
        ? 'help'
        : unseenWeekReport(today())
          ? 'report'
          : monthReport
            ? 'month'
            : medals.length
              ? 'medal'
              : cycleDue(cycle.current, today())
              ? 'cycle'
              : retestDue(course, today())
                ? 'retest'
                : null,
  );
  let moreOpen = $state(false);
  /** zařízení odhlášené odjinud: smazat z něj data (cizí počítač) */
  let wiping = $state(false);
  async function wipeSignedOut() {
    if (!confirm('Smazat z tohoto zařízení všechna data aplikace? V účtu zůstane, co se do něj stihlo uložit.')) return;
    wiping = true;
    await wipeHere();
  }
  const minutesLeft = $derived(steps.filter((s) => s.done < s.goal).reduce((a, s) => a + s.minutes, 0));

  const greeting = (() => {
    const h = new Date().getHours();
    return h < 5 ? 'Dobrou noc' : h < 10 ? 'Dobré ráno' : h < 18 ? 'Dobrý den' : 'Dobrý večer';
  })();
</script>

<section class="home">
  <header class="hero">
    <div class="hero-text">
      <h1>{greeting}{name ? `, ${name}` : ''}</h1>
      <span class="streak" class:off={!days}>
        <Icon name="flame" size={18} />
        {days ? `${days} ${dny(days)} v řadě` : 'Začni dnes sérii tréninku'}
      </span>
      <a class="lvl" href="#/profil"
        ><Illustration name={tierBadge(tierName ? tier.index : 0)} size={24} decorative />{#if tierName}Úroveň: <strong>{tierName.name}</strong>{:else}<strong>Zjisti svou úroveň</strong>{/if} →</a
      >
    </div>
    <div class="ring" title="Dnešní plán">
      <svg viewBox="0 0 80 80" width="76" height="76" role="img" aria-label="Dnešní plán splněn na {Math.round(progress * 100)} %">
        <circle cx="40" cy="40" r={R} class="track" />
        <circle
          cx="40"
          cy="40"
          r={R}
          class="fill"
          class:full={progress >= 1}
          class:empty={progress <= 0}
          stroke-dasharray="{CIRC * ringShown} {CIRC}"
          transform="rotate(-90 40 40)"
        />
        <text x="40" y="45" text-anchor="middle">{Math.round(progress * 100)}%</text>
      </svg>
    </div>
  </header>

  {#if account.expired}
    <div class="card resume account-notice" role="alert">
      <Illustration name="odhlaseno" size={64} decorative />
      <span class="grow">
        <strong>Toto zařízení bylo odhlášeno.</strong>
        <span class="muted small">Přihlas se znovu, nebo smaž data z tohoto zařízení.</span>
        <span class="row">
          <a class="button small-btn primary" href="#/nastaveni">Přihlásit se</a>
          <button class="small-btn" onclick={wipeSignedOut} disabled={wiping}>{wiping ? 'Mažu…' : 'Smazat data'}</button>
        </span>
      </span>
    </div>
  {:else if account.login && account.mustChangePassword}
    <a class="card resume account-notice" href="#/nastaveni">
      <span class="ico"><Icon name="shield" size={24} /></span>
      <span class="grow">
        <strong>Zvol si vlastní heslo</strong>
        <span class="muted small">Přihlásil ses dočasným heslem od správce. Nastav si nové v Nastavení → Účet.</span>
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {/if}

  <InstallCard />

  {#if hasGame}
    <a class="card resume" href="#/hra">
      <span class="ico"><Icon name="knight" size={24} /></span>
      <span class="grow"><strong>Pokračovat v partii</strong><span class="muted small">Rozehraná partie s trenérem na tebe čeká.</span></span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {/if}

  <div class="card plan">
    <h2>
      {progress >= 1 ? 'Dnešní plán splněn! 🎉' : 'Tvůj plán na dnes'}
      {#if progress > 0 && progress < 1}<span class="chip">zbývá ≈ {minutesLeft} min</span>{/if}
    </h2>
    <div class="planhead">
      <p class="muted small summary">{plan.summary}</p>
      <select class="len" aria-label="Délka plánu" value={String(settings.planMinutes ?? 'auto')} onchange={(e) => setLength(e.currentTarget.value)}>
        {#each PLAN_LENGTHS as l (l)}<option value={String(l)}>{l === 'auto' ? 'Auto' : `${l} min`}</option>{/each}
      </select>
    </div>
    {#if progress >= 1}
      <!-- místo tlačítka „Spustit“ (plán je hotový) – obrazovka se tím neprodlouží -->
      <Illustration class="done-ilu" name="plan-splnen" size={96} alt="Král s vavřínovým věncem na šachovnici, kolem zlaté konfety" />
    {:else}
      <button class="primary run" onclick={runSession}>▶ {progress > 0 || session.on ? 'Pokračovat v tréninku' : 'Spustit dnešní trénink'}</button>
      <p class="muted small runhint">Provedu tě kroky jeden po druhém. Můžeš si ale vybrat i sám.</p>
    {/if}
    {#if summaryLines.length}
      <ul class="daysum" data-testid="day-summary">
        {#each summaryLines as l (l)}<li>{l}</li>{/each}
      </ul>
    {/if}
    {#if doneCount >= 2 && doneCount < steps.length}
      <button class="link donesum" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
        ✓ {doneCount} {plural(doneCount, 'krok hotov', 'kroky hotové', 'kroků hotovo')} · {showDone ? 'skrýt' : 'ukázat'}
      </button>
    {/if}
    <ol class="steps">
      {#each steps as s (s.id)}
        {@const isDone = s.done >= s.goal}
        {@const exp = !isDone && s.id === openId}
        <li class:done={isDone} class:fresh={freshDone.includes(s.id)} class:folded={isDone && foldDone && !freshDone.includes(s.id)} class:open={exp}>
          <div class="line">
            <a href={s.href}>
              <span class="check">{isDone ? '✓' : ''}</span>
              <span class="txt">
                <strong>{s.label}</strong>
                <!-- zdůvodnění jen u rozbaleného kroku – ostatní stačí jedním řádkem -->
                {#if exp}<span class="muted small">{s.why}</span>{/if}
              </span>
              <span class="meta muted small">{s.goal > 1 ? `${s.done}/${s.goal}` : `≈ ${s.minutes} min`}</span>
            </a>
            {#if !isDone}
              <button class="more" aria-expanded={exp} aria-label="Podrobnosti kroku: {s.label}" onclick={() => (opened = exp ? '' : s.id)}>{exp ? '▴' : '▾'}</button>
            {/if}
          </div>
          {#if s.goal > 1}<progress max={s.goal} value={s.done}></progress>{/if}
          {#if exp}
            <div class="detail" data-testid="step-detail">
              <p class="muted small">
                {#if s.goal > 1}<strong>Hotovo {s.done} z {s.goal}, zbývá {s.goal - s.done}.</strong>{' '}{/if}{stepHint(s)}
              </p>
              {#if canSwap(plan, s.id)}
                <button class="link swap" onclick={() => swap(s.id)}>↻ Dnes raději něco jiného</button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    {#if progress >= 1 && extra}
      <!-- tichá nabídka navíc: jeden krok z další největší potřeby -->
      <a class="extra" href={extra.href}>
        <span class="txt">
          <span class="muted small">Ještě {extra.minutes} {minutesWord(extra.minutes)}?</span>
          <strong>{extra.label}</strong>
        </span>
        <span class="go" aria-hidden="true">→</span>
      </a>
    {/if}
  </div>

  <!-- deník přehlédnutí: jedna otázka k nejnovější chybě z partie -->
  <WhyAsk />

  {#if autoImport.running || autoImport.games}
    <a class="card resume" href={autoImport.running ? '#/trenink/import' : '#/trenink/chyby'} data-testid="auto-import">
      <span class="ico"><Icon name="upload" size={24} /></span>
      <span class="grow">
        {#if autoImport.running}
          <strong>Rozebírám tvé nové partie{autoImport.total ? ` (${autoImport.at} z ${autoImport.total})` : ''}…</strong>
          <span class="muted small">Běží samo na pozadí, {Math.round(autoImport.progress * 100)} %. Chyby uložím do Mých chyb.</span>
        {:else}
          <strong>{count(autoImport.games, 'partie rozebrána', 'partie rozebrány', 'partií rozebráno')} z {importState.platform === 'chesscom' ? 'Chess.com' : 'Lichess'}</strong>
          <span class="muted small">
            {autoImport.saved ? `${count(autoImport.saved, 'tvoje chyba čeká', 'tvoje chyby čekají', 'tvých chyb čeká')} jako úloha – „tady jsi něco přehlédl“.` : 'Žádnou větší chybu jsem v nich nenašel. 👏'}
          </span>
        {/if}
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {:else if notice === 'games'}
    {@const fresh = importState.fresh ?? 0}
    <a class="card resume" href="#/trenink/import">
      <span class="ico"><Icon name="upload" size={24} /></span>
      <span class="grow">
        <strong>{count(fresh, 'nová partie', 'nové partie', 'nových partií')} na {importState.platform === 'chesscom' ? 'Chess.com' : 'Lichess'}</strong>
        <span class="muted small">Rozeber je s trenérem – chyby se uloží do Mých chyb.</span>
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {:else if notice === 'report'}
    <a class="card resume" href="#/profil">
      <span class="ico"><Icon name="cap" size={24} /></span>
      <span class="grow">
        <strong>Trenér ti napsal zprávu za minulý týden</strong>
        <span class="muted small">Co se povedlo, kde chybuješ a tři úkoly na tento týden.</span>
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {:else if notice === 'month' && monthReport}
    <a class="card resume month-notice" href="#/profil/mesic/{monthReport}">
      <span class="ico"><Icon name="chart" size={24} /></span>
      <span class="grow">
        <strong>Měsíční zpráva: {monthName(monthReport)}</strong>
        <span class="muted small">Jak se změnily chyby v partiích, co z tréninku pomáhá a na co se zaměřit tento měsíc.</span>
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {:else if notice === 'help' && help.notice}
    {@const n = help.notice}
    <div class="card resume help-notice" role="status">
      <span class="ico"><Icon name="shield" size={24} /></span>
      <span class="grow">
        {#if n.kind === 'down'}
          <strong>Ubral jsem ti pomoc: {HELP_LEVELS[n.to].name.toLowerCase()}</strong>
          <span class="muted small"
            >{n.why === 'strength' ? `Podle odhadu síly (kolem ${strength.rating}) už nepotřebuješ, aby se tě trenér ptal na každou hrozbu.` : 'Posledních pět partií s trenérem šlo skoro bez hrubých chyb.'}
            {HELP_LEVELS[n.to].text}</span
          >
        {:else if n.kind === 'up'}
          <strong>Hrubé chyby se vracejí</strong>
          <span class="muted small">V posledních partiích jich bylo víc. Chceš zpátky víc pomoci ({HELP_LEVELS[n.to].name.toLowerCase()})?</span>
        {:else}
          <strong>Zkus partii naostro</strong>
          <span class="muted small">Hraješ s nejmenší pomocí a hrubé chyby skoro nejsou. Je čas vyzkoušet partii bez trenéra.</span>
        {/if}
        <span class="row">
          {#if n.kind === 'down'}<button class="small-btn" onclick={undoHelpNotice}>Vrátit zpět</button>{/if}
          {#if n.kind === 'up'}<button class="small-btn primary" onclick={undoHelpNotice}>Vrátit pomoc</button>{/if}
          {#if n.kind === 'real'}<a class="button small-btn primary" href="#/hra?rezim=naostro" onclick={dismissHelpNotice}>Hrát naostro</a>{/if}
          <button class="small-btn" onclick={dismissHelpNotice}>{n.kind === 'down' ? 'Rozumím' : 'Teď ne'}</button>
        </span>
      </span>
    </div>
  {:else if notice === 'medal' && medals[0]}
    {@const m = medals[0]}
    <div class="card resume medal-notice" role="status">
      <Illustration name={milestoneImage(m.id)} size={56} decorative />
      <span class="grow">
        <strong>Nová medaile: {m.title}</strong>
        <span class="muted small">{moreMedals(medals.length - 1)}Všechny medaile najdeš v profilu.</span>
        <span class="row">
          <a class="button small-btn primary" href="#/profil" onclick={() => markMilestonesSeen()}>Zobrazit v profilu</a>
          <button class="small-btn" onclick={() => markMilestonesSeen()}>Rozumím</button>
        </span>
      </span>
    </div>
  {:else if notice === 'cycle' && cycle.current}
    <a class="card resume" href="#/kurz/test">
      <span class="ico"><Icon name="target" size={24} /></span>
      <span class="grow">
        <strong>Měsíc se zaměřením „{cycle.current.label}“ je za tebou</strong>
        <span class="muted small">Kontrolní test ukáže, jestli se to zlepšilo, a pak vybereme zaměření na další měsíc.</span>
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {:else if notice === 'retest'}
    <a class="card resume" href="#/kurz/test">
      <span class="ico"><Icon name="target" size={24} /></span>
      <span class="grow">
        <strong>Čas na kontrolní test</strong>
        <span class="muted small">Od posledního testu uplynuly čtyři týdny. Asi {DIAG_MINUTES} minut s novými úlohami ukáže, co se zlepšilo a co ne.</span>
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {/if}

  {#if daily}
    <a class="card daily" href="#/ulohy/dnes">
      <div class="mini"><daily.Board fen={daily.fen} orientation={daily.fen.split(' ')[1] === 'w' ? 'white' : 'black'} coordinates={false} /></div>
      <span class="grow">
        <strong>Taktika dne {#if dailyDone}<span class="ok">✓</span>{/if}</strong>
        <span class="muted small">
          {dailyDone ? 'Vyřešeno. Zítra bude nová.' : `Hraje ${daily.fen.split(' ')[1] === 'w' ? 'bílý' : 'černý'} · obtížnost ${daily.p.rating}`}
        </span>
      </span>
      <span class="go" aria-hidden="true">→</span>
    </a>
  {/if}

  <WeekCard compact />

  <!-- Méně časté karty jsou sbalené, ať úvodní obrazovka zůstane krátká: jedna hlavní akce a pár karet. -->
  <details class="more-cards" bind:open={moreOpen}>
    <summary>Další: slepé místo, deník, čísla</summary>
    <div class="more-body">
      <BlindSpotCard skipFilter={steps.find((s) => s.id === 'ulohy')?.href.split('filtr=')[1]} />
      <JournalCard active={day.puzzles + day.games + (day.drills ?? 0) + (day.reading ?? 0) > 0} />
      <WeekReport auto />
      <a class="card summary" href="#/profil">
        <dl>
          <div><dt>Rating úloh</dt><dd>{stats.puzzleRating}</dd></div>
          <div><dt>Rating partií</dt><dd>{stats.ratedGames ? stats.gameRating : '–'}</dd></div>
          <div><dt>Přesnost</dt><dd>{avgAcc !== null ? avgAcc + ' %' : '–'}</dd></div>
        </dl>
        <span class="more">Můj profil →</span>
      </a>
    </div>
  </details>
</section>

<style>
  .lvl {
    font-size: var(--fs-sm);
    color: var(--text);
    text-decoration: none;
    min-block-size: 32px;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .lvl strong {
    color: var(--accent);
  }
  .run {
    width: 100%;
    margin-top: 0.2rem;
  }
  .plan :global(.done-ilu) {
    margin: -0.2rem auto 0.3rem;
  }
  .runhint {
    margin: 0.3rem 0 0.2rem;
  }
  .home {
    display: grid;
    gap: 1rem;
    max-width: 52rem;
    margin: 0 auto;
  }
  /* iPad na šířku a počítač: plán vlevo, ostatní karty vpravo */
  @media (min-width: 1000px) {
    .home {
      max-width: 70rem;
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
      grid-auto-flow: dense;
      align-items: start;
    }
    .home > :global(*) {
      grid-column: 2;
    }
    .home > .hero {
      grid-column: 1 / -1;
    }
    .home > .plan {
      grid-column: 1;
      grid-row: span 6;
    }
  }
  .hero {
    position: relative;
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.8rem 1rem;
    border-radius: calc(var(--radius) + 4px);
    background:
      radial-gradient(120% 140% at 100% 0%, color-mix(in srgb, var(--accent) 28%, transparent) 0%, transparent 55%),
      linear-gradient(135deg, var(--panel) 0%, var(--panel-2) 100%);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  .hero::after {
    /* jemný šachovnicový vzor v rohu */
    content: '';
    position: absolute;
    right: -30px;
    bottom: -30px;
    width: 160px;
    height: 160px;
    background: conic-gradient(var(--text) 25%, transparent 0 50%, var(--text) 0 75%, transparent 0) 0 0 / 40px 40px;
    opacity: 0.05;
    transform: rotate(12deg);
    pointer-events: none;
  }
  .hero-text {
    flex: 1;
    display: grid;
    gap: 0.25rem;
    justify-items: start;
  }
  .hero h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.4rem, 5.5vw, 1.8rem);
    line-height: 1.1;
  }
  h2 {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0 0 0.6rem;
    font-size: var(--fs-md);
  }
  .planhead {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    margin: -0.3rem 0 0.6rem;
  }
  .summary {
    flex: 1;
    margin: 0;
    min-width: 0;
  }
  select.len {
    flex: none;
    inline-size: auto;
    padding: 0.15rem 0.4rem;
    font-size: var(--fs-sm);
  }
  .extra {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    margin-top: 0.5rem;
    padding: 0.5rem 0.6rem;
    border: 1px dashed var(--line);
    border-radius: 10px;
    color: inherit;
    text-decoration: none;
  }
  .extra:hover,
  .extra:focus-visible {
    background: var(--panel-2);
  }
  .steps {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.2rem;
  }
  .steps li {
    border-radius: 10px;
  }
  .steps li.folded {
    display: none;
  }
  .steps li.open {
    background: color-mix(in srgb, var(--accent) 7%, transparent);
  }
  .line {
    display: flex;
    align-items: stretch;
  }
  .line a {
    flex: 1;
    min-width: 0;
  }
  .more {
    flex: none;
    min-inline-size: 44px;
    min-block-size: 44px;
    padding: 0;
    background: none;
    border: 0;
    color: var(--muted);
  }
  .detail {
    padding: 0 0.6rem 0.55rem 2.6rem;
    display: grid;
    gap: 0.3rem;
    justify-items: start;
  }
  .detail p {
    margin: 0;
  }
  .swap,
  .donesum {
    min-block-size: 44px;
    padding: 0 0.2rem;
    font-size: var(--fs-sm);
  }
  .donesum {
    color: var(--muted);
    justify-self: start;
  }
  .daysum {
    margin: 0;
    padding-inline-start: 1.1rem;
    font-size: var(--fs-sm);
    color: var(--muted);
    display: grid;
    gap: 0.15rem;
  }
  .steps a {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    color: inherit;
    text-decoration: none;
    min-block-size: 52px;
    padding: 0.35rem 0.4rem;
    border-radius: 10px;
    transition: background 0.15s;
  }
  .steps a:hover,
  .steps a:focus-visible {
    background: var(--panel-2);
  }
  .txt {
    flex: 1;
    display: grid;
    gap: 0.1rem;
    min-width: 0;
  }
  /* dlouhý název kroku se na telefonu zalomí na dva vyrovnané řádky, ne na řádek a osamocené slovo */
  .txt strong {
    text-wrap: balance;
  }
  /* čerstvě splněný krok: zatržítko poskočí a zezelená */
  .steps li.fresh .check {
    animation: step-done 0.6s cubic-bezier(0.2, 1.7, 0.4, 1) both;
  }
  @keyframes step-done {
    0% {
      transform: scale(0.5);
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--good) 60%, transparent);
    }
    60% {
      box-shadow: 0 0 0 0.6rem color-mix(in srgb, var(--good) 0%, transparent);
    }
    100% {
      transform: none;
      box-shadow: 0 0 0 0 transparent;
    }
  }
  .steps li.done strong {
    color: var(--muted);
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--muted) 60%, transparent);
  }
  .meta {
    white-space: nowrap;
  }
  .steps progress {
    display: block;
    width: calc(100% - 2.9rem);
    margin: -0.15rem 0 0.25rem 2.6rem;
    height: 4px;
    accent-color: var(--accent);
  }
  .check {
    flex: none;
    width: 1.6rem;
    height: 1.6rem;
    border: 2px solid color-mix(in srgb, var(--muted) 70%, transparent);
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .done .check {
    background: var(--good);
    border-color: var(--good);
    color: #10150f;
  }
  .ico {
    color: var(--accent);
  }
  .ring .track {
    fill: none;
    stroke: color-mix(in srgb, var(--text) 10%, transparent);
    stroke-width: 8;
  }
  .ring .fill {
    fill: none;
    stroke: var(--accent);
    stroke-width: 8;
    stroke-linecap: round;
    transition: stroke-dasharray 0.6s;
  }
  .ring .fill.empty {
    display: none;
  }
  .ring .fill.full {
    stroke: var(--good);
  }
  .ring text {
    fill: var(--text);
    font-size: 15px;
    font-weight: 800;
  }
  .ring {
    position: relative;
    z-index: 1;
  }
  .streak {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    margin-top: 0.3rem;
    padding: 0.2rem 0.65rem 0.2rem 0.5rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--c-orange) 16%, transparent);
    color: var(--c-orange);
    font-weight: 700;
    font-size: var(--fs-sm);
  }
  .streak.off {
    background: var(--panel-2);
    color: var(--muted);
    font-weight: 500;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .daily {
    display: flex;
    gap: 1rem;
    align-items: center;
    color: inherit;
    text-decoration: none;
  }
  .daily:hover,
  .daily:focus-visible {
    border-color: var(--accent);
  }
  .resume,
  .daily,
  .summary {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    color: inherit;
    text-decoration: none;
  }
  .resume {
    border-left: 4px solid var(--accent);
  }
  .account-notice {
    border-left-color: var(--warn);
  }
  .account-notice .ico {
    color: var(--warn);
  }
  .medal-notice {
    border-left-color: var(--c-orange);
  }
  .help-notice .row,
  .medal-notice .row,
  .account-notice .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.4rem;
  }
  .small-btn {
    min-height: 36px;
    padding: 0.2rem 0.8rem;
    font-size: var(--fs-sm);
  }
  .resume:hover,
  .resume:focus-visible,
  .summary:hover,
  .summary:focus-visible {
    border-color: var(--accent);
  }
  .grow {
    flex: 1;
    display: grid;
    gap: 0.15rem;
    min-width: 0;
  }
  .go {
    color: var(--accent);
    font-weight: 700;
    font-size: var(--fs-md);
  }
  .ok {
    color: var(--good);
  }
  .mini {
    width: 64px;
    flex: none;
    pointer-events: none;
    border-radius: 6px;
    overflow: hidden;
    box-shadow: var(--shadow-sm);
  }
  .summary {
    flex-wrap: wrap;
  }
  .summary dl {
    flex: 1;
    display: flex;
    gap: 0.5rem;
    margin: 0;
    min-width: 0;
  }
  .summary dl > div {
    flex: 1;
    min-width: 0;
  }
  .summary dt {
    font-size: var(--fs-xs);
    color: var(--muted);
    white-space: nowrap;
  }
  .summary dd {
    margin: 0;
    font-size: var(--fs-md);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .more {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--accent);
    white-space: nowrap;
  }
  .more-cards {
    margin-top: 0.2rem;
  }
  .more-cards > summary {
    cursor: pointer;
    padding: 0.7rem 0.2rem;
    min-height: 44px;
    color: var(--muted);
    font-weight: 600;
  }
  .more-body {
    display: grid;
    gap: 0.75rem;
  }
</style>
