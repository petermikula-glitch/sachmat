<script lang="ts">
  import { stats, today } from '../lib/store.svelte';
  import { plural } from '../lib/plural';
  import { mistakes, drill, endgameProgress, themeStats, history } from '../lib/training.svelte';
  import { ENDGAMES } from '../content/endgames';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import Illustration from '../components/Illustration.svelte';
  import type { IllustrationName } from '../content/illustrations';
  import { woodpecker } from '../lib/drills.svelte';
  import { jetuStats, fullLineStats, scanStats, lineEndStats, defendStats } from '../lib/linedrills.svelte';
  import { LINEEND_ROUNDS } from '../lib/lineend';
  import { SCAN_ROUNDS } from '../lib/scan';
  import { defendSummary } from '../lib/defend';
  import { JETU_ROUNDS } from '../lib/tacticornot';
  import { FULLLINE_ROUNDS } from '../lib/fullline';
  import { course, currentLesson, courseProgress } from '../lib/course.svelte';
  import { LESSON_INDEX } from '../content/contentIndex';
  import { weakestTheme } from '../lib/plan';
  import { provenWeak } from '../lib/themePerf';
  import { recommendFocus } from '../lib/level';
  import ReviewQueueCard from '../components/ReviewQueueCard.svelte';
  import { currentStage, pathProgress } from '../lib/path';
  import SkillRows from '../components/SkillRows.svelte';
  import { oversightProfile, oversightText } from '../lib/attention';
  import { weakSkillNow } from '../lib/profileData.svelte';
  import { pathStateNow } from '../lib/pathState.svelte';
  import { rated } from '../lib/ratedLog.svelte';
  import { provenHaste } from '../lib/tempo';
  import { own } from '../lib/ownEndgames.svelte';
  import { todaySteps } from '../lib/todayPlan.svelte';
  import { PUZZLE_TOTAL_TEXT } from '../content/puzzles';
  import { rules } from '../lib/rules.svelte';
  import { arrangeTiles, exerciseByHref, KIND_SHORT } from '../lib/exercises';
  import { effectNow, topKindsNow, trainingLayout } from '../lib/coachProgress.svelte';
  import { effectNumbers } from '../lib/effect';
  import type { MistakeKind } from '../lib/coach';

  const due = $derived(mistakes.filter((m) => m.due <= today()).length);
  const drillToday = $derived(drill.days[today()]);
  const curLesson = $derived(currentLesson(LESSON_INDEX, course));
  const coursePassed = $derived(courseProgress(LESSON_INDEX, course).passed);
  const egSolved = $derived(ENDGAMES.filter((e) => endgameProgress[e.id]?.solved).length);
  // slabina změřená proti průměru (lib/themePerf) má přednost před nejnižší úspěšností
  const weak = $derived.by(() => {
    const pw = provenWeak(rated.log.puzzles, stats.puzzleRating);
    return pw ? { ...pw, rate: 0 } : weakestTheme(themeStats);
  });
  /** koncovky nalezené ve vlastních partiích, které hráč ještě nezkusil */
  const ownNew = $derived(own.items.filter((e) => e.tries === 0).length);

  /** nejlepší kolo „Rychlého skenu“ v jakémkoli režimu a čase */
  const scanBest = () => Math.max(0, ...Object.values(scanStats.best ?? {}));

  interface Tile {
    href: string;
    icon: IconName;
    title: string;
    sub: string;
  }
  /** podíl chyb zahraných ve spěchu – podle něj se v Pozornosti a Propočtu doporučuje cvičení */
  const haste = $derived(provenHaste(history.filter((h) => typeof h.timedErr === 'number').slice(-20)));
  /** nejčastější chyba z partií (bez strategických) – zdůvodnění doporučení v Pozornosti */
  const top = $derived(topKindsNow()[0]);
  const steps = $derived(todaySteps());
  const planDone = $derived(steps.filter((s) => s.done >= s.goal).length);
  const nextStep = $derived(steps.find((s) => s.done < s.goal));

  /**
   * Čtyři skupiny podle toho, co chce hráč zlepšit. V každé je nahoře jedno doporučené cvičení se zdůvodněním
   * (`pick`), vedle něj nejvýš jedno další a zbytek je sbalený pod „Další“ – obrazovka zůstane krátká.
   * Které další je vidět, rozhoduje `arrangeTiles` (lib/exercises): když známe slabiny, jen používané nebo na ně mířící.
   */
  const GROUPS: { id: string; title: string; hint: string; ilu: IllustrationName; pick: () => { href: string; why: string }; tiles: () => Tile[] }[] = [
    {
      id: 'pozornost',
      ilu: 'pozornost',
      title: 'Pozornost',
      hint: 'proti přehlédnutím',
      pick: () =>
        due
          ? { href: '#/trenink/chyby', why: `${due} ${plural(due, 'pozice čeká', 'pozice čekají', 'pozic čeká')} na zopakování` }
          : haste && haste.pct >= 50
            ? { href: '#/trenink/jetu', why: `${haste.pct} % chyb hraješ ve spěchu` }
            : { href: '#/trenink/strazce', why: top ? `proti chybě: ${KIND_SHORT[top]}` : 'základ proti přehlédnutím' },
      tiles: () => [
        { href: '#/trenink/chyby', icon: 'target', title: 'Moje chyby', sub: due ? `${due} na řadě` : 'z tvých partií' },
        { href: '#/trenink/strazce', icon: 'shield', title: 'Strážce', sub: drillToday ? `pozornost dnes ${drillToday.ok}/${drillToday.ok + drillToday.fail}` : 'je tah bezpečný?' },
        { href: '#/trenink/jetu', icon: 'bolt', title: 'Taktika, nebo klid?', sub: jetuStats.best ? `rekord ${jetuStats.best}/${JETU_ROUNDS}` : 'kombinace, nebo klid?' },
        { href: '#/trenink/zmena', icon: 'eye', title: 'Co se změnilo?', sub: 'po tahu soupeře' },
        { href: '#/trenink/sken', icon: 'clock', title: 'Rychlý sken', sub: scanBest() ? `rekord ${scanBest()}/${SCAN_ROUNDS}` : 'co visí? pár sekund na pozici' },
      ],
    },
    {
      id: 'propocet',
      ilu: 'taktika',
      title: 'Taktika a propočet',
      hint: 'kombinace a varianty',
      pick: () =>
        haste && haste.pct < 25
          ? { href: '#/trenink/propocet/varianta', why: 'chybuješ i po rozmyslu – trénuj propočet' }
          : { href: '#/ulohy', why: weak && weak.rate < 0.7 ? `slabší téma: ${weak.label.split(':')[0].toLowerCase()}` : 'denní dávka taktiky' },
      tiles: () => [
        {
          href: weak ? `#/ulohy?filtr=${weak.id}` : '#/ulohy',
          icon: 'puzzle',
          title: 'Taktické úlohy',
          sub: weak ? `slabší téma: ${weak.label.split(':')[0].toLowerCase()}` : `${PUZZLE_TOTAL_TEXT} · ${stats.puzzleRating}`,
        },
        { href: '#/trenink/propocet/varianta', icon: 'check', title: 'Celá varianta zpaměti', sub: fullLineStats.best ? `rekord ${fullLineStats.best}/${FULLLINE_ROUNDS}` : 'celý propočet bez nápovědy' },
        { href: '#/trenink/propocet/konec', icon: 'scale', title: 'Jak to skončí?', sub: lineEndStats.best ? `rekord ${lineEndStats.best}/${LINEEND_ROUNDS}` : 'konec varianty v hlavě' },
        { href: '#/trenink/propocet', icon: 'brain', title: 'Propočet', sub: 'naslepo, kandidáti, bilance' },
        { href: '#/trenink/bourka', icon: 'clock', title: 'Bouřka úloh', sub: stats.stormBest ? `rekord ${stats.stormBest}` : '3 minuty naplno' },
        { href: '#/trenink/datel', icon: 'repeat', title: 'Datel', sub: woodpecker.set ? `cyklus ${woodpecker.set.cycles.length || 1}` : 'stejná sada úloh dokola' },
      ],
    },
    {
      id: 'strategie',
      ilu: 'strategie',
      title: 'Strategie',
      hint: 'plány a struktury',
      pick: () => (curLesson ? { href: '#/kurz', why: !course.diagnosis ? 'zjisti, kde začít' : 'další lekce na řadě' } : { href: '#/trenink/plany', why: 'plány místo tahů' }),
      tiles: () => [
        {
          href: '#/kurz',
          icon: 'cap',
          title: 'Kurz',
          sub: !course.diagnosis ? 'začni vstupním testem' : curLesson ? `lekce ${coursePassed + 1} z ${LESSON_INDEX.length}` : `${coursePassed} / ${LESSON_INDEX.length} lekcí`,
        },
        { href: '#/trenink/plany', icon: 'list', title: 'Vyber plán', sub: 'strategické úlohy' },
        { href: '#/trenink/najdi-plan', icon: 'map', title: 'Plány mistrů', sub: 'z mistrovských partií' },
        { href: '#/trenink/hodnoceni', icon: 'scale', title: 'Hodnocení pozice', sub: 'kdo stojí lépe?' },
        { href: '#/trenink/typicke', icon: 'compass', title: 'Typické pozice', sub: 'hraj s plánem' },
        { href: '#/trenink/hadej', icon: 'star', title: 'Hádej tah', sub: 'slavné partie' },
      ],
    },
    {
      id: 'zahajeni-koncovky',
      ilu: 'zahajeni',
      title: 'Zahájení a koncovky',
      hint: 'začátek a konec partie',
      pick: () =>
        egSolved < ENDGAMES.length
          ? { href: '#/trenink/koncovky', why: ownNew ? 'koncovky z tvých partií' : `zbývá ${ENDGAMES.length - egSolved} koncovek` }
          : { href: '#/trenink/repertoar', why: 'udržuj repertoár' },
      tiles: () => [
        { href: '#/trenink/repertoar', icon: 'book', title: 'Zahájení', sub: 'můj repertoár' },
        { href: '#/trenink/koncovky', icon: 'crown', title: 'Koncovky', sub: ownNew ? `${ownNew} z tvých partií · ${egSolved}/${ENDGAMES.length}` : `zvládnuto ${egSolved}/${ENDGAMES.length}` },
        { href: '#/trenink/technika', icon: 'trophy', title: 'Technika', sub: 'dotáhni výhru' },
        { href: '#/trenink/obrana', icon: 'shield', title: 'Ubraň horší pozici', sub: defendStats.tries ? defendSummary(defendStats) : 'vydrž proti počítači' },
      ],
    },
  ];
  /** kolik dlaždic je ve skupině vidět bez rozbalení (doporučená je vždy první) */
  const SHOWN = 2;
  /** Co ti pomáhá: cvičení, která podle partií pomáhají na nejčastější chyby, mají přednost v doporučení */
  const effects = $derived(effectNow());
  /**
   * Cvičení, na která odkazuje dnešní plán – v Tréninku se nesmí schovat pod „Další“. Krok plánu může vést
   * i do podstránky (#/trenink/propocet/kandidati) → pak patří k cvičení nadřazené stránky (Propočet).
   */
  const planIds = $derived(
    steps
      .map((s) => exerciseByHref(s.href)?.id ?? exerciseByHref(s.href.split('?')[0].replace(/\/[^/]*$/, ''))?.id)
      .filter((id): id is string => !!id),
  );
  const layout = $derived(trainingLayout(planIds));
  /**
   * Doporučení skupiny: cvičení ze skupiny, které míří na nejčastější chybu a vypadá, že pomáhá,
   * jinak pravidlo skupiny. Vrací odkaz a krátké zdůvodnění.
   */
  function pickOf(g: (typeof GROUPS)[number], tiles: Tile[]): { href: string; why: string } {
    const tops = topKindsNow();
    const helping = effects.find(
      (r) => r.verdict === 'helps' && tiles.some((t) => exerciseByHref(t.href)?.id === r.id) && exerciseByHref(r.href)?.targets.some((k) => tops.includes(k as MistakeKind)),
    );
    if (helping) {
      const t = tiles.find((x) => exerciseByHref(x.href)?.id === helping.id)!;
      return { href: t.href, why: `vypadá, že pomáhá: ${effectNumbers(helping)}` };
    }
    return g.pick();
  }
  const arranged = (g: (typeof GROUPS)[number]) => {
    const tiles = g.tiles();
    const pick = pickOf(g, tiles);
    return { ...arrangeTiles(tiles, pick.href, { ...layout, shown: SHOWN }), why: pick.why };
  };

  /**
   * Jedno doporučení na celou obrazovku: skupina, do které patří krok dnešního plánu, který je na řadě; když
   * plán nic takového nemá, skupina podle rady „na čem teď pracovat“ (Pozornost při hrubých chybách v partiích
   * bez pomoci, Taktika při změřeném slabém tématu). Dřív svítilo „doporučuji“ ve všech čtyřech skupinách naráz,
   * takže nevybíralo nic.
   */
  const recGroup = $derived.by(() => {
    const base = (h: string) => h.split('?')[0];
    const byPlan = nextStep ? GROUPS.find((g) => g.tiles().some((t) => base(nextStep.href) === base(t.href) || base(nextStep.href).startsWith(base(t.href) + '/'))) : undefined;
    if (byPlan) return byPlan.id;
    const focus = recommendFocus(history, provenWeak(rated.log.puzzles, stats.puzzleRating), weakSkillNow(), oversightText(oversightProfile(mistakes, today())));
    return focus?.href.startsWith('#/ulohy') ? 'propocet' : 'pozornost';
  });

  /** stupeň cesty, na kterém hráč pracuje */
  const pathNow = $derived(currentStage(pathProgress(pathStateNow())));

  /** rozbor a partie: řádky, ne dlaždice – chodí se sem méně často */
  const LINKS: Tile[] = [
    { href: '#/partie', icon: 'knight', title: 'Moje partie', sub: 'archiv s rozborem' },
    { href: '#/trenink/import', icon: 'upload', title: 'Přidat partii', sub: 'z Lichess, Chess.com nebo vlastní zápis' },
    { href: '#/trenink/zasady', icon: 'list', title: 'Moje zásady', sub: rules.active.length ? `${rules.active.length} vybrané – připomenou se před partií` : 'tři pravidla na každou partii' },
    { href: '#/trenink/struktury', icon: 'compass', title: 'Moje typické pozice', sub: 'pěšcové struktury z tvých partií' },
    { href: '#/trenink/editor', icon: 'edit', title: 'Editor pozice', sub: 'rozbor motorem' },
  ];
</script>

<section class="narrow cols">
  <h1>Trénink</h1>

  <a class="card today" href={nextStep ? nextStep.href : '#/'}>
    <span class="ico"><Icon name="bolt" size={26} /></span>
    <span class="txt">
      <strong>{nextStep ? `Na řadě: ${nextStep.label}` : 'Dnešní plán je splněný 🎉'}</strong>
      <span class="muted">Dnešní plán: {planDone} z {steps.length} kroků hotovo.</span>
    </span>
    <span class="go" aria-hidden="true">→</span>
  </a>

  <ReviewQueueCard />

  <a class="card today path-link" href="#/cesta" data-testid="path-link">
    <span class="ico"><Icon name="map" size={26} /></span>
    <span class="txt">
      <strong>Moje cesta: stupeň {pathNow.stage.n} – {pathNow.stage.title}</strong>
      <span class="muted">Hotovo {pathNow.done} z {pathNow.total}. Lekce, čtení a koncovky po stupních.</span>
    </span>
    <span class="go" aria-hidden="true">→</span>
  </a>

  <SkillRows />

  {#each GROUPS as g (g.id)}
    {@const a = arranged(g)}
    <!-- ilustrace jen doprovází nadpis (čtečka ji přeskočí); bez mezer kolem, text nadpisu začíná názvem skupiny -->
    <h2 class="sec group-h"><span class="gi"><Illustration name={g.ilu} size={52} decorative /></span><span>{g.title} <span class="muted hint">{g.hint}</span></span></h2>
    <nav class="tiles" aria-label={g.title}>
      {#each a.main as t, i}
        <a class="tile card" class:pick={i === 0 && g.id === recGroup} href={t.href}>
          <span class="ico"><Icon name={t.icon} size={22} /></span>
          <strong>{t.title}</strong>
          <span class="muted sub">{t.sub}</span>
          {#if i === 0 && g.id === recGroup}<span class="chip rec-chip" title="Proč doporučuji: {a.why}"><span>doporučuji</span><span class="rec-why">{a.why}</span></span>{:else if i === 0}<span class="muted sub why" data-testid="group-why">{a.why}</span>{/if}
        </a>
      {/each}
    </nav>
    {#if a.rest.length}
      <details class="rest">
        <summary>Další ({a.rest.length})</summary>
        {#if a.hidden.length}
          <p class="muted small hidden-note">Některá cvičení jsou tady, protože je zatím neděláš a nemíří na tvé nejčastější chyby. Mít je všechna vidět jde v <a href="#/nastaveni">Nastavení</a>.</p>
        {/if}
        <nav class="tiles" aria-label="{g.title} – další cvičení">
          {#each a.rest as t}
            <a class="tile card" href={t.href}>
              <span class="ico"><Icon name={t.icon} size={22} /></span>
              <strong>{t.title}</strong>
              <span class="muted sub">{t.sub}</span>
            </a>
          {/each}
        </nav>
      </details>
    {/if}
  {/each}

  <h2 class="sec">Partie a rozbor</h2>
  <nav class="links card" aria-label="Partie a rozbor">
    {#each LINKS as l}
      <a href={l.href}>
        <span class="ico"><Icon name={l.icon} size={20} /></span>
        <span class="txt"><strong>{l.title}</strong><span class="muted small">{l.sub}</span></span>
        <span class="go" aria-hidden="true">→</span>
      </a>
    {/each}
  </nav>
</section>

<style>
  .narrow {
    max-width: 44rem;
    margin: 0 auto;
  }
  /* počítač a tablet na šířku: karty ve sloupcích (app.css .cols) */
  @media (min-width: 1000px) {
    .narrow {
      max-width: 78rem;
    }
  }
  @media (min-width: 1500px) {
    .narrow {
      max-width: 104rem;
    }
  }
  .today {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.75rem;
    text-decoration: none;
    color: inherit;
    border-color: var(--accent);
  }
  .today .txt,
  .links .txt {
    display: grid;
    gap: 0.1rem;
  }
  .go {
    color: var(--accent);
    font-size: var(--fs-md);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.5rem;
  }
  .tile {
    position: relative;
    display: grid;
    gap: 0.15rem;
    align-content: start;
    padding: 0.7rem 0.8rem;
    text-decoration: none;
    color: inherit;
  }
  .tile.pick {
    border-color: var(--accent);
  }
  .rec-chip {
    justify-self: start;
    display: grid;
    gap: 0.05rem;
    margin-top: 0.3rem;
    font-size: var(--fs-xs);
    line-height: 1.25;
    white-space: normal;
    max-width: 100%;
    border-radius: 0.6rem;
    padding: 0.25rem 0.6rem;
  }
  .rec-chip > span:first-child {
    font-weight: 700;
  }
  .rec-why {
    font-weight: 400;
  }
  .hidden-note {
    margin: 0 0 0.5rem;
  }
  .tile strong {
    font-size: var(--fs-base);
    line-height: 1.2;
  }
  .sub {
    font-size: var(--fs-sm);
    line-height: 1.25;
  }
  .ico {
    color: var(--accent);
  }
  .sec {
    font-size: var(--fs-base);
    color: var(--text);
    margin: 1.2rem 0 0.5rem;
  }
  .group-h {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    /* obrázek je vyšší než text nadpisu – zasahuje do okrajů, ať se obrazovka skoro neprodlouží */
    margin: 0.9rem 0 0.35rem;
  }
  /* stejná šířka sloupce pro čtvercové i širší obrázky – nadpisy začínají pod sebou */
  .gi {
    flex: none;
    inline-size: 62px;
    margin-block: -0.45rem;
    display: grid;
    place-items: center;
  }
  .group-h .hint {
    margin-left: 0;
  }
  .hint {
    font-weight: 400;
    font-size: var(--fs-sm);
    margin-left: 0.3rem;
  }
  .rest {
    margin-top: 0.4rem;
  }
  .rest > summary {
    cursor: pointer;
    color: var(--muted);
    font-weight: 600;
    padding: 0.55rem 0.2rem;
    min-height: 44px;
    box-sizing: border-box;
  }
  .links {
    display: grid;
    padding: 0.2rem 0.9rem;
  }
  .links a {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.75rem;
    padding: 0.65rem 0;
    min-height: 44px;
    text-decoration: none;
    color: inherit;
    border-bottom: 1px solid var(--line);
  }
  .links a:last-child {
    border-bottom: 0;
  }
</style>
