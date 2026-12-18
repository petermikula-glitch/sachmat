<script lang="ts">
  // Text trenéra: pole a tahy v něm jdou ťuknutím ukázat na šachovnici.
  import { md } from '../lib/md';
  import { linkSquares, onSquareClick } from '../lib/boardFocus.svelte';

  let { text, tag = 'p' }: { text: string; tag?: 'p' | 'span' | 'li' } = $props();
  const html = $derived(linkSquares(md(text).replace(/\n/g, '<br>')));
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<svelte:element this={tag} class="coach-text" onclick={onSquareClick}>{@html html}</svelte:element>
