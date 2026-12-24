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
    gap: 0.2rem;
    padding: 0.2rem;
    margin: 0 auto 0.6rem;
    max-width: 30rem;
    border-radius: 999px;
    background: color-mix(in srgb, var(--muted) 14%, transparent);
    /* velikost písma se řídí šířkou lišty (viz níže) */
    container-type: inline-size;
  }
  a {
    /* políčko je široké podle textu a zbylé místo si rozdělí rovným dílem – delší popisek dostane víc */
    flex: 1 1 auto;
    min-block-size: 40px;
    display: grid;
    place-items: center;
    text-align: center;
    padding: 0 0.35em;
    border-radius: 999px;
    color: var(--muted);
    text-decoration: none;
    /*
     * Popisky se nesmí zalomit („S počítačem“ na dva řádky). Na iPhonu se zvětšeným písmem se tři popisky
     * do šířky nevešly; písmo proto nepřeroste 4 % šířky lišty. Rezerva počítá i s širším náhradním písmem, než se načte písmo aplikace.
     */
    white-space: nowrap;
    font-size: min(var(--fs-base), 4cqw);
    font-weight: 600;
    transition:
      background-color 0.18s,
      color 0.18s;
  }
  a.active {
    background: var(--panel);
    color: var(--text, inherit);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
  }
</style>
