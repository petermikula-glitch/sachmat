import { describe, expect, it } from 'vitest';
import { PATH } from '../src/content/path';
import { LESSONS } from '../src/content/curriculum';
import { BOOK } from '../src/content/book';
import { ENDGAMES } from '../src/content/endgames';
import { currentStage, pathProgress, stageByStrength, type PathState } from '../src/lib/path';

const empty = (): PathState => ({ lessonsPassed: new Set(), chaptersRead: new Set(), endgamesSolved: new Set() });

describe('cesta: obsah', () => {
  it('všechny položky existují a žádná není na cestě dvakrát', () => {
    const known = { lesson: new Set(LESSONS.map((l) => l.id)), chapter: new Set(BOOK.map((c) => c.id)), endgame: new Set(ENDGAMES.map((e) => e.id)) };
    const seen = new Set<string>();
    for (const st of PATH)
      for (const it of st.items) {
        expect(known[it.kind].has(it.id), `${it.kind}:${it.id}`).toBe(true);
        expect(seen.has(`${it.kind}:${it.id}`), `dvakrát ${it.kind}:${it.id}`).toBe(false);
        seen.add(`${it.kind}:${it.id}`);
      }
  });
  it('na cestě je všech 24 lekcí kurzu ve stejném pořadí jako v kurzu', () => {
    const onPath = PATH.flatMap((st) => st.items.filter((it) => it.kind === 'lesson').map((it) => it.id));
    expect(onPath).toEqual(LESSONS.map((l) => l.id));
  });
  it('stupně na sebe navazují', () => {
    expect(PATH.map((s) => s.n)).toEqual([1, 2, 3, 4]);
    for (let i = 1; i < PATH.length; i++) expect(PATH[i].range[0]).toBeGreaterThan(PATH[i - 1].range[0]);
  });
});

describe('cesta: postup', () => {
  it('bez dat je hráč na stupni 1 a na řadě je první lekce', () => {
    const p = pathProgress(empty());
    expect(currentStage(p).stage.n).toBe(1);
    expect(p[0]).toMatchObject({ done: 0, complete: false, next: { kind: 'lesson', id: 'myslenkovy-postup' } });
  });
  it('stupeň je hotový, až jsou splněné všechny jeho lekce a aspoň čtyři pětiny položek', () => {
    const s = empty();
    const st1 = PATH[0];
    for (const it of st1.items) if (it.kind === 'lesson') s.lessonsPassed.add(it.id);
    // jen lekce: 4 z 9 položek – ještě ne
    expect(pathProgress(s)[0].complete).toBe(false);
    expect(pathProgress(s)[0].next?.kind).toBe('chapter');
    for (const it of st1.items) if (it.kind === 'chapter') s.chaptersRead.add(it.id);
    s.endgamesSolved.add('mat-damou').add('mat-dvema-vezemi');
    // 8 z 9 → hotovo, hráč je na stupni 2
    const p = pathProgress(s);
    expect(p[0]).toMatchObject({ done: 8, total: 9, complete: true });
    expect(currentStage(p).stage.n).toBe(2);
    // bez jedné lekce stupeň hotový není, ani když je všechno ostatní
    s.lessonsPassed.delete('vidlicka');
    s.endgamesSolved.add('mat-vezi');
    expect(pathProgress(s)[0].complete).toBe(false);
  });
  it('stupeň podle odhadu síly', () => {
    expect(stageByStrength(null)).toBeNull();
    expect(stageByStrength(500)!.n).toBe(1);
    expect(stageByStrength(1200)!.n).toBe(2);
    expect(stageByStrength(1500)!.n).toBe(3);
    expect(stageByStrength(2100)!.n).toBe(4);
  });
});
