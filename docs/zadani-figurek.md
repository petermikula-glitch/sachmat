# Zadání šachových figur pro ChatGPT (12 obrázků)

Cíl: nová sada figur na šachovnici ve stylu ilustrací aplikace. Bude to další volba v Nastavení → Šachovnice → Figury. Výchozí sada se nemění, dokud nová neprojde zkouškou na skutečné šachovnici.

Figury budou na telefonu velké jen kolem 45 px. Proto platí: **silná silueta, málo detailů, výrazný obrys**.

---

## Krok 1 – úvod (nová konverzace, přilož vzor `ilu-vitej.png`)

> Vytvoříme sadu 12 šachových figur pro digitální šachovnici v mé aplikaci. Přikládám vzor stylu (jezdec s lampou) – figury mají ladit s ním: plochý ilustrovaný styl, jemná zrnitá textura, ale **jednodušší než ve vzoru**, protože figury budou na obrazovce malé (kolem 45 pixelů).
>
> **Pravidla pro každou figuru:**
> - Formát čtverec 1024 × 1024, **průhledné pozadí**, žádný stín pod figurou, žádná podložka ani šachovnice.
> - Pohled **přímo zepředu** (ne zešikma), figura svisle, souměrná (kromě jezdce).
> - Figura je **vodorovně uprostřed** a její **spodní hrana podstavce leží vždy ve stejné výšce, asi 60 pixelů nad spodním okrajem obrázku**.
> - Výšky figur (od spodku podstavce po nejvyšší bod): král 880 px, dáma 840 px, střelec 780 px, věž 700 px, jezdec 760 px, pěšec 600 px. Šířka podstavce je u všech figur podobná, kolem 560 px, u pěšce kolem 480 px.
> - Klasické tvary Staunton: král s křížkem, dáma s korunkou s kuličkami, střelec s mitrou a šikmým zářezem, jezdec s koňskou hlavou **otočenou doleva**, věž s cimbuřím, pěšec s kulatou hlavičkou.
> - **Silný tmavý obrys** (asi 24 px, barva #2a241c), uvnitř jen jedno jemné světlo a jeden jemný stín – žádné drobné ornamenty, žádný text.
> - Bílá sada: tělo krémová #efe9df, stín #d8cdb8, drobné akcenty (křížek, korunka, kuličky) zlatá #e9c07a.
>
> Potvrď, že rozumíš. Budu posílat zadání po jednom.

## Krok 2 – bílá sada (6 obrázků)

Posílej po jednom a nejdřív udělej **bílého jezdce**. Pošli mi ho ke kontrole, než budeš pokračovat.

1. `wN` – „Bílý jezdec podle pravidel výše, hlava otočená doleva.“
2. `wP` – „Bílý pěšec podle pravidel výše.“
3. `wB` – „Bílý střelec podle pravidel výše.“
4. `wR` – „Bílá věž podle pravidel výše.“
5. `wQ` – „Bílá dáma podle pravidel výše.“
6. `wK` – „Bílý král podle pravidel výše.“

Po každém obrázku zkontroluj, že figura stojí ve stejné výšce a je stejně velká jako ostatní. Když ne, napiš: „Udělej ji stejně velkou a ve stejné výšce jako předchozí figury.“

## Krok 3 – černá sada (6 obrázků), přebarvením bílých

Aby černé figury měly **přesně stejný tvar**, nevytvářej je znovu. Ke každé přilož hotovou bílou figuru a napiš:

> „Přebarvi tuto figuru na černou sadu. **Tvar, velikost, poloha i obrys musí zůstat úplně stejné**, změň jen barvy: tělo tmavá čokoládová #3a3128, světlo #5a4c3e, akcenty zlatá #e9c07a. Obrys udělej **světlý, krémový #efe9df**, aby byla figura vidět i na tmavém poli. Průhledné pozadí.“

Výsledky pojmenuj `bN`, `bP`, `bB`, `bR`, `bQ`, `bK`.

## Krok 4 – kontrola a předání

- [ ] všech 12 má průhledné pozadí a žádný stín ani podložku,
- [ ] všechny stojí na stejné výšce a jsou vodorovně uprostřed,
- [ ] černé mají stejný tvar jako bílé, liší se jen barvou,
- [ ] jezdci se dívají doleva,
- [ ] žádné písmeno ani nápis.

Pošli mi všech 12 v ZIPu (`wK.png` … `bP.png`). Klidně nejdřív jen bílého jezdce ke kontrole.

---

## Co udělá Claude

- Srovná velikost a polohu všech figur na jednotnou mřížku, aby na šachovnici neposkakovaly. Převede je do WebP ve velikostech pro běžné i ostré displeje.
- Vyzkouší je na skutečné šachovnici v aplikaci: ve všech barevných motivech, ve světlém i tmavém vzhledu, při velikosti telefonu, v úlohách i v malých náhledech. Teprve pak je přidá jako novou volbu „Ilustrované“ v Nastavení.
- Pokud by některá figura byla v malé velikosti špatně čitelná, vrátí ji s konkrétní připomínkou.
