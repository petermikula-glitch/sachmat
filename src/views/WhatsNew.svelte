<script lang="ts">
  // Co je nového: přehled novinek posledních verzí s odkazy na vyzkoušení.
  import { WHATS_NEW } from '../content/whatsnew';
</script>

<section class="narrow">
  <a class="back" href="#/nastaveni">← Nastavení</a>
  <h1>Co je nového</h1>
  {#each WHATS_NEW as b, i}
    <details class="card" open={i === 0}>
      <summary><strong>Verze {b.version}</strong> <span class="muted small">· {b.date}</span></summary>
      <ul>
        {#each b.items as it}
          <li>
            <strong>{it.title}</strong>
            <span class="muted">{it.text}</span>
            {#if it.href}<a href={it.href}>Vyzkoušet →</a>{/if}
          </li>
        {/each}
      </ul>
    </details>
  {/each}
</section>

<style>
  summary {
    cursor: pointer;
    min-height: 32px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.8rem;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.15rem;
    line-height: 1.4;
  }
  li a {
    justify-self: start;
    padding: 0.15rem 0;
  }
</style>
