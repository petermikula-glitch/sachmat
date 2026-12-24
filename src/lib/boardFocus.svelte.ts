// Pole, které má šachovnice právě zvýraznit (např. po klepnutí na „f7“ v radě trenéra).
export const boardFocus = $state<{ squares: string[]; n: number }>({ squares: [], n: 0 });

let timer: ReturnType<typeof setTimeout> | undefined;

export function focusSquares(squares: string[]) {
  boardFocus.squares = squares;
  boardFocus.n++;
  clearTimeout(timer);
  timer = setTimeout(() => (boardFocus.squares = []), 3500);
  // když šachovnice není vidět (telefon na výšku, text je pod ní), posuneme ji do zorného pole
  const board = document.querySelector('.board-wrap');
  if (board) {
    const r = board.getBoundingClientRect();
    if (r.bottom < 40 || r.top > innerHeight - 80)
      board.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  }
}

// odkazy na pole v textu trenéra jsou v čistém modulu (jde testovat bez prohlížeče)
export { linkSquares } from './squareLinks';

/** Obsluha klepnutí (delegovaná z kontejneru s textem). */
export function onSquareClick(e: MouseEvent) {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sq]');
  if (!b) return;
  e.preventDefault();
  focusSquares([b.dataset.sq!]);
}
