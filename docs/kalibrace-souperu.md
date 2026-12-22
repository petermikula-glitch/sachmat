# Kalibrace soupeřů: pořadí úrovní 1–8

Stav: 22. 12. 2026. První krok kalibrace – ověřené **pořadí** úrovní. Přepočet na lidský rating je další krok a hotový není.

## Proč

Hloubková kontrola (prosinec 2026, F3.1 a F3.2) změřila, že žebříček soupeřů stylu „Počítač“ nejde po sobě:
Úroveň 1 < 5 ≲ 2 < 6 ≈ 3 < 7 < 4. Úrovně 1–4 nastavovaly motoru `Skill Level` a strop hloubky, úrovně 5–8
`UCI_Elo`, které si Stockfish převádí na nízký `Skill Level`. Slabý soupeř navíc četl z paměti motoru (hash) hluboký
rozbor trenéra, takže s trenérem hrál silněji než naostro.

## Co se změnilo

- Všech osm úrovní má stejný mechanismus: `Skill Level` + strop hloubky. Čas na tah je jen pojistka pro pomalá zařízení.
- Úrovně 1–4 jsou beze změny. Úrovně 5–8 jsou nové.
- Před každým tahem soupeře „Počítač“ se hash maže (`setoption name Clear Hash`).

| Úroveň | Skill Level | Strop hloubky | Nejdéle na tah |
|---|---|---|---|
| 1 | 0 | 1 | 0,2 s |
| 2 | 2 | 2 | 0,3 s |
| 3 | 4 | 4 | 0,4 s |
| 4 | 7 | 6 | 0,5 s |
| 5 | 11 | 9 | 1 s |
| 6 | 15 | 11 | 1,5 s |
| 7 | 18 | 13 | 2,5 s |
| 8 | 20 | 14 | 2,5 s |

`Skill Level` pod 20 znamená, že motor vybírá ze čtyř nejlepších tahů s kusem náhody, takže občas zahraje horší.
Úroveň 8 (Skill 20) hraje vždy tah, který na své hloubce vidí jako nejlepší.

## Jak se měřilo

Skript `scripts/level-ladder.mjs` nechá úrovně hrát zápasy mezi sebou:

- stejný Stockfish jako v aplikaci (Stockfish 19 lite, WASM, jedno vlákno, hash 16 MB) a stejné příkazy jako v aplikaci,
  včetně mazání hashe před každým tahem;
- 12 krátkých zahájení, každé za obě barvy; barvy se střídají;
- partie bez matu (pat, opakování, 50 tahů, nedostatek materiálu, 600 půltahů) je remíza;
- sousední úrovně 40 partií na dvojici, dvojice ob jednu 20 partií. Celkem 400 partií.

Stroj byl při měření vytížený jinou prací, proto běželo s `TIME_X=4` (časová pojistka čtyřikrát delší). O síle tak
rozhodoval strop hloubky, stejně jako na běžném zařízení: časem nebyl useknutý žádný tah. Kontrola s časy z aplikace
(18 partií úrovní 5–8, méně vytížený stroj): také žádný useknutý tah.

Příkazy:

```
TIME_X=4 GAMES=40 PAIRS=1-2,2-3,3-4,4-5,5-6,6-7,7-8 node scripts/level-ladder.mjs
TIME_X=4 GAMES=20 PAIRS=1-3,2-4,3-5,4-6,5-7,6-8 node scripts/level-ladder.mjs
```

## Výsledek

Sousední úrovně (40 partií na dvojici):

| Dvojice | Výhry silnější | Remízy | Výhry slabší | Skóre silnější |
|---|---|---|---|---|
| 2 proti 1 | 34 | 3 | 3 | 89 % |
| 3 proti 2 | 35 | 2 | 3 | 90 % |
| 4 proti 3 | 31 | 4 | 5 | 83 % |
| 5 proti 4 | 36 | 3 | 1 | 94 % |
| 6 proti 5 | 33 | 5 | 2 | 89 % |
| 7 proti 6 | 27 | 13 | 0 | 84 % |
| 8 proti 7 | 26 | 13 | 1 | 81 % |

Úrovně ob jednu (20 partií na dvojici):

| Dvojice | Výhry silnější | Remízy | Výhry slabší | Skóre silnější |
|---|---|---|---|---|
| 3 proti 1 | 17 | 3 | 0 | 93 % |
| 4 proti 2 | 20 | 0 | 0 | 100 % |
| 5 proti 3 | 20 | 0 | 0 | 100 % |
| 6 proti 4 | 20 | 0 | 0 | 100 % |
| 7 proti 5 | 15 | 5 | 0 | 88 % |
| 8 proti 6 | 16 | 4 | 0 | 90 % |

Každá vyšší úroveň svůj zápas jasně vyhrála, v sousedních dvojicích skórem 81–94 %. Pořadí je 1 < 2 < 3 < 4 < 5 < 6 < 7 < 8.

Jak se ladily úrovně 5–8: první pokus (Skill 10/13/16/20, hloubka 8/10/12/14) dal kroky 81 %, 83 %, 81 % a poslední
96 % (24 partií na dvojici) – skok na úroveň 8 byl o hodně větší než ostatní. Úrovně 5–7 jsem proto posunul výš
(Skill 11/15/18, hloubka 9/11/13).

## Co výsledek neříká

- **Jaký lidský rating která úroveň má.** To se z těchto zápasů poznat nedá. Proto aplikace ukazuje jen „Úroveň 1–8“
  bez čísla. Vnitřní čísla 600–2500, ze kterých se počítá skóre z partií naostro, zůstala, jak byla, a přepočtená nejsou.
- **Jak přesně velké jsou kroky.** Při 40 partiích je nejistota skóre zhruba ±10 procentních bodů. Že je silnější úroveň
  silnější, je jisté; jestli je krok 84 % větší než krok 81 %, jisté není. Skript tiskne i rozdíl v bodech Elo mezi
  enginy s intervalem; na rozdíly mezi lidmi se nepřepočítává.
- **Nic o stylech „Jako člověk“ a Maia.** Ty sílu berou z vnitřního čísla úrovně, ne z tohoto nastavení, a měřené nebyly.
  Soupeři různých stylů se stejným číslem úrovně nejsou stejně silní.
- **Vícevláknový motor a pomalá zařízení.** V aplikaci může motor běžet na 2–4 vláknech (měřilo se jedno). Na velmi
  pomalém telefonu může tah na úrovních 6–7 useknout časová pojistka a soupeř pak hraje o něco slabší.
- **Velikost vlivu mazání hashe v aplikaci.** Ověřené je, že se příkaz posílá před každým tahem soupeře a že rozbor
  trenéra běží dál. O kolik dřív slabý soupeř s trenérem hrál silněji, se v aplikaci neměřilo.

## Navazující měření

Zápasy napříč styly (včetně „Jako člověk“ a Maii) jsou v `docs/kalibrace/README.md`.

## Další krok

Zápasy každý s každým ve větším počtu partií, i pro styly „Jako člověk“ a Maia, a ukotvení k lidskému ratingu
(viz `docs/hloubkova-kontrola-2026-12.md`, část 3.3).
