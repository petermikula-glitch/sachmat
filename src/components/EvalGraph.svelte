<script lang="ts">
  // Graf průběhu partie: šance bílého na výhru (0–100 %) po každém tahu.
  interface Props {
    /** hodnoty pro pozice 0…n (0 = výchozí pozice), null = zatím nespočítáno */
    values: (number | null)[];
    /** aktuálně zobrazený tah */
    current: number;
    /** tahy s hrubou chybou (ply) */
    marks?: { ply: number; kind: 'blunder' | 'mistake' }[];
    onselect: (ply: number) => void;
  }
  let { values, current, marks = [], onselect }: Props = $props();

  const W = 320;
  const H = 90;
  const n = $derived(Math.max(1, values.length - 1));
  const x = (i: number) => (i / n) * W;
  const y = (v: number) => H - (v / 100) * H;
  const pts = $derived(values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const))));
  const area = $derived.by(() => {
    const p = pts.filter((q): q is readonly [number, number] => !!q);
    if (p.length < 2) return '';
    return `M${p[0][0]},${H / 2} ` + p.map(([a, b]) => `L${a.toFixed(1)},${b.toFixed(1)}`).join(' ') + ` L${p.at(-1)![0]},${H / 2} Z`;
  });
  const line = $derived.by(() => {
    let d = '';
    let pen = false;
    for (const q of pts) {
      if (!q) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)} `;
      pen = true;
    }
    return d;
  });

  function pick(e: PointerEvent) {
    const svg = e.currentTarget as SVGSVGElement;
    const r = svg.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * n);
    onselect(Math.max(0, Math.min(values.length - 1, i)));
  }
</script>

<figure class="eg">
  <svg
    viewBox="0 0 {W} {H}"
    preserveAspectRatio="none"
    role="img"
    aria-label="Graf průběhu partie: šance bílého po každém tahu. Klepnutím vybereš tah."
    onpointerdown={pick}
  >
    <rect class="bg" width={W} height={H} />
    <path class="area w" d={area} />
    <line class="mid" x1="0" x2={W} y1={H / 2} y2={H / 2} />
    <path class="ln" d={line} />
    {#each marks as m}
      {@const v = values[m.ply]}
      {#if v !== null && v !== undefined}
        <circle class="mk {m.kind}" cx={x(m.ply)} cy={y(v)} r="3.2" />
      {/if}
    {/each}
    <line class="cur" x1={x(current)} x2={x(current)} y1="0" y2={H} />
  </svg>
  <figcaption class="muted">Nahoře výhoda bílého, dole černého. Klepni do grafu pro skok na tah.</figcaption>
</figure>

<style>
  .eg {
    margin: 0;
  }
  svg {
    width: 100%;
    height: 90px;
    display: block;
    border-radius: 6px;
    cursor: pointer;
    touch-action: manipulation;
  }
  .bg {
    fill: var(--chart-black);
  }
  .area.w {
    fill: var(--chart-white);
  }
  .mid {
    stroke: #8c8272;
    stroke-width: 1;
    stroke-dasharray: var(--chart-dash);
    vector-effect: non-scaling-stroke;
  }
  .ln {
    fill: none;
    stroke: var(--accent);
    stroke-width: var(--chart-line-w);
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }
  .cur {
    stroke: #1c7ed6;
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  .mk {
    stroke: var(--chart-black);
    stroke-width: var(--chart-dot-edge);
    vector-effect: non-scaling-stroke;
  }
  .mk.blunder {
    fill: var(--bad);
  }
  .mk.mistake {
    fill: var(--warn);
  }
  figcaption {
    font-size: var(--fs-xs);
    margin-top: 0.2rem;
  }
</style>
