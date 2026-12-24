// Pole a tahy v textu trenéra jako tlačítka, která ukážou pole na šachovnici (obsluha klepnutí: boardFocus.svelte.ts).

/**
 * V HTML textu (už escapovaném) udělá z polí a tahů („f7“, „Jxf7+“, „e4“) tlačítka,
 * která po klepnutí ukážou pole na šachovnici. U tahu se zvýrazní cílové pole.
 */
export function linkSquares(html: string): string {
  return html.replace(
    /(^|[\s(„"'“.,;:–-]|<strong>|<em>)((?:(?:[KDVSJ]|[♚♛♜♝♞]\uFE0E?)?[a-h]?[1-8]?x?)?([a-h][1-8])(?:=(?:[DVSJ]|[♛♜♝♞]\uFE0E?))?[+#]?)(?=$|[\s)“".,;:!?–-]|<\/strong>|<\/em>|<br>)/g,
    (_m, pre: string, token: string, sq: string) =>
      `${pre}<button type="button" class="sq" data-sq="${sq}" aria-label="Ukázat pole ${sq} na šachovnici">${token}</button>`,
  );
}
