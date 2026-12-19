// Globální objekt `Netlify`, který mají funkce na Netlify k dispozici (čtou z něj proměnné prostředí).

/** Nastaví `Netlify.env` z daného objektu; vrací ho, aby šel za běhu měnit. Volat před importem funkce. */
export function installNetlifyEnv(env: Record<string, string | undefined> = {}) {
  (globalThis as unknown as { Netlify: unknown }).Netlify = { env: { get: (name: string) => env[name] } };
  return env;
}
