// Zkopíruje Stockfish (lite WASM: jednovláknový i vícevláknový) z node_modules do public/engine,
// aby ho Vite servíroval jako statický soubor a service worker ho uložil pro offline.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'stockfish', 'bin');
const dest = join(root, 'public', 'engine');
mkdirSync(dest, { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm', 'stockfish-19-lite.js', 'stockfish-19-lite.wasm']) {
  if (!existsSync(join(src, f))) throw new Error(`Chybí ${f} v balíčku stockfish`);
  copyFileSync(join(src, f), join(dest, f));
}
console.log('Stockfish zkopírován do public/engine');
