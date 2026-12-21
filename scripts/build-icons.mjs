// Ikona aplikace z design/ilustrace/ikona.png (1024×1024, zlatá hlava jezdce na #17150f, neprůhledná):
//   public/icons/icon-192.png, icon-512.png        – zaoblené rohy (průhledné), celý obrázek
//   public/icons/icon-maskable-512.png             – celá plocha; jezdec leží uvnitř bezpečného kruhu (80 %), ověřuje se
//   public/icons/apple-touch-icon.png + public/apple-touch-icon(-precomposed).png – 180×180 bez průhlednosti (iOS zaoblí sám)
//   public/icons/favicon-32.png, favicon-48.png    – těsnější výřez kolem jezdce (v 32 px je čitelnější), zaoblené rohy
// Použití: node scripts/build-icons.mjs
import { copyFileSync, statSync } from 'node:fs';
import sharp from 'sharp';

const SRC = 'design/ilustrace/ikona.png';
const BG = { r: 23, g: 21, b: 15 };
const rounded = (s) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${Math.round(s * 0.1875)}" fill="#fff"/></svg>`);

// bezpečná zóna maskovatelné ikony: všechno, co není pozadí, musí ležet v kruhu o poloměru 40 % šířky
const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let maxR = 0;
for (let y = 0; y < info.height; y++)
  for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 3;
    if (Math.abs(data[i] - BG.r) + Math.abs(data[i + 1] - BG.g) + Math.abs(data[i + 2] - BG.b) > 40)
      maxR = Math.max(maxR, Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2) / info.width);
  }
if (maxR > 0.4) throw new Error(`ikona.png: motiv sahá mimo bezpečnou zónu maskovatelné ikony (${(maxR * 100).toFixed(1)} % > 40 %)`);

const out = [];
async function icon(file, size, { round = false, crop = null } = {}) {
  let img = sharp(SRC).removeAlpha();
  if (crop) img = img.extract(crop);
  let buf = await img.resize(size, size, { kernel: 'lanczos3', fit: 'contain', background: BG }).png().toBuffer();
  if (round) buf = await sharp(buf).ensureAlpha().composite([{ input: rounded(size), blend: 'dest-in' }]).png().toBuffer();
  await sharp(buf).png({ compressionLevel: 9, palette: size <= 48 ? false : true, quality: 92 }).toFile(file);
  out.push(file);
}
await icon('public/icons/icon-192.png', 192, { round: true });
await icon('public/icons/icon-512.png', 512, { round: true });
await icon('public/icons/icon-maskable-512.png', 512);
await icon('public/icons/apple-touch-icon.png', 180);
copyFileSync('public/icons/apple-touch-icon.png', 'public/apple-touch-icon.png');
copyFileSync('public/icons/apple-touch-icon.png', 'public/apple-touch-icon-precomposed.png');
out.push('public/apple-touch-icon.png', 'public/apple-touch-icon-precomposed.png');
const tight = { left: 180, top: 120, width: 664, height: 784 };
await icon('public/icons/favicon-32.png', 32, { round: true, crop: tight });
await icon('public/icons/favicon-48.png', 48, { round: true, crop: tight });
for (const f of out) console.log(`${f.padEnd(44)} ${(statSync(f).size / 1024).toFixed(1)} kB`);
console.log(`bezpečná zóna: motiv do ${(maxR * 100).toFixed(1)} % šířky od středu (limit 40 %)`);
