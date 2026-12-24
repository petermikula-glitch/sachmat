<script lang="ts">
  // Graf úrovně za celou dobu: jedna čára (odhad síly po týdnech + dnešek) s pásmem nejistoty.
  // Osa začíná u nejnižší hodnoty, ne u nuly – jinak by se změna o sto bodů v grafu ztratila.
  // Svislá čárkovaná značka = od toho týdne stojí odhad na jiných zdrojích (skok není změna hráče).
  import type { LevelPoint } from '../lib/level';

  let { points }: { points: LevelPoint[] } = $props();

  const W = 340;
  const H = 150;
  const PAD = { l: 34, r: 10, t: 10, b: 20 };
  let active = $state<number | null>(null);

  const r100 = (v: number, up: boolean) => (up ? Math.ceil(v / 100) : Math.floor(v / 100)) * 100;
  const lows = $derived(points.map((p) => p.lo ?? p.rating));
  const highs = $derived(points.map((p) => p.hi ?? p.rating));
  /** osa: celé stovky kolem dat, aspoň 300 bodů vysoká */
  const range = $derived.by(() => {
    let lo = r100(Math.min(...lows) - 30, false);
    let hi = r100(Math.max(...highs) + 30, true);
    if (hi - lo < 300) {
      const mid = (lo + hi) / 2;
      lo = r100(mid - 150, false);
      hi = lo + 300;
    }
    return { lo: Math.max(300, lo), hi };
  });
  const ticks = $derived([range.lo, Math.round((range.lo + range.hi) / 200) * 100, range.hi]);
  const step = $derived((W - PAD.l - PAD.r) / Math.max(1, points.length - 1));
  const x = (i: number) => (points.length === 1 ? (W + PAD.l - PAD.r) / 2 : PAD.l + step * i);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - range.lo) / (range.hi - range.lo));
  const line = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join(' '));
  /** pásmo jen přes souvislé úseky, kde je nejistota známá */
  const bands = $derived.by(() => {
    const out: string[] = [];
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 2) {
        const top = run.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(points[i].hi!).toFixed(1)}`).join(' ');
        const bottom = [...run].reverse().map((i) => `L${x(i).toFixed(1)},${y(points[i].lo!).toFixed(1)}`).join(' ');
        out.push(`${top} ${bottom} Z`);
      }
      run = [];
    };
    points.forEach((p, i) => (p.lo !== undefined && p.hi !== undefined ? run.push(i) : flush()));
    flush();
    return out;
  });
  const fmt = (d: string) => `${Number(d.slice(8, 10))}. ${Number(d.slice(5, 7))}. ${d.slice(0, 4)}`;
  const hitW = $derived(Math.max(14, step));
  const summary = $derived(
    points.length >= 2
      ? `Graf úrovně od ${fmt(points[0].date)} do dneška: z ${points[0].rating} na ${points[points.length - 1].rating}`
      : 'Graf úrovně: zatím jeden bod',
  );
</script>

<figure class="lchart" data-testid="level-chart">
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={summary} onpointerleave={() => (active = null)}>
    {#each ticks as t}
      <line class="grid" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
      <text class="axis" x={PAD.l - 4} y={y(t) + 3} text-anchor="end">{t}</text>
    {/each}
    {#each bands as d}<path class="band" {d} />{/each}
    {#each points as p, i}
      {#if p.changed}<line class="src" x1={x(i)} x2={x(i)} y1={PAD.t} y2={H - PAD.b} />{/if}
    {/each}
    <path class="line" d={line} />
    {#each points as p, i}
      <circle class="dot" class:now={p.now} class:on={active === i} cx={x(i)} cy={y(p.rating)} r={active === i || p.now ? 4.5 : points.length > 40 ? 1.5 : 3} />
    {/each}
    {#each points as _, i}
      <rect class="hit" x={x(i) - hitW / 2} y={0} width={hitW} height={H} role="presentation" onpointerenter={() => (active = i)} onpointerdown={() => (active = i)} />
    {/each}
    <text class="axis" x={PAD.l} y={H - 5} text-anchor="start">{fmt(points[0].date)}</text>
    {#if points.length > 1}<text class="axis" x={W - PAD.r} y={H - 5} text-anchor="end">dnes</text>{/if}
  </svg>
  <figcaption class="tip" aria-live="polite">
    {#if active !== null}
      {@const p = points[active]}
      <strong>{p.rating}</strong>{#if p.lo !== undefined}{' '}<span class="muted">({p.lo}–{p.hi})</span>{/if} · {p.now ? 'dnes' : `týden od ${fmt(p.date)}`}{#if p.changed}{' '}· <span class="muted">odhad od té doby stojí na jiných zdrojích</span>{/if}
    {:else}
      <span class="muted">Čára = odhad síly, pásmo = jeho nejistota. Klepni na bod pro detail.</span>
    {/if}
    {#if points.some((p) => p.changed)}
      <span class="muted small note" data-testid="level-chart-note">Svislá čára: od toho týdne přibyl nebo ubyl zdroj odhadu (rating z Lichess, test, partie). Skok v tom místě není změna tvé hry.</span>
    {/if}
  </figcaption>
</figure>

<style>
  .lchart {
    margin: 0.5rem 0 0;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
    touch-action: pan-y;
  }
  .grid {
    stroke: var(--panel-2);
    stroke-width: 1;
  }
  .axis {
    fill: var(--muted);
    font-size: 9px;
  }
  .band {
    fill: var(--accent);
    opacity: 0.16;
  }
  .line {
    fill: none;
    stroke: var(--accent);
    stroke-width: var(--chart-line-w);
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .src {
    stroke: var(--muted);
    stroke-width: 1;
    stroke-dasharray: var(--chart-dash);
  }
  .dot {
    fill: var(--accent);
    stroke: var(--panel);
    stroke-width: var(--chart-dot-edge);
  }
  .dot.now {
    fill: var(--panel);
    stroke: var(--accent);
    stroke-width: 2.5;
  }
  .hit {
    fill: transparent;
  }
  .tip {
    font-size: var(--fs-sm);
    min-height: 1.3em;
    margin-top: 0.2rem;
  }
  .note {
    display: block;
    margin-top: 0.2rem;
  }
</style>
