// Obrázek pro sdílení odkazu (Open Graph, 1200×630): design/ilustrace/sdileni-tmave.png (ilustrace vpravo, vlevo volno)
// + název a podtitul písmem aplikace (Fraunces) → public/og.jpg. Text vysází Chromium (Playwright), aby písmo
// vypadalo stejně jako v aplikaci. Použití: node scripts/build-og.mjs   (PW_CHROMIUM_PATH=/cesta, když ho Playwright nenajde)
import { readFileSync, statSync, mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const SRC = 'design/ilustrace/sdileni-tmave.png';
const OUT = 'public/og.jpg';
const b64 = (p) => readFileSync(p).toString('base64');
const font = (p) => `url(data:font/woff2;base64,${b64(`node_modules/@fontsource-variable/fraunces/files/${p}`)}) format('woff2')`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Fraunces'; font-weight: 100 900; src: ${font('fraunces-latin-wght-normal.woff2')}; unicode-range: U+0000-00FF; }
@font-face { font-family: 'Fraunces'; font-weight: 100 900; src: ${font('fraunces-latin-ext-wght-normal.woff2')}; unicode-range: U+0100-024F, U+2000-206F; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
body { background: #24211c url(data:image/png;base64,${b64(SRC)}) 0 0 / 1200px 630px no-repeat; }
.t { position: absolute; left: 64px; right: 520px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; }
h1 { margin: 0; font: 650 84px/0.98 'Fraunces', Georgia, serif; color: #efe9df; letter-spacing: -0.01em; }
h1 span { color: #e9c07a; }
.rule { width: 96px; height: 4px; border-radius: 2px; background: #e9c07a; margin: 34px 0 28px; }
p { margin: 0; font: 500 32px/1.3 Inter, system-ui, sans-serif; color: #efe9df; opacity: 0.9; }
.url { margin-top: 30px; font: 500 22px/1 Inter, system-ui, sans-serif; color: #e9c07a; opacity: 0.85; letter-spacing: 0.01em; }
</style></head><body><div class="t">
<h1><span>Šachmat</span> –<br>můj trenér</h1>
<div class="rule"></div>
<p>Trénink proti přehlédnutím, propočet a&nbsp;strategie</p>
<div class="url">sachmat-trener.netlify.app</div>
</div></body></html>`;

// Obrázky ke sdílení z aplikace (pozvánka, turnaj, výhra, milník): ilustrace vpravo na krémovém podkladu,
// vlevo název aplikace a krátké heslo → public/sdileni/<druh>.jpg (posílá lib/shareImage).
const SHARE = [
  ['pozvanka', 'Zahrajeme si?'],
  ['turnaj', 'Přidej se do turnaje'],
  ['vyhra', 'Vyhraná partie'],
  ['milnik', 'Nový milník'],
];
const shareHtml = (kind, line) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Fraunces'; font-weight: 100 900; src: ${font('fraunces-latin-wght-normal.woff2')}; unicode-range: U+0000-00FF; }
@font-face { font-family: 'Fraunces'; font-weight: 100 900; src: ${font('fraunces-latin-ext-wght-normal.woff2')}; unicode-range: U+0100-024F, U+2000-206F; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
body { background: #efe9df url(data:image/png;base64,${b64(`design/ilustrace/sdileni-${kind}.png`)}) 0 0 / 1200px 630px no-repeat; }
.t { position: absolute; left: 64px; right: 620px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; }
h1 { margin: 0; font: 650 76px/1 'Fraunces', Georgia, serif; color: #2a241c; letter-spacing: -0.01em; }
.rule { width: 96px; height: 4px; border-radius: 2px; background: #d39a3c; margin: 30px 0 24px; }
p { margin: 0; font: 600 30px/1.25 Inter, system-ui, sans-serif; color: #8a5a12; }
.url { margin-top: 26px; font: 500 22px/1 Inter, system-ui, sans-serif; color: #2a241c; opacity: 0.7; }
</style></head><body><div class="t"><h1>${line}</h1><div class="rule"></div><p>Šachmat – můj trenér</p><div class="url">sachmat-trener.netlify.app</div></div></body></html>`;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
const png = await page.screenshot({ type: 'png' });
mkdirSync('public/sdileni', { recursive: true });
for (const [kind, line] of SHARE) {
  await page.setContent(shareHtml(kind, line));
  await page.evaluate(() => document.fonts.ready);
  const out = `public/sdileni/${kind}.jpg`;
  await sharp(await page.screenshot({ type: 'png' })).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
  console.log(`${out} ${(statSync(out).size / 1024).toFixed(0)} kB`);
}
await browser.close();
await sharp(png).jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(OUT);
console.log(`${OUT} ${(statSync(OUT).size / 1024).toFixed(0)} kB`);
