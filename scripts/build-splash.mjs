// Spouštěcí obrazovky pro iPhone (apple-touch-startup-image): z design/ilustrace/start-svetly.png a start-tmavy.png
// (1290 × 2796, motiv uprostřed na jednobarevném podkladu) vyrobí public/splash/<vzhled>-<šířka>x<výška>.jpg pro běžné
// velikosti displejů a vypíše značky <link> pro index.html. JPEG, aby je service worker nestahoval předem (PNG ano).
// Pro iPad (na výšku i na šířku) skládá motiv na jednobarevný podklad a vyrobí i motiv pro spouštěcí obrazovku ve stránce.
// Použití: node scripts/build-splash.mjs
import { mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';

const OUT = 'public/splash';
/** šířka a výška v CSS bodech, hustota displeje */
export const SIZES = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [414, 896, 3],
  [414, 896, 2],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [375, 667, 2],
];
const THEMES = [
  ['svetly', 'light', '#efe9df'],
  ['tmavy', 'dark', '#24211c'],
];

mkdirSync(OUT, { recursive: true });
let total = 0;
const links = [];
for (const [name, scheme, bg] of THEMES) {
  for (const [w, h, d] of SIZES) {
    const W = w * d;
    const H = h * d;
    const file = `${OUT}/${name}-${W}x${H}.jpg`;
    // motiv má stejnou poměrnou velikost na všech displejích: zmenšit na šířku, výšku doplnit / oříznout na střed
    const scaled = await sharp(`design/ilustrace/start-${name}.png`).resize({ width: W }).toBuffer({ resolveWithObject: true });
    const sh = scaled.info.height;
    let img = sharp(scaled.data);
    if (sh > H) img = img.extract({ left: 0, top: Math.floor((sh - H) / 2), width: W, height: H });
    else if (sh < H) img = img.extend({ top: Math.floor((H - sh) / 2), bottom: Math.ceil((H - sh) / 2), background: bg });
    await img.jpeg({ quality: 86, mozjpeg: true }).toFile(file);
    total += statSync(file).size;
    links.push(
      `    <link rel="apple-touch-startup-image" href="/splash/${name}-${W}x${H}.jpg" media="(prefers-color-scheme: ${scheme}) and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)" />`,
    );
  }
}

// iPad: obrázek musí sedět přesně na rozměr i natočení displeje. Motiv (střední čtverec předlohy) má stranu
// min(šířka, výška, MOTIF_MAX) bodů a leží uprostřed – stejně ho kreslí spouštěcí obrazovka v index.html (#splash),
// takže přechod z obrázku systému do stránky není vidět. U telefonů výš vychází strana = šířka displeje.
export const MOTIF_MAX = 520;
export const TABLETS = [
  [744, 1133, 2],
  [768, 1024, 2],
  [810, 1080, 2],
  [820, 1180, 2],
  [834, 1112, 2],
  [834, 1194, 2],
  [834, 1210, 2],
  [1024, 1366, 2],
  [1032, 1376, 2],
];
for (const [name, scheme, bg] of THEMES) {
  const src = sharp(`design/ilustrace/start-${name}.png`);
  const meta = await src.metadata();
  const square = await src.extract({ left: 0, top: Math.floor((meta.height - meta.width) / 2), width: meta.width, height: meta.width }).toBuffer();
  // motiv pro spouštěcí obrazovku ve stránce (index.html) – WebP, service worker ho ukládá předem (vite.config.ts)
  const motif = `${OUT}/motiv-${name}.webp`;
  await sharp(square).resize({ width: 900 }).webp({ quality: 82 }).toFile(motif);
  total += statSync(motif).size;
  for (const [w, h, d] of TABLETS) {
    for (const landscape of [false, true]) {
      const W = (landscape ? h : w) * d;
      const H = (landscape ? w : h) * d;
      const side = Math.min(w, h, MOTIF_MAX) * d;
      const file = `${OUT}/${name}-${W}x${H}.jpg`;
      await sharp({ create: { width: W, height: H, channels: 3, background: bg } })
        .composite([{ input: await sharp(square).resize({ width: side }).toBuffer(), left: Math.round((W - side) / 2), top: Math.round((H - side) / 2) }])
        .jpeg({ quality: 86, mozjpeg: true })
        .toFile(file);
      total += statSync(file).size;
      links.push(
        `    <link rel="apple-touch-startup-image" href="/splash/${name}-${W}x${H}.jpg" media="(prefers-color-scheme: ${scheme}) and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: ${landscape ? 'landscape' : 'portrait'})" />`,
      );
    }
  }
}
console.log(links.join('\n'));
console.error(`${links.length} obrázků, ${(total / 1024).toFixed(0)} kB → ${OUT}`);
