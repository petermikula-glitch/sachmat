// Spouštěcí obrazovka: díly scény a spouštěcí obrázky systému (apple-touch-startup-image) pro iPhone a iPad.
//
// 1) Z design/ilustrace/start-dily.png (jezdec, stojan lampy, stínítko, paprsky – každý zvlášť na průhledném
//    pozadí) vyřízne čtyři díly do public/splash/<díl>.webp. Scénu z nich skládá index.html (#splash) a hýbe jimi.
// 2) Spouštěcí obrázky systému jsou první snímek té animace: skript otevře index.html v prohlížeči v rozměru
//    každého zařízení, animaci zastaví na začátku a stránku vyfotí. Obrázek systému a stránka tak na sebe sedí
//    přesně – nic se nepřepočítává dvakrát. JPEG, aby je service worker nestahoval předem (díly ano, vite.config.ts).
// 3) Vypíše značky <link> pro index.html.
// Použití: node scripts/build-splash.mjs
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { chromium } from '@playwright/test';

const OUT = 'public/splash';
const SRC = 'design/ilustrace/start-dily.png';

/**
 * Díly ve zdrojovém obrázku (levý horní a pravý dolní roh v pixelech) a posun, kterým se skládají do scény.
 * Stínítko se krkem nasazuje na kloub stojanu, jezdec stojí vlevo pod lampou, paprsky jsou pod stínítkem.
 * Strana scény = výška skupiny / 0,38; polohy v procentech (pro index.html) skript vypíše.
 */
export const PARTS = {
  kun: { box: [75, 310, 394, 863], dx: 110, dy: 0 },
  stojan: { box: [510, 159, 816, 862], dx: 0, dy: 0 },
  stinitko: { box: [932, 362, 1215, 661], dx: -530, dy: -170 },
  paprsky: { box: [1331, 466, 1457, 556], dx: -816, dy: 29 },
};
/** kloub, kolem kterého se stínítko otáčí (souřadnice ve scéně před přepočtem) */
const PIVOT = [610, 205];
const GROUP_SHARE = 0.38;
/** strana scény v pixelech, pro kterou se díly ukládají (telefon 402 bodů × 3) */
const SCENE_PX = 1206;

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
const THEMES = [
  ['svetly', 'light'],
  ['tmavy', 'dark'],
];

mkdirSync(OUT, { recursive: true });
let total = 0;

// ---------- 1) díly ----------
const placed = Object.fromEntries(Object.entries(PARTS).map(([n, p]) => [n, [p.box[0] + p.dx, p.box[1] + p.dy, p.box[2] + p.dx, p.box[3] + p.dy]]));
const all = Object.values(placed);
const gx0 = Math.min(...all.map((b) => b[0]));
const gx1 = Math.max(...all.map((b) => b[2]));
const gy0 = Math.min(...all.map((b) => b[1]));
const gy1 = Math.max(...all.map((b) => b[3]));
const side = (gy1 - gy0) / GROUP_SHARE;
const ox = (gx0 + gx1) / 2 - side / 2;
const oy = (gy0 + gy1) / 2 - side / 2;
const pct = (v) => `${((100 * v) / side).toFixed(2)}%`;
const layout = [];
for (const [name, p] of Object.entries(PARTS)) {
  const [x0, y0, x1, y1] = p.box;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const file = `${OUT}/${name}.webp`;
  await sharp(SRC)
    .extract({ left: x0, top: y0, width: w, height: h })
    .resize({ width: Math.round((w * SCENE_PX) / side) })
    .webp({ quality: 90, alphaQuality: 100 })
    .toFile(file);
  total += statSync(file).size;
  const [px0, py0] = placed[name];
  layout.push(`${name}: left ${pct(px0 - ox)}; top ${pct(py0 - oy)}; inline-size ${pct(w)}`);
}
const s = placed.stinitko;
layout.push(`stinitko transform-origin: ${((100 * (PIVOT[0] - s[0])) / (s[2] - s[0] + 1)).toFixed(1)}% ${((100 * (PIVOT[1] - s[1])) / (s[3] - s[1] + 1)).toFixed(1)}%`);
console.error('Rozvržení pro index.html (#splash .scene):\n  ' + layout.join('\n  '));

// ---------- 2) spouštěcí obrázky systému = první snímek animace ----------
const html = readFileSync('index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const browser = await chromium.launch();
const links = [];
async function shoot(name, scheme, w, h, d, landscape) {
  const vw = landscape ? h : w;
  const vh = landscape ? w : h;
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: d, colorScheme: scheme });
  const page = await ctx.newPage();
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
    if (url.pathname.startsWith('/splash/')) return route.fulfill({ path: `public${url.pathname}` });
    return route.abort();
  });
  await page.goto('http://splash.local/');
  await page.waitForFunction(() => [...document.querySelectorAll('#splash img')].every((i) => i.complete && i.naturalWidth > 0));
  // první snímek: všechny animace zastavené na začátku (lampa sklopená, zhasnuto, bez jména)
  await page.evaluate(() => document.getAnimations().forEach((a) => (a.pause(), (a.currentTime = 0))));
  const file = `${OUT}/${name}-${vw * d}x${vh * d}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  await ctx.close();
  total += statSync(file).size;
  links.push(
    `    <link rel="apple-touch-startup-image" href="/splash/${name}-${vw * d}x${vh * d}.jpg" media="(prefers-color-scheme: ${scheme}) and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: ${landscape ? 'landscape' : 'portrait'})" />`,
  );
}
for (const [name, scheme] of THEMES) for (const [w, h, d] of SIZES) await shoot(name, scheme, w, h, d, false);
for (const [name, scheme] of THEMES) for (const [w, h, d] of TABLETS) for (const landscape of [false, true]) await shoot(name, scheme, w, h, d, landscape);
await browser.close();

console.log(links.join('\n'));
console.error(`${links.length} obrázků a ${Object.keys(PARTS).length} díly, ${(total / 1024).toFixed(0)} kB → ${OUT}`);
