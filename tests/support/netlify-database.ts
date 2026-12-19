// Náhrada balíčku @netlify/database pro testy: Postgres v paměti (PGlite) se stejnými migracemi jako na Netlify.
// Používají ji testy API (tests/api.test.ts přes vi.mock) i server pro prohlížečové testy (e2e/api).
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MIGRATIONS = fileURLToPath(new URL('../../netlify/database/migrations', import.meta.url));

/** Databáze v paměti – jedna na proces. Testy se o ni dělí; oddělují je vlastní hráči. */
export const pg = new PGlite();

const ready = (async () => {
  for (const dir of readdirSync(MIGRATIONS).sort()) await pg.exec(readFileSync(`${MIGRATIONS}/${dir}/migration.sql`, 'utf8'));
})();

/** Dotaz s parametry $1, $2… (pro pomůcky testů). */
export async function query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  await ready;
  return (await pg.query<T>(text, params)).rows;
}

/** Stejné rozhraní jako `getDatabase().sql` z @netlify/database: šablona s hodnotami → řádky. */
export function sql<T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> {
  let text = strings[0];
  values.forEach((_, i) => (text += '$' + (i + 1) + strings[i + 1]));
  return query<T>(text, values);
}

export function getDatabase() {
  return { sql };
}
