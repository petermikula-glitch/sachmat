<script lang="ts">
  // Přepínač částí jedné záložky (Hrát: s počítačem / s kamarádem; Já: přehled / podrobnosti / nastavení).
  let { items, current, label }: { items: { href: string; key: string; label: string }[]; current: string; label: string } = $props();
</script>

<nav class="segnav no-print" aria-label={label}>
  {#each items as it (it.key)}
    <a href={it.href} class:active={it.key === current} aria-current={it.key === current ? 'page' : undefined}>{it.label}</a>
  {/each}
</nav>

<style>
  .segnav {
    display: flex;
    gap: 0.25rem;
    padding: 0.2rem;
    margin: 0 auto 0.6rem;
    max-width: 30rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--muted) 14%, transparent);
  }
  a {
    flex: 1;
    min-block-size: 40px;
    display: grid;
    place-items: center;
    text-align: center;
    padding: 0 0.5rem;
    border-radius: 999px;
    color: var(--muted);
    text-decoration: none;
    font-size: var(--fs-base);
    font-weight: 600;
  }
  a.active {
    background: var(--panel);
    color: var(--text, inherit);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
  }
</style>
