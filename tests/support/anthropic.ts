// Náhrada balíčku @anthropic-ai/sdk pro prohlížečové testy: AI trenér „odpovídá“ pevným textem,
// žádný požadavek neopustí počítač. Implementuje jen to, co používá netlify/functions/api.mts.

export interface AiRequest {
  system: unknown;
  messages: { role: string; content: unknown }[];
  [key: string]: unknown;
}

/** Dotazy, které by odešly do AI (nejstarší první). */
export const requests: AiRequest[] = [];

/** Odpověď trenéra – po kouscích, aby se vyzkoušelo i průběžné vypisování. */
export const ANSWER = ['Testovací trenér: ', 'zkontroluj šachy, ', 'braní a hrozby.'];

class MessageStream {
  private aborted = false;

  async *[Symbol.asyncIterator]() {
    for (const text of ANSWER) {
      if (this.aborted) throw new Error('aborted');
      await new Promise((r) => setTimeout(r, 15));
      yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
    }
  }

  async finalMessage() {
    return { stop_reason: 'end_turn' };
  }

  abort() {
    this.aborted = true;
  }
}

export default class Anthropic {
  messages = {
    stream: (params: AiRequest) => {
      requests.push(params);
      if (requests.length > 200) requests.shift();
      return new MessageStream();
    },
  };
}
