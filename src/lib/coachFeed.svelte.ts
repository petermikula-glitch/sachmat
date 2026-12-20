// Slova trenéra během partie: seznam rad pod šachovnicí (feed) a fronta rad, které na telefonu vyskočí v okně.
import { settings } from './store.svelte';

export interface CoachMsg {
  id: number;
  kind: 'coach' | 'tip' | 'warn' | 'info' | 'good';
  title?: string;
  lines: string[];
  /** půltah, ke kterému rada patří (jde ukázat na šachovnici) */
  ply?: number;
  /** tlačítko ve vyskakovacím okně: „Co hrozí?“ */
  action?: 'threat';
}

/** kde se rady ukazují i ve vyskakovacím okně: telefon a iPad na výšku, telefon na šířku (feed by nebyl vidět) */
const popMq =
  typeof matchMedia === 'function'
    ? matchMedia('(max-width: 899px), (orientation: landscape) and (max-height: 560px)')
    : null;

export class CoachFeed {
  /** rady od nejnovější (nejvýš 30) */
  messages = $state<CoachMsg[]>([]);
  /** rady, které na telefonu vyskočí v okně (feed pod šachovnicí by nebyl vidět) */
  popups = $state<CoachMsg[]>([]);
  /** kolik rad z fronty už hráč zavřel */
  seen = $state(0);
  /** rada, která je právě ve vyskakovacím okně */
  popup = $derived(this.popups.length > this.seen ? this.popups[this.seen] : null);
  #id = 0;

  /** Nová rada do feedu; s `pop` na telefonu i do vyskakovacího okna (když je v nastavení zapnuté). */
  say(kind: CoachMsg['kind'], lines: string[], title?: string, ply?: number, pop = false, action?: CoachMsg['action']) {
    const m: CoachMsg = { id: ++this.#id, kind, lines, title, ply, action };
    this.messages = [m, ...this.messages].slice(0, 30);
    if (pop && settings.coachPopup && popMq?.matches) {
      if (this.seen >= this.popups.length) {
        this.popups = [];
        this.seen = 0;
      }
      this.popups = [...this.popups, m].slice(-5);
    }
  }

  /** Zavřít radu v okně; ukáže se další z fronty. */
  nextPopup() {
    this.seen++;
    if (this.seen >= this.popups.length) {
      this.popups = [];
      this.seen = 0;
    }
  }

  clearPopups() {
    this.popups = [];
    this.seen = 0;
  }
}
