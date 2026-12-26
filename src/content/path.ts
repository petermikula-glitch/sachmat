// Cesta (0.44; stupeň 0 od 0.50, stupeň 5 od 0.61): jedna cesta o šesti stupních poskládaná z toho, co aplikace už má – lekce kurzu, kapitoly
// knížky a trenažér koncovek. Stupně odpovídají návrhu z hloubkové kontroly (docs/hloubkova-kontrola-2026-12.md,
// část 5.2); stupeň 0 (první kroky pro nováčky) a stupeň 5 (mistrovská třída) přijdou v dalších etapách.
// Lekce jdou ve stejném pořadí jako v kurzu, aby se na cestě neobjevila lekce, která je v kurzu ještě zamčená.

/** 'step' = okruh Prvních kroků (lib/firstSteps, lib/firstRules); id je písmeno figury nebo id okruhu pravidel */
/** 'goal' = výkonový cíl stupně 5 (viz PATH_GOALS): id cíle, splněný po dosažení počtu */
export type PathItemKind = 'lesson' | 'chapter' | 'endgame' | 'step' | 'goal';

export interface PathItem {
  kind: PathItemKind;
  /** id lekce (content/curriculum), kapitoly (content/book) nebo koncovky (content/endgames) */
  id: string;
}

export interface PathStage {
  n: 0 | 1 | 2 | 3 | 4 | 5;
  title: string;
  /** rozmezí síly na stupnici Lichess rapid, pro které je stupeň určený */
  range: [number, number];
  goal: string;
  items: PathItem[];
}

const lessons = (...ids: string[]): PathItem[] => ids.map((id) => ({ kind: 'lesson', id }));
const chapters = (...ids: string[]): PathItem[] => ids.map((id) => ({ kind: 'chapter', id }));
const endgames = (...ids: string[]): PathItem[] => ids.map((id) => ({ kind: 'endgame', id }));

const steps = (...ids: string[]): PathItem[] => ids.map((id) => ({ kind: 'step', id }));
const goals = (...ids: string[]): PathItem[] => ids.map((id) => ({ kind: 'goal', id }));

export const PATH: PathStage[] = [
  {
    n: 0,
    title: 'První kroky',
    range: [0, 600],
    goal: 'Naučit se hrát: jak chodí figury, šach, mat a pat, rošáda a další zvláštní tahy, hodnota figur, názvy polí a zápis.',
    items: steps('r', 'b', 'q', 'n', 'k', 'p', 'sach', 'ze-sachu', 'mat-pat', 'mat-1', 'rosada', 'pesec-zvlast', 'hodnota', 'pole', 'zapis', 'remizy'),
  },
  {
    n: 1,
    title: 'Nepřehlížej',
    range: [600, 1000],
    goal: 'Přestat nechávat figury zadarmo: kontrola před tahem, visící figury, mat jedním tahem, vidlička a první maty těžkými figurami.',
    items: [
      ...lessons('myslenkovy-postup', 'visici-figury', 'mat-jednim-tahem', 'vidlicka'),
      ...chapters('pozornost', 'zahajeni'),
      ...endgames('mat-damou', 'mat-dvema-vezemi', 'mat-vezi'),
    ],
  },
  {
    n: 2,
    title: 'Základní taktika',
    range: [1000, 1400],
    goal: 'Vidět základní motivy dřív než soupeř: vazba, základní řada, obrana proti hrozbě, mat dvěma tahy; k tomu opozice a první repertoár.',
    items: [
      ...lessons('vazba', 'mat-na-zakladni-rade', 'co-hrozi-obrana', 'mat-dvema-tahy', 'odtazeny-utok', 'obracena-vazba-rentgen'),
      ...chapters('taktika', 'maty', 'italska', 'obrana-e4', 'prakticka-hra'),
      ...endgames('pesec-sesta-rada', 'ctverec', 'opozice-vyhra', 'opozice-obrana', 'krajni-pesec'),
    ],
  },
  {
    n: 3,
    title: 'Kombinace a propočet',
    range: [1400, 1700],
    goal: 'Počítat varianty do konce a skládat motivy do kombinací: odlákání, odstranění obránce, mezitah, tichý tah.',
    items: [
      ...lessons('odlakani-vlakani', 'odstraneni-obrance', 'mezitah', 'tichy-tah', 'propocet-do-konce', 'hodnoceni-pozice'),
      ...chapters('kombinace', 'propocet', 'utok-na-krale', 'koncovky'),
      ...endgames('obrana-pesec', 'vez-za-pescem', 'odriznuti-krale'),
    ],
  },
  {
    n: 4,
    title: 'Strategie a technika',
    range: [1600, 1900],
    goal: 'Hrát podle plánu a dotahovat výhody: slabá pole, struktury, útok na krále, obrana horších pozic, Lucena a Philidor.',
    items: [
      ...lessons('pescova-struktura', 'utok-na-krale', 'plan-ve-stredni-hre', 'realizace-vyhody', 'obrana-horsi-pozice', 'pescove-koncovky', 'vezove-koncovky', 'obet-a-utok'),
      ...chapters('strategie', 'plany-stredni-hry', 'struktura', 'vezove-koncovky'),
      ...endgames('lucena', 'philidor', 'spatny-strelec', 'vzdaleny-pesec'),
    ],
  },
  {
    n: 5,
    title: 'Mistrovská třída',
    range: [1900, 2500],
    goal: 'Učit se od mistrů a zkoušet se v těžkém: plány z velmistrovských partií, hádání tahů, úlohy nad 2000 a měřené partie.',
    items: [
      ...lessons('preruseni-a-uvolneni', 'obet-za-utok', 'dlouha-kombinace', 'jedina-obrana', 'matove-obrazce', 'volny-pesec', 'koncovky-figur', 'zugzwang', 'plan-podle-struktury', 'zavreny-stred'),
      ...goals('najdi-plan', 'hadej-tah', 'tezke-ulohy', 'merene-partie'),
      ...endgames('mat-dvema-strelci'),
    ],
  },
];

/** Výkonové cíle stupně 5: co splnit, kolikrát a kde. Počty dodává lib/pathState. */
export const PATH_GOALS: Record<string, { title: string; need: number; unit: string; href: string }> = {
  'najdi-plan': { title: 'Plány mistrů: najdi plán z velmistrovské partie', need: 12, unit: 'úloh dořešeno', href: '#/trenink/najdi-plan' },
  'hadej-tah': { title: 'Hádej tah mistra', need: 5, unit: 'partií dohráno', href: '#/trenink/hadej' },
  'tezke-ulohy': { title: 'Těžké úlohy (rating 2000 a víc)', need: 40, unit: 'vyřešeno naslepo', href: '#/ulohy' },
  'merene-partie': { title: 'Měřené partie', need: 20, unit: 'partií dohráno', href: '#/hra' },
};
