# Postup prací po hloubkové kontrole

Tento soubor je předávka mezi rozhovory: říká, co je hotové, co je na řadě a podle čeho pokračovat.
Po každé sloučené verzi ho aktualizuj.

## Podklady

- Shrnutí kontroly, schválený plán a pět rozhodnutí: `docs/hloubkova-kontrola-2026-12.md`
- Podrobné nálezy se soubory a řádky: `docs/audit-2026-12/` (`algorithms.md`, `content.md`, `online.md`, `ux.md`, `benchmark.md`)
- Kalibrace soupeřů: `docs/kalibrace-souperu.md`

## Schválená rozhodnutí (22. 12. 2026)

1. Pořadí etap 1 → 2 → 3 → 4 → 5 → 6.
2. Úroveň hráče na stupnici Lichess (rapid), vždy jako rozsah s nejistotou.
3. Soupeři jen „Úroveň 1–8“ bez čísla, dokud nejsou zkalibrovaní.
4. Úloha s nápovědou nebo přeskočená se počítá jako nevyřešená; k tomu režim procvičování bez hodnocení.
5. Pět záložek místo šesti (Domů, Hrát, Trénink, Knížka, Já).

## Stav etap

| Etapa | Obsah | Stav |
|---|---|---|
| 1 | Rychlé opravy | verze 0.23 |
| 2 | Poctivé měření: záznam měřených výkonů, jedno číslo úrovně s rozsahem, kalibrace soupeřů, měřená partie, přizpůsobivý vstupní test | **rozpracováno**: části 1, 2, 4 a 5 ve verzích 0.24–0.27; část 3 (kalibrace) se měří, zbývají části 6 a 7 |
| 3 | Jedna cesta (stupně 1–4) a zjednodušení ovládání | čeká |
| 4 | První kroky pro nováčky (stupeň 0) | čeká |
| 5 | Online hra: kontrola časů na serveru, hodnocená / přátelská partie, tematické partie, společný rozbor | čeká |
| 6 | Mistrovská třída (stupeň 5), úlohy nad 2300, připojení účtu Lichess | čeká |

## Etapa 2 – navržené rozdělení na verze

Každá verze má být samostatně nasaditelná.

1. ✅ (0.24) **Záznam měřených výkonů.** Partie naostro a úlohy napoprvé se ukládají jako seznam (kdy, soupeř, styl, výsledek). Synchronizace seznamy sjednotí a rating se z nich přepočítá. Viz `algorithms.md` F-FIX-5, F-FIX-7.
2. ✅ (0.25) **Úlohy.** Nápověda a přeskočení jako nevyřešeno, tematické úlohy bez hodnocení, režim procvičování. Viz F-FIX-3, F-FIX-4.
3. **Kalibrace soupeřů.** Zápasy každý s každým včetně stylů „jako člověk“ a Maia, tabulka sil s nejistotou, rating zvlášť podle stylu. Viz F3.1–F3.3.
4. ✅ (0.26) **Jedno číslo úrovně s rozsahem** a stránka „Jak se to počítá“. Viz `algorithms.md` §12, `ux.md` 3.1 a 3.6.
5. ✅ (0.27) **Měřená partie** s pevnými pravidly a její zařazení do týdenního plánu; krátká prohra naostro se počítá. Viz F3.3, F-FIX-6, F7.1.
6. **Přizpůsobivý vstupní test.** Viz F2.1–F2.3, `content.md` §2.4, `benchmark.md` (návrh testu).
7. **Jedno pravidlo „je ta změna skutečná?“** pro šipky, nejslabší téma, „co ti pomáhá“ a medaile; dovednosti jen z výkonů bez pomoci. Viz F1.3, F1.4, F5.x, F6.x.

### Co je hotové z části 1 a co z ní zbylo

- Hotovo: záznam `sachmat.ratedLog` (`src/lib/ratedLog.ts`), ratingy se z něj přepočítávají, synchronizace záznamy sjednocuje, bilance partií v Mém pokroku.
- Styl soupeře je v záznamu uložený, ale síla se zatím bere jen podle úrovně (`opponentStrength`); rating podle stylu přijde s kalibrací (část 3).
- Zbylo z F-FIX-7: rozehraná partie naostro, kterou synchronizace nahradí partií z jiného zařízení, se nepočítá jako prohra; medaile „100 úloh napoprvé“ dál počítá `stats.puzzlesSolved` včetně opakovaných (počet hodnocených úloh už je v záznamu: `puzzleRatingOf(log).rated`); přechodné zrychlení ratingu úloh po staré inflaci. Vzít s částí 2 a 7.

### Co zbylo z části 2

- Denní plán posílá hráče hlavně na úlohy podle tématu, které jsou teď bez hodnocení – rating úloh se tedy hýbe jen v mixu a taktice dne. Při přestavbě plánu (část 5, etapa 3) zařadit krok „hodnocené úlohy (mix)“.
- Úloha viděná jinde (Bouřka, Datel, kurz, test) se v Úlohách dál bere jako nová (`algorithms.md` F6.1).

### Co zbylo z části 4

- Nejistota převodu partií (`BOT_SCALE_SD = 250` v `level.ts`) je odhad „nevíme“; po kalibraci (část 3) ji nahradit změřenou hodnotou podle stylu soupeře.
- Rozdíl úlohy − partie (`PUZZLE_OFFSET = 300 ± 150`) je předpoklad z auditu (§12), ne měření. Ukotví ho až připojení účtu Lichess (etapa 6); importované partie z Lichess už v archivu jsou a mají rating soupeřů – dá se z nich spočítat výkon jako nejsilnější zdroj.
- Šipky u dovedností, trendy a měsíční zpráva pravidlo „skutečné změny“ ještě nepoužívají (část 7).

### Co zbylo z části 5

- Navržený soupeř se bere z vnitřních čísel úrovní (`opponentStrength` v `ratedLog.ts`), stejných pro všechny styly. Po kalibraci tam dosadit změřené síly podle stylu – návrh i rating se tím opraví na jednom místě.
- Změny ratingu se po partii zaokrouhlují na celé body (`ratingDelta`): výhra nad soupeřem o 700 bodů slabším dá +1. S rozmezím ± 1 úroveň kolem navrženého soupeře to už nejde nahánět, zlomkové změny tedy nejsou nutné.
- Když Maia nemůže hrát a tah za ni zahraje „lidský“ soupeř (`opponent.ts`), partie zůstává měřená (`algorithms.md` F3.4).

## Co z etapy 1 zůstalo otevřené

- Online: server neřeší vypršené časy sám (jen při otevření partie); rating jde nahánět do denního limitu krátkými partiemi zakončenými matem; nabídky odvety a remízy nemají omezení počtu. Patří do etapy 5.
- Krok plánu „N úloh“ (`ux.md` B7): od 0.25 se úloha počítá až po tahu hráče; tah podle ukázané šipky se ale počítá dál.
- Test lekce stále nutí úlohu po chybě dořešit (jen vstupní test jde rovnou dál).

## Způsob práce

- Změny ve větvi, žádost o sloučení do `main`, odkaz na náhled Netlify; sloučit jen na výslovný pokyn.
- Při každé změně zvýšit verzi v `package.json` a přidat blok do `src/content/whatsnew.ts`.
- Nejvýš jeden až dva pomocníci naráz a jen na velké oddělené celky; dlouhou strojovou práci (zápasy soupeřů, testy) pouštět jako skripty na pozadí.
- Před sloučením: `npx svelte-check`, `npx vitest run`, `npm run build`, prohlížečové testy (`e2e/README.md`). Testy s šachovým motorem při zátěži stroje občas kolísají; při selhání je pusť samostatně.
