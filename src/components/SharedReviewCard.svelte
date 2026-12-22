<script lang="ts">
  // Společné shrnutí online partie: přesnost, počty chyb a klíčové momenty obou hráčů vedle sebe.
  import { parseShared, moveLabel, MOMENT_LABEL, timeSummary, spanText, type SharedReview } from '../lib/sharedReview';

  let {
    shared,
    myColor,
    names,
    whiteStarts = true,
    times = [],
    clocked = false,
    sans = [],
    onpick,
  }: {
    shared: { w: unknown; b: unknown };
    myColor: 'w' | 'b';
    names: { w: string; b: string };
    whiteStarts?: boolean;
    /** čas na každý půltah (ms, -1 neznámý) a jestli šlo o partii na hodiny */
    times?: number[];
    clocked?: boolean;
    /** zápis tahů partie (pro popisek nejdelšího přemýšlení) */
    sans?: string[];
    /** ťuknutí na moment: ukázat pozici po tom tahu */
    onpick: (ply: number) => void;
  } = $props();

  const sides = $derived(
    (['w', 'b'] as const).map((c) => ({ c, name: c === myColor ? 'Ty' : names[c], me: c === myColor, r: parseShared(shared[c]) as SharedReview | null })).sort((a, b) => Number(b.me) - Number(a.me)),
  );
  const both = $derived(sides.every((s) => s.r));
  const timeRows = $derived(sides.map((s) => ({ ...s, t: timeSummary(times, s.c, whiteStarts) })).filter((s) => s.t));
  /** momenty obou hráčů v pořadí partie */
  const moments = $derived(sides.flatMap((s) => (s.r?.moments ?? []).map((m) => ({ ...m, who: s.name, me: s.me }))).sort((a, b) => a.ply - b.ply));
</script>

<div class="card shared" data-testid="shared-review">
  <h2>Shrnutí pro oba</h2>
  <table>
    <thead><tr><th></th><th>Přesnost</th><th>Hrubé chyby</th><th>Chyby</th><th>Nepřesnosti</th></tr></thead>
    <tbody>
      {#each sides as s (s.c)}
        <tr data-side={s.me ? 'me' : 'opp'}>
          <th>{s.name}</th>
          {#if s.r}
            <td><strong>{s.r.acc} %</strong></td><td>{s.r.blunders}</td><td>{s.r.mistakes}</td><td>{s.r.inaccuracies}</td>
          {:else}
            <td colspan="4" class="muted">zatím neposlal(a) – rozbor se spustí, až partii otevře</td>
          {/if}
        </tr>
      {/each}
    </tbody>
  </table>
  {#if moments.length}
    <h3>Klíčové momenty</h3>
    <ul>
      {#each moments as m (m.ply)}
        <li>
          <button class="link" onclick={() => onpick(m.ply)}>{moveLabel(m.ply, m.san, whiteStarts)}</button>
          <span class="muted small">{m.who} · {MOMENT_LABEL[m.cls]}{m.best ? ` · lepší bylo ${m.best}` : ''}</span>
        </li>
      {/each}
    </ul>
  {:else if both}
    <p class="muted small">Žádná větší chyba na žádné straně – čistá partie.</p>
  {/if}
  {#if timeRows.length}
    <h3>Čas na tah</h3>
    <ul data-testid="shared-times">
      {#each timeRows as s (s.c)}
        <li>
          <strong>{s.name}</strong>
          <span class="muted small">
            obvykle {spanText(s.t!.median)}{#if s.t!.longest}, nejdéle {spanText(s.t!.longest.ms)} nad tahem
              <button class="link" onclick={() => onpick(s.t!.longest!.ply)}>{moveLabel(s.t!.longest.ply, sans[s.t!.longest.ply - 1] ?? '', whiteStarts)}</button>{/if}{#if clocked && s.t!.fast}
              · {s.t!.fast} z {s.t!.n} tahů do 3 vteřin{/if}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
  <p class="muted small">Každému rozebral jeho tahy trenér na jeho zařízení. Ťukni na moment a projděte si ho spolu ve společném rozboru.</p>
</div>

<style>
  h2 {
    margin: 0 0 0.4rem;
    font-size: 1.1rem;
  }
  h3 {
    margin: 0.7rem 0 0.3rem;
    font-size: 0.95rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.25rem 0.4rem 0.25rem 0;
    font-variant-numeric: tabular-nums;
  }
  thead th {
    font-weight: 500;
    color: var(--muted);
    font-size: 0.8rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.25rem;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: baseline;
  }
</style>
