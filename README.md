# Šachmat – můj trenér

PWA aplikace pro zlepšování v šachu: hra s trenérem, který vysvětluje chyby a hlídá pozornost, taktické úlohy a knížka.

**Web:** https://sachmat-trener.netlify.app

## Co umí

- **Hra s trenérem** – soupeř Stockfish 19 (8 úrovní síly). Trenér hodnotí každý tah (stejné prahy jako Lichess) a vysvětluje česky, co se stalo.
  - **Strážce pozornosti** – při hrubé chybě tě zastaví a nabídne vrácení tahu.
  - **Co hrozí?** – ukáže, co by soupeř udělal, kdyby byl na tahu znovu.
  - Stupňovaná **nápověda**, tipy k zásadám zahájení a rozbor partie.
- **Úlohy** – přes 5 000 úloh z otevřené databáze Lichess (CC0) + vlastní úvodní sada s podrobným vysvětlením. Filtr podle témat (pozornost, vidličky, vazby, maty…), rating, opakování chybných úloh.
- **Knížka** – kapitoly: myšlenkový postup proti přehlédnutím, taktické motivy, propočet variant, strategie, koncovky. Diagramy se dají přehrát a pozice zahrát s trenérem.
- **Online hra s přáteli** – bez registrace (jen přezdívka), pozvánka kódem nebo odkazem, tahy ověřuje server, remíza, vzdání, odveta, rozbor partie trenérem po skončení. Backend: Netlify Functions (`netlify/functions/api.mts`) + Netlify Database (Postgres, migrace v `netlify/database/migrations`).
- **Push upozornění na tah** – Web Push (VAPID, knihovna `web-push`). Klíče VAPID si server vygeneruje sám při prvním použití a drží je jen v databázi (tabulka `app_secrets`), nic se nenastavuje ručně. Obsluha v service workeru je v `public/push-sw.js`. Na iPhonu/iPadu fungují jen z aplikace přidané na plochu (iOS 16.4+).
- Funguje **offline** a **aktualizuje se sama** (service worker, `registerType: autoUpdate`).

## Vývoj

```bash
npm install
npm run dev      # vývojový server
npm run build    # produkční build do dist/
npm run check    # kontrola typů
```

Pro online hru lokálně: `npm i -g netlify-cli`, `netlify database migrations apply` a pak `npm run dev` (Vite plugin `@netlify/vite-plugin` spustí funkce i lokální databázi).

Engine (Stockfish lite, single-threaded WASM) se při `dev`/`build` kopíruje z `node_modules/stockfish` do `public/engine/`.

## Aktualizace databáze úloh

Viz `scripts/select-lichess-puzzles.py` – vybere úlohy z `lichess_db_puzzle.csv.zst` do `public/data/lichess-puzzles.json`.

## Nasazení

Netlify buildí podle `netlify.toml` (`npm run build` → `dist`). Push do `main` = produkce, pull requesty dostanou náhled.
`sw.js` a `index.html` se necachují, takže si nainstalovaná aplikace novou verzi stáhne hned při dalším otevření.

## Licence

GPL-3.0-or-later (kvůli Stockfishi a chessgroundu, které jsou GPL-3.0).
