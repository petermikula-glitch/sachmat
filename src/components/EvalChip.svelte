<script lang="ts">
  // Průběžné hodnocení partie ve stavovém řádku: malý graf posledních tahů, číslo a slovní hodnocení –
  // vše z pohledu hráče (nahoře = dobře pro něj), ne bílého.
  import type { Score } from '../lib/engine';
  import { evalWord, trailPoints } from '../lib/evalText';

  let {
    score,
    myColor,
    trail = [],
    compact = false,
  }: {
    score: Score;
    myColor: 'w' | 'b';
    /** šance bílého na výhru po každém půltahu až po zobrazenou pozici */
    trail?: (number | null)[];
    /** bez grafu (dohraná partie: ve stavovém řádku je výsledek a místa je málo) */
    compact?: boolean;
  } = $props();

  const W = 44;
  const H = 20;
  const w = $derived(evalWord(score, myColor));
  const raw = $derived(trailPoints(trail, myColor));
  // svislé měřítko se přizpůsobí: malé výkyvy kolem vyrovnané pozice by jinak byly rovná čára
  const range = $derived(Math.min(50, Math.max(12, ...raw.map(([, y]) => Math.abs(y - 50)))));
  const pts = $derived(raw.map(([x, y]) => [x * W, H / 2 - ((y - 50) / range) * (H / 2 - 1.5)] as const));
  const line = $derived(pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
  const area = $derived(pts.length > 1 ? `M${pts[0][0].toFixed(1)},${H / 2} ${line.replace(/^M/, 'L')} L${pts.at(-1)![0].toFixed(1)},${H / 2} Z` : '');
  const end = $derived(pts.at(-1));
</script>

<span class="eval {w.tone}" data-testid="eval-chip" title="Hodnocení pozice z tvého pohledu" aria-label="Hodnocení pozice: {w.word}, {w.num}">
  {#if pts.length > 2 && !compact}
    <svg viewBox="0 0 {W} {H}" width={W} height={H} aria-hidden="true">
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} class="mid" />
      <path d={area} class="area" />
      <path d={line} class="line" />
      {#if end}<circle cx={Math.min(W - 2, end[0])} cy={Math.max(2, Math.min(H - 2, end[1]))} r="2.2" class="dot" />{/if}
    </svg>
  {/if}
  <strong>{w.num}</strong>
  <span class="word">{w.word}</span>
</span>

<style>
  /* Chip se smí zúžit: stavový řádek telefonu je úzký a vedle hodnocení bývá stav partie i hodnocení tahu.
     Číslo zůstává vždy, slovo se zkrátí „…“ – řádek nikdy nepřeteče přes okraj obrazovky. */
  .eval {
    flex: 0 1 auto;
    /* nejmíň číslo s okrajem – slovo se smí zkrátit až do nuly */
    min-width: min-content;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    margin-left: auto;
    padding: 0.1rem 0.5rem 0.1rem 0.35rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--tone) 13%, transparent);
    font-size: var(--fs-sm);
    line-height: 1.2;
    white-space: nowrap;
    --tone: var(--muted);
  }
  .eval.good {
    --tone: var(--good);
  }
  .eval.bad {
    --tone: var(--bad);
  }
  strong {
    flex: none;
    font-variant-numeric: tabular-nums;
    color: var(--text);
  }
  .word {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--tone);
    font-weight: 600;
  }
  svg {
    flex: none;
    overflow: visible;
  }
  .mid {
    stroke: color-mix(in srgb, var(--muted) 55%, transparent);
    stroke-width: 1;
    stroke-dasharray: var(--chart-dash);
  }
  .area {
    fill: color-mix(in srgb, var(--tone) 28%, transparent);
  }
  .line {
    fill: none;
    stroke: var(--tone);
    stroke-width: var(--chart-line-w);
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .dot {
    fill: var(--tone);
  }
  /* úzký telefon: graf ustoupí, číslo a slovo zůstanou */
  @media (max-width: 380px) {
    svg {
      display: none;
    }
  }
</style>
