# Převod ratingů z Lichess a Chess.com na stupnici odhadu síly

Stav: 23. 12. 2026. Odhad síly v aplikaci je na stupnici **Lichess rapid**. Kdo zadá své jméno, tomu aplikace
načte rating z platformy (`src/lib/outsideRating.ts`). Rapid z Lichess se bere přímo; ostatní tempa a Chess.com
se musí převést. Do verze 0.65 byl převod odhad od oka. Tady je změřený.

## Jak se měřilo

- `scripts/outside-sample.mjs` projde členy velkého veřejného týmu na Lichess (`lichess-swiss`, veřejné API) a u každého
  vezme ratingy rapid, blitz a classical. Počítá se jen **ustálený** rating: aspoň 30 partií, odchylka (RD) nejvýš 110,
  ne provizorní; účty označené za porušení pravidel se vynechávají.
- `scripts/outside-pairs.mjs` u stejných hráčů přečte profil; kdo v něm má odkaz na svůj účet na Chess.com, u toho se
  skript zeptá Chess.com na rating rapid a blitz (stejná pravidla ustálenosti).
- Ukládají se **jen čísla**, žádná jména: `docs/kalibrace/outside-sample.json`.

## Lichess: blesk a klasické tempo proti rapidu

Z 9 581 členů mělo ustálený rapid a aspoň jedno další tempo 2 002 hráčů.

| Rating v blesku | Hráčů | Rapid je výš o | Rozptyl mezi hráči |
|---|---|---|---|
| 600–900 | 203 | 139 | 172 |
| 900–1200 | 454 | 150 | 172 |
| 1200–1500 | 444 | 144 | 172 |
| 1500–1800 | 447 | 103 | 163 |
| 1800–2100 | 280 | 44 | 133 |
| 2100–2400 | 63 | −15 | 172 |

| Rating v klasickém tempu | Hráčů | Rapid je níž o | Rozptyl mezi hráči |
|---|---|---|---|
| 900–1200 | 38 | 184 | 173 |
| 1200–1500 | 88 | 178 | 157 |
| 1500–1800 | 99 | 90 | 146 |
| 1800–2100 | 51 | 63 | 209 |
| 2100–2400 | 12 | 18 | 106 |

Co z toho plyne:

- Rozdíl **není jedno číslo** – s výší ratingu se zmenšuje. Aplikace proto používá křivku (`OUTSIDE_CURVE`), mezi body
  počítá lineárně.
- Původní odhad byl špatně: pro blesk +50 (naměřeno až +150 do ratingu 1500), pro klasické tempo 0 (naměřeno až −180).
- Rozptyl mezi hráči je kolem 170 bodů. To je nejistota převodu, která se s dalšími partiemi nezmenší; proto má odhad
  z blesku nebo klasického tempa vždy širší rozsah než z rapidu.

## Chess.com proti Lichess rapid

Z 4 488 hráčů s ustáleným ratingem mělo v profilu odkaz na Chess.com jen 26 a ustálený rating tam 19. Párů pro rapid
je **14**, pro blesk **12** – to je málo, takže místo tabulky po pásmech je daty proložená přímka:

| Rating na Chess.com | Rapid: přičíst | Blesk: přičíst |
|---|---|---|
| 600 | 655 | 820 |
| 900 | 520 | 675 |
| 1200 | 385 | 525 |
| 1500 | 250 | 380 |
| 1800 | 115 | 235 |
| 2100 | 0 | 85 |

Rozptyl kolem přímky je asi 150 bodů; aplikace počítá s nejistotou 200 (malý vzorek). Původní plošný odhad +250 seděl
jen kolem ratingu 1500 – u začátečníků byl o stovky bodů vedle.

## Meze

- Vzorek jsou členové jednoho týmu, který hraje turnaje – aktivnější hráči než průměr. Rozdíly mezi tempy u nich
  můžou být jiné než u příležitostných hráčů.
- V pásmech nad 2100 a u klasického tempa je hráčů málo (12–63), čísla tam berte jako hrubá.
- Převod z Chess.com stojí na 14 a 12 hráčích, kteří si navíc odkaz do profilu dali sami (nejspíš aktivnější hráči).
  Až bude větší vzorek, křivku je potřeba přepočítat; skripty jsou připravené.
