// Čas v partii s počítačem: hodiny partie naostro a měření času nad vlastním tahem.
// Obě třídy zakládají $effect, proto se vytvářejí (a `run` volá) při inicializaci komponenty.
import { MAX_MOVE_MS } from './tempo';

/** Hodiny partie naostro: hráči čas běží jen na jeho tahu a jen když je aplikace vidět (telefonát partii neprohraje). */
export class GameClock {
  /** můj zbývající čas v ms (běží jen, když jsem na tahu a aplikace je vidět) */
  myMs = $state(0);
  oppMs = $state(0);

  /** Oba časy podle uložené partie (nová partie, otevření obrazovky); partie bez hodin = nuly. */
  set(saved: { me: number; opp: number } | undefined) {
    this.myMs = saved?.me ?? 0;
    this.oppMs = saved?.opp ?? 0;
  }

  /**
   * Tikání hráčových hodin, dokud `running()` platí (čte se reaktivně – co přečte, po tom se tikání znovu rozhodne).
   *  - tick: nový zbývající čas (stav hodin drží partie průběžně)
   *  - save: uložit partii (jednou za 5 s; jinak se ukládá při každém tahu)
   *  - flag: čas došel
   */
  run(running: () => boolean, on: { tick: (ms: number) => void; save: () => void; flag: () => void }) {
    $effect(() => {
      if (!running()) return;
      let last = performance.now();
      let sinceSave = 0;
      const t = setInterval(() => {
        const now = performance.now();
        const dt = now - last;
        last = now;
        if (document.hidden || dt > 2000) return;
        this.myMs -= dt;
        sinceSave += dt;
        if (this.myMs <= 0) {
          this.myMs = 0;
          on.flag();
          return;
        }
        on.tick(this.myMs);
        if (sinceSave > 5000) {
          sinceSave = 0;
          on.save();
        }
      }, 250);
      // Úklid jen zastaví tikání. Čas se tu nezapisuje: úklidová funkce vidí hodnoty z doby před změnou,
      // takže by po pádu praporku (nebo po tahu s přídavkem) vrátila do partie starý čas.
      return () => clearInterval(t);
    });
  }

  /**
   * Soupeř táhl: jeho čas ubývá jen naoko – „přemýšlí“ úměrně zbývajícímu času (asi 1/35 na tah, ± polovina),
   * pod 15 s neklesne a na čas neprohrává; pak dostane přídavek. Okno nové partie to hráči říká.
   */
  opponentMoved(inc: number) {
    const used = (this.oppMs / 35) * (0.5 + Math.random());
    this.oppMs = Math.max(15_000, this.oppMs - used) + inc;
  }
}

/** Čas na tah: jak dlouho hráč přemýšlel nad vlastním tahem (kolik chyb vzniká ze spěchu). */
export class MoveTimer {
  /** kdy hráč přišel na tah (ms); 0 = neměří se */
  #startAt = 0;
  #hiddenAt = 0;

  /**
   * `onTurn()` říká, jestli je hráč na tahu; čte se reaktivně – musí přečíst i to, po čem se má začít měřit znovu
   * (nový půltah, vrácení tahu).
   */
  constructor(onTurn: () => boolean) {
    $effect(() => {
      this.#startAt = onTurn() ? Date.now() : 0;
    });
    $effect(() => {
      // čas, kdy aplikace není vidět, se do přemýšlení nepočítá
      const onVis = () => {
        if (document.hidden) this.#hiddenAt = Date.now();
        else if (this.#hiddenAt) {
          if (this.#startAt) this.#startAt += Date.now() - this.#hiddenAt;
          this.#hiddenAt = 0;
        }
      };
      document.addEventListener('visibilitychange', onVis);
      return () => document.removeEventListener('visibilitychange', onVis);
    });
  }

  /** Čas od příchodu na tah (ms, nejvýš MAX_MOVE_MS) bez ukončení měření; null = neměří se. */
  peek(): number | null {
    return this.#startAt ? Math.min(Date.now() - this.#startAt, MAX_MOVE_MS) : null;
  }

  /** Čas nad právě zahraným tahem (ms, nejvýš MAX_MOVE_MS); null = neměřilo se. Měření tím končí. */
  take(): number | null {
    const ms = this.#startAt ? Math.min(Date.now() - this.#startAt, MAX_MOVE_MS) : null;
    this.#startAt = 0;
    return ms;
  }
}
