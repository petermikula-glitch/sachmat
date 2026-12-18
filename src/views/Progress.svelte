<script lang="ts">
  import MiniChart from '../components/MiniChart.svelte';
  import { stats, today, streak } from '../lib/store.svelte';
  import { history, themeStats, drill, mistakes, endgameProgress, addDays } from '../lib/training.svelte';
  import { THEME } from '../content/themes';
  import { ENDGAMES } from '../content/endgames';

  const SRC: Record<string, string> = { hra: 'trenér', online: 'online', import: 'import' };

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

  const advice = $derived.by(() => {
    const out: { text: string; href: string }[] = [];
    if (due) out.push({ text: `Zopakuj ${due} ${due === 1 ? 'pozici' : due < 5 ? 'pozice' : 'pozic'} z Mých chyb – jsou na řadě.`, href: '#/trenink/chyby' });
    if (blund !== null && blund >= 1) out.push({ text: `V posledních partiích máš průměrně ${blund.toFixed(1)} hrubé chyby. Dej si kolo cvičení Strážce, než začneš hrát.`, href: '#/trenink/strazce' });
    if (week.pct !== null && week.pct < 70) out.push({ text: `Ve Strážci máš tento týden ${week.pct} % – zpomal a před rozhodnutím projdi šachy, braní a hrozby.`, href: '#/trenink/strazce' });
    if (weakest[0] && weakest[0].pct < 60) out.push({ text: `Nejslabší téma: ${weakest[0].name} (${weakest[0].pct} %). Přečti si o něm a trénuj úlohy.`, href: '#/ulohy' });
    if (egSolved < ENDGAMES.length) out.push({ text: `Koncovky: zvládnuto ${egSolved} z ${ENDGAMES.length}. Další na řadě: ${ENDGAMES.find((e) => !endgameProgress[e.id]?.solved)?.title}.`, href: '#/trenink/koncovky' });
    if (!history.length) out.push({ text: 'Zahraj si partii s trenérem – z rozboru se začne počítat tvůj pokrok.', href: '#/hra' });
    return out.slice(0, 4);
  });

  function trend(now: number | null, before: number | null, higherIsBetter: boolean) {
    if (now === null || before === null) return '';
    const d = now - before;
    if (Math.abs(d) < 0.5) return '→ beze změny';
    return `${d > 0 ? '↑' : '↓'} ${(d > 0) === higherIsBetter ? 'zlepšení' : 'zhoršení'} proti předchozím 10`;
  }
</script>

<section class="narrow">
  <h1>Můj pokrok</h1>

  <div class="tiles">
    <div class="card tile">
      <span class="muted small">Přesnost (posl. 10 partií)</span>
      <strong>{acc !== null ? `${Math.round(acc)} %` : '–'}</strong>
      <span class="small">{trend(acc, accPrev, true)}</span>
    </div>
    <div class="card tile">
      <span class="muted small">Hrubé chyby na partii</span>
      <strong>{blund !== null ? blund.toFixed(1) : '–'}</strong>
      <span class="small">{trend(blund, blundPrev, false)}</span>
    </div>
    <div class="card tile">
      <span class="muted small">Rating úloh</span>
      <strong>{stats.puzzleRating}</strong>
      <span class="small muted">{stats.puzzlesSolved} vyřešeno</span>
    </div>
    <div class="card tile">
      <span class="muted small">Odhad ratingu (partie)</span>
      <strong>{stats.gameRating}</strong>
      <span class="small muted">ze hry s trenérem</span>
    </div>
    <div class="card tile">
      <span class="muted small">Bouřka úloh</span>
      <strong>{stats.stormBest || '–'}</strong>
      <span class="small muted">nejlepší výsledek</span>
    </div>
    <div class="card tile">
      <span class="muted small">Série</span>
      <strong>{streak()} 🔥</strong>
      <span class="small muted">dní v řadě</span>
    </div>
    <div class="card tile">
      <span class="muted small">Strážce (7 dní)</span>
      <strong>{week.pct !== null ? `${week.pct} %` : '–'}</strong>
      <span class="small muted">{week.sec !== null ? `${week.sec.toFixed(1)} s na pozici` : 'zatím nic'}</span>
    </div>
    <div class="card tile">
      <span class="muted small">Opravené chyby</span>
      <strong>{mastered}/{mistakes.length}</strong>
      <span class="small muted">vyřešené aspoň 2×</span>
    </div>
    <div class="card tile">
      <span class="muted small">Koncovky</span>
      <strong>{egSolved}/{ENDGAMES.length}</strong>
      <span class="small muted">zvládnuté</span>
    </div>
  </div>

  {#if advice.length}
    <div class="card">
      <h2>Co dnes trénovat</h2>
      <ul class="advice">
        {#each advice as a}<li><a href={a.href}>{a.text}</a></li>{/each}
      </ul>
    </div>
  {/if}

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
  .narrow {
    max-width: 44rem;
    margin: 0 auto;
    display: grid;
    gap: 0.75rem;
  }
  h1 {
    margin-bottom: 0;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.1rem;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.5rem;
  }
  .tile {
    display: grid;
    gap: 0.15rem;
  }
  .tile strong {
    font-size: 1.5rem;
    font-variant-numeric: tabular-nums;
  }
  .advice {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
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
    font-size: 0.9rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.4rem;
    border-bottom: 1px solid var(--panel-2);
  }
</style>
