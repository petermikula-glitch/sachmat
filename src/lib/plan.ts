// Osobní denní plán (~20 minut) sestavený z dat hráče: chyby k opakování,
// nejslabší téma úloh, nejčastější typ přehlédnutí, cvičení pozornosti, partie a čtení.
import type { MistakeKind } from './coach';
import { FILTERS } from '../content/themes';

export interface PlanInput {
  dueMistakes: number;
  themeStats: Record<string, { ok: number; fail: number }>;
  /** typy přehlédnutí za poslední měsíce, od nejčastějšího */
  kinds: { kind: MistakeKind; n: number }[];
  today: { puzzles: number; games: number; drills: number; reading: number; guard: number; mistakesDone: number };
  nextChapter?: { id: string; title: string; minutes: number };
  puzzleRating: number;
  /** kurz: lekce, na které hráč je (nebo vstupní test, pokud ho ještě neudělal) */
  lesson?: { id: string; title: string; doneToday: boolean; diagnostic?: boolean };
  /** podíl chyb zahraných ve spěchu (z posledních partií se změřeným časem), pokud je dost dat */
  haste?: { pct: number; errors: number };
  /** pořadové číslo dne – střídání cvičení, aby plán nebyl každý den stejný */
  dayIndex?: number;
  /** splněná lekce, kterou je čas zopakovat (nebo dnes už zopakovaná) */
  lessonReview?: { id: string; title: string; done: boolean };
  /** slabina, na kterou úlohy nezabírají (hodně úloh na téma, v partiích bez zlepšení) */
  stuck?: { kind: MistakeKind; trained: number };
  /** měsíční plán: zaměření (filtr úloh) a týden */
  cycle?: { focus: string; label: string; week: number };
  /**
   * Cvičení, které míří na nejčastější chybu z partií a podle partií vypadá, že pomáhá („Co ti pomáhá“,
   * ./effect). Dostane místo cvičení na zlozvyk – před pravidly podle typu chyby a spěchu.
   */
  helpful?: { id: string; label: string; href: string; numbers: string; done: boolean };
}

export interface PlanStep {
  id: string;
  label: string;
  /** proč je krok v plánu */
  why: string;
  minutes: number;
  href: string;
  done: number;
  goal: number;
}

/** Úloha, kterou doporučit podle typu přehlédnutí. */
export const KIND_FILTER: Partial<Record<MistakeKind, string>> = {
  visici: 'pozornost',
  vidlicka: 'vidlicka',
  sach: 'odtazeni',
  mat: 'mat2',
  'zakladni-rada': 'mat1',
  'prehlednuty-mat': 'mat2',
  prilezitost: 'kombinace',
};

const KIND_TEXT: Record<MistakeKind, string> = {
  visici: 'necháváš figury bez ochrany',
  vidlicka: 'přehlížíš soupeřovy vidličky',
  sach: 'přehlížíš soupeřovy šachy',
  mat: 'dovoluješ soupeři mat',
  'zakladni-rada': 'dostáváš mat na základní řadě',
  'prehlednuty-mat': 'přehlížíš vlastní mat',
  prilezitost: 'nevyužiješ vlastní taktiku',
  pozicni: 'děláš strategické chyby',
};

export const PUZZLES_GOAL = 8;
export const GUARD_GOAL = 10;

/** Nejslabší téma úloh (úspěšnost) – jen témata s aspoň `min` pokusy. */
export function weakestTheme(themeStats: PlanInput['themeStats'], min = 6): { id: string; label: string; rate: number } | null {
  let worst: { id: string; label: string; rate: number } | null = null;
  for (const f of FILTERS) {
    if (!f.themes.length) continue;
    let ok = 0;
    let fail = 0;
    for (const t of f.themes) {
      ok += themeStats[t]?.ok ?? 0;
      fail += themeStats[t]?.fail ?? 0;
    }
    if (ok + fail < min) continue;
    const rate = ok / (ok + fail);
    if (!worst || rate < worst.rate) worst = { id: f.id, label: f.label, rate };
  }
  return worst;
}

export function buildPlan(p: PlanInput): PlanStep[] {
  const steps: PlanStep[] = [];
  const topKind = p.kinds.find((k) => k.kind !== 'pozicni') ?? p.kinds[0];

  // 1) moje chyby – nejcennější trénink, protože jsou to moje slepá místa
  if (p.dueMistakes > 0 || p.today.mistakesDone > 0) {
    const goal = Math.min(5, p.dueMistakes + p.today.mistakesDone);
    steps.push({
      id: 'chyby',
      label: `Zopakuj své chyby (${goal})`,
      why: 'Pozice z tvých partií, kde jsi chyboval – vracejí se, dokud je nevyřešíš jistě.',
      minutes: 4,
      href: '#/trenink/chyby',
      done: Math.min(goal, p.today.mistakesDone),
      goal,
    });
  }

  // 1a) opakování splněné lekce (3, 10 a 30 dní po splnění) – bez opakování se probrané zapomíná
  if (p.lessonReview) {
    steps.push({
      id: 'opakovani',
      label: `Zopakuj lekci: ${p.lessonReview.title}`,
      why: 'Tři krátké úlohy na lekci, kterou už máš za sebou – ať probrané nezapadne.',
      minutes: 3,
      href: `#/kurz/${p.lessonReview.id}/opakovani`,
      done: p.lessonReview.done ? 1 : 0,
      goal: 1,
    });
  }

  // 1b) kurz – lekce, na které hráč právě je
  if (p.lesson) {
    steps.push({
      id: 'lekce',
      label: p.lesson.diagnostic ? 'Vstupní test kurzu' : `Lekce: ${p.lesson.title}`,
      why: p.lesson.diagnostic
        ? 'Krátký test ukáže, co už umíš, a zařadí tě do kurzu na správnou úroveň.'
        : 'Výklad, procvičení a test – splněný test otevře další lekci.',
      minutes: 7,
      href: p.lesson.diagnostic ? '#/kurz/test' : `#/kurz/${p.lesson.id}`,
      done: p.lesson.doneToday ? 1 : 0,
      goal: 1,
    });
  }

  // 2) úlohy na slabé téma
  const weak = weakestTheme(p.themeStats);
  const fromKind = topKind ? KIND_FILTER[topKind.kind] : undefined;
  let filterId = 'pozornost';
  let why = 'Základ proti přehlédnutím: všímej si nekrytých figur a soupeřových hrozeb.';
  if (topKind && fromKind && topKind.n >= 2) {
    filterId = fromKind;
    why = `V partiích nejčastěji ${KIND_TEXT[topKind.kind]} (${topKind.n}× za poslední 3 měsíce).`;
  } else if (weak && weak.rate < 0.7) {
    filterId = weak.id;
    why = `Tvoje nejslabší téma úloh – úspěšnost ${Math.round(weak.rate * 100)} %.`;
  }
  // měsíční plán má přednost: celý měsíc jedno zaměření
  if (p.cycle && p.cycle.week <= 4 && FILTERS.some((x) => x.id === p.cycle!.focus)) {
    filterId = p.cycle.focus;
    why = `Měsíční plán, týden ${p.cycle.week} ze 4: zaměření ${p.cycle.label.toLowerCase()}.`;
  }
  const f = FILTERS.find((x) => x.id === filterId)!;
  steps.push({
    id: 'ulohy',
    label: `${PUZZLES_GOAL} úloh: ${f.label}`,
    why,
    minutes: 6,
    href: `#/ulohy?filtr=${filterId}`,
    done: Math.min(PUZZLES_GOAL, p.today.puzzles),
    goal: PUZZLES_GOAL,
  });

  // 3) návyk – cvičení podle typu přehlédnutí
  if (p.stuck) {
    // úlohy na tohle téma už jdou, v partiích se ale chyba neztrácí: je potřeba ji hlídat během hry
    steps.push({
      id: 'strazce',
      label: (p.dayIndex ?? 0) % 2 ? 'Co se změnilo? – jedno kolo' : 'Je tu vůbec něco? – jedno kolo',
      why: `Úloh na tohle téma máš za měsíc ${p.stuck.trained}, a v partiích pořád ${KIND_TEXT[p.stuck.kind]}. Teď je potřeba to hlídat během hry, ne v úlohách.`,
      minutes: 4,
      href: (p.dayIndex ?? 0) % 2 ? '#/trenink/zmena' : '#/trenink/jetu',
      done: Math.min((p.dayIndex ?? 0) % 2 ? 8 : GUARD_GOAL, p.today.guard),
      goal: (p.dayIndex ?? 0) % 2 ? 8 : GUARD_GOAL,
    });
  } else if (p.helpful) {
    steps.push({
      id: 'cviceni',
      label: `${p.helpful.label} – jedno kolo`,
      why: `Míří na to, co ti v partiích utíká nejčastěji, a vypadá to, že pomáhá (${p.helpful.numbers}).`,
      minutes: 4,
      href: p.helpful.href,
      done: p.helpful.done ? 1 : 0,
      goal: 1,
    });
  } else if (topKind?.kind === 'prilezitost' || topKind?.kind === 'prehlednuty-mat') {
    steps.push({
      id: 'cviceni',
      label: 'Kandidátní tahy',
      why: 'Než táhneš, najdi všechny šachy, braní a hrozby – ať ti neuteče vlastní kombinace.',
      minutes: 4,
      href: '#/trenink/propocet/kandidati',
      done: Math.min(1, p.today.drills),
      goal: 1,
    });
  } else if (topKind?.kind === 'sach') {
    steps.push({
      id: 'cviceni',
      label: 'Šachy a braní',
      why: 'Spočítej všechny šachy a braní – soupeřův šach pak nepřehlédneš.',
      minutes: 3,
      href: '#/trenink/propocet/sachy',
      done: Math.min(1, p.today.drills),
      goal: 1,
    });
  } else if (p.haste && p.haste.pct >= 50 && (p.dayIndex ?? 0) % 2 === 0) {
    // většina chyb ze spěchu: naučit se zastavit a rozhodnout, jestli v pozici vůbec něco je
    steps.push({
      id: 'strazce',
      label: 'Je tu vůbec něco? – jedno kolo',
      why: `${p.haste.pct} % chyb v partiích hraješ do pěti vteřin. Tady se učíš zastavit: je v pozici kombinace, nebo ne?`,
      minutes: 5,
      href: '#/trenink/jetu',
      done: Math.min(GUARD_GOAL, p.today.guard),
      goal: GUARD_GOAL,
    });
  } else if (p.haste && p.haste.pct < 25 && (p.dayIndex ?? 0) % 2 === 0) {
    // chyby i po rozmyslu: nejde o spěch, ale o nedopočítanou variantu
    const bilance = (p.dayIndex ?? 0) % 4 === 2;
    steps.push({
      id: 'cviceni',
      label: bilance ? 'Spočítej a ohodnoť' : 'Varianta naráz',
      why: 'Chybuješ i po rozmyslu – nejde o spěch, ale o propočet. Dopočítej variantu až do konce, než sáhneš na figuru.',
      minutes: 5,
      href: bilance ? '#/trenink/propocet/bilance' : '#/trenink/propocet/varianta',
      done: Math.min(1, p.today.drills),
      goal: 1,
    });
  } else if ((p.dayIndex ?? 0) % 3 === 1) {
    steps.push({
      id: 'strazce',
      label: 'Co se změnilo? – jedno kolo',
      why: 'Po každém tahu soupeře: co je nově napadené a co přestal krýt? Základ proti přehlédnutím.',
      minutes: 3,
      href: '#/trenink/zmena',
      // jedno kolo má osm pozic
      done: Math.min(8, p.today.guard),
      goal: 8,
    });
  } else {
    steps.push({
      id: 'strazce',
      label: `Strážce: ${GUARD_GOAL} rozhodnutí`,
      why: 'Je tah bezpečný? Co hrozí? Krátký dril proti nepozornosti.',
      minutes: 3,
      href: '#/trenink/strazce',
      done: Math.min(GUARD_GOAL, p.today.guard),
      goal: GUARD_GOAL,
    });
  }

  // 4) partie – vše natrénované se použije naostro
  steps.push({
    id: 'partie',
    label: 'Partie s trenérem',
    why: 'Hraj pomalu: před každým tahem „Co hrozí? Je můj tah bezpečný?“',
    minutes: 8,
    href: '#/hra',
    done: Math.min(1, p.today.games),
    goal: 1,
  });

  // 5) čtení (s lekcí kurzu je výklad už v ní)
  if (p.nextChapter && !p.lesson) {
    steps.push({
      id: 'cteni',
      label: `Číst: ${p.nextChapter.title}`,
      why: 'Kousek teorie denně – plány a zásady, které v úlohách nenajdeš.',
      minutes: Math.min(6, p.nextChapter.minutes),
      href: `#/knizka/${p.nextChapter.id}`,
      done: Math.min(1, p.today.reading),
      goal: 1,
    });
  }
  return steps;
}

/** Splnění plánu 0–1. */
export function planProgress(steps: PlanStep[]): number {
  if (!steps.length) return 0;
  return steps.reduce((a, s) => a + Math.min(1, s.done / s.goal), 0) / steps.length;
}
