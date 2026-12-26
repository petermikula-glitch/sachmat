import { describe, expect, it } from 'vitest';
import { PATH, PATH_GOALS } from '../src/content/path';
import { LESSONS } from '../src/content/curriculum';
import { BOOK } from '../src/content/book';
import { ENDGAMES } from '../src/content/endgames';
import { currentStage, pathProgress, stageByStrength, type PathState } from '../src/lib/path';
import { FIRST_UNITS, FIRST_TASK_IDS, firstNext, firstUnitsDone, isNovice } from '../src/lib/firstStepsState';

const empty = (): PathState => ({ lessonsPassed: new Set(), chaptersRead: new Set(), endgamesSolved: new Set() });

describe('cesta: obsah', () => {
  it('všechny položky existují a žádná není na cestě dvakrát', () => {
    const known = { lesson: new Set(LESSONS.map((l) => l.id)), chapter: new Set(BOOK.map((c) => c.id)), endgame: new Set(ENDGAMES.map((e) => e.id)), step: new Set(FIRST_UNITS.map((u) => u.id)), goal: new Set(Object.keys(PATH_GOALS)) };
    const seen = new Set<string>();
    for (const st of PATH)
      for (const it of st.items) {
        expect(known[it.kind].has(it.id), `${it.kind}:${it.id}`).toBe(true);
        expect(seen.has(`${it.kind}:${it.id}`), `dvakrát ${it.kind}:${it.id}`).toBe(false);
        seen.add(`${it.kind}:${it.id}`);
      }
  });
  it('na cestě je všech 32 lekcí kurzu ve stejném pořadí jako v kurzu', () => {
    const onPath = PATH.flatMap((st) => st.items.filter((it) => it.kind === 'lesson').map((it) => it.id));
    expect(onPath).toEqual(LESSONS.map((l) => l.id));
  });
  it('stupně na sebe navazují', () => {
    expect(PATH.map((s) => s.n)).toEqual([0, 1, 2, 3, 4, 5]);
    // stupeň 0 obsahuje všechny okruhy Prvních kroků
    expect(PATH[0].items.map((it) => it.id)).toEqual(FIRST_UNITS.map((u) => u.id));
    for (let i = 1; i < PATH.length; i++) expect(PATH[i].range[0]).toBeGreaterThan(PATH[i - 1].range[0]);
  });
});

describe('cesta: postup', () => {
  it('bez dat je hráč na stupni 1 a na řadě je první lekce', () => {
    const p = pathProgress(empty());
    // kdo není začátečník, má stupeň 0 za splněný
    expect(p[0]).toMatchObject({ complete: true });
    expect(currentStage(p).stage.n).toBe(1);
    expect(p[1]).toMatchObject({ done: 0, complete: false, next: { kind: 'lesson', id: 'myslenkovy-postup' } });
  });
  it('stupeň je hotový, až jsou splněné všechny jeho lekce a aspoň čtyři pětiny položek', () => {
    const s = empty();
    const st1 = PATH[1];
    for (const it of st1.items) if (it.kind === 'lesson') s.lessonsPassed.add(it.id);
    // jen lekce: 4 z 9 položek – ještě ne
    expect(pathProgress(s)[1].complete).toBe(false);
    expect(pathProgress(s)[1].next?.kind).toBe('chapter');
    for (const it of st1.items) if (it.kind === 'chapter') s.chaptersRead.add(it.id);
    s.endgamesSolved.add('mat-damou').add('mat-dvema-vezemi');
    // 8 z 9 → hotovo, hráč je na stupni 2
    const p = pathProgress(s);
    expect(p[1]).toMatchObject({ done: 8, total: 9, complete: true });
    expect(currentStage(p).stage.n).toBe(2);
    // bez jedné lekce stupeň hotový není, ani když je všechno ostatní
    s.lessonsPassed.delete('vidlicka');
    s.endgamesSolved.add('mat-vezi');
    expect(pathProgress(s)[1].complete).toBe(false);
  });
  it('stupeň podle odhadu síly', () => {
    expect(stageByStrength(null)).toBeNull();
    expect(stageByStrength(500)!.n).toBe(1);
    expect(stageByStrength(1200)!.n).toBe(2);
    expect(stageByStrength(1500)!.n).toBe(3);
    expect(stageByStrength(1800)!.n).toBe(4);
    expect(stageByStrength(2100)!.n).toBe(5);
  });
});

describe('cesta: stupeň 0 – První kroky', () => {
  const who = { puzzleRating: 600, games: 0, lessonsPassed: 0, puzzlesDone: 0 };
  it('začátečník je ten, kdo to zvolil při prvním spuštění, nebo má První kroky rozdělané', () => {
    expect(isNovice({}, who)).toBe(true);
    expect(isNovice({}, { ...who, puzzleRating: 1000 })).toBe(false);
    expect(isNovice({}, { ...who, games: 1 })).toBe(false);
    expect(isNovice({ r1: 3 }, { ...who, puzzleRating: 1000, games: 5 })).toBe(true);
    expect(isNovice(Object.fromEntries(FIRST_TASK_IDS.map((id) => [id, 1])), who)).toBe(false);
  });
  it('začátečník pracuje na stupni 0, dokud nemá všechny okruhy; pak jde na stupeň 1', () => {
    const s: PathState = { ...empty(), novice: true, stepsDone: firstUnitsDone({ r1: 3, r2: 1, r3: 2 }) };
    const p = pathProgress(s);
    expect(currentStage(p).stage.n).toBe(0);
    expect(p[0]).toMatchObject({ done: 1, total: FIRST_UNITS.length, complete: false, next: { kind: 'step', id: 'b' } });
    const all = pathProgress({ ...empty(), novice: false, stepsDone: new Set(FIRST_UNITS.map((u) => u.id)) });
    expect(all[0].complete).toBe(true);
    expect(currentStage(all).stage.n).toBe(1);
  });
  it('další úloha jde po okruzích; stupeň podle síly nikdy není nultý', () => {
    expect(firstNext({})).toEqual({ id: 'r1', unit: 'Věž' });
    expect(firstNext({ r1: 1, r2: 1, r3: 1 })).toEqual({ id: 'b1', unit: 'Střelec' });
    expect(firstNext(Object.fromEntries(FIRST_TASK_IDS.map((id) => [id, 1])))).toBeNull();
    expect(stageByStrength(300)!.n).toBe(1);
    expect(FIRST_TASK_IDS).toHaveLength(17 + 38);
  });
});

describe('kurz a cesta mají jedno číslování stupňů', () => {
  it('každá lekce kurzu patří právě do jednoho stupně Cesty a pořadí stupňů sleduje pořadí lekcí', async () => {
    const { stageOfLesson } = await import('../src/lib/path');
    const stages = LESSONS.map((l) => stageOfLesson(l.id)?.n);
    expect(stages.every((n) => typeof n === 'number' && n >= 1)).toBe(true);
    // stupně jdou za sebou neklesajícím pořadím – lekce dál v kurzu není na nižším stupni
    expect([...stages].sort((a, b) => a! - b!)).toEqual(stages);
    expect(stageOfLesson('neexistuje')).toBeUndefined();
  });
});

describe('cesta: stupeň 5 – mistrovská třída', () => {
  it('cíle se plní počtem výkonů; stupeň je hotový, až jsou splněné lekce části 4 a většina cílů', () => {
    const L4 = LESSONS.filter((l) => l.level === 4).map((l) => l.id);
    const done = (g: Record<string, number>, eg = false, lessons = false): PathState => ({ ...empty(), goals: g, endgamesSolved: new Set(eg ? ['mat-dvema-strelci'] : []), lessonsPassed: new Set(lessons ? L4 : []) });
    const st5 = (s: PathState) => pathProgress(s).find((p) => p.stage.n === 5)!;
    expect(st5(done({}))).toMatchObject({ done: 0, total: 13, complete: false, next: { kind: 'lesson', id: 'preruseni-a-uvolneni' } });
    // těsně pod počtem se cíl nepočítá
    expect(st5(done({ 'najdi-plan': PATH_GOALS['najdi-plan'].need - 1 })).done).toBe(0);
    const full = Object.fromEntries(Object.entries(PATH_GOALS).map(([id, g]) => [id, g.need]));
    // bez lekcí části 4 stupeň hotový není, ani když jsou cíle splněné
    expect(st5(done(full))).toMatchObject({ done: 4, complete: false });
    expect(st5(done(full, false, true))).toMatchObject({ done: 12, complete: true });
    expect(st5(done(full, true, true)).done).toBe(13);
    for (const g of Object.values(PATH_GOALS)) expect(g.href.startsWith('#/')).toBe(true);
  });
});
