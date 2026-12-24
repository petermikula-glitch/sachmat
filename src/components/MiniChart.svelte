<script lang="ts">
  // Jednoduchý graf jedné řady (čára nebo sloupce) s popiskem po najetí/klepnutí.
  interface Props {
    values: number[];
    labels: string[];
    kind?: 'line' | 'bar';
    max?: number;
    unit?: string;
    /** popis pro čtečky obrazovky */
    title: string;
  }
  let { values, labels, kind = 'line', max, unit = '', title }: Props = $props();

  const W = 320;
  const H = 140;
  const PAD = { l: 30, r: 8, t: 10, b: 18 };
  let active = $state<number | null>(null);

  const top = $derived(max ?? Math.max(1, ...values));
  const ticks = $derived([0, top / 2, top].map((v) => Math.round(v)));
  const step = $derived((W - PAD.l - PAD.r) / Math.max(1, values.length));
  const x = (i: number) => PAD.l + step * i + step / 2;
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / top);
  const path = $derived(values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '));
  const barW = $derived(Math.max(2, Math.min(18, step - 2)));
</script>

<figure class="chart">
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={title} onpointerleave={() => (active = null)}>
    {#each ticks as t}
      <line class="grid" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
      <text class="axis" x={PAD.l - 4} y={y(t) + 3} text-anchor="end">{t}</text>
    {/each}
    {#if kind === 'line'}
      <path class="line" d={path} />
      {#each values as v, i}
        <circle class="dot" class:on={active === i} cx={x(i)} cy={y(v)} r={active === i ? 4.5 : 3} />
      {/each}
    {:else}
      {#each values as v, i}
        {@const h = Math.max(v > 0 ? 2 : 0, H - PAD.b - y(v))}
        <rect class="bar" class:on={active === i} x={x(i) - barW / 2} y={H - PAD.b - h} width={barW} height={h} rx="2" />
      {/each}
    {/if}
    <!-- velké neviditelné cíle pro najetí a klepnutí -->
    {#each values as _, i}
      <rect
        class="hit"
        x={x(i) - step / 2}
        y={0}
        width={step}
        height={H}
        role="presentation"
        onpointerenter={() => (active = i)}
        onpointerdown={() => (active = i)}
      />
    {/each}
    {#if labels.length}
      <text class="axis" x={x(0)} y={H - 4} text-anchor="start">{labels[0]}</text>
      <text class="axis" x={x(values.length - 1)} y={H - 4} text-anchor="end">{labels[labels.length - 1]}</text>
    {/if}
  </svg>
  <figcaption class="tip" aria-live="polite">
    {#if active !== null}
      <strong>{values[active]}{unit}</strong> · {labels[active]}
    {:else}
      <span class="muted">Klepni na bod pro detail.</span>
    {/if}
  </figcaption>
</figure>

<style>
  .chart {
    margin: 0;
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
  .line {
    fill: none;
    stroke: var(--accent);
    stroke-width: var(--chart-line-w);
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .dot {
    fill: var(--accent);
    stroke: var(--panel);
    stroke-width: var(--chart-dot-edge);
  }
  .bar {
    fill: var(--accent);
    opacity: 0.85;
  }
  .bar.on,
  .dot.on {
    opacity: 1;
  }
  .hit {
    fill: transparent;
  }
  .tip {
    font-size: var(--fs-sm);
    min-height: 1.3em;
    margin-top: 0.2rem;
  }
</style>
