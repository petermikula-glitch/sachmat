<script lang="ts">
  import Profile from './Profile.svelte';
  import MiniChart from '../components/MiniChart.svelte';
  import { plural, dny } from '../lib/plural';
  import Icon from '../components/Icon.svelte';
  import { stats, today, streak } from '../lib/store.svelte';
  import { rated } from '../lib/ratedLog.svelte';
  import { gameTally } from '../lib/ratedLog';
  import { meanChange, rateChange, MIN_GAMES, type Direction } from '../lib/significance';
  import { history, themeStats, drill, mistakes, endgameProgress, addDays, kindLog, kindTotals } from '../lib/training.svelte';
  import { KIND_INFO, type MistakeKind } from '../lib/coach';
  import KindIcon from '../components/KindIcon.svelte';
  import { THEME } from '../content/themes';
  import { ENDGAMES } from '../content/endgames';
  import { thinking, journal } from '../lib/memory.svelte';
  import { evalStats, techniqueStats, woodpecker, formatMs } from '../lib/drills.svelte';
  import { course, courseProgress } from '../lib/course.svelte';
  import { LESSONS } from '../content/curriculum';
  import { FACTORS, type FactorId } from '../lib/evaluate';

  const SRC: Record<string, string> = { hra: 'trenér', online: 'online', import: 'import' };

  const pc = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '–');
  const thinkRows = $derived(
    [
      { label: 'Co hrozí? – hrozbu soupeře najdu', ok: thinking.threatOk, n: thinking.threatAsked },
      { label: 'Proč tento tah? – správné zdůvodnění', ok: thinking.whyOk, n: thinking.whyAsked },
      { label: 'Sebereflexe – zlom partie odhadnut', ok: thinking.reflectHit, n: thinking.reflections },
      { label: 'Sokratovská nápověda – správné odpovědi', ok: thinking.socraticOk, n: thinking.socratic },
      { label: 'Hodnocení pozice – dobrý odhad', ok: evalStats.ok, n: evalStats.total },
      { label: 'Technika – dotažená výhra', ok: techniqueStats.win.ok, n: techniqueStats.win.tries },
      { label: 'Technika – udržená remíza', ok: techniqueStats.hold.ok, n: techniqueStats.hold.tries },
    ].filter((r) => r.n > 0),
  );
  const evalMiss = $derived(
    (Object.entries(evalStats.missed) as [FactorId, number][]).sort((a, b) => b[1] - a[1]).slice(0, 2),
  );
  const coursePc = $derived(courseProgress(LESSONS, course));
  const wpDone = $derived(woodpecker.set?.cycles.filter((c) => c.finished) ?? []);
  const recentNotes = $derived(journal.slice(-5).reverse());
  const recent = $derived(history.slice(-30));
  const short = (d: string) => {
    const [, m, day] = d.split('-').map(Number);
    return `${day}. ${m}.`;
  };
  const labels = $derived(recent.map((h) => `${short(h.date)} · ${SRC[h.source]}${h.label ? ` · ${h.label}` : ''}`));

  function avg(list: number[]) {
    return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
  }
  const last10 = $derived(history.slice(-10));
  const prev10 = $derived(history.slice(-20, -10));
  /** bilance partií naostro ze záznamu měřených výkonů (starší partie v něm jednotlivě nejsou) */
  const tally = $derived(gameTally(rated.log));
  const acc = $derived(avg(last10.map((h) => h.accuracy)));
  const accPrev = $derived(avg(prev10.map((h) => h.accuracy)));
  const blund = $derived(avg(last10.map((h) => h.blunders)));
  const blundPrev = $derived(avg(prev10.map((h) => h.blunders)));

  const week = $derived.by(() => {
    let ok = 0;
    let fail = 0;
    let ms = 0;
    for (let i = 0; i < 7; i++) {
      const d = drill.days[addDays(today(), -i)];
      if (d) {
        ok += d.ok;
        fail += d.fail;
        ms += d.ms;
      }
    }
    return { ok, fail, pct: ok + fail ? Math.round((ok / (ok + fail)) * 100) : null, sec: ok + fail ? ms / (ok + fail) / 1000 : null };
  });

  const themes = $derived(
    Object.entries(themeStats)
      .filter(([t, s]) => THEME[t] && s.ok + s.fail >= 4 && !/^mateIn|^(short|long|veryLong|oneMove|master|crushing|advantage|middlegame|opening|endgame)/.test(t))
      .map(([t, s]) => ({ t, name: THEME[t].name, n: s.ok + s.fail, pct: Math.round((s.ok / (s.ok + s.fail)) * 100) }))
      .sort((a, b) => a.pct - b.pct),
  );
  const weakest = $derived(themes.slice(0, 3));
  const mastered = $derived(mistakes.filter((m) => m.box >= 2).length);
  const due = $derived(mistakes.filter((m) => m.due <= today()).length);
  const egSolved = $derived(ENDGAMES.filter((e) => endgameProgress[e.id]?.solved).length);

  /** další čísla – jen ta, která už něco říkají */
  const extraTiles = $derived(
    [
      stats.puzzlesSolved + stats.puzzlesFailed > 0 && { label: 'Rating úloh', value: String(stats.puzzleRating), sub: `${stats.puzzlesSolved} vyřešeno` },
      streak() > 0 && { label: 'Série', value: `${streak()}`, sub: `${dny(streak())} v řadě` },
      (stats.blundersSaved > 0 || stats.blundersPlayed > 0) && {
        label: 'Zachráněné hrubé chyby',
        value: String(stats.blundersSaved),
        sub: `zahrané celkem: ${stats.blundersPlayed}`,
      },
      // čtyři cvičení pozornosti (Strážce, Rychlý sken, Taktika, nebo klid?, Co se změnilo?) zapisují do jednoho počítadla
      week.pct !== null && { label: 'Cvičení pozornosti (7\u00a0dní)', value: `${week.pct} %`, sub: week.sec !== null ? `${week.sec.toFixed(1).replace('.', ',')} s na pozici` : '' },
      mistakes.length > 0 && { label: 'Opravené chyby', value: `${mastered}/${mistakes.length}`, sub: 'vyřešené aspoň 2×' },
      stats.stormBest > 0 && { label: 'Bouřka úloh', value: String(stats.stormBest), sub: 'nejlepší výsledek' },
      egSolved > 0 && { label: 'Koncovky', value: `${egSolved}/${ENDGAMES.length}`, sub: 'zvládnuté' },
    ].filter((t): t is { label: string; value: string; sub: string } => !!t),
  );

  const advice = $derived.by(() => {
    const out: { text: string; href: string }[] = [];
    if (due) out.push({ text: `Zopakuj ${due} ${plural(due, 'pozici', 'pozice', 'pozic')} z Mých chyb – ${plural(due, 'je', 'jsou', 'je')} na řadě.`, href: '#/trenink/chyby' });
    if (blund !== null && blund >= 1) out.push({ text: `V posledních partiích máš průměrně ${blund.toFixed(1).replace('.', ',')} hrubé chyby. Dej si kolo cvičení Strážce, než začneš hrát.`, href: '#/trenink/strazce' });
    if (week.pct !== null && week.pct < 70) out.push({ text: `Ve cvičeních pozornosti máš tento týden ${week.pct} % – zpomal a před rozhodnutím projdi šachy, braní a hrozby.`, href: '#/trenink/strazce' });
    if (weakest[0] && weakest[0].pct < 60) out.push({ text: `Nejslabší téma: ${weakest[0].name} (${weakest[0].pct} %). Přečti si o něm a trénuj úlohy.`, href: '#/ulohy' });
    if (egSolved < ENDGAMES.length) out.push({ text: `Koncovky: zvládnuto ${egSolved} z ${ENDGAMES.length}. Další na řadě: ${ENDGAMES.find((e) => !endgameProgress[e.id]?.solved)?.title}.`, href: '#/trenink/koncovky' });
    if (!history.length) out.push({ text: 'Zahraj si partii s trenérem – z rozboru se začne počítat tvůj pokrok.', href: '#/hra' });
    return out.slice(0, 4);
  });

  // Proč jsem to přehlédl – typy chyb za 3 měsíce a po měsících
  const kinds = $derived((void kindLog, kindTotals(3)));
  const kindMax = $derived(Math.max(1, ...kinds.map((k) => k.n)));
  const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  const months = $derived(
    Object.keys(kindLog)
      .sort()
      .slice(-6)
      .map((m) => {
        const counts = kindLog[m];
        const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
        const top = (Object.entries(counts) as [MistakeKind, number][]).sort((a, b) => b[1] - a[1])[0];
        return { m, label: `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`, total, top };
      })
      .reverse(),
  );

  function exportPdf() {
    const prev = document.title;
    document.title = `Šachmat – můj pokrok ${today()}`;
    window.print();
    document.title = prev;
  }

  /** Popis změny proti předchozím 10 partiím; šipku dostane jen změna větší než běžné kolísání (lib/significance). */
  function trend(dir: Direction, higherIsBetter: boolean) {
    if (!prev10.length) return '';
    if (dir === 0) return prev10.length < MIN_GAMES ? '→ na srovnání je zatím málo partií' : '→ beze změny (v rámci kolísání)';
    return `${dir > 0 ? '↑' : '↓'} ${dir > 0 === higherIsBetter ? 'zlepšení' : 'zhoršení'} proti předchozím 10`;
  }
  const sumBlunders = (hs: typeof history) => hs.reduce((a, h) => a + h.blunders, 0);
  const accDir = $derived(meanChange(prev10.map((h) => h.accuracy), last10.map((h) => h.accuracy)));
  const blundDir = $derived(rateChange({ events: sumBlunders(prev10), n: prev10.length }, { events: sumBlunders(last10), n: last10.length }));
</script>

<section class="narrow cols progress">
  <div class="head">
    <h1>Můj pokrok</h1>
    <button class="no-print" onclick={exportPdf} title="Uložit přehled jako PDF nebo vytisknout">
      <Icon name="upload" size={18} /> Export do PDF
    </button>
  </div>
  <Profile part="detail" />
  <p class="print-only muted">Šachmat – můj trenér · přehled ze dne {today()}</p>

  {#if history.length}
    <div class="tiles main">
      <div class="card tile">
        <span class="muted small">Přesnost</span>
        <strong>{acc !== null ? `${Math.round(acc)} %` : '–'}</strong>
        <span class="small">{trend(accDir, true)}</span>
      </div>
      <div class="card tile">
        <span class="muted small">Hrubé chyby / partie</span>
        <strong>{blund !== null ? blund.toFixed(1).replace('.', ',') : '–'}</strong>
        <span class="small">{trend(blundDir, false)}</span>
      </div>
      <div class="card tile">
        <span class="muted small">Rating z partií naostro</span>
        <strong>{stats.ratedGames ? stats.gameRating : '–'}</strong>
        <span class="small muted">{stats.ratedGames ? `započítáno partií: ${stats.ratedGames}` : 'zatím žádná partie naostro'}</span>
        {#if tally.w + tally.d + tally.l > 0}
          <span class="small muted" data-testid="rated-tally">výhry {tally.w} · remízy {tally.d} · prohry {tally.l}{rated.log.gb.n > 0 ? ' (od verze 0.24)' : ''}</span>
        {/if}
      </div>
    </div>
  {:else}
    <div class="card empty">
      <p>Zatím tu není žádná rozebraná partie. Zahraj si partii – naostro nebo s trenérem – a tady uvidíš svou přesnost a hrubé chyby. Rating se počítá jen z partií naostro.</p>
      <a class="button primary" href="#/hra">Zahrát partii</a>
    </div>
  {/if}

  {#if extraTiles.length}
    <div class="tiles">
      {#each extraTiles as t}
        <div class="card tile">
          <span class="muted small">{t.label}</span>
          <strong>{t.value}</strong>
          <span class="small muted">{t.sub}</span>
        </div>
      {/each}
    </div>
  {/if}

  {#if advice.length}
    <div class="card">
      <h2>Co dnes trénovat</h2>
      <ul class="advice">
        {#each advice as a}<li><a href={a.href}>{a.text}</a></li>{/each}
      </ul>
    </div>
  {/if}

  {#if thinkRows.length || course.diagnosis || wpDone.length}
    <div class="card">
      <h2>Myšlenkový postup</h2>
      {#if course.diagnosis}
        <p class="small">Kurz: splněno {coursePc.passed} / {coursePc.total} lekcí · vstupní test {course.diagnosis.rating} (úroveň {course.diagnosis.level}). <a href="#/kurz">Do kurzu →</a></p>
      {/if}
      {#if thinkRows.length}
        <table>
          <tbody>
            {#each thinkRows as r}<tr><td>{r.label}</td><td class="num">{pc(r.ok, r.n)}</td><td class="muted small">{r.ok}/{r.n}</td></tr>{/each}
          </tbody>
        </table>
      {/if}
      {#if evalMiss.length}
        <p class="small tip"><Icon name="bulb" size={18} /> Při hodnocení pozice nejčastěji přehlížíš: {evalMiss.map(([f]) => FACTORS.find((x) => x.id === f)?.label.toLowerCase()).join(', ')}.</p>
      {/if}
      {#if wpDone.length}
        <p class="small">Woodpecker: {wpDone.map((c, i) => `${i + 1}. cyklus ${formatMs(c.ms)}`).join(' → ')}</p>
      {/if}
    </div>
  {/if}

  {#if recentNotes.length}
    <div class="card">
      <h2>Můj deník</h2>
      <ul class="notes">
        {#each recentNotes as j}
          <li><span class="muted small">{short(j.date)}</span> {j.text} {#if j.recall}<span class="chip">{j.recall === 'ano' ? '✓ daří se' : 'zatím ne'}</span>{/if}</li>
        {/each}
      </ul>
    </div>
  {/if}

  <div class="card">
    <h2>Proč jsem to přehlédl?</h2>
    {#if kinds.length}
      <p class="muted small">Typy chyb a hrubých chyb z tvých partií za poslední 3 měsíce. Klepnutím otevřeš cvičení na daný typ.</p>
      <ul class="themes kinds">
        {#each kinds as k}
          <li>
            <a class="kl" href={KIND_INFO[k.kind].drill}><KindIcon kind={k.kind} size={28} /><span>{KIND_INFO[k.kind].label}</span></a>
            <span class="bar warnbar" style:--w={`${(k.n / kindMax) * 100}%`} aria-hidden="true"></span>
            <span class="num">{k.n}×</span>
          </li>
        {/each}
      </ul>
      <p class="small tip"><Icon name="bulb" size={18} /> {KIND_INFO[kinds[0].kind].tip}</p>
      {#if months.length > 1}
        <table>
          <thead><tr><th>Měsíc</th><th>Chyb</th><th>Nejčastěji</th></tr></thead>
          <tbody>
            {#each months as mo}
              <tr><td>{mo.label}</td><td>{mo.total}</td><td>{mo.top ? KIND_INFO[mo.top[0]].label : '–'}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {:else}
      <p class="muted small">Až trenér v partii najde chybu, zařadí ji podle toho, co ti uteklo (visící figura, vidlička, šach, mat…). Tady pak uvidíš své nejčastější slepé místo.</p>
    {/if}
  </div>

  {#if recent.length >= 2}
    <div class="card">
      <h2>Přesnost v partiích</h2>
      <MiniChart values={recent.map((h) => h.accuracy)} {labels} max={100} unit=" %" title="Přesnost v posledních partiích v procentech" />
    </div>
    <div class="card">
      <h2>Hrubé chyby v partiích</h2>
      <MiniChart kind="bar" values={recent.map((h) => h.blunders)} {labels} max={Math.max(3, ...recent.map((h) => h.blunders))} title="Počet hrubých chyb v posledních partiích" />
    </div>
    <details class="card">
      <summary>Tabulka partií</summary>
      <table>
        <thead><tr><th>Datum</th><th>Partie</th><th>Přesnost</th><th>??</th><th>?</th></tr></thead>
        <tbody>
          {#each [...recent].reverse() as h}
            <tr>
              <td>{short(h.date)}</td>
              <td>{SRC[h.source]}{h.label ? ` · ${h.label}` : ''}</td>
              <td>{h.accuracy} %</td>
              <td>{h.blunders}</td>
              <td>{h.mistakes}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </details>
  {:else}
    <p class="muted">Grafy se ukážou po dvou rozebraných partiích (s trenérem, online nebo importovaných).</p>
  {/if}

  {#if themes.length}
    <div class="card">
      <h2>Témata úloh</h2>
      <p class="muted small">Úspěšnost podle motivu – nejslabší nahoře.</p>
      <ul class="themes">
        {#each themes as t}
          <li>
            <span>{t.name}</span>
            <span class="bar" style:--w={`${t.pct}%`} aria-hidden="true"></span>
            <span class="num">{t.pct} %</span>
            <span class="muted small num">{t.n}×</span>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</section>

<style>
  .notes {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  .narrow {
    max-width: 44rem;
    margin: 0 auto;
    display: grid;
    gap: 0.75rem;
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
  h1 {
    margin-bottom: 0;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: var(--fs-md);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.5rem;
  }
  .tiles.main {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .empty {
    display: grid;
    gap: 0.6rem;
    justify-items: start;
  }
  .empty p {
    margin: 0;
  }
  .tile {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
  }
  .tile strong {
    font-size: var(--fs-lg);
    font-variant-numeric: tabular-nums;
  }
  .advice {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
  }
  .themes {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.4rem;
  }
  .themes li {
    display: grid;
    grid-template-columns: minmax(7rem, 11rem) 1fr 3rem 2.5rem;
    gap: 0.5rem;
    align-items: center;
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .kinds li {
    grid-template-columns: minmax(9rem, 15rem) 1fr 3rem;
  }
  .kinds a {
    color: inherit;
  }
  .kl {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }
  .warnbar {
    background: linear-gradient(to right, var(--warn) var(--w), var(--panel-2) var(--w)) !important;
  }
  .tip {
    margin: 0.6rem 0 0;
  }
  .print-only {
    display: none;
  }
  @media print {
    .no-print {
      display: none !important;
    }
    .print-only {
      display: block;
    }
    .progress {
      max-width: none;
    }
    .progress :global(details) {
      display: block;
    }
  }
  .bar {
    height: 0.6rem;
    border-radius: 999px;
    background: linear-gradient(to right, var(--accent) var(--w), var(--panel-2) var(--w));
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 0.5rem;
    font-size: var(--fs-sm);
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.4rem;
    border-bottom: 1px solid var(--panel-2);
  }
</style>
