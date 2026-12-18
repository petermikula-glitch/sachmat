// Automatické odkazy na slovníček v textu knížky (jen první výskyt pojmu v kapitole).
import { GLOSSARY } from '../content/glossary';

const entries = GLOSSARY.flatMap((t) => [t.term, ...(t.aliases ?? [])].map((w) => ({ w: w.toLowerCase(), id: t.id })))
  .filter((e) => e.w.length >= 4)
  .sort((a, b) => b.w.length - a.w.length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const re = entries.length ? new RegExp(`(?<![\\p{L}])(${entries.map((e) => esc(e.w)).join('|')})(?![\\p{L}])`, 'giu') : null;
const byWord = new Map(entries.map((e) => [e.w, e.id]));

/** Projde HTML (výstup md()) a první výskyty pojmů obalí odkazem. `seen` sdílí celá kapitola. */
export function linkTerms(html: string, seen: Set<string>): string {
  if (!re) return html;
  // měníme jen text mimo značky a mimo už existující odkazy
  return html
    .split(/(<[^>]+>)/)
    .map((part) =>
      part.startsWith('<')
        ? part
        : part.replace(re, (m) => {
            const id = byWord.get(m.toLowerCase());
            if (!id || seen.has(id)) return m;
            seen.add(id);
            return `<a class="term" href="#/knizka/slovnicek/${id}">${m}</a>`;
          }),
    )
    .join('');
}
