// Typické pozice k dohrání proti počítači. Texty jsou původní, psané pro tuto aplikaci.
// Ve všech pozicích je strana, za kterou hraješ, na tahu a podle Stockfishe (hloubka 20)
// stojí lépe, většinou o 0,3 až 3 pěšce – výhodu ale musíš proměnit správným plánem.
// Výjimkou je pěšcová koncovka s opozicí: je teoreticky vyhraná, ale jen se správnou technikou.

export interface TypicalPosition {
  id: string;
  title: string;
  theme: 'iqp' | 'opposite-castling' | 'king-attack' | 'minority' | 'endgame' | 'space' | 'other';
  fen: string;
  side: 'w' | 'b';
  plan: string[];
  tip: string;
  level: 1 | 2 | 3;
}

export const TYPICAL: TypicalPosition[] = [
  {
    id: 'izolovany-pesec-za-bileho',
    title: 'Izolovaný pěšec: útok na krále',
    theme: 'iqp',
    fen: 'r2q1rk1/pb2bp1p/1pn1pnp1/8/3P4/P1NQ1N2/1PB2PPP/R1B1R1K1 w - - 0 14',
    side: 'w',
    plan: [
      'Využij oslabení po …g6: střelec na h6 nebo f4, dáma zůstane na diagonále b1–h7.',
      'Věže na sloupce d a e (Vad1), jezdec na e5 – odtud tlačí na f7 a c6.',
      'Úder d4–d5 přijde, až budou figury připravené – otevře linie proti černému králi.',
      'Nevyměňuj zbytečně figury: v koncovce by byl pěšec d4 slabý.',
    ],
    tip: 'Hlídej pěšce d4 – černý na něj míří jezdcem c6 i dámou. Když ho nemůžeš krýt, zahraj d5 dřív, než padne.',
    level: 2,
  },
  {
    id: 'izolovany-pesec-za-cerneho',
    title: 'Izolovaný pěšec: blokáda a výměny',
    theme: 'iqp',
    fen: 'r2q1rk1/pp2bppp/4pn2/8/3P4/5N2/PP2BPPP/R2Q1RK1 b - - 0 14',
    side: 'b',
    plan: [
      'Obsaď pole d5 – nejlépe jezdcem, kterého odtud žádný pěšec nevyžene.',
      'Věže na sloupce c a d (…Vac8, …Vfd8), dáma na b6 nebo d5 – tlak na pěšce d4.',
      'Měň lehké figury – každá výměna oslabuje pěšce d4 a ubírá bílému útočný potenciál.',
      'V koncovce přiveď krále do středu a pěšce d4 napadni víckrát, než ho bílý stihne krýt.',
    ],
    tip: 'Pozor na úder d4–d5 a na jezdce, který skočí na e5. Dokud je na šachovnici hodně figur, hraj opatrně a měň.',
    level: 2,
  },
  {
    id: 'draci-varianta-ruzne-rosady',
    title: 'Opačné rošády: dračí varianta',
    theme: 'opposite-castling',
    fen: '2rq1rk1/pp1bppbp/3p1np1/4n3/3NP3/1BN1BP2/PPPQ2PP/2KR3R w - - 9 12',
    side: 'w',
    plan: [
      'Nejdřív Kb1 – král uhne z diagonály a ze sloupce c, kam míří černé figury.',
      'Pěšci h4–h5 a g4 otevřou sloupec h proti černému králi.',
      'Sh6: vyměň střelce g7, bez něj je černý král nahý.',
      'Když černý obětuje na c3 nebo c4 kvalitu, nepanikař – spočítej, jestli útok vydrží, a hraj dál na krále.',
    ],
    tip: 'Rozhoduje rychlost: každý tah, který nesouvisí s útokem, je dárek pro černý protiútok po sloupci c.',
    level: 3,
  },
  {
    id: 'sloupec-h',
    title: 'Útok po sloupci h',
    theme: 'king-attack',
    fen: '2rq1rk1/pp1bppb1/3p1np1/4n2p/3NP1PP/2N1BP2/PPPQ4/1K1R1B1R w - - 0 13',
    side: 'w',
    plan: [
      'gxh5 – otevři sloupec h pro věž h1.',
      'Vyměň obránce: Sh6 proti střelci g7, Jd5 proti jezdci f6.',
      'Dámu a věže dostaň na sloupec h (Vdg1, Dh2) a střelce f1 vyviň na e2 nebo c4.',
      'Když se černý král schová na h7 nebo g8, hledej šach a oběť na h-sloupci.',
    ],
    tip: 'Černý odpoví protiútokem (…Jc4, …b5). Když tvůj útok trvá dva tahy a jeho jen jeden, nejdřív se braň.',
    level: 3,
  },
  {
    id: 'recky-dar',
    title: 'Řecký dar: oběť na h7',
    theme: 'king-attack',
    fen: 'r1b2rk1/pp1nqppp/2n1p3/2ppP3/3P1P2/2NB1N2/PPP3PP/R2QK2R w KQ - 2 10',
    side: 'w',
    plan: [
      'Sxh7+! Kxh7 – černý král vytažen z úkrytu.',
      'Jg5+ – šach jezdcem; král jde na g8, g6, h6 nebo h8 (po …Dxg5 fxg5 má bílý dámu za dvě lehké figury).',
      'Dg4 nebo Dh5 – dáma přijde s hrozbou matu.',
      'Pak přiveď další figury: h4–h5, rošáda nebo věž přes h3.',
    ],
    tip: 'Oběť funguje, protože jezdec f6 už odešel a pěšec e5 bere černému pole f6. Než obětuješ, ověř si, že po …Kg6 máš dámu blízko.',
    level: 3,
  },
  {
    id: 'minoritni-utok',
    title: 'Minoritní útok (karlovarská struktura)',
    theme: 'minority',
    fen: 'r1bqrnk1/pp2bppp/2p5/3p2B1/3Pn3/2NBP3/PPQ1NPPP/1R3RK1 w - - 11 12',
    side: 'w',
    plan: [
      'Vyměň černé aktivní figury: Sxe7 a po …Dxe7 Sxe4 – jezdec e4 byl nejlepší černou figurou.',
      'b4–b5: pěšci a a b jdou proti černým a7, b7 a c6.',
      'Po bxc6 vznikne černému slabý pěšec c6 – napadej ho věžemi po sloupci c a jezdci.',
      'Jezdec e2 přes g3 napadne černého pěšce na e4, druhý jezdec míří přes a4 na c5.',
    ],
    tip: 'Černý bude hledat protihru na královském křídle (…Jg6, …Dg5, …f5). Nenech se rozptýlit a jen kontroluj, že nic nevisí.',
    level: 2,
  },
  {
    id: 'francouzska-prostor',
    title: 'Prostor ve francouzské obraně',
    theme: 'space',
    fen: 'r2qk2r/pp1bbppp/2n1p1n1/2ppP3/3P4/2P2NP1/PP2BP1P/RNBQ1RK1 w kq - 1 9',
    side: 'w',
    plan: [
      'h4–h5: zažeň jezdce g6 – na královském křídle máš víc prostoru díky pěšci e5.',
      'Drž řetěz d4–e5: na …cxd4 ber cxd4, pěšec d4 je jeho základna.',
      'Vyviň jezdce b1 přes d2 nebo a3–c2 a střelce na d3.',
      'Až černý zahraje …f6, zvaž exf6 a hru proti slabému pěšci e6.',
    ],
    tip: 'Černý útočí na d4 (…Db6, …cxd4, …Jge7). Každý tah kontroluj, kolikrát je d4 napadený a kolikrát krytý.',
    level: 2,
  },
  {
    id: 'kralovska-indicka-prostor',
    title: 'Královská indická: útok na dámském křídle',
    theme: 'space',
    fen: 'r1bq1rk1/1pp1npbp/3p2p1/p2Pp2n/1PP1P3/2N2N2/P3BPPP/R1BQR1K1 w - - 0 11',
    side: 'w',
    plan: [
      'bxa5 a potom c5 – otevři linie na dámském křídle, kam míří tvoji pěšci.',
      'Věže na sloupce b a c, jezdec přes d2 na c4, odkud tlačí na d6.',
      'Sleduj černého jezdce na h5: když černý zahraje …f5, často vyhraješ pěšce Sxh5 gxh5 Dxh5.',
      'Cíl: vtrhnout na c7 nebo b7 a napadat pěšce d6.',
    ],
    tip: 'Černý zaútočí …f5–f4 a …g5. Rozhoduje, kdo je rychlejší – zbytečné tahy na královském křídle jsou ztráta času.',
    level: 3,
  },
  {
    id: 'dobry-jezdec-spatny-strelec',
    title: 'Dobrý jezdec proti špatnému střelci',
    theme: 'endgame',
    fen: '2b2k2/1p3p2/p3p1p1/3p4/3N4/P3P3/1P1K1PPP/8 w - - 0 26',
    side: 'w',
    plan: [
      'Král do středu: Kd3 a dál na c5 nebo e5 po černých polích.',
      'Pěšce stav na černá pole (f4, h4) – černý střelec na ně nedosáhne.',
      'Jezdec hledá cíle: pěšce b7, e6 nebo slabá pole c5 a e5.',
      'Vytvoř druhou slabinu na dámském křídle (b4, a4–a5), ať se soupeř nestíhá bránit na obou stranách.',
    ],
    tip: 'Kde to jde, stav pěšce na černá pole – na bílých by je napadal černý střelec. Cíl: zlepšit pozici a nic nepustit. Proti přesné obraně to může skončit remízou.',
    level: 2,
  },
  {
    id: 'jezdec-proti-strelci-cerny',
    title: 'Jezdec proti střelci za černého',
    theme: 'endgame',
    fen: '8/1p1k1ppp/p3p3/3n4/3P4/P3P1P1/1P3P2/2B2K2 b - - 0 30',
    side: 'b',
    plan: [
      'Jezdec na d5 je silný. Vyhnat ho může jen tah e4 a ten by bílému oslabil pěšce d4.',
      'Král do středu přes d6, případně dál na c6 a b5.',
      'Pěšci na bílá pole (…f5, …h5) – tam na ně bílý střelec nedosáhne.',
      'Útoč na slabé pěšce b2 a e3, a když se bílý brání, otevři druhé křídlo.',
    ],
    tip: 'Hlídej, aby bílý střelec nevnikl na b8 nebo h6 a nezačal sbírat pěšce. Cíl: zlepšit pozici a nic nepustit. Proti přesné obraně to může skončit remízou.',
    level: 2,
  },
  {
    id: 'aktivni-vez',
    title: 'Věžovka s pěšcem navíc: aktivní věž',
    theme: 'endgame',
    fen: '6k1/p4ppp/8/8/8/8/Pr4PP/R5K1 b - - 0 30',
    side: 'b',
    plan: [
      'Věž zůstane na druhé řadě – drží bílou věž v pasivní obraně pěšce a2.',
      'Pěšec a dopředu až na a3: bílý pěšec a2 se stane trvalým terčem a bílá věž se od něj nehne.',
      'Král přes f8 a e7 do hry, potom vytvoř volného pěšce na královském křídle, kde máš tři pěšce proti dvěma.',
      'Udělej králi okénko (…g6 nebo …h5), ať tě nezaskočí šach na základní řadě.',
    ],
    tip: 'Aktivní věž je ve věžovce důležitější než pěšec. Nevracej ji do pasivní obrany – s pasivní věží se nevyhraje ani s pěšcem navíc.',
    level: 2,
  },
  {
    id: 'vzdaleny-volny-pesec-cerny',
    title: 'Pěšcová koncovka: vzdálený volný pěšec',
    theme: 'endgame',
    fen: '8/pp4pp/4k3/8/8/4K3/1P3PPP/8 b - - 0 1',
    side: 'b',
    plan: [
      'Král do středu: …Kd5 nebo …Ke5.',
      'Na dámském křídle máš dva pěšce proti jednomu – vytvoř z nich volného pěšce (…a5, …b5–b4).',
      'Volný pěšec odláká bílého krále a tvůj král mezitím vnikne na královské křídlo.',
      'Seber bílé pěšce a proměň vlastní.',
    ],
    tip: 'Počítej tahy: kolik jich potřebuje tvůj pěšec do proměny a kolik bílý král, aby ho chytil. V pěšcovkách rozhoduje každé tempo.',
    level: 2,
  },
  {
    id: 'opozice',
    title: 'Král a pěšec: opozice',
    theme: 'endgame',
    fen: '8/8/4k3/8/8/4K3/4P3/8 w - - 0 1',
    side: 'w',
    plan: [
      'Král jde PŘED pěšce, ne za něj: Kd4 nebo Ke4.',
      'Získej opozici: králové stojí proti sobě s jedním polem mezi sebou a na tahu je soupeř.',
      'Když černý král ustoupí do strany, tvůj král postoupí dopředu (obchvat).',
      'Pěšce posuň, až když ho král doprovodí – král na šesté řadě před pěšcem znamená výhru.',
    ],
    tip: 'Pozor na pat: když má černý král jen jedno pole a ty ho zabereš, partie končí remízou. Pěšcem e3 můžeš udělat čekací tah a opozici vrátit.',
    level: 1,
  },
  {
    id: 'dvojice-strelcu',
    title: 'Dvojice střelců v otevřené pozici',
    theme: 'other',
    fen: '2r3k1/pp3ppp/2n1b3/8/8/4B3/PP2BPPP/2R3K1 w - - 0 25',
    side: 'w',
    plan: [
      'Udrž si oba střelce – nevyměňuj je za jezdce, pokud to nepřinese něco konkrétního.',
      'Střelce postav na dlouhé diagonály (Sf3, Sc5 nebo Sd4), kde míří na obě křídla.',
      'Král do středu a pěšci na obou křídlech dopředu, ať je pozice co nejotevřenější.',
      'Když se vymění věže, je koncovka dvou střelců proti střelci a jezdci pro tebe příjemná.',
    ],
    tip: 'Dvojice střelců je silná v otevřených pozicích. Nezavírej je vlastními pěšci a hlídej, aby se jezdec c6 nedostal na silné pole (d4, b4).',
    level: 2,
  },
];
