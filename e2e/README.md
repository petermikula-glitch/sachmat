# Prohlížečové testy (Playwright)

Testy otevřou sestavenou aplikaci ve skutečném prohlížeči (Chromium, rozměr telefonu 402 × 874, dotyk)
a proklikají ji jako hráč. Běží v GitHub Actions u každého pull requestu (úloha `e2e` v `.github/workflows/ci.yml`).

## Co je pokryté

| Soubor | Co hlídá |
| --- | --- |
| `smoke.spec.ts` | všechny obrazovky se načtou, bez chyb v konzoli a bez vodorovného přetečení |
| `session.spec.ts` | úvodní průvodce; lišta „dnešní trénink“: Přeskočit → následující krok, splněný krok → „Další krok“ |
| `course.spec.ts` | test lekce přes „Ukaž řešení“ a výsledek v seznamu lekcí; pokračování ve vstupním testu; celé kolo „Co se změnilo?“ |
| `game.spec.ts` | partie naostro na čas (hodiny přežijí obnovení, zápis do historie jen jednou, profil); remíza trojím opakováním; pád praporku |
| `review.spec.ts` | „skvělý tah“ má v zápisu „!“ a řádek hodnocení na něj skočí |
| `guard.spec.ts` | Strážce: modrá šipka je v každé pozici „Je to bezpečné?“, i po otočení šachovnice |
| `book.spec.ts` | kvíz kapitoly (obnovení odpovědí, uložení výsledku, „znovu“); Hádej tah – pokračování |
| `settings.spec.ts` | přepnutí vzhledu; záloha do souboru tam a zpět; taktika dne se počítá jen jednou |
| `owngame.spec.ts` | vlastní partie: zápis s chybou, rozbor a uložení do Mých partií, tahy na šachovnici a koncept; vlastní varianta v Trenažéru zahájení (editor, trénink, přejmenování, smazání, odpověď na soupeřův tah) |
| `mistakes.spec.ts` | odstraněná pozice z Mých chyb se nevrací; převod starých anglických názvů zahájení |
| `newdrills.spec.ts` | celé kolo „Je tu vůbec něco?“ (rozhodnutí, tah, zpětná vazba) a „Varianta naráz“ (zadání celé varianty, kontrola, přehrání řešení); souhrn a uložení výsledku |
| `offline.spec.ts` | po uložení do mezipaměti (service worker) fungují bez sítě i neotevřené obrazovky a engine táhne |

Netestuje se nic, co potřebuje server (`/api/*`: online partie, synchronizace, AI trenér) – `vite preview`
funkce nespouští. Volání `/api/*` testy záměrně nechávají selhat jako „bez připojení“.

## Spuštění

```bash
npx playwright install chromium   # jen poprvé
npm run e2e                       # sestaví aplikaci, spustí ji na portu 4173 a pustí testy
npm run e2e -- guard              # jen jeden soubor
npm run e2e -- -g "taktika dne"   # jen testy podle názvu
npm run e2e -- --headed           # s viditelným prohlížečem
```

Když už na portu 4173 něco běží (`npx vite preview --port 4173`), testy použijí to – po změně aplikace
proto nejdřív znovu spusť `npm run build`. Proměnná `PW_CHROMIUM_PATH=/cesta/k/chrome` vnutí konkrétní prohlížeč.
Po selhání jsou snímky obrazovky ve složce `test-results/`.

## Jak přidat test

1. Nový soubor `e2e/neco.spec.ts`, importy z `./helpers` (ne přímo z `@playwright/test` – `test` z pomůcek
   hlídá chyby na stránce, potvrzuje dialogy a blokuje `/api/*`).
2. Stav aplikace připrav přes `seed(page, { 'sachmat.settings': { onboarded: true }, … })` – naplní localStorage
   před prvním načtením. Každý test má čisté úložiště, testy na sobě nesmí záviset.
3. Na obrazovku přejdi `open(page, 'trenink/strazce')`. Tahy na šachovnici: `clickMove(page, 'e2', 'e4')`
   (počítá s otočenou deskou), odpověď enginu: `playAndWaitReply` / `waitForMoves`, šipky: `arrows(page, 'blue')`,
   figura na poli: `pieceAt`, úložiště: `ls(page, 'sachmat.stats')`.
4. Nečekej pevný čas – čekej na stav (`await expect(…).toBeVisible()`, `expect.poll(…)`). Engine je na pomalém
   stroji pomalý: dlouhé scénáře označ `test.slow()`.
5. Známou, zatím neopravenou chybu aplikace zapiš jako `test.fixme(…)` s komentářem.

```ts
import { test, expect, seed, open } from './helpers';

test('profil ukazuje aktuální úroveň', async ({ page }) => {
  await seed(page);
  await open(page, 'profil');
  await expect(page.locator('main')).toContainText('Aktuální úroveň');
});
```
