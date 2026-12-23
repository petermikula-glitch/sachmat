# Rozdíl mezi ratingem úloh a ratingem z partií

Měřeno 23. 12. 2026. Aplikace převádí rating úloh na sílu v partii (stupnice Lichess rapid) odečtením rozdílu.
Dřív to byl odhad 300 ± 150 bodů pro všechny hráče; tady je změřený.

## Vzorek

`scripts/puzzle-offset-sample.mjs` prošel 15 000 členů veřejného týmu `lichess-swiss` (veřejné API Lichess) a uložil
jen dvojice čísel bez jmen: rating rapid a rating úloh téhož hráče. Započítaní jsou jen hráči s ustálenými
hodnotami: rapid aspoň 30 partií, úlohy aspoň 100 vyřešených, odchylka ratingu nejvýš 110, účty bez porušení
pravidel. Vyhovělo **2 773 hráčů** (`puzzle-offset-sample.json`).

## Výsledek

Celkem: úlohy jsou o **262 bodů** výš než rapid (medián 253), směrodatná odchylka mezi hráči 244.

Aplikace jde od ratingu úloh k síle v partii, proto rozdíl podle ratingu úloh:

| Rating úloh | Hráčů | Průměrný rozdíl | Medián | Odchylka |
|---|---|---|---|---|
| 800–1200 | 323 | +191 | +200 | 209 |
| 1200–1500 | 572 | +202 | +210 | 210 |
| 1500–1800 | 651 | +247 | +243 | 235 |
| 1800–2100 | 718 | +275 | +264 | 232 |
| 2100–2400 | 366 | +357 | +324 | 232 |
| 2400–2700 | 94 | +472 | +446 | 267 |
| 2700 a víc | 21 | +795 | +784 | 343 |

Přímka: rapid ≈ 46 + 0,819 · úlohy, zbytková odchylka 232.

Rozdíl roste s ratingem úloh – částečně proto, že vysoký rating úloh má i hráč, který je na úlohy mimořádně dobrý
vzhledem ke své hře (výběr podle měřené veličiny). Pro převod „z úloh na partie“ je to ale správný směr.

## Co je v aplikaci

`PUZZLE_OFFSET_CURVE` v `src/lib/level.ts`: body [1000, 190], [1350, 200], [1650, 245], [1950, 275], [2250, 355],
[2550, 470], mezi nimi přímka, mimo rozsah krajní hodnota. Nejistota `PUZZLE_OFFSET_SD = 210`: změřená
odchylka 232 obsahuje i nepřesnost obou ratingů ve vzorku (asi 100 bodů dohromady), na rozdíl mezi hráči zbývá
kolem 210.
Pásmo nad 2700 má jen 21 hráčů a do křivky nejde.

## Omezení

- Rating úloh v aplikaci není rating úloh na Lichess. Úlohy mají stejné obtížnosti (databáze Lichess), ale aplikace
  počítá vlastní rating jednodušším vzorcem a jen z úloh „naslepo“. Křivka je proto nejlepší dostupný odhad, ne
  přesný převod.
- Jeden tým; hráči, kteří řeší úlohy i hrají rapid. Pod 800 a nad 2700 je vzorek malý.
- Rozptyl mezi hráči (± 210 bodů) se dalším řešením úloh nezmenší – proto má odhad jen z úloh široký rozsah.
