// Spouštěcí obrazovky pro iPhone (apple-touch-startup-image): z design/ilustrace/start-svetly.png a start-tmavy.png
// (1290 × 2796, motiv uprostřed na jednobarevném podkladu) vyrobí public/splash/<vzhled>-<šířka>x<výška>.jpg pro běžné
// velikosti displejů a vypíše značky <link> pro index.html. JPEG, aby je service worker nestahoval předem (PNG ano).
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
console.log(links.join('\n'));
console.error(`${links.length} obrázků, ${(total / 1024).toFixed(0)} kB → ${OUT}`);
