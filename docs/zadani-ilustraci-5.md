# Zadání ilustrací – pátá sada: díly pro animaci spouštěcí obrazovky

Spouštěcí obrazovka (kůň pod lampou) je teď jeden hotový obrázek, takže se na ní dá hýbat jen světlem a jménem.
Aby se mohla hýbat i lampa a kůň, potřebuji je **zvlášť jako díly** – animaci z nich složím v aplikaci.

## Proč díly, a ne GIF

- GIF má jen 256 barev: měkká záře lampy by v něm byla pruhovaná.
- GIF nemá poloprůhledné okraje, takže by kolem motivu byl vidět obdélník, a musel by být zvlášť pro světlý a tmavý vzhled.
- Generátor obrázků v ChatGPT neumí spolehlivě nakreslit sérii snímků, kde figura zůstane na místě a stejná.
- Animace složená z dílů je ostrá na každém displeji, má pár desítek kB a jde kdykoli doladit (rychlost, pořadí).

## Co se bude dít (návrh animace, asi 1,5 vteřiny)

1. Kůň stojí ve tmě, lampa má hlavu sklopenou.
2. Lampa zvedne hlavu a natočí ji na koně.
3. Lampa se rozsvítí – světlo krátce zabliká a ustálí se.
4. Kůň lehce pokývne hlavou.
5. Pod motivem vyjede jméno „Šachmat – můj trenér“ a světlo zvolna dýchá, dokud se aplikace nenačte.

## Dávka J – díly spouštěcí obrazovky (1 obrázek, 4 díly)

Do konverzace přilož `start-tmavy.png` (stávající spouštěcí obrázek) a vlož:

```text
Dávka J: potřebuji rozložit přiložený obrázek (zlatý šachový jezdec a zelená stolní lampa) na samostatné díly pro animaci. Nakresli JEDEN obrázek na šířku 1536 × 1024 s průhledným pozadím (PNG s průhledností), na kterém jsou čtyři díly vedle sebe, každý zvlášť, s mezerou aspoň 80 px mezi díly – nesmí se dotýkat ani překrývat:

1. Zlatý šachový jezdec – celá figura včetně podstavce, přesně jako na přiloženém obrázku (stejný tvar, barvy, obrysy, stínování).
2. Stojan lampy – podstavec a prohnuté rameno až po kloub, BEZ stínítka. Horní konec ramene je zakončený malým zlatým kloubem.
3. Stínítko lampy – samotná hlava lampy (zelená kopule se světlým vnitřkem), natočená stejně jako na přiloženém obrázku, bez ramene. Bez paprsků světla.
4. Tři krátké paprsky světla – tři jantarové čárky, které na přiloženém obrázku vycházejí zpod stínítka, samotné.

Pravidla:
- Stejný styl jako přiložený obrázek: plochá ilustrace s jemnou zrnitou texturou, tenké tmavé obrysy, stejné barvy.
- Každý díl nakresli ve stejném měřítku, v jakém je na přiloženém obrázku vůči ostatním (jezdec a lampa jsou zhruba stejně vysocí).
- Žádná záře, žádné světelné kolo, žádný stín na podložce, žádné pozadí – jen díly samotné na průhledném pozadí.
- Čisté okraje bez světlého nebo tmavého lemu: díly musí vypadat dobře na tmavém (#24211c) i světlém (#efe9df) podkladu.
- Žádný text, písmena ani čísla.

Soubor pojmenuj start-dily.png.
```

## Kontrola před odesláním

- Pozadí je opravdu průhledné (ne bílé ani šachovnicové).
- Díly se nedotýkají; stínítko je bez ramene a stojan bez stínítka.
- Jezdec vypadá stejně jako na stávající obrazovce (stejná hříva, stejný výraz).
- Na obrázku není žádná záře ani stín.

## Co s tím udělá Claude

Díly vystřihne, usadí na místa podle stávajícího obrázku a složí z nich animaci popsanou výš. Záři lampy a jméno
kreslí aplikace sama, takže fungují ve světlém i tmavém vzhledu. Když díly nebudou sedět stylem nebo tvarem,
zůstane dnešní obrazovka s rozsvícením světla.
