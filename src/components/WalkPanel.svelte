<script lang="ts">
  import Icon from './Icon.svelte';
  import CoachText from './CoachText.svelte';
  import HumanShare from './HumanShare.svelte';
  import { sansToUci } from '../lib/humanShare';
  import { CLASS_ICON, CLASS_LABEL, type MoveReview } from '../lib/coach';

  let {
    reviews,
    sans,
    ply,
    myColor,
    startFen,
    evals = null,
    onply,
    onclose,
    onplayhere,
  }: {
    reviews: (MoveReview | null)[];
    sans: string[];
    /** zobrazená pozice: 0 = výchozí, n = po n-tém tahu */
    ply: number;
    myColor: 'w' | 'b';
    startFen: string;
    /** šance bílého (0–100) po každém tahu, pokud jsou spočítané */
    evals?: (number | null)[] | null;
    onply: (p: number) => void;
    onclose: () => void;
    onplayhere?: () => void;
  } = $props();

  const total = $derived(sans.length);
  const i = $derived(ply - 1);
  const r = $derived(i >= 0 ? reviews[i] : null);
  /** tahy partie v UCI (panel dostává jen zápis) – pro větu „jak častá je tahle chyba“ */
  const uciMoves = $derived(sansToUci(startFen, sans));
  const startBlack = $derived(startFen.split(' ')[1] === 'b');
  const startNo = $derived(+startFen.split(' ')[5] || 1);
  /** barva, která hrála tah s indexem k */
  const colorOf = (k: number) => ((k % 2 === 0) !== startBlack ? 'w' : 'b');
  const label = (k: number) => {
    const idx = k + (startBlack ? 1 : 0);
    return `${startNo + Math.floor(idx / 2)}.${idx % 2 ? '..' : ''} ${sans[k]}`;
  };
  const isError = (x: MoveReview | null | undefined) =>
    !!x && (x.cls === 'inaccuracy' || x.cls === 'mistake' || x.cls === 'blunder');
  const nextError = $derived(reviews.findIndex((x, k) => k > i && isError(x)));
  const prevError = $derived.by(() => {
    for (let k = i - 1; k >= 0; k--) if (isError(reviews[k])) return k;
    return -1;
  });

  /** moje šance (0–100) v pozici po tahu s indexem k */
  function myWin(k: number): number | null {
    const v = evals?.[k + 1];
    if (v === null || v === undefined) return null;
    return myColor === 'w' ? v : 100 - v;
  }
  function standing(w: number): string {
    if (w >= 90) return 'stojíš na výhru';
    if (w >= 65) return 'stojíš lépe';
    if (w > 35) return 'pozice je zhruba vyrovnaná';
    if (w > 10) return 'stojíš hůř';
    return 'stojíš na prohru';
  }
  const oppNote = $derived.by(() => {
    if (i < 0 || colorOf(i) === myColor) return null;
    const after = myWin(i);
    const before = i > 0 ? myWin(i - 1) : 50;
    if (after === null) return null;
    const parts: string[] = [];
    if (before !== null && after - before >= 12) parts.push('Soupeř tady chyboval – teď máš šanci na zisk. Hledej šachy, braní a hrozby!');
    else if (before !== null && before - after >= 12) parts.push('Silný tah soupeře.');
    parts.push(`Po tomto tahu ${standing(after)}.`);
    return parts.join(' ');
  });
  const better = $derived(
    r && (r.cls === 'good' || r.cls === 'ok') && r.bestSan && r.bestSan !== r.san
      ? `Nejpřesnější bylo ${r.bestSan}${r.bestLine.length > 1 ? ` (${r.bestLine.join(' ')})` : ''}.`
      : null,
  );
</script>

<section class="card walk" aria-label="Průchod partií s trenérem">
  <div class="top">
    <strong>Průchod partií</strong>
    <span class="muted small">tah {ply} / {total}</span>
    <button class="link close" onclick={onclose}>Ukončit</button>
  </div>

  {#if ply === 0}
    <p>Výchozí pozice. Projdeme partii tah po tahu: u tvých tahů ti řeknu, jak byly dobré a co bylo lepší, u soupeřových, co se změnilo.</p>
  {:else if r}
    <h3 class="cls {r.only ? 'only' : r.cls}">
      <span>{label(i)}</span>
      <span class="chip">{r.only ? '! Skvělý tah' : `${CLASS_ICON[r.cls]} ${CLASS_LABEL[r.cls]}`}</span>
    </h3>
    {#each r.lines as l}<CoachText text={l} />{/each}
    {#if better}<CoachText text={better} />{/if}
    {#if isError(r) && r.bestLine.length > 1}
      <p class="muted small">Nejlepší pokračování: <CoachText tag="span" text={r.bestLine.join(' ')} /></p>
    {/if}
    <HumanShare {startFen} moves={uciMoves} {ply} review={r} />
  {:else}
    <h3 class="cls opp"><span>{label(i)}</span><span class="chip">tah soupeře</span></h3>
    <p>{oppNote ?? 'Soupeř táhl. Co tím chce? Podívej se na jeho šachy, braní a hrozby.'}</p>
  {/if}

  <div class="nav">
    <button onclick={() => onply(Math.max(0, ply - 1))} disabled={ply === 0} aria-label="Předchozí tah">◀</button>
    <button class="primary" onclick={() => onply(Math.min(total, ply + 1))} disabled={ply >= total}>Další tah ▶</button>
  </div>
  <div class="nav jumps">
    <button onclick={() => onply(prevError + 1)} disabled={prevError < 0}><Icon name="skipStart" size={18} /> Předchozí chyba</button>
    <button onclick={() => onply(nextError + 1)} disabled={nextError < 0}>Další chyba <Icon name="skipEnd" size={18} /></button>
  </div>
  {#if onplayhere && ply > 0 && ply < total}
    <button class="link" onclick={onplayhere}>Zahrát si tuto pozici znovu</button>
  {/if}
</section>

<style>
  .walk {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.45rem;
    border-color: var(--accent);
  }
  .top {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
  }
  .close {
    margin-left: auto;
  }
  h3.cls {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin: 0;
    font-size: var(--fs-base);
  }
  .chip {
    font-size: var(--fs-sm);
    padding: 0.15rem 0.55rem;
    border-radius: 99px;
    background: color-mix(in srgb, var(--c, var(--muted)) 18%, transparent);
    color: var(--c, var(--muted));
    white-space: nowrap;
  }
  .only {
    --c: #1c7ed6;
  }
  .best,
  .good {
    --c: #2f9e44;
  }
  .ok {
    --c: #5c940d;
  }
  .inaccuracy {
    --c: #e67700;
  }
  .mistake {
    --c: #e8590c;
  }
  .blunder {
    --c: #e03131;
  }
  .nav {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.4rem;
  }
  .nav.jumps {
    grid-template-columns: 1fr 1fr;
  }
  .nav button {
    min-height: 2.6rem;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
