// Náhrada balíčku web-push pro testy: nic neodesílá, jen si pamatuje, co by odešla.
// Používají ji testy API (tests/api.test.ts přes vi.mock) i server pro prohlížečové testy (e2e/api).

export interface SentPush {
  endpoint: string;
  /** obsah upozornění tak, jak by přišel do service workeru */
  payload: unknown;
  options: unknown;
  at: number;
}

/** Upozornění „odeslaná“ od spuštění procesu (nejstarší první). */
export const sent: SentPush[] = [];

/** Klíče mají správnou délku (65 a 32 bajtů v base64url), ale nejsou skutečné. */
export function generateVAPIDKeys() {
  return { publicKey: 'BE2E' + 'A'.repeat(83), privateKey: 'E2E' + 'A'.repeat(40) };
}

/**
 * Odběr s „/gone“ v adrese se chová jako zrušený (push služba vrací 410) – tak se dá vyzkoušet,
 * že server neplatné odběry maže.
 */
export async function sendNotification(subscription: { endpoint: string }, payload?: string | null, options?: unknown) {
  if (subscription.endpoint.includes('/gone')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
  let parsed: unknown = payload;
  try {
    parsed = JSON.parse(String(payload));
  } catch {
    /* prostý text */
  }
  sent.push({ endpoint: subscription.endpoint, payload: parsed, options, at: Date.now() });
  if (sent.length > 2000) sent.splice(0, sent.length - 2000);
  return { statusCode: 201, body: '', headers: {} };
}

export default { generateVAPIDKeys, sendNotification };
