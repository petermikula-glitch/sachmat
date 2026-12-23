// Sdílení s obrázkem (pozvánka do partie, turnaj, výhra, milník): systémové okno sdílení dostane obrázek
// z public/sdileni/, text a odkaz. Kde prohlížeč soubory sdílet neumí, sdílí se jen text s odkazem; kde neumí
// ani to, zkopíruje se do schránky. Obrázky vytváří scripts/build-og.mjs.

export type ShareKind = 'pozvanka' | 'turnaj' | 'vyhra' | 'milnik';
export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface ShareData {
  title: string;
  text: string;
  url: string;
}

/** Obrázek jako soubor ke sdílení; null, když se nepodaří načíst (bez připojení) – sdílí se pak bez něj. */
async function imageFile(kind: ShareKind): Promise<File | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}sdileni/${kind}.jpg`);
    if (!res.ok) return null;
    return new File([await res.blob()], `sachmat-${kind}.jpg`, { type: 'image/jpeg' });
  } catch {
    return null;
  }
}

const cancelled = (e: unknown) => (e as Error)?.name === 'AbortError';

export async function shareWithImage(kind: ShareKind, data: ShareData): Promise<ShareResult> {
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share) {
    const file = await imageFile(kind);
    if (file && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ ...data, files: [file] });
        return 'shared';
      } catch (e) {
        if (cancelled(e)) return 'cancelled';
        // některé aplikace odmítnou soubor s textem dohromady – zkusí se ještě bez obrázku
      }
    }
    try {
      await nav.share(data);
      return 'shared';
    } catch (e) {
      if (cancelled(e)) return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(`${data.text}\n${data.url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export const APP_URL = 'https://sachmat-trener.netlify.app';
