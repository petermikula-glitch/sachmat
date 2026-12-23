<script lang="ts">
  // Panel s úkolem od trenéra pod šachovnicí: navádění otázkami, „Co ti hrozí?“ a „Proč tento tah?“.
  // Stav úkolu a vyhodnocení odpovědí je v lib/coachTasks.svelte.ts.
  import CoachSheet from './CoachSheet.svelte';
  import SocraticPanel from './SocraticPanel.svelte';
  import { REASONS } from '../lib/why';
  import type { CoachTask, CoachTasks } from '../lib/coachTasks.svelte';

  let {
    tasks,
    task,
    anchor,
    lastSan,
    onreveal,
  }: {
    tasks: CoachTasks;
    /** rozpracovaný úkol (tasks.task) */
    task: CoachTask;
    /** CSS selektor šachovnice, pod/vedle které se panel drží */
    anchor: string;
    /** poslední tah soupeře (česky) */
    lastSan: string | undefined;
    /** navádění otázkami došlo k tahu: ukázat ho na šachovnici */
    onreveal: (uci: string) => void;
  } = $props();
</script>

<CoachSheet title={task.kind === 'socratic' ? 'Naveď mě' : task.kind === 'threat' ? 'Co ti hrozí?' : 'Proč tento tah?'} {anchor}>
  {#if task.kind === 'socratic'}
    <SocraticPanel plain fen={task.fen} best={task.best} bind:picked={tasks.picked} bind:shapes={tasks.shapes} onclose={() => tasks.close()} {onreveal} />
  {:else if task.kind === 'threat'}
    {#if !task.result}
      <p>Soupeř zahrál <strong>{lastSan}</strong>. Co ti teď hrozí? Ťukni na ohroženou figuru nebo na pole, kam soupeř chce táhnout.</p>
      <div class="row">
        <button onclick={() => tasks.answerThreat(true)}>Nevím</button>
      </div>
    {:else}
      <p class={task.result.ok ? 'good-text' : 'bad-text'}>{task.result.text}</p>
      <p class="muted small">Teď najdi tah, který hrozbu řeší – nebo něco ještě silnějšího.</p>
      <div class="row"><button class="primary" onclick={() => tasks.close()}>Jdu táhnout</button></div>
    {/if}
  {:else}
    {#if !task.answer}
      <p>Kritická chvíle. Proč jsi zahrál <strong>{task.review.san}</strong>?</p>
      <div class="reasons">
        {#each REASONS as r}<button onclick={() => tasks.answerWhy(r.id)}>{r.label}</button>{/each}
      </div>
    {:else}
      <p class={task.answer.ok ? 'good-text' : 'bad-text'}>{task.answer.text}</p>
      <div class="row"><button class="primary" onclick={() => tasks.close()}>Pokračovat</button></div>
    {/if}
  {/if}
</CoachSheet>

<style>
  .reasons {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
  .reasons button {
    text-align: left;
    justify-content: flex-start;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
