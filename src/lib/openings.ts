// Názvy zahájení (lichess-org/chess-openings, CC0). Soubor se načte až při prvním použití.
let data: Record<string, string> | null = null;
let loading: Promise<Record<string, string>> | null = null;

function load(): Promise<Record<string, string>> {
  if (data) return Promise.resolve(data);
  loading ??= fetch('/data/openings.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((d) => (data = d));
  return loading;
}

export interface Opening {
  eco: string;
  name: string;
  /** ply, po kterém byla pozice naposledy „v knize“ */
  ply: number;
}

/** Nejhlubší známé zahájení pro posloupnost pozic (FEN po každém tahu, včetně výchozí). */
export async function openingOf(fens: string[]): Promise<Opening | null> {
  const d = await load();
  for (let i = Math.min(fens.length - 1, 40); i >= 1; i--) {
    const key = fens[i].split(' ').slice(0, 2).join(' ');
    const hit = d[key];
    if (hit) {
      const [eco, name] = hit.split('|');
      return { eco, name, ply: i };
    }
  }
  return null;
}
