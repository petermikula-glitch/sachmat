# Zadání ilustrací – šestá sada: obálka čtvrté části kurzu

Kurz má od verze 0.98 čtvrtou část „Pro pokročilé: těžká taktika a koncovky“. Zatím si půjčuje obálku třetí části
(rýsovací stůl). Potřebuje vlastní.

## Dávka K – obálka části 4 (1 obrázek)

Do konverzace přilož `kurz-3.png` (kvůli stylu a měřítku) a vlož:

```text
Dávka K: potřebuji jednu ilustraci do stejné série jako přiložený obrázek. Formát na šířku 1536 × 1024,
průhledné pozadí (PNG s průhledností). Bude to záhlaví stránky, takže kompozice má být široká a nízká,
s motivem uprostřed.

Motiv: šachové hodiny se dvěma ciferníky stojí na okraji dřevěné šachovnice. Před nimi zlatá dáma, která
právě odchází ze šachovnice jako oběť – stojí těsně za okrajem – a za ní na šachovnici osamělý pěšec,
kterému zbývá jedno pole do proměny; nad pěšcem se vznáší malá zlatá korunka. Vyznění: těžká rozhodnutí
mistrů – oběť materiálu, čas a proměna.

Pravidla:
- Stejný styl jako přiložený obrázek: plochá ilustrace s jemnou zrnitou texturou, tenké tmavé obrysy,
  stejná paleta (jantarová a zlatá, tlumená zelená, tlumená modrá, krémová, tmavě hnědé obrysy).
- Stejné měřítko a stejná šířka motivu jako na přiloženém obrázku, stejný jemný stín pod motivem.
- Žádný text, písmena ani čísla (ani na hodinách – ciferníky jen s ručičkami a čárkami).
- Čisté okraje bez světlého nebo tmavého lemu: obrázek musí vypadat dobře na světlém (#efe9df)
  i tmavém (#24211c) podkladu.

Soubor pojmenuj kurz-4.png.
```

## Stav

Obrázek dodán 26. 12. 2026 a zapojen ve verzi 0.99 (`design/ilustrace/kurz-4.png`). Generátor kolem motivu nakreslil
poloprůhlednou jantarovou záři; před zapojením jsem ji odstranil (alfa pod 170 → průhledná, strmý přechod do 235),
jinak by na světlém podkladu dělala hnědý opar.

## Co s obrázkem udělám

- Uložím ho jako `design/ilustrace/kurz-4.png`, sestavím zmenšeniny (`node scripts/build-illustrations.mjs`) a zapíšu do
  `src/content/illustrations.ts`.
- V `src/views/Course.svelte` zmizí zástupné řešení `Math.min(3, lv.level)` a část 4 dostane svou obálku.
