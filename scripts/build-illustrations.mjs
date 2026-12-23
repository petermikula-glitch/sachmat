// Ilustrace aplikace: zdrojové PNG z design/ilustrace/ (průhledné pozadí, viz docs/zadani-ilustraci.md a -2.md)
//   - ilu-<jméno>.png → velké ilustrace, WebP <jméno>-240/480 (na šířku 320/640),
//   - kurz-*, kniha-*, prazdne-*.png → velké ilustrace pod celým jménem (obálky úrovní Kurzu, oddílů Knížky, prázdné stavy),
//   - chyba-*, uroven-*, milnik-*.png → malé ikony (typy chyb, odznaky úrovní, medaile), WebP <celé jméno>-64/128/192,
//   - pozornost-*.png → malé ikony karty Pozornost; cesta-*, kroky-*.png → velké obrázky stupňů Cesty a Prvních kroků
//     (docs/zadani-ilustraci-4.md),
//   - souper-*, avatar-*.png → portréty v kruhu (tváře soupeřů, avatary hráčů; docs/zadani-ilustraci-3.md), stejné šířky,
// do public/ilustrace/<jméno>-<šířka>.webp + seznam rozměrů src/content/illustrations.ts.
// Co dělá s každým obrázkem:
//   - průhlednost: alfa ≥ 248 → 255 (generátor kreslí „skoro neprůhledně“, ~99 %), alfa ≤ 4 → 0 (neviditelný šum),
//   - ořízne prázdný okraj podle průhlednosti a nechá kolem motivu ~6 % volného místa,
//   - čtvercové zdroje doplní zpět na čtverec (stejná velikost vedle nadpisů), široké nechá na šířku.
// Použití: node scripts/build-illustrations.mjs   (sharp je v node_modules jako závislost nástrojů Netlify)
import { readdirSync, mkdirSync, writeFileSync, statSync, rmSync } from 'node:fs';
import sharp from 'sharp';

const SRC = 'design/ilustrace';
const OUT = 'public/ilustrace';
const MANIFEST = 'src/content/illustrations.ts';
/** šířky výstupu v px: čtverec / na šířku (malá pro telefon, větší pro velké displeje a 3× hustotu) */
const WIDTHS = { square: [240, 480], wide: [320, 640] };
/** malé ikony (24–72 px na obrazovce): 1×, 2× a 3× hustota pro velikost kolem 64 px */
const ICON_WIDTHS = [64, 128, 192];
const ICON_PREFIXES = ['chyba', 'uroven', 'milnik', 'souper', 'avatar', 'pozornost', 'tema'];
/** portréty v kruhu (tváře soupeřů, avatary): kruh sahá až k okraji, žádné volné místo kolem */
const ROUND_PREFIXES = ['souper', 'avatar'];
const PAD = 0.06;
const QUALITY = 78;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const files = readdirSync(SRC)
  .filter((f) => /^(ilu|kurz|kniha|prazdne|chyba|uroven|milnik|souper|avatar|pozornost|cesta|kroky|tema)-[a-z0-9-]+\.png$/.test(f))
  .sort();
const manifest = {};
let total = 0;
let iconTotal = 0;

for (const f of files) {
  const prefix = f.split('-')[0];
  const icon = ICON_PREFIXES.includes(prefix);
  // ilustrace z první sady bez předpony „ilu-“ (jak byly), ostatní s celým jménem (kurz-1, chyba-sach, milnik-serie-7)
  const name = prefix === 'ilu' ? f.slice(4, -4) : f.slice(0, -4);
  const { data, info } = await sharp(`${SRC}/${f}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  let x0 = W,
    y0 = H,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4 + 3;
      const a = data[i];
      if (a >= 248) data[i] = 255;
      else if (a <= 4) {
        data[i] = 0;
        continue;
      }
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error(`${f}: obrázek je celý průhledný`);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const wide = W > H;
  const pad = ROUND_PREFIXES.includes(prefix) ? 0 : Math.round(Math.max(bw, bh) * PAD);
  let cw = bw + 2 * pad;
  let ch = bh + 2 * pad;
  if (!wide) cw = ch = Math.max(cw, ch);
  const left = Math.floor((cw - bw) / 2);
  const top = Math.floor((ch - bh) / 2);

  const cropped = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: x0, top: y0, width: bw, height: bh })
    .png()
    .toBuffer();
  const canvas = await sharp({ create: { width: cw, height: ch, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: cropped, left, top }])
    .png()
    .toBuffer();

  const widths = icon ? ICON_WIDTHS : wide ? WIDTHS.wide : WIDTHS.square;
  for (const w of widths) {
    const out = `${OUT}/${name}-${w}.webp`;
    await sharp(canvas)
      .resize({ width: w, kernel: 'lanczos3' })
      .webp({ quality: QUALITY, alphaQuality: 90, effort: 6, smartSubsample: true })
      .toFile(out);
    const size = statSync(out).size;
    total += size;
    if (icon) iconTotal += size;
    console.log(`${out.padEnd(40)} ${(size / 1024).toFixed(1).padStart(5)} kB`);
  }
  manifest[name] = { w: cw, h: ch, widths };
}

const entries = Object.entries(manifest)
  .map(([n, m]) => `  '${n}': { ratio: ${(m.w / m.h).toFixed(4)}, widths: [${m.widths.join(', ')}] },`)
  .join('\n');
writeFileSync(
  MANIFEST,
  `// Vygenerováno skriptem scripts/build-illustrations.mjs – neupravovat ručně.\n` +
    `// ratio = šířka / výška oříznutého obrázku, widths = šířky souborů public/ilustrace/<jméno>-<šířka>.webp\n` +
    `export const ILLUSTRATIONS = {\n${entries}\n} as const;\n\nexport type IllustrationName = keyof typeof ILLUSTRATIONS;\n`,
);
console.log(`celkem ${files.length} obrázků, ${(total / 1024).toFixed(0)} kB (z toho ikony ${(iconTotal / 1024).toFixed(0)} kB) → ${OUT}, ${MANIFEST}`);
