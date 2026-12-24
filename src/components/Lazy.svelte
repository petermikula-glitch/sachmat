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
  <!-- obrys obsahu místo textu „Načítám…“: obrazovka po načtení nepřeskočí; čtečka obrazovky text dostane -->
  <div class="skel" aria-live="polite" aria-busy="true">
    <span class="sr">Načítám…</span>
    <span class="b title"></span>
    <span class="b box"></span>
    <span class="b box short"></span>
    <span class="b box"></span>
  </div>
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
  .skel {
    display: grid;
    gap: 0.75rem;
    max-width: 40rem;
    margin: 0 auto;
    padding-block-start: 0.4rem;
    /* krátké načtení neblikne – obrys se ukáže až po chvilce */
    animation: show 0.25s 0.4s both;
  }
  .sr {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .b {
    display: block;
    border-radius: var(--radius, 14px);
    background: linear-gradient(100deg, color-mix(in srgb, var(--muted) 14%, transparent) 30%, color-mix(in srgb, var(--muted) 26%, transparent) 50%, color-mix(in srgb, var(--muted) 14%, transparent) 70%);
    background-size: 300% 100%;
    animation: shimmer 1.4s linear infinite;
  }
  .title {
    block-size: 1.9rem;
    inline-size: 55%;
    border-radius: 8px;
  }
  .box {
    block-size: 6.5rem;
  }
  .box.short {
    block-size: 4rem;
  }
  @keyframes show {
    from {
      opacity: 0;
    }
  }
  @keyframes shimmer {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: -100% 0;
    }
  }
</style>
