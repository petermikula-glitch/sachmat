// Sada figur „Ilustrované“: zdroje design/figury/*.png (1024×1024, průhledné, stejná základna a střed)
// → public/pieces/ilustrovane/*.webp. Všechny figury se ořežou stejným oknem (zachová se poměr velikostí
// a společná základna) a zvětší tak, aby král vyplnil asi 90 % výšky pole.
// Spuštění: node scripts/build-pieces.mjs
import sharp from 'sharp';
import { readdirSync, mkdirSync } from 'node:fs';

const SRC = 'design/figury';
const OUT = 'public/pieces/ilustrovane';
const SIZE = 192; // px – stačí pro pole ~64 px na displeji s hustotou 3×
// okno ve zdroji 1024 px: král sahá 84–964, střed 512 → okno 978 px se základnou 4 % nad spodkem
const WINDOW = { left: 23, top: 25, width: 978, height: 978 };

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(SRC).filter((x) => /^[wb][KQRBNP]\.png$/.test(x))) {
  const name = f.replace('.png', '');
  const info = await sharp(`${SRC}/${f}`)
    .extract(WINDOW)
    .resize(SIZE, SIZE, { kernel: 'lanczos3' })
    .webp({ quality: 85, alphaQuality: 90, effort: 6 })
    .toFile(`${OUT}/${name}.webp`);
  console.log(name, `${(info.size / 1024).toFixed(1)} kB`);
}
