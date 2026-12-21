<script lang="ts">
  // Doprovodná ilustrace (public/ilustrace, vytváří scripts/build-illustrations.mjs). Nikdy nenese informaci, bez které
  // by se hráč neobešel – proto se načítá líně a s pevnými rozměry (stránka při načtení neposkočí).
  import { ILLUSTRATIONS, type IllustrationName } from '../content/illustrations';

  let {
    name,
    alt = '',
    size = 56,
    decorative = false,
    eager = false,
    class: cls = '',
  }: {
    name: IllustrationName;
    /** popis pro čtečky obrazovky (česky); u čistě ozdobného obrázku vynech a dej decorative */
    alt?: string;
    /** výška v CSS px (šířka podle poměru stran obrázku) */
    size?: number;
    decorative?: boolean;
    /** načíst hned (úvodní průvodce: obrázek je vidět od první chvíle a je v offline mezipaměti) */
    eager?: boolean;
    class?: string;
  } = $props();

  const meta = $derived(ILLUSTRATIONS[name]);
  const width = $derived(Math.round(size * meta.ratio));
  const base = import.meta.env.BASE_URL;
  const src = (w: number) => `${base}ilustrace/${name}-${w}.webp`;
  const srcset = $derived(meta.widths.map((w) => `${src(w)} ${w}w`).join(', '));
</script>

<img
  class="ilu {cls}"
  src={src(meta.widths[0])}
  {srcset}
  sizes="{width}px"
  {width}
  height={size}
  alt={decorative ? '' : alt}
  aria-hidden={decorative ? 'true' : undefined}
  loading={eager ? 'eager' : 'lazy'}
  decoding="async"
  draggable="false"
/>

<style>
  .ilu {
    display: block;
    flex: none;
    max-width: 100%;
    height: auto;
    object-fit: contain;
    user-select: none;
    -webkit-user-drag: none;
  }
</style>
