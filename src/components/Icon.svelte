<script lang="ts" module>
  // Jednotná sada jednoduchých čárových ikon (24×24, tah 2 px, barva podle textu).
  export const ICONS = {
    home: 'M3 11 12 3l9 8M5 9.5V21h5v-6h4v6h5V9.5',
    user: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM4 21c0-4.4 3.6-7 8-7s8 2.6 8 7',
    knight:
      'M7 21h11M8 18h9M9 18c0-3 1-5 3-7-2 0-4 1-5 0-1-1 0-3 2-5l3-3 1 2c3 1 5 4 5 8v5M12 6.5h.01',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5M16 3.5a4 4 0 0 1 0 7.5M18 14.5c2.4.7 4 2.9 4 6.5',
    bolt: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
    book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17ZM4 21.5A2.5 2.5 0 0 0 6.5 24H20M8 7h8M8 11h6',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.4h-4L10.7 6a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.3 2.6h4l.3-2.6a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6Z',
    puzzle: 'M4 7h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4h-4a2 2 0 1 0-4 0H4v-4a2 2 0 1 0 0-4V7Z',
    target: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
    shield: 'M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3ZM9 12l2 2 4-4',
    flame: 'M12 22c4 0 7-2.7 7-6.8 0-3.6-2.3-6-4-8.2-.6 2-1.6 3-3 3.5.4-3-.6-6-3-8.5C9 6 5 9 5 15.2 5 19.3 8 22 12 22Z',
    chart: 'M3 3v18h18M7 15l4-5 3 3 5-7',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1ZM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2',
    trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4',
    star: 'm12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8L12 2Z',
    edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
    chat: 'M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.2A8 8 0 1 1 21 12Z',
    play: 'M7 4v16l13-8L7 4Z',
    list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
    map: 'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3ZM9 3v15M15 6v15',
    crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8ZM5 21h14',
    upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
    check: 'M4 12.5 9 17.5 20 6.5',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z',
    scale: 'M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7ZM19 7l-3 7a3 3 0 0 0 6 0l-3-7Z',
    repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
    cap: 'M2 9l10-5 10 5-10 5L2 9ZM6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6',
    compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM16 8l-2.5 5.5L8 16l2.5-5.5L16 8Z',
    bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z',
    alert: 'M12 3 2 20h20L12 3ZM12 10v4M12 17h.01',
    stop: 'M8 2h8l6 6v8l-6 6H8l-6-6V8l6-6ZM12 7.5v5.5M12 16.5h.01',
    move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
    eraser: 'M20 20H9l-5-5a2 2 0 0 1 0-2.8l8.6-8.6a2 2 0 0 1 2.8 0l5 5a2 2 0 0 1 0 2.8L13 19M8 9l7 7',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM21 21l-5-5',
    bell: 'M6 17v-6a6 6 0 0 1 12 0v6l2 2H4l2-2ZM10 21.5a2 2 0 0 0 4 0',
    bellOff: 'M6 17v-6a6 6 0 0 1 9-5.2M18 11v6l2 2H8M10 21.5a2 2 0 0 0 4 0M3 3l18 18',
    share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
    external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM11 18.5h2',
    lock: 'M6 11h12v10H6V11ZM8 11V7a4 4 0 0 1 8 0v4',
    swords: 'M4 4l11 11M4 4v4M4 4h4M20 4 9 15M20 4v4M20 4h-4M7 14l-4 4 3 3 4-4M17 14l4 4-3 3-4-4',
    mail: 'M3 6h18v12H3V6ZM3 7l9 6 9-6',
    coffee: 'M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9ZM17 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M12 3v3',
    flag: 'M5 21V4M5 4h13l-2.5 4L18 12H5',
    skipStart: 'M6 5v14M19 5 9 12l10 7V5Z',
    skipEnd: 'M18 5v14M5 5l10 7-10 7V5Z',
    smile: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM8 14c1 1.5 2.3 2.2 4 2.2s3-.7 4-2.2M9 9.5h.01M15 9.5h.01',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 11v6M12 7.5h.01',
  } as const;
  export type IconName = keyof typeof ICONS;
</script>

<script lang="ts">
  let { name, size = 22, label }: { name: IconName; size?: number; label?: string } = $props();
</script>

<svg
  class="icon"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
>
  <path d={ICONS[name]} />
</svg>

<style>
  .icon {
    flex: none;
    vertical-align: -0.2em;
  }
</style>
