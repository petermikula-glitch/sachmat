// Pomocník pro skripty: Node umí spustit .ts přímo, ale importy bez přípony (`./chessutil`), jak je píše
// aplikace, sám nenajde. Tenhle háček jim příponu .ts doplní. Moduly aplikace se pak načítají až po něm,
// tedy přes `await import(…)`, ne statickým importem.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (e) {
      if (/^\.{1,2}\//.test(specifier) && !/\.[a-z]+$/.test(specifier)) return nextResolve(specifier + '.ts', context);
      throw e;
    }
  },
});
