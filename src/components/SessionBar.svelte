<script lang="ts">
  // Lišta dnešního plánu nad cvičením. V řízeném tréninku vede hráče kroky jeden po druhém; mimo něj se ukáže
  // na obrazovce, která patří ke kroku plánu. V obou případech říká, jak daleko krok je a kolik zbývá – u kroků
  // na víc úloh počtem (3/12 · zbývá 9), u kroků na jedno kolo průběhem kola, který hlásí cvičení samo.
  import { route } from '../lib/store.svelte';
  import { todaySteps, peekSteps, session, endSession, sessionView, goNextStep, live, stepLeft } from '../lib/todayPlan.svelte';
  import type { PlanStep } from '../lib/plan';

  // mimo řízený trénink se plán jen čte (závislost na trase: plán mohl mezitím vzniknout na úvodní obrazovce)
  const all = $derived(session.on ? todaySteps() : route.path ? peekSteps() : []);
  const view = $derived(sessionView(session.on ? all : [], session.step, route.path));
  const { steps, idx, cur: sCur, curDone: sDone, next, allDone, here } = $derived(view);
  const path = $derived(route.path.split('?')[0]);
  const home = $derived(path.replace(/\/$/, '') === '');
  /** mimo řízený trénink: krok plánu, na jehož obrazovce hráč právě je (nesplněný má přednost) */
  const onStep = $derived.by((): PlanStep | undefined => {
    if (session.on) return undefined;
    const mine = all.filter((x) => x.href.slice(1).split('?')[0] === path && (!x.href.includes('filtr=') || route.path.includes(x.href.split('filtr=')[1].split('&')[0])));
    return mine.find((x) => x.done < x.goal) ?? mine[0];
  });
  const cur = $derived(session.on ? sCur : onStep);
  const curDone = $derived(session.on ? sDone : !!onStep && onStep.done >= onStep.goal);
  const goNext = () => goNextStep(view);
  /** průběh: u kroku na víc úloh z plánu, u kroku na jedno kolo z cvičení (když ho hlásí a jsme na jeho obrazovce) */
  const liveHere = $derived(live.total > 0 && live.path === path);
  const prog = $derived.by(() => {
    if (!cur || curDone) return null;
    if (cur.goal > 1) return { done: Math.min(cur.done, cur.goal), total: cur.goal, text: stepLeft(cur) };
    if (liveHere && (session.on ? here : true)) return { done: live.done, total: live.total, text: `${live.done}/${live.total}${live.unit ? ' ' + live.unit : ''} · zbývá ${live.total - live.done}` };
    return null;
  });
</script>

{#if cur && !home}
  <div class="sbar" class:plain={!session.on} role="status" data-testid="plan-bar">
    {#if session.on && allDone}
      <span class="t"><strong>Dnešní plán splněn 🎉</strong></span>
      <a class="button primary" href="#/" onclick={endSession}>Hotovo</a>
    {:else}
      <span class="t">
        {#if session.on}<span class="muted">{idx + 1}/{steps.length}</span>{:else}<span class="muted">Plán:</span>{/if}
        <strong>{cur.label}</strong>
        {#if prog}<span class="muted left" data-testid="plan-left">{prog.text}</span>{/if}
        {#if curDone}<span class="ok">✓ splněno</span>{/if}
      </span>
      {#if session.on}
        <!-- vždy jen jedna hlavní akce, ať se na telefon vejde název kroku -->
        {#if curDone && next}
          <button class="primary" onclick={goNext}>Další krok →</button>
        {:else if curDone}
          <a class="button primary" href="#/" onclick={endSession}>Hotovo</a>
        {:else if !here}
          <a class="button" href={cur.href}>Zpět ke kroku</a>
        {:else if next}
          <button onclick={goNext}>Přeskočit</button>
        {/if}
      {:else if curDone}
        <a class="button" href="#/">Na plán</a>
      {/if}
    {/if}
    {#if session.on}<button class="x" onclick={endSession} aria-label="Ukončit trénink">✕</button>{/if}
    {#if prog}<progress class="pbar" max={prog.total} value={prog.done} aria-label="Průběh kroku"></progress>{/if}
  </div>
{/if}

<style>
  .sbar {
    position: sticky;
    flex-wrap: wrap;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0 0 0.5rem;
    padding: 0.2rem 0.2rem 0.2rem 0.75rem;
    border-radius: 12px;
    background: var(--panel);
    border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    box-shadow: var(--shadow-sm);
    font-size: var(--fs-sm);
  }
  .t {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 0.4rem;
    align-items: baseline;
    white-space: nowrap;
    overflow: hidden;
  }
  .t strong {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ok {
    color: var(--good);
    font-weight: 700;
  }
  /* tlačítka lišty jsou plnohodnotný cíl pro prst (44 px), i když je lišta nízká */
  button,
  .button {
    flex: none;
    padding: 0.3rem 0.8rem;
    min-block-size: 44px;
    font-size: var(--fs-sm);
  }
  .x {
    background: none;
    border: 0;
    color: var(--muted);
    min-inline-size: 44px;
    padding: 0;
  }
  .sbar.plain {
    padding-block: 0.45rem;
    padding-inline-end: 0.75rem;
  }
  .left {
    flex: none;
  }
  /* průběh kroku: tenký pruh přes celou šířku lišty pod textem */
  .pbar {
    flex: 1 0 100%;
    block-size: 4px;
    margin: 0 0.55rem 0.15rem 0;
    appearance: none;
    border: 0;
    border-radius: 2px;
    background: color-mix(in srgb, var(--muted) 25%, transparent);
    overflow: hidden;
  }
  .pbar::-webkit-progress-bar {
    background: transparent;
  }
  .pbar::-webkit-progress-value {
    background: var(--accent);
    border-radius: 2px;
    transition: inline-size 0.25s ease;
  }
  .pbar::-moz-progress-bar {
    background: var(--accent);
    border-radius: 2px;
  }
</style>
