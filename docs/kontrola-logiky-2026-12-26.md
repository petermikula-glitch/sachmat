# Kontrola obsahu a logiky – 26. 12. 2026

Co se kontrolovalo, čím a s jakým výsledkem. Skripty byly jednorázové (v pracovním adresáři relace); postupy jsou
popsané tak, aby šly zopakovat.

## 1. Úlohy

| Co | Jak | Výsledek |
|---|---|---|
| Všech 43 132 úloh (základní výběr, 10 tematických sad, těžká sada) | přehrání řešení tah po tahu (chess.js): platná pozice, legální tahy, mat u úloh se štítkem matu, opakovaná id | **0 chyb v řešeních.** 9 úloh končilo matem bez štítku „mate“ a jedna měla štítek „mat pátým tahem“ při šesti tazích – štítky z databáze Lichess, na řešení bez vlivu; opraveno v datech |
| Vzorek 408 úloh (34 z každé sady) | Stockfish do hloubky 15 u **každého** tahu řešitele: je tah z řešení nejlepší? | **0 nálezů** – nikde není jiný tah znatelně lepší (o víc než 0,8 pěšce) ani rychlejší mat |
| 14 vlastních úvodních úloh | Stockfish do hloubky 18, čtyři nejlepší tahy u každého kroku | řešení jsou nejlepší tahy; u úlohy „Co hrozí? (školácký mat)“ přibyl mezi přijímané tahy …Jh6 (kryje f7 stejně jako přijímané …Df6) |
| 20 strategických úloh s polem `first` | `node scripts/check-plans.mjs` (hloubka 20) | 0 chyb |
| 28 starších strategických úloh bez pole `first` | Stockfish do hloubky 18–20: pozice není rozhodnutá taktikou, tah správného plánu ztrácí proti nejlepšímu nejvýš 0,2 pěšce | v pořádku; dvě koncovky jsou záměrně vyhrané (úloha se ptá na způsob realizace) |
| 16 úloh „Plány mistrů“ | `node scripts/check-master-plans.mjs` | 0 chyb |

Aplikace navíc u každé úlohy uzná **jakýkoli mat**, i když v řešení je jiný.

## 2. Denní plán

Simulace: 5 typů hráče (začátečník, střed, pokročilý, mistrovský, bez dat) × 4 délky plánu × 2 míry plnění × 60 dní,
tedy 2 400 plánů. U každého se hlídalo: neprázdný plán, žádné opakované cvičení, součet minut proti rozpočtu,
každý krok ví, čím se plní.

Nálezy a opravy (`src/lib/plan.ts`):

1. **Stejné cvičení propočtu každý den.** Cvičení se střídají podle záznamu použití, ale všechny typy propočtu se
   zapisují pod jedním jménem – vycházely nastejno a vyhrávalo první v seznamu. Začátečník měl „Spočítej a ohodnoť“
   53 dní v řadě. Teď mezi takovými rozhoduje den.
2. **Měřená partie se pokročilému hráči nenabídla nikdy.** Když byl hlavní nebo druhý pilíř strategie, krok partie
   byl vždy „Partie z typické pozice“ – u pokročilé a mistrovské šablony 60 dní v řadě. Teď má měřená partie
   přednost a typická pozice přijde nejvýš obden.
3. **Strážce skoro nebyl v plánu.** Hráči v kurzu vyšel jednou až dvakrát za 60 dní (lekce měla přednost před druhým
   krokem pozornosti). Teď je mezi rozcvičkami a střídá se s Rychlým skenem a „Co se změnilo?“ – asi 15× za 60 dní.
4. **Mistrovská šablona** měla jako rozcvičku jen „Taktika, nebo klid?“ (14 dní v řadě); střídá ji se Strážcem.

Po opravách: nejdelší řada stejného cvičení je u všech typů hráče 2–4 dny (kromě partie při plánu na 40 minut, kde
je partie v plánu denně záměrně, a opakování vlastních chyb, dokud nějaké čekají).

Nenalezeno: prázdný plán, dvakrát totéž cvičení v jednom dni, plán výrazně mimo rozpočet (10 min → 11–13,
20 → 18–23, 30 → 28–33, 40 → 34–40).

## 3. Ratingy

- **Partie s počítačem** (`ratingDelta`): Elo proti změřené síle soupeře, K = 60 pro prvních 10 partií, pak 30.
  Bez nálezu.
- **Online partie** (`updateRatings`): Elo mezi hráči, K = 40 / 24, zvlášť pro partie na hodiny. Bez nálezu.
- **Úlohy** (`puzzleDelta`): nález. Úloha daleko od ratingu hráče se počítala jako každá jiná. Při rozdílu 800 bodů
  je ale očekávaný výsledek 1 %: neúspěch po zaokrouhlení stojí 0 bodů, úspěch dá 20. Na těžké sadě (2300+) tak
  šlo s ratingem kolem 1600 rating jen zvedat. **Oprava:** úloha se do ratingu počítá jen v pásmu ±400 bodů kolem
  ratingu hráče (`RATED_PUZZLE_SPAN`); mimo ně ji aplikace označí „daleko od tvé úrovně – bez hodnocení“.
  Běžného mixu se to netýká – ten vybírá úlohy do ±150 bodů.

## Co kontrola nepokrývá

- Zbylých ~42 700 úloh motor neviděl; vzorek 408 bez jediného nálezu říká, že chyb je nejvýš kolem 1 % (s 95%
  jistotou pod 0,75 %), ne že nejsou žádné.
- Texty lekcí, knížky a vysvětlení úloh četl jen autor – strojově ověřit nejdou.
- Simulace plánu používá zjednodušeného hráče; skutečná data (chyby z partií, spěch, měsíční plán) mohou dát jiné
  kombinace.
