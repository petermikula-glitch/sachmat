// Typické pěšcové struktury: název, jak je poznat a obvyklé plány obou stran. Texty jsou původní, psané pro
// tuto aplikaci, a drží se obecně uznávaných strategických zásad (bez konkrétních variant).
// Rozpoznání podle pěšců je v src/lib/structures.ts.
import type { StructureId } from '../lib/structures';

export interface StructureInfo {
  id: StructureId;
  name: string;
  /** jak strukturu poznat (jedna věta) */
  def: string;
  /** kdo je „vlastník“ struktury (strana s izolovaným pěšcem…) – u struktur bez vlastníka chybí */
  ownerLabel?: string;
  /** a jeho soupeř */
  otherLabel?: string;
  /** plány vlastníka (nebo obou stran, když vlastník není) */
  ownerPlans: string[];
  /** plány soupeře */
  otherPlans?: string[];
  /** související obsah v aplikaci */
  links: { href: string; label: string }[];
}

const BOOK_PLANS = { href: '#/knizka/plany-stredni-hry', label: 'Knížka: Plány ve střední hře' };
const BOOK_PAWNS = { href: '#/knizka/struktura', label: 'Knížka: Pěšci a slabá pole' };
const BOOK_STRATEGY = { href: '#/knizka/strategie', label: 'Knížka: Strategie' };
const TYPICAL = { href: '#/trenink/typicke', label: 'Typické pozice k dohrání' };
const plan = (id: StructureId) => ({ href: `#/trenink/najdi-plan/${id}`, label: 'Najdi plán – úlohy z mistrovských partií' });
const game = (id: string, label: string) => ({ href: `#/knizka/partie/${id}`, label: `Vzorová partie: ${label}` });

export const STRUCTURES: Record<StructureId, StructureInfo> = {
  iqp: {
    id: 'iqp',
    name: 'Izolovaný dámský pěšec',
    def: 'Pěšec na sloupci d, vedle kterého nestojí žádný vlastní pěšec na sloupcích c a e.',
    ownerLabel: 'S izolovaným pěšcem',
    otherLabel: 'Proti izolovanému pěšci',
    ownerPlans: [
      'Hraj aktivně: jezdec na e5 (u černého na e4), věže na sloupce c, d a e, figury směrem ke králi.',
      'Útok na krále a ve vhodné chvíli úder d4–d5 (u černého …d5–d4), který otevře hru.',
      'Zbytečně neměň figury – v koncovce je izolovaný pěšec slabina.',
    ],
    otherPlans: [
      'Zablokuj pole před pěšcem (d5, u černého pěšce d4) – nejlépe jezdcem.',
      'Měň figury, hlavně lehké: každá výměna ubírá soupeři útočné šance.',
      'Napadni pěšce těžkými figurami a pak hledej druhou slabinu jinde.',
    ],
    links: [plan('iqp'), game('botvinnik-vidmar', 'Botvinnik – Vidmar'), game('botvinnik-zagorjanskij', 'Botvinnik – Zagorjanskij'), TYPICAL, BOOK_PAWNS],
  },
  hanging: {
    id: 'hanging',
    name: 'Visící pěšci',
    def: 'Pěšci c a d vedle sebe na čtvrté řadě (u černého na páté), bez vlastních pěšců na sloupcích b a e.',
    ownerLabel: 'S visícími pěšci',
    otherLabel: 'Proti visícím pěšcům',
    ownerPlans: [
      'Drž pěšce vedle sebe a podpírej je figurami – tak ovládají střed.',
      'Postup jednoho z pěšců hraj jen tehdy, když něco získá: po postupu vzniknou slabá pole.',
      'Využij prostor a otevřené linie k aktivní hře figur.',
    ],
    otherPlans: [
      'Napadej pěšce figurami (věže na sloupce c a d, dáma, střelec) a měň jejich obránce.',
      'Úderem pěšce (e3–e4 nebo b3–b4, u černého …e5 nebo …b5) donuť jednoho k rozhodnutí.',
      'Když jeden pěšec postoupí, obsaď pole, která tím vznikla.',
    ],
    links: [plan('hanging'), game('fischer-spasskij', 'Fischer – Spasskij'), BOOK_PAWNS],
  },
  carlsbad: {
    id: 'carlsbad',
    name: 'Karlovarská struktura',
    def: 'Jedna strana má pěšce d4 a e3 bez pěšce c, druhá c6 a d5 bez pěšce e (typicky výměnná varianta dámského gambitu, obráceně výměnná Caro-Kann).',
    ownerLabel: 'Strana bez pěšce c (minoritní útok)',
    otherLabel: 'Strana s pěšci c6 a d5',
    ownerPlans: [
      'Minoritní útok: pěšci a a b proti třem soupeřovým, b4–b5 a výměna na c6.',
      'Cílem je slabý pěšec c6 nebo d5, který vydrží až do koncovky, a otevřený sloupec b.',
      'Úder e3–e4 až po pořádné přípravě.',
    ],
    otherPlans: [
      'Protihra na královském křídle: jezdec na e4, přesun figur ke králi.',
      'Na minoritní útok se připrav tak, aby po výměnách zbyla co nejmenší slabina.',
      'Využij pole e4 (a c4) – kryje je pěšec d5 a jsou to opěrné body pro tvé figury.',
    ],
    links: [plan('carlsbad'), game('smyslov-keres', 'Smyslov – Keres'), TYPICAL, BOOK_PLANS],
  },
  french: {
    id: 'french',
    name: 'Francouzský řetěz',
    def: 'Bílý má pěšce d4 a e5, černý d5 a e6 – dva pěšcové řetězy proti sobě (francouzská, postupová Caro-Kann).',
    ownerLabel: 'S pěšci d4 a e5 (víc prostoru)',
    otherLabel: 'S pěšci d5 a e6',
    ownerPlans: [
      'Na královském křídle máš víc prostoru – tam patří tvé figury a případný útok (f4–f5).',
      'Drž pěšce d4: je to základna řetězu a bez něj by pěšec e5 ztratil oporu.',
      'Pěšec e5 bere soupeři pole f6 a d6 – využij to.',
    ],
    otherPlans: [
      'Útoč na základnu řetězu: …c5, …Jc6, …Db6 proti pěšci d4.',
      'Později …f6 proti hlavě řetězu (pěšci e5).',
      'Najdi práci pro střelce c8 – vyměň ho, nebo ho dostaň před pěšce.',
    ],
    links: [plan('french'), { href: '#/trenink/plany/prulomy', label: 'Nejlepší plán: pěšcové údery a průlomy' }, TYPICAL, BOOK_PLANS],
  },
  kid: {
    id: 'kid',
    name: 'Uzavřený střed d5/e4 proti d6/e5',
    def: 'Pěšci d5 a e4 proti d6 a e5 (královská indická, zavřená španělská): střed je zablokovaný.',
    ownerLabel: 'S pěšci d5 a e4',
    otherLabel: 'S pěšci d6 a e5',
    ownerPlans: [
      'Hraj na dámském křídle, kam míří tvůj řetěz: c4–c5, b4, otevřený sloupec c nebo a.',
      'Na královském křídle se nejdřív postarej o obranu – počítej s úderem …f5.',
      'Když soupeř brání dámské křídlo, otevři druhou frontu.',
    ],
    otherPlans: [
      'V královské indické hraj na královském křídle, kam míří tvůj řetěz: …f5, …f4, …g5 a útok na krále. Na dámském křídle se braň figurami a nepouštěj soupeřovy věže na sedmou řadu.',
      'V zavřené španělské bývá útok …f5 vzácný – černý tam hraje spíš na dámském křídle: …c5–c4, …a5.',
      'Rozhoduje rychlost – každý tah mimo plán je dárek pro soupeře.',
    ],
    links: [plan('kid'), game('tajmanov-najdorf', 'Tajmanov – Najdorf'), game('karpov-unzicker', 'Karpov – Unzicker'), TYPICAL, BOOK_PLANS],
  },
  maroczy: {
    id: 'maroczy',
    name: 'Maroczyho pevnost',
    def: 'Pěšci c4 a e4 bez pěšce d proti pěšci d6 (d7) bez pěšce c (zrychlený drak, některé sicilské).',
    ownerLabel: 'S pěšci c4 a e4',
    otherLabel: 'Proti pevnosti',
    ownerPlans: [
      'Pěšci c4 a e4 berou soupeři údery …b5 a …d5 – nespěchej s jejich postupem.',
      'Využij prostor: figury stojí pohodlně a soupeř má málo místa.',
      'Nedovol zbytečné výměny – stísněné straně ulehčují.',
    ],
    otherPlans: [
      'Měň figury: v menším prostoru se líp hraje s méně figurami.',
      'Opěrné body d4 a c5 jsou dobrá pole pro jezdce.',
      'Úder …b5, …d5 nebo …f5 hraj až po přípravě.',
    ],
    links: [plan('maroczy'), { href: '#/trenink/plany/sloupce', label: 'Nejlepší plán: otevřené sloupce a opěrné body' }, BOOK_PAWNS],
  },
  'sicilian-e5': {
    id: 'sicilian-e5',
    name: 'Sicilská s …e5 (slabé pole d5)',
    def: 'Černý má pěšce d6 a e5 bez pěšce c, bílý e4 bez pěšce d (Najdorf, Svěšnikov a podobné).',
    ownerLabel: 'S pěšci d6 a e5',
    otherLabel: 'S pěšcem e4',
    ownerPlans: [
      'Hlídej pole d5 figurami (jezdec f6, střelec e6) a ve vhodné chvíli zahraj …d5.',
      'Sloupec c je tvůj: věže na c8 a tlak na bílé dámské křídlo.',
      'Pěšec d6 je opožděný – nedovol na něj soustředěný tlak.',
    ],
    otherPlans: [
      'Ovládni pole d5: vyměň jeho obránce a postav tam jezdce.',
      'Úder f4–f5 vyžene střelce z e6 a získá prostor.',
      'Opožděný pěšec d6 je cíl pro figury na sloupci d.',
    ],
    links: [plan('sicilian-e5'), game('smyslov-rudakovskij', 'Smyslov – Rudakovskij'), BOOK_PAWNS],
  },
  'small-center': {
    id: 'small-center',
    name: 'Malý střed (Scheveningen)',
    def: 'Černý má pěšce d6 a e6 bez pěšce c, bílý e4 bez pěšce d (Scheveningen, některé varianty Najdorfa).',
    ownerLabel: 'S pěšci d6 a e6',
    otherLabel: 'S pěšcem e4',
    ownerPlans: [
      'Pevná obrana: pěšci d6 a e6 hlídají pole c5, d5, e5 a f5.',
      'Protihra na dámském křídle: …a6, …b5 a tlak po sloupci c.',
      'Úder …d5 nebo …e5 až ve chvíli, kdy ho bílý nemůže potrestat.',
    ],
    otherPlans: [
      'Prostor na královském křídle: f4, g4–g5 a útok na krále.',
      'Úder e4–e5 nebo f4–f5 proti malému středu.',
      'Nezapomeň na protihru soupeře na sloupci c.',
    ],
    links: [
      plan('small-center'),
      { href: '#/trenink/plany/profylaxe', label: 'Nejlepší plán: profylaxe' },
      { href: '#/knizka/utok-na-krale', label: 'Knížka: Útok na krále' },
    ],
  },
  stonewall: {
    id: 'stonewall',
    name: 'Stonewall',
    def: 'Pěšci d4, e3 a f4 (u černého d5, e6 a f5), často i c3 (c6) – pevná pěšcová stěna.',
    ownerLabel: 'Se stonewallem',
    otherLabel: 'Proti stonewallu',
    ownerPlans: [
      'Opěrný bod e5 (u černého e4) je ideální pole pro jezdce.',
      'Útok na královském křídle: věž po sloupci f, dáma ke králi, případně g4–g5.',
      'Hlídej slabé pole e4 (u černého e5) a nespoléhej na střelce zavřeného za pěšci.',
    ],
    otherPlans: [
      'Obsaď slabé pole před stěnou (e4, proti černému stonewallu e5) jezdcem.',
      'Vyměň soupeřova dobrého střelce a nech mu toho, který je zavřený za pěšci.',
      'Otevři hru úderem c4 (…c5) nebo připraveným e4 (…e5).',
    ],
    links: [plan('stonewall'), { href: '#/knizka/londynsky-system', label: 'Knížka: Londýnský systém' }, BOOK_PAWNS],
  },
  e4e5: {
    id: 'e4e5',
    name: 'Klidný střed e4/e5',
    def: 'Pěšci e4 a e5 proti sobě, pěšci d zůstali na d2/d3 a d7/d6 (italská hra, španělská, Philidor).',
    ownerPlans: [
      'Bílý připravuje úder d3–d4 (po c3) nebo f2–f4, černý …d6–d5 nebo …f7–f5.',
      'Kdo otevře střed ve chvíli, kdy má lepší vývin, získá iniciativu.',
      'Typické jsou přesuny jezdce (Jb1–d2–f1–g3, u černého …Jc6–e7–g6) před úderem ve středu.',
    ],
    links: [plan('e4e5'), { href: '#/knizka/italska', label: 'Knížka: Italská hra bílými' }, BOOK_PLANS],
  },
  open: {
    id: 'open',
    name: 'Otevřený střed',
    def: 'Na sloupcích d a e nezůstal žádný pěšec (nebo jen jeden).',
    ownerPlans: [
      'Rozhoduje aktivita figur: kdo dřív obsadí otevřené sloupce věžemi, má navrch.',
      'Dvojice střelců je tu silná, jezdci potřebují opěrné body.',
      'Král ve středu je v otevřené pozici v nebezpečí – rošuj včas.',
    ],
    links: [plan('open'), game('englisch-steinitz', 'Englisch – Steinitz'), BOOK_STRATEGY],
  },
  symmetric: {
    id: 'symmetric',
    name: 'Symetrická struktura',
    def: 'Pěšci obou stran stojí zrcadlově – bílý d4 proti černému d5 a tak dál (např. výměnná francouzská nebo výměnná slovanská).',
    ownerPlans: [
      'Statické výhody jsou malé, rozhoduje aktivita figur a tempo navíc.',
      'Obsaď otevřený sloupec dřív než soupeř a hledej slabé pole pro jezdce.',
      'Když chceš hrát na výhru, nevyměňuj zbytečně – symetrie po výměnách vede k remíze.',
    ],
    links: [plan('symmetric'), { href: '#/trenink/plany/sloupce', label: 'Nejlepší plán: otevřené sloupce a opěrné body' }, BOOK_STRATEGY],
  },
};
