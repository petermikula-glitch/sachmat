# Stav prací a co zbývá

Předávka mezi rozhovory: co je hotové, kde to v kódu je, co zbývá a jak se tu pracuje.
Po každé sloučené verzi uprav jen dotčené řádky – nepřipisuj dodatky na konec.

Stav: **verze 0.95**, 23. 12. 2026. Schválený plán šesti etap z prosincové kontroly je hotový.

## Podklady

- Shrnutí kontroly, plán a rozhodnutí: `docs/hloubkova-kontrola-2026-12.md`
- **Druhá kontrola po verzích 0.24–0.77 (nálezy a návrhy, doporučené pořadí oprav): `docs/hloubkova-kontrola-2026-12b.md`**
- Podrobné nálezy se soubory a řádky: `docs/audit-2026-12/` (`algorithms.md`, `content.md`, `online.md`, `ux.md`, `benchmark.md`)
- Kalibrace soupeřů: `docs/kalibrace/README.md` (starší `docs/kalibrace-souperu.md`)
- Převod ratingů z Lichess a Chess.com: `docs/kalibrace/prevod-ratingu.md`
- Co která verze přinesla, po souborech: `README.md`; pro hráče: `src/content/whatsnew.ts`

## Schválená rozhodnutí (22. 12. 2026)

1. Úroveň hráče je na stupnici Lichess (rapid), vždy jako rozsah s nejistotou.
2. Soupeři se jmenují „Úroveň 1–8“ bez čísla Elo.
3. Úloha s nápovědou nebo přeskočená se počítá jako nevyřešená; k tomu režim procvičování bez hodnocení.
4. Pět záložek: Domů, Hrát, Trénink, Knížka, Já.
5. Maia si nechává 8 úrovní (každá je jiná síť s jiným stylem chyb), i když silou vycházejí blízko sebe.

## Co je hotové

| Etapa | Obsah | Verze |
|---|---|---|
| 1 | Rychlé opravy | 0.23 |
| 2 | Poctivé měření: záznam měřených výkonů, úroveň s rozsahem, kalibrace soupeřů, měřená partie, přizpůsobivý vstupní test, jedno pravidlo „je ta změna skutečná?“ | 0.24–0.34, 0.52, 0.60 |
| 3 | Jedna cesta a jednodušší ovládání: pět záložek, Cesta se stupni, plán podle síly, fronta opakování | 0.35–0.45, 0.59 |
| 4 | První kroky pro nováčky: tahy figur, pravidla, zápis, zkouška, vedená první partie | 0.46–0.50, 0.63 |
| 5 | Online hra: hodinová kontrola na serveru, přátelská a tematická partie, blokování, společné shrnutí, oddělený rating na hodiny | 0.51, 0.53–0.57, 0.62, 0.64 |
| 6 | Rating z Lichess / Chess.com jako zdroj úrovně, stupeň 5 Cesty | 0.58, 0.61 |
| – | Po plánu: automatický rozbor partií z Lichess, změřený převod ratingů, test lekce Obrana, měření obtížnosti strategických úloh | 0.65–0.66 |
| – | Úpravy rozhraní po průchodu se snímky, karta Pozornost (typ přehlédnutí, trend, spěch × časová tíseň), stupnice písma | 0.67–0.70 |
| – | Tváře soupeřů a avatary hráčů (`src/lib/faces.ts`); obrázky Cesty, Pozornosti, Prvních kroků, náhled odkazu a spouštěcí obrazovky iPhonu. Tematické obálky a sdílení s obrázkem (`src/lib/shareImage.ts`) od 0.76 | 0.72–0.76 |

## Kde co je

**Měření a úroveň**
- Záznam měřených výkonů a síly soupeřů: `src/lib/ratedLog.ts` (`OPPONENT_STRENGTH`)
- Odhad síly s rozsahem: `src/lib/level.ts` (`estimateRating`); vysvětlení pro hráče `src/views/HowLevel.svelte`
- Rating z Lichess / Chess.com: `src/lib/outsideRating.ts` (`OUTSIDE_CURVE`), načítání `src/lib/importCheck.svelte.ts`
- Pravidla významnosti (2 směrodatné chyby): `src/lib/significance.ts`
- Šest dovedností: `src/lib/skills.ts`; témata úloh proti průměru `src/lib/themePerf.ts`
- Pozornost podrobně: `src/lib/attention.ts`, spěch `src/lib/tempo.ts`
- Přizpůsobivý test: `src/lib/adaptiveTest.ts`

**Trénink a obsah**
- Denní plán: `src/lib/plan.ts`, `todayPlan.svelte.ts`
- Cesta (stupně 0–5): `src/content/path.ts`, `src/lib/path.ts`, `pathState.svelte.ts`
- Kurz a testy lekcí: `src/content/curriculum.ts`, `src/views/Course.svelte`, `src/lib/courseutil.ts`
- První kroky: `src/lib/firstSteps.ts`, `firstRules.ts`, `firstGame.ts`, `src/views/FirstSteps.svelte`
- Partie z Lichess / Chess.com: `src/lib/importGames.ts`, automatický rozbor `autoImport.ts`, `autoImport.svelte.ts`

**Online a server**
- Server: `netlify/functions/api.mts` (partie, zápasy, hodinová kontrola `sweepGames`), `remind.mts` (plánovaná funkce)
- Databáze: `netlify/database/migrations/` (nové migrace jen přidávají sloupce nebo tabulky)
- Klient: `src/lib/online.ts`, `src/views/Online.svelte`, `OnlineGame.svelte`; společné shrnutí `src/lib/sharedReview.ts`
- Tematické pozice: `src/content/thematic.ts`

**Vzhled**
- Stupnice písma a barvy: `src/app.css` (`--fs-xs` až `--fs-2xl`); nové styly berou velikost odsud
- Profil: `src/views/Profile.svelte` (`part="main"` Přehled, `part="detail"` karty vložené do `Progress.svelte`)

## Co nikdo nevyzkoušel naostro

Všechno níže hlídají jen automatické testy. Tohle je teď nejcennější další krok.

- **Rating a rozbor z Lichess** na skutečném účtu (testy používají napodobenou odpověď).
- **Online hra na dvou zařízeních**: vypršený čas, tematická a přátelská partie, společné shrnutí s grafem času, blokování, žebříček na hodiny.
- **První kroky** se skutečným začátečníkem.
- **Zobrazení na telefonu**: strojová kontrola 40 obrazovek na 402 × 874 při písmu 100 % a 135 % je bez nálezu (0.75); nepokrývá rozehranou partii, otevřená okna a stavy, které potřebují server. Jednosloupcové mřížky bez `minmax(0, 1fr)` můžou při dlouhém obsahu přetéct i jinde.
- **Přístupnost** ručně: kontrola je jen automatická (axe, WCAG 2 A/AA, 11 obrazovek, bez nálezu); čtečka obrazovky a ovládání klávesnicí zkoušené nejsou.
- **Nové obrazovky na telefonu** se skutečnými daty: společné shrnutí, test obrany.

## Co zbývá

Jen věci, které opravdu hotové nejsou. Seřazeno zhruba podle přínosu.

**Měření**
- Převod z Chess.com stojí na 14 (rapid) a 12 (blesk) hráčích. Přepočítat na větším vzorku: `scripts/outside-sample.mjs`, `outside-pairs.mjs`.
- Rozdíl úlohy − partie je od 0.79 změřený na ratingu úloh Lichess (`docs/kalibrace/ulohy-partie.md`); rating úloh v aplikaci se počítá jinak, takže je to nejlepší dostupný odhad, ne přesný převod.
- Síly soupeřů jsou změřené mezi sebou, ne proti lidem (`BOT_SCALE_SD = 250`).
- Obtížnost strategických úloh je odhad podle úrovně úlohy; změřená data se teprve sbírají (`plan_stats`, jen od hráčů s online účtem).
- Zahájení jako dovednost měří jen taktiku v prvních tazích a potřebuje asi 300 hodnocených úloh. Trenažér koncovek a repertoár se do dovedností nepočítají.
- Časová tíseň se od 0.70 pozná jen u partií z Lichess a Chess.com rozebraných od té verze (starší záznamy stav hodin nemají; partie hrané v aplikaci ho neukládají). Práh rychlého tahu 5 s je stejný pro všechna tempa.
- Vstupní test: nemá blok pro úplné nováčky ani znalostní otázky, neměří čas na úlohu; na oblast připadají 2–3 úlohy, takže „nejvíc ti chybí“ je hrubé.
- Úloha viděná jinde (Bouřka, Datel, kurz, test) se v Úlohách bere jako nová (`algorithms.md` F6.1).
- Medaile „100 úloh napoprvé“ počítá i opakované úlohy.

**Trénink a obsah**
- Stupeň 5 nemá vlastní lekce, jen výkonové cíle; úlohy končí na ratingu 2500.
- Lekce 1 (myšlenkový postup) se testuje hledáním visících figur, ne kontrolou před tahem.
- Test lekce nutí úlohu po chybě dořešit (vstupní test jde rovnou dál).
- Fronta opakování: zdroje mají každý vlastní plánování, koncovky a přečtené kapitoly se neopakují, fronta není krokem denního plánu.
- Plán: šablona se hráči nikde neukazuje; pásmo pod 800 má jen krok „První kroky“ navíc.
- První kroky: úlohy na pravidla jsou krátké (2–5 na okruh), pravidlo 50 tahů nemá vlastní úlohu.
- Na Cestě nejsou cvičení, repertoár ani strategické úlohy; stupeň nekončí smíšeným testem.
- „Jako člověk“: úrovně 3–5 jsou blízko u sebe; výběr tahu v jasně vyhraných pozicích je skoro náhodný (z četby kódu, neměřeno).

**Online**
- Tematická partie jde jen jako jedna partie, ne v zápase nebo turnaji.
- Ztlumení reakcí je jen na zařízení. Blokovaný hráč se může připojit do turnaje pro víc hráčů.
- Společný rozbor: varianty mimo partii a rozbor pro diváky chybí.
- Hodinová kontrola zpracuje nejvýš 100 + 100 partií za běh.

**Rozhraní**
- Okno nové partie se po příchodu na Hrát bez rozehrané partie otevře samo.
- Zásady a Typické pozice jsou pořád pod Tréninkem, ne pod Já.
- Automatický rozbor partií se přeruší vstupem do partie nebo cvičení a dodělá se až při dalším otevření.

## Způsob práce

- Změny ve větvi, žádost o sloučení do `main`, odkaz na náhled Netlify; **sloučit jen na výslovný pokyn**.
- Při každé změně zvýšit verzi v `package.json` a přidat blok do `src/content/whatsnew.ts` (tři položky, první s odkazem).
- Před sloučením: `npx svelte-check`, `npx vitest run`, `npm run build`, prohlížečové testy (`e2e/README.md`).
- Testy s šachovým motorem při zátěži stroje občas kolísají; při selhání je pusť samostatně.
- Nejvýš jeden až dva pomocníci naráz a jen na velké oddělené celky; dlouhou strojovou práci (zápasy soupeřů, sběr dat) pouštět jako skripty na pozadí.
- Změny serveru a migrace se nasadí sloučením do `main` – napřed je vyzkoušet v náhledu.
- **Sloučení do `main` něco stojí.** Každé ostré nasazení ubírá 15 kreditů Netlify z 3 000 měsíčně (tarif Pro, ceník z 24. 12. 2026:
  docs.netlify.com → Billing → How credits work); náhledy žádostí jsou zdarma. Mezi 18. a 24. 12. 2026 bylo 53 sloučení, tedy asi
  795 kreditů za týden – tímhle tempem měsíční příděl nestačí. Drobné úpravy proto sbírat ve větvi a slučovat po dávkách.
  Běh funkcí je proti tomu levný: celý server asi 120 kreditů měsíčně, z toho online partie (dotaz čekající až 20 s) kolem 100;
  hodina online partie se dvěma hráči u obrazovky stojí asi 20 kreditů. Databázi neudržovat uměle vzhůru – běžela by nepřetržitě
  (10 kreditů za GB-hodinu). Skutečný stav kreditů je v Netlify u týmu pod Billing; odsud vidět není.
- Když náhled Netlify selže s „Internal error deploying … HTTP 500“, je to přechodná chyba na jejich straně: v Netlify „Retry deploy“.
