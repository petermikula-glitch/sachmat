<script lang="ts">
  // Malý obrázek typu chyby (design/ilustrace/chyba-*.png) vedle jejího názvu. Vedle textu je ozdobný;
  // samotný (bez textu vedle) dostane popis s `labelled`.
  import Illustration from './Illustration.svelte';
  import { KIND_INFO, type MistakeKind } from '../lib/coach';

  let {
    kind,
    size = 28,
    labelled = false,
  }: {
    /** typ chyby, nebo „spech“ = chyba zahraná ve spěchu (do 5 s) */
    kind: MistakeKind | 'spech';
    /** výška v CSS px (24–40) */
    size?: number;
    /** obrázek stojí sám, bez názvu vedle – čtečka obrazovky přečte název typu */
    labelled?: boolean;
  } = $props();

  const label = $derived(kind === 'spech' ? 'Chyba ze spěchu' : KIND_INFO[kind].label);
</script>

<span class="kind-ico" style:width="{size}px" style:height="{size}px">
  <Illustration name={`chyba-${kind}`} {size} alt={label} decorative={!labelled} />
</span>

<style>
  .kind-ico {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    vertical-align: middle;
  }
</style>
