# Kalibrace soupeřů napříč styly

Stav: 22. 12. 2026. Navazuje na `docs/kalibrace-souperu.md` (pořadí úrovní stylu „Počítač“).

## Co se měřilo

Jak silní jsou soupeři aplikace proti sobě, když se liší **stylem**: „Počítač“, „Jako člověk“ a Maia, každý v úrovních 1–8.
Je to 24 „hráčů“. Výsledkem je jedna společná stupnice, aby šlo později hodnotit partie pro každý styl zvlášť.

## Jak

- `scripts/calibrate.mjs` nechá hráče hrát zápasy mezi sebou. Tahy vznikají stejně jako v aplikaci (`src/lib/opponent.ts`):
  - „Počítač“: Stockfish podle `LEVELS[úroveň].strength`, hash se před každým tahem maže;
  - „Jako člověk“: kniha zahájení podle pásma, pak rozbor plnou silou (MultiPV 6, hloubka 10, u úrovní 7–8 hloubka 14,
    nejdéle 700 ms) a `chooseHumanMove`;
  - Maia: stejný model, stejné kódování pozice a stejné losování tahu jako v aplikaci, v Node přes `onnxruntime-web`.
    Kontrola: pravděpodobnosti tahů se od vzorových dat z PyTorche (`tests/fixtures/maia-reference.json`) liší nejvýš o 0,0007.
- Stockfish 19 lite, WASM, jedno vlákno, hash 16 MB. Každý hráč má v partii vlastní proces motoru.
- 12 krátkých zahájení, každé za obě barvy. Partie bez matu (pat, opakování, 50 tahů, málo materiálu, 600 půltahů) je remíza.
- Dvojice si skript vybírá sám: po každém kole odhadne sílu a hraje jen dvojice s očekávaným skóre mezi 10 % a 90 %,
  nejvíc 16 partií na dvojici. Dvojice napříč styly mají přednost.
- `scripts/calibrate-fit.mjs` z partií spočítá stupnici: model Bradley–Terry (Elo), remíza je půl bodu, každý hráč má
  navíc jednu smyšlenou remízu s průměrným hráčem (aby 100% skóre nedalo nekonečno). Stupnice je posunutá tak, aby
  průměr osmi soupeřů „Počítač“ byl stejný jako průměr jejich čísel v `LEVELS`, tedy 1475.
  Intervaly jsou z bootstrapu přes partie (1000 opakování).

Příkazy (stroj byl sdílený, proto `ENGINES=2` a časové pojistky třikrát delší):

```
ENGINES=2 TIME_X=3 GAMES=16 TARGET=100 HIGH_SHARE=0.3 BUDGET_MIN=70 node scripts/calibrate.mjs
ENGINES=2 TIME_X=3 GAMES=16 TARGET=100 HIGH_SHARE=0.3 SLOW_SHARE=0.16 BUDGET_MIN=58 node scripts/calibrate.mjs
node scripts/calibrate-fit.mjs
```

První běh jsem po 12 minutách zastavil (98 partií): partie „Jako člověk“ 7–8 trvaly přes minutu a zabraly by většinu času.
Druhý běh na něj navázal s nižším podílem těchto partií (`SLOW_SHARE`). Skript navazuje sám – odehrané partie nehraje znovu.

Soubory: `games.jsonl` (každá partie jeden řádek), `ratings.json` (výsledek pro aplikaci).

## Výsledek

1134 partií, z toho 810 mezi různými styly. 945 skončilo matem, 189 remízou. Čistý čas zápasů asi 72 minut.

| Soupeř | Číslo v aplikaci | Naměřeno | 95% interval | ± | Partií | Skóre |
|---|---|---|---|---|---|---|
| Počítač 1 | 600 | 764 | 661 až 845 | 92 | 100 | 35 % |
| Počítač 2 | 900 | 884 | 782 až 962 | 90 | 110 | 48 % |
| Počítač 3 | 1100 | 1094 | 1008 až 1167 | 79 | 124 | 51 % |
| Počítač 4 | 1300 | 1325 | 1252 až 1399 | 73 | 114 | 52 % |
| Počítač 5 | 1500 | 1543 | 1466 až 1615 | 74 | 102 | 63 % |
| Počítač 6 | 1800 | 1898 | 1827 až 1985 | 79 | 88 | 77 % |
| Počítač 7 | 2100 | 2034 | 1949 až 2139 | 95 | 52 | 59 % |
| Počítač 8 | 2500 | 2259 | 2156 až 2400 | 122 | 34 | 84 % |
| Jako člověk 1 | 600 | 947 | 846 až 1028 | 91 | 122 | 53 % |
| Jako člověk 2 | 900 | 1100 | 1015 až 1178 | 82 | 120 | 48 % |
| Jako člověk 3 | 1100 | 1273 | 1189 až 1348 | 79 | 106 | 47 % |
| Jako člověk 4 | 1300 | 1361 | 1285 až 1438 | 76 | 114 | 46 % |
| Jako člověk 5 | 1500 | 1486 | 1410 až 1563 | 76 | 102 | 57 % |
| Jako člověk 6 | 1800 | 1686 | 1617 až 1763 | 73 | 100 | 68 % |
| Jako člověk 7 | 2100 | 1917 | 1713 až 2079 | 183 | 16 | 38 % |
| Jako člověk 8 | 2500 | 2072 | 1869 až 2248 | 189 | 16 | 53 % |
| Maia 1 | 600 | 607 | 481 až 697 | 108 | 96 | 17 % |
| Maia 2 | 900 | 828 | 723 až 908 | 93 | 102 | 43 % |
| Maia 3 | 1100 | 899 | 793 až 984 | 95 | 104 | 51 % |
| Maia 4 | 1300 | 1019 | 924 až 1094 | 85 | 112 | 51 % |
| Maia 5 | 1500 | 999 | 910 až 1076 | 83 | 112 | 49 % |
| Maia 6 | 1800 | 1125 | 1039 až 1211 | 86 | 110 | 46 % |
| Maia 7 | 2100 | 1216 | 1129 až 1291 | 81 | 106 | 43 % |
| Maia 8 | 2500 | 1312 | 1228 až 1384 | 78 | 106 | 43 % |

„Číslo v aplikaci“ je `rating` z `LEVELS`. „±“ je polovina šířky 95% intervalu.

Rozdíl stylů na stejné úrovni (kladné číslo = styl je silnější než „Počítač“ téže úrovně):

| Úroveň | Jako člověk − Počítač (95 %) | Maia − Počítač (95 %) |
|---|---|---|
| 1 | +184 (+94 až +285) | −157 (−261 až −76) |
| 2 | +217 (+127 až +317) | −56 (−149 až +34) |
| 3 | +179 (+90 až +281) | −195 (−301 až −108) |
| 4 | +36 (−40 až +116) | −306 (−413 až −213) |
| 5 | −57 (−141 až +27) | −544 (−658 až −445) |
| 6 | −212 (−315 až −126) | −773 (−920 až −652) |
| 7 | −117 (−319 až +10) | −818 (−972 až −694) |
| 8 | −186 (−404 až −34) | −947 (−1136 až −805) |


Co z toho plyne:

- **Stejné číslo úrovně neznamená stejnou sílu.** „Jako člověk“ je na úrovních 1–3 asi o 200 bodů silnější než „Počítač“,
  na úrovni 4–5 stejný a od úrovně 6 slabší. Maia je slabší skoro všude a s úrovní roste jen málo:
  Maia 8 (číslo 2500) hraje zhruba jako „Počítač“ 4.
- Rozpětí stylů: „Počítač“ 764–2259, „Jako člověk“ 947–2072, Maia 607–1312.
- Maia 4 a Maia 5 se od sebe nedají rozlišit (1019 a 999).
- Dřívější údaj z kontroly, že „Jako člověk“ poráží „Počítač“ stejné úrovně asi 19 : 1, se nepotvrdil:
  na úrovni 1 to bylo 10 výher, 1 remíza a 3 prohry ze 14 partií, na úrovni 3 pět výher a tři prohry z 8.

Tabulku všech dvojic (odehráno a kolik čeká stupnice) vypíše `node scripts/calibrate-fit.mjs`.

## Časová pojistka

- „Počítač“: časem nebyl useknutý žádný tah, o síle rozhodl strop hloubky.
- „Jako člověk“ 1–6: rozbor vždy došel do hloubky 10, i s pojistkou 700 ms jako v aplikaci (kontrola: 8 partií s `TIME_X=1`).
- „Jako člověk“ 7–8: s pojistkou 2100 ms došel rozbor do hloubky 14 v 99 % tahů. S pojistkou 700 ms jako v aplikaci
  ale skončil dřív ve 27–30 % tahů (průměrná hloubka 13,6). Na pomalejším zařízení tedy tyto dvě úrovně hrají o něco
  slabší, než říká tabulka.

## Meze

- **Je to stupnice botů proti botům, ne lidský rating.** Říká, jak si soupeři stojí mezi sebou. Proti člověku se styly
  mohou chovat jinak: Maia a „Jako člověk“ dělají lidské chyby, které motor trestá spolehlivěji než člověk.
- **Jedna stupnice je zjednodušení.** Uvnitř jednoho stylu jsou výsledky jednoznačnější, než stupnice čeká
  (např. „Počítač“ 5 proti 6: 0 bodů z 10, stupnice čeká 11 %; Maia 5 proti 6: 6 % místo 33 %), mezi styly naopak
  vyrovnanější. Rozestupy úrovní „Počítač“ tu proto vycházejí menší než v přímém zápase (`docs/kalibrace-souperu.md`).
- **Přesnost.** Cíl ±60–80 bodů vyšel jen zčásti: většina hráčů má ±73–95. Málo změřené jsou „Jako člověk“ 7 a 8
  (po 16 partiích, ±185), „Počítač“ 8 (34 partií, ±122) a „Počítač“ 7 (52 partií, ±95). Maia 1 má ±108, protože většinu partií prohrála.
- **Jedno vlákno.** Aplikace na zařízeních s více jádry pouští Stockfish ve více vláknech s hashem 32 MB. U stylu
  „Počítač“ na tom díky stropu hloubky skoro nezáleží, u „Jako člověk“ 7–8 ano (viz pojistka).
- **Hash.** V měření má každý hráč vlastní motor. V aplikaci sdílí „Jako člověk“ motor s trenérem a hash se mu před tahem
  nemaže, takže v partii s trenérem může hrát o něco silněji.
- **Maia** se měřila se stejným modelem a postupem jako v aplikaci, ale v Node, ne v prohlížeči. Náhradní tah
  („lidský“ soupeř, když Maia nemůže hrát) v měření nenastal.
- Výsledky jsou z jednoho běhu s náhodou (kniha, výběr tahu, losování Maii). Opakování dá čísla v rámci intervalů, ne stejná.

## Doměření úrovní 7–8 (22. 12. 2026, večer)

Úrovně 7–8 měly v prvním měření málo partií (16–52). Další běh hrál jen je:

```
ENGINES=2 TIME_X=3 GAMES=16 TARGET=100 HIGH_SHARE=1 SLOW_SHARE=0.6 BUDGET_MIN=50 node scripts/calibrate.mjs
node scripts/calibrate-fit.mjs
```

88 partií za 52 minut, celkem 1222. Po přepočtu: „Počítač“ 7 má 78 partií (2030 ± 90), „Počítač“ 8 má 60 (2240 ± 100),
„Jako člověk“ 7 má 60 (1990 ± 100, dřív 1920 ± 180) a „Jako člověk“ 8 má 56 (2130 ± 100, dřív 2070). Ostatní úrovně se
pohnuly nejvýš o 10 bodů. Tabulka v aplikaci (`OPPONENT_STRENGTH` v `src/lib/ratedLog.ts`) je podle nového přepočtu.
Stroj byl během měření sdílený s testy, takže časové pojistky motoru mohly zasáhnout častěji než v klidu.

## Rozdíl úlohy − partie

Změřený rozdíl mezi ratingem úloh a ratingem rapid na 2 773 hráčích Lichess: `ulohy-partie.md`
(vzorek `puzzle-offset-sample.json`, skript `scripts/puzzle-offset-sample.mjs`).


## Úrovně 9 a 10 (26. 12. 2026, verze 0.98)

Pro pokročilé hráče přibyly dvě úrovně stylů „Počítač“ a „Jako člověk“ (Maia zůstává u osmi – síť nad vstupní rating
2600 nejde). „Počítač“ hraje plnou silou jako osmá úroveň, liší se jen hloubkou (16 a 19 místo 14). „Jako člověk“
vybírá z rozboru do hloubky 16 a 18 a chybuje o něco méně.

Měřeno pevnými dvojicemi proti úrovním 7–8, osm partií na dvojici:

```
PAIRS=e9-e8,e9-e7,e10-e9,e10-e8,h9-h8,h9-e8,h9-e9,h10-h9,h10-e9,h10-e10 GAMES=8 ENGINES=3 BUDGET_MIN=45 node scripts/calibrate.mjs
```

První běh jsem zastavil po 48 partiích: partie „Jako člověk 9“ trvaly dlouho a „Jako člověk 10“ se nestihla ani jedna.
Druhý běh (16 partií, 19 minut) ji doměřil:

```
PAIRS=h10-h9,h10-h8,h10-e8,h9-e9 GAMES=4 ENGINES=3 node scripts/calibrate.mjs
```

Výsledek ze všech 64 nových partií:

| Soupeř | Naměřeno | 95% interval | Partií | Rozdíl proti osmé úrovni téhož stylu | V aplikaci |
|---|---|---|---|---|---|
| Počítač 9 | 2221 | 2133 až 2336 | 28 | +43 | 2280 |
| Počítač 10 | 2244 | 2136 až 2371 | 16 | +66 | 2310 |
| Jako člověk 9 | 2157 | 2059 až 2276 | 24 | +89 | 2220 |
| Jako člověk 10 | 2226 | 2096 až 2381 | 12 | +158 | 2290 |

Co z toho plyne a co ne:

- Motory plné síly spolu většinou remizují (Počítač 9 – Počítač 10: osm remíz z osmi), takže na téhle stupnici jsou
  úrovně 8–10 blízko sebe. Proti člověku je hlubší propočet znát víc, než čísla říkají; měřit to ale nejde bez lidí.
- Nové partie posunuly i odhad starších úrovní (Počítač 8 vyšel 2178 místo 2259). Aplikace hodnoty úrovní 1–8 **nemění**
  – stojí na nich ratingy hráčů – a nové úrovně připojuje rozdílem proti osmé (sloupec „V aplikaci“). `ratings.json`
  je výstup nového výpočtu a od tabulky v aplikaci (`OPPONENT_STRENGTH`) se proto liší.
- Kotva stupnice zůstala na prvních osmi úrovních „Počítač“ (`BASE_LEVELS` v `calibrate-fit.mjs`).
- Vzorky jsou malé (12–28 partií na úroveň), intervaly mají šířku přes 200 bodů. „Jako člověk 10“ u 13 % tahů
  nestihla dopočítat do hloubky 18 – na pomalejším zařízení bude o něco slabší.
