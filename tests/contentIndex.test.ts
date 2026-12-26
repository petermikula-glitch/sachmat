import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { BOOK } from '../src/content/book';
import { LESSONS } from '../src/content/curriculum';
import { PLAN_PUZZLES } from '../src/content/plans';
import { BOOK_INDEX, LESSON_INDEX, PLAN_PUZZLE_LEVELS } from '../src/content/contentIndex';

// Rejstřík obsahu (src/content/contentIndex.ts) se načítá při startu místo plných textů. Musí s nimi sedět.
// Po změně knížky, kurzu nebo strategických úloh ho přegeneruj: npm run content-index

const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const generate = () => `// Rejstřík obsahu pro start aplikace: jen to, co potřebuje úvodní obrazovka a denní plán (názvy, pořadí, úrovně).
// Plné texty knížky, lekcí a strategických úloh (dohromady asi pětina kódu) se tak stahují až s obrazovkou, která je ukazuje.
// Rejstřík musí odpovídat obsahu – hlídá to tests/contentIndex.test.ts; po změně obsahu ho přegeneruj: npm run content-index

export const BOOK_INDEX: { id: string; title: string; minutes: number }[] = [
${BOOK.map((c) => `  { id: ${q(c.id)}, title: ${q(c.title)}, minutes: ${c.minutes} },`).join('\n')}
];

export const LESSON_INDEX: { id: string; level: 1 | 2 | 3 | 4; title: string }[] = [
${LESSONS.map((l) => `  { id: ${q(l.id)}, level: ${l.level}, title: ${q(l.title)} },`).join('\n')}
];

/** úroveň strategické úlohy „Vyber nejlepší plán“ podle jejího id */
export const PLAN_PUZZLE_LEVELS: Record<string, 1 | 2 | 3> = {
${PLAN_PUZZLES.map((p) => `  ${q(p.id)}: ${p.level},`).join('\n')}
};
`;

describe('rejstřík obsahu pro start', () => {
  if (process.env.UPDATE_CONTENT_INDEX) {
    it('přegeneruje se', () => writeFileSync('src/content/contentIndex.ts', generate()));
    return;
  }
  const hint = 'Rejstřík neodpovídá obsahu – spusť: npm run content-index';
  it('kapitoly knížky: stejné pořadí, názvy a délky', () => {
    expect(BOOK_INDEX, hint).toEqual(BOOK.map((c) => ({ id: c.id, title: c.title, minutes: c.minutes })));
  });
  it('lekce kurzu: stejné pořadí, úrovně a názvy', () => {
    expect(LESSON_INDEX, hint).toEqual(LESSONS.map((l) => ({ id: l.id, level: l.level, title: l.title })));
  });
  it('strategické úlohy: úroveň každé úlohy', () => {
    expect(PLAN_PUZZLE_LEVELS, hint).toEqual(Object.fromEntries(PLAN_PUZZLES.map((p) => [p.id, p.level])));
  });
});
