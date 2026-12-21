// Vygenerováno skriptem scripts/build-illustrations.mjs – neupravovat ručně.
// ratio = šířka / výška oříznutého obrázku, widths = šířky souborů public/ilustrace/<jméno>-<šířka>.webp
export const ILLUSTRATIONS = {
  'kazdy-den': { ratio: 1.7253, widths: [320, 640] },
  'koncovky': { ratio: 1.0000, widths: [240, 480] },
  'mesicni-zprava': { ratio: 1.0000, widths: [240, 480] },
  'obrana': { ratio: 1.0000, widths: [240, 480] },
  'odhlaseno': { ratio: 1.0000, widths: [240, 480] },
  'offline': { ratio: 1.0000, widths: [240, 480] },
  'plan-splnen': { ratio: 1.0000, widths: [240, 480] },
  'pozornost': { ratio: 1.1688, widths: [320, 640] },
  'propocet': { ratio: 1.0000, widths: [240, 480] },
  'strategie': { ratio: 1.0000, widths: [240, 480] },
  'taktika': { ratio: 1.0000, widths: [240, 480] },
  'vitej': { ratio: 1.2271, widths: [320, 640] },
  'zadne-chyby': { ratio: 1.0000, widths: [240, 480] },
  'zahajeni': { ratio: 1.0000, widths: [240, 480] },
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;
