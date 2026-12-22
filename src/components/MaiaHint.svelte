<script lang="ts">
  // Popis soupeře „Maia“ v dialogu nové partie a stav jeho načítání.
  // Zobrazí se, až když si hráč Maiu vybere – teprve tím se začne stahovat model (jednorázově).
  import { maiaFailKind, maiaFailText } from '../lib/maiaFail';
  import { onMount } from 'svelte';
  import { loadMaia, maiaState, onMaiaState, MAIA_DOWNLOAD_MB } from '../lib/maia';

  import { LEVELS } from '../lib/engine';
  import { comparableEngineLevel } from '../lib/ratedLog';

  /** zvolená úroveň (index do LEVELS) */
  let { level }: { level: number } = $props();
  /** úroveň „Počítače“, které Maia na zvolené úrovni silou odpovídá (podle zápasů soupeřů mezi sebou) */
  const like = $derived(LEVELS[comparableEngineLevel(level, 'maia')].label);

  let s = $state({ ...maiaState() });

  onMount(() => {
    const off = onMaiaState((next) => (s = { ...next }));
    loadMaia().catch(() => {
      /* stav ukáže text níže; partie se dá hrát i tak (náhradní soupeř) */
    });
    return off;
  });
</script>

Maia – hraje jako člověk. Neuronová síť naučená na partiích lidí volí tahy, jaké by zahrál hráč zvolené síly, včetně
typických chyb. <strong data-testid="maia-like">Je slabší, než říká číslo úrovně: na úrovni {level + 1} hraje zhruba jako „Počítač“ – {like}</strong>
(nejvýš jako Úroveň 4). Zkušební: napoprvé se jednorázově stáhne asi {MAIA_DOWNLOAD_MB} MB, potom hraje i bez připojení.
<span class="maia-status" role="status">
  {#if s.status === 'loading'}
    {s.progress > 0 && s.progress < 1 ? `Stahuji… ${Math.round(s.progress * 100)} %` : 'Připravuji…'}
  {:else if s.status === 'ready'}
    Připraveno ✓
  {:else if s.status === 'unsupported'}
    Tento prohlížeč Maiu nespustí – hrát bude běžný „lidský“ soupeř.
  {:else if s.status === 'failed'}
    {maiaFailText(maiaFailKind(s.error), 'opponent')}
  {/if}
</span>

<style>
  .maia-status {
    display: block;
    margin-top: 0.25rem;
    font-weight: 600;
  }
</style>
