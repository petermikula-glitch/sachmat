<script lang="ts">
  // Obrazovka načtená až při otevření (menší první načtení aplikace).
  import type { Component } from 'svelte';

  let {
    load,
    props = {},
  }: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    load: () => Promise<{ default: Component<any> }>;
    props?: Record<string, unknown>;
  } = $props();
</script>

{#await load()}
  <p class="muted loading" aria-live="polite">Načítám…</p>
{:then m}
  {@const View = m.default}
  <View {...props} />
{:catch}
  <div class="card">
    <p>Tuhle obrazovku se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.</p>
    <button class="primary" onclick={() => location.reload()}>Načíst znovu</button>
  </div>
{/await}

<style>
  .loading {
    /* krátké načtení neblikne – text se ukáže až po chvilce */
    animation: show 0.2s 0.4s both;
  }
  @keyframes show {
    from {
      opacity: 0;
    }
  }
</style>
