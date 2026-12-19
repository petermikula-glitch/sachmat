<script lang="ts">
  import { stats, today } from '../lib/store.svelte';
  import { mistakes, drill, endgameProgress, themeStats } from '../lib/training.svelte';
  import { ENDGAMES } from '../content/endgames';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import { woodpecker } from '../lib/drills.svelte';
  import { jetuStats, fullLineStats } from '../lib/linedrills.svelte';
  import { JETU_ROUNDS } from '../lib/tacticornot';
  import { FULLLINE_ROUNDS } from '../lib/fullline';
  import { course, currentLesson, courseProgress } from '../lib/course.svelte';
  import { LESSONS } from '../content/curriculum';
  import { weakestTheme } from '../lib/plan';
  import { PUZZLE_TOTAL_TEXT } from '../content/puzzles';

  const due = $derived(mistakes.filter((m) => m.due <= today()).length);
  const drillToday = $derived(drill.days[today()]);
  const curLesson = $derived(currentLesson(LESSONS, course));
  const coursePassed = $derived(courseProgress(LESSONS, course).passed);
  const egSolved = $derived(ENDGAMES.filter((e) => endgameProgress[e.id]?.solved).length);
  const weak = $derived(weakestTheme(themeStats));

  interface Rec {
    href: string;
    icon: IconName;
    title: string;
    text: string;
  }
  /** tři doporučení na dnes podle toho, co je na řadě */
  const recs = $derived.by(() => {
    const out: Rec[] = [];
    if (due)
      out.push({ href: '#/trenink/chyby', icon: 'target', title: `Moje chyby – ${due} na řadě`, text: 'Pozice z tvých partií. Oprav, co ti uteklo.' });
    if (curLesson)
      out.push({
        href: '#/kurz',
        icon: 'cap',
        title: course.diagnosis ? `Kurz: ${curLesson.title}` : 'Kurz: vstupní test',
        text: course.diagnosis ? `Lekce ${coursePassed + 1} z ${LESSONS.length}.` : 'Zařadím tě na správnou úroveň.',
      });
    if (weak)
      out.push({ href: `#/ulohy?filtr=${weak.id}`, icon: 'puzzle', title: `Úlohy: ${weak.label}`, text: `Tvoje nejslabší téma (úspěšnost ${Math.round(weak.rate * 100)} %).` });
    else out.push({ href: '#/ulohy', icon: 'puzzle', title: 'Taktické úlohy', text: `Podle tvého ratingu ${stats.puzzleRating}.` });
    if (!drillToday)
      out.push({ href: '#/trenink/strazce', icon: 'shield', title: 'Strážce: je tah bezpečný?', text: '10 rychlých rozhodnutí proti přehlédnutím.' });
    return out.slice(0, 3);
  });

  interface Tile {
    href: string;
    icon: IconName;
    title: string;
    sub: string;
  }
  const GROUPS: { title: string; tiles: () => Tile[] }[] = [
    {
      title: 'Pozornost a taktika',
      tiles: () => [
        { href: '#/trenink/chyby', icon: 'target', title: 'Moje chyby', sub: due ? `${due} na řadě` : 'z tvých partií' },
        { href: '#/trenink/strazce', icon: 'shield', title: 'Strážce', sub: drillToday ? `dnes ${drillToday.ok}/${drillToday.ok + drillToday.fail}` : 'je tah bezpečný?' },
        { href: '#/trenink/zmena', icon: 'eye', title: 'Co se změnilo?', sub: 'po tahu soupeře' },
        { href: '#/trenink/jetu', icon: 'bolt', title: 'Je tu vůbec něco?', sub: jetuStats.best ? `rekord ${jetuStats.best}/${JETU_ROUNDS}` : 'kombinace, nebo klid?' },
        { href: '#/ulohy', icon: 'puzzle', title: 'Taktické úlohy', sub: `${PUZZLE_TOTAL_TEXT} · ${stats.puzzleRating}` },
        { href: '#/trenink/bourka', icon: 'clock', title: 'Bouřka úloh', sub: stats.stormBest ? `rekord ${stats.stormBest}` : '3 minuty naplno' },
        { href: '#/trenink/propocet', icon: 'brain', title: 'Propočet', sub: 'naslepo, kandidáti' },
        { href: '#/trenink/propocet/varianta', icon: 'check', title: 'Varianta naráz', sub: fullLineStats.best ? `rekord ${fullLineStats.best}/${FULLLINE_ROUNDS}` : 'celý propočet bez nápovědy' },
        { href: '#/trenink/datel', icon: 'repeat', title: 'Woodpecker', sub: woodpecker.set ? `cyklus ${woodpecker.set.cycles.length || 1}` : 'sada dokola' },
      ],
    },
    {
      title: 'Strategie a zahájení',
      tiles: () => [
        { href: '#/kurz', icon: 'cap', title: 'Kurz', sub: `${coursePassed} / ${LESSONS.length} lekcí` },
        { href: '#/trenink/hodnoceni', icon: 'scale', title: 'Hodnocení pozice', sub: 'kdo stojí lépe?' },
        { href: '#/trenink/plany', icon: 'list', title: 'Nejlepší plán', sub: 'strategické úlohy' },
        { href: '#/trenink/typicke', icon: 'compass', title: 'Typické pozice', sub: 'hraj s plánem' },
        { href: '#/trenink/hadej', icon: 'star', title: 'Hádej tah', sub: 'slavné partie' },
        { href: '#/trenink/repertoar', icon: 'book', title: 'Zahájení', sub: 'můj repertoár' },
        { href: '#/trenink/koncovky', icon: 'crown', title: 'Koncovky', sub: `zvládnuto ${egSolved}/${ENDGAMES.length}` },
        { href: '#/trenink/technika', icon: 'trophy', title: 'Technika', sub: 'dotáhni výhru' },
      ],
    },
    {
      title: 'Rozbor',
      tiles: () => [
        { href: '#/profil', icon: 'users', title: 'Můj profil', sub: 'úroveň a vývoj' },
        { href: '#/partie', icon: 'knight', title: 'Moje partie', sub: 'archiv s rozborem' },
        { href: '#/pokrok', icon: 'chart', title: 'Můj pokrok', sub: 'grafy, slabiny' },
        { href: '#/trenink/import', icon: 'upload', title: 'Partie z Lichess', sub: 'i Chess.com' },
        { href: '#/trenink/import/vlastni', icon: 'list', title: 'Vlastní partie', sub: 'zápis z turnaje' },
        { href: '#/trenink/editor', icon: 'edit', title: 'Editor pozice', sub: 'analýza enginem' },
      ],
    },
  ];
</script>

<section class="narrow">
  <h1>Trénink</h1>

  <h2 class="sec">Na dnes doporučuji</h2>
  <nav class="recs" aria-label="Doporučeno na dnes">
    {#each recs as r}
      <a class="rec card" href={r.href}>
        <span class="ico"><Icon name={r.icon} size={26} /></span>
        <span class="txt"><strong>{r.title}</strong><span class="muted">{r.text}</span></span>
        <span class="go" aria-hidden="true">→</span>
      </a>
    {/each}
  </nav>

  {#each GROUPS as g}
    <h2 class="sec">{g.title}</h2>
    <nav class="tiles" aria-label={g.title}>
      {#each g.tiles() as t}
        <a class="tile card" href={t.href}>
          <span class="ico"><Icon name={t.icon} size={22} /></span>
          <strong>{t.title}</strong>
          <span class="muted sub">{t.sub}</span>
        </a>
      {/each}
    </nav>
  {/each}
</section>

<style>
  .narrow {
    max-width: 44rem;
    margin: 0 auto;
  }
  .recs {
    display: grid;
    gap: 0.5rem;
  }
  .rec {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.75rem;
    text-decoration: none;
    color: inherit;
    border-color: var(--accent);
  }
  .rec .txt {
    display: grid;
    gap: 0.1rem;
  }
  .go {
    color: var(--accent);
    font-size: 1.2rem;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.5rem;
  }
  .tile {
    display: grid;
    gap: 0.15rem;
    align-content: start;
    padding: 0.7rem 0.8rem;
    text-decoration: none;
    color: inherit;
  }
  .tile strong {
    font-size: 0.98rem;
    line-height: 1.2;
  }
  .sub {
    font-size: 0.8rem;
    line-height: 1.25;
  }
  .ico {
    color: var(--accent);
  }
  .sec {
    font-size: 1rem;
    color: var(--muted);
    margin: 1.1rem 0 0.5rem;
  }
</style>
