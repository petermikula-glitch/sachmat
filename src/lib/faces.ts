// Tváře soupeřů (osm úrovní ve třech stylech hry) a avatary hráčů pro online hru.
// Obrázky: public/ilustrace/souper-*, avatar-* (docs/zadani-ilustraci-3.md). Čistá data bez úložiště.
import type { IllustrationName } from '../content/illustrations';

export type OpponentStyle = 'engine' | 'human' | 'maia';

const STYLE_KEY: Record<OpponentStyle, string> = { engine: 'pocitac', human: 'clovek', maia: 'maia' };

/** Obrázek soupeře pro styl a úroveň (index 0–7); mimo rozsah se vezme nejbližší. Starší partie bez stylu = „Jako člověk“. */
export function opponentFace(style: OpponentStyle | undefined, level: number): IllustrationName {
  const n = Math.min(8, Math.max(1, Math.round(level) + 1));
  return `souper-${STYLE_KEY[style ?? 'human'] ?? 'clovek'}-${n}` as IllustrationName;
}

/** Popis tváře pro čtečky obrazovky. */
export function opponentFaceAlt(style: OpponentStyle | undefined, level: number): string {
  const who = style === 'engine' ? 'mechanický automat' : style === 'maia' ? 'sova' : 'hráč ze šachového klubu';
  return `Soupeř: ${who}, úroveň ${Math.min(8, Math.max(1, Math.round(level) + 1))}`;
}

/** Avatary na výběr; `id` se ukládá na serveru (players.avatar). */
export const AVATARS = [
  { id: 'jezdec', label: 'Jezdec' },
  { id: 'vez', label: 'Věž' },
  { id: 'strelec', label: 'Střelec' },
  { id: 'dama', label: 'Dáma' },
  { id: 'kral', label: 'Král' },
  { id: 'pesec', label: 'Pěšec' },
  { id: 'liska', label: 'Liška' },
  { id: 'medved', label: 'Medvěd' },
  { id: 'kocka', label: 'Kočka' },
  { id: 'jezek', label: 'Ježek' },
  { id: 'havran', label: 'Havran' },
  { id: 'zajic', label: 'Zajíc' },
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];

export const isAvatar = (v: unknown): v is AvatarId => typeof v === 'string' && AVATARS.some((a) => a.id === v);

/** Obrázek avataru, nebo null (hráč si nevybral / neznámá hodnota z novější verze). */
export function avatarImage(id: unknown): IllustrationName | null {
  return isAvatar(id) ? (`avatar-${id}` as IllustrationName) : null;
}

/**
 * Tvář soupeře z popisku v archivu („Počítač · Úroveň 3“, „Maia · Úroveň 5“, „Lidský soupeř · Úroveň 2“).
 * null = partie s člověkem, z Lichess apod. – tam tvář není.
 */
export function faceFromOpponent(opponent: string | undefined | null): IllustrationName | null {
  const m = /^(Počítač|Maia|Lidský soupeř) · Úroveň (\d)$/.exec(opponent ?? '');
  if (!m) return null;
  const style: OpponentStyle = m[1] === 'Počítač' ? 'engine' : m[1] === 'Maia' ? 'maia' : 'human';
  return opponentFace(style, Number(m[2]) - 1);
}

/** Obálka tematické pozice (content/thematic id); null pro neznámou. */
const THEMES = ['italska', 'spanelska', 'sicilska', 'francouzska', 'caro-kann', 'damsky-gambit', 'kralovska-indicka', 'londyn', 'vez-pesec', 'pescovka', 'dama-vez', 'jezdec-strelec'];
export function themeImage(id: string | undefined | null): IllustrationName | null {
  return id && THEMES.includes(id) ? (`tema-${id}` as IllustrationName) : null;
}

