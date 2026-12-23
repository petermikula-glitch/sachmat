<script lang="ts">
  // Kulatý portrét: tvář soupeře nebo avatar hráče. Tenký kroužek ho oddělí i od podkladu stejné barvy.
  import Illustration from './Illustration.svelte';
  import type { IllustrationName } from '../content/illustrations';

  let { name, alt = '', size = 32, eager = false }: { name: IllustrationName; alt?: string; size?: number; eager?: boolean } = $props();
</script>

<span class="face" style:--face="{size}px">
  <Illustration {name} {alt} {size} decorative={!alt} {eager} />
</span>

<style>
  .face {
    display: inline-grid;
    flex: none;
    inline-size: var(--face);
    block-size: var(--face);
    border-radius: 50%;
    overflow: hidden;
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--muted) 35%, transparent);
    vertical-align: middle;
  }
</style>
