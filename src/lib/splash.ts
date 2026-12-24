// Spouštěcí obrazovka (#splash v index.html): jak dlouho ji nechat vidět a kdy ji schovat.

/**
 * Nejkratší doba od otevření stránky, po kterou je spouštěcí obrazovka vidět při prvním otevření aplikace.
 * Aplikace se mezitím načítá pod ní, takže se nečeká „navíc“ celá tahle doba – jen zbytek do ní.
 * Délka odpovídá animaci v index.html: lampa zvedne hlavu (do 1 s), rozsvítí se, kůň pokývne a vyjede jméno (do 2,1 s);
 * pak hotový obrázek zůstane necelou vteřinu stát, než se rozplyne.
 */
export const SPLASH_MIN_MS = 3000;

/**
 * Kolik ještě počkat, než se spouštěcí obrazovka schová.
 * - jen při prvním načtení od otevření aplikace: obnovení stránky za běhu (nová data z účtu, aktualizace) nezdržuje,
 * - s omezeným pohybem v systému se nečeká (animace se nepřehrává, není na co se dívat),
 * - automatické testy nečekají (jinak by každý test trval o vteřinu déle); test spouštěcí obrazovky si čekání vynutí.
 */
export function splashWait(elapsedMs: number, o: { first: boolean; reducedMotion: boolean; automated: boolean; forced?: boolean }): number {
  if (!o.forced && (!o.first || o.reducedMotion || o.automated)) return 0;
  return Math.max(0, Math.round(SPLASH_MIN_MS - elapsedMs));
}

/** Schová spouštěcí obrazovku: nechá ji doběhnout do nejkratší doby, pak ji nechá rozplynout a odstraní. */
export function hideSplash(): void {
  const el = document.getElementById('splash');
  if (!el) return;
  let first = true;
  try {
    first = !sessionStorage.getItem('sachmat.splash');
    sessionStorage.setItem('sachmat.splash', '1');
  } catch {
    /* bez úložiště relace se bere jako první otevření */
  }
  const wait = splashWait(performance.now(), {
    first,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    automated: navigator.webdriver === true,
    forced: (window as unknown as { __splashMin?: boolean }).__splashMin === true,
  });
  setTimeout(() => {
    // kliknutí propouští hned, jak začne mizet
    el.classList.add('hide');
    setTimeout(() => el.remove(), 450);
  }, wait);
}
