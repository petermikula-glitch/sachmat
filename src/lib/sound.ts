// Jednoduché zvuky tahů přes Web Audio (bez souborů).
import { settings } from './store.svelte';
import { haptic } from './device';

let ctx: AudioContext | null = null;

function tone(freq: number, dur: number, gain = 0.08, type: OscillatorType = 'triangle') {
  if (!settings.sound) return;
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch {
    /* zvuk není k dispozici */
  }
}

export const sound = {
  move: () => {
    tone(420, 0.09);
    haptic('light');
  },
  capture: () => {
    tone(260, 0.14, 0.1, 'square');
    haptic('medium');
  },
  check: () => {
    tone(660, 0.18, 0.08);
    haptic('medium');
  },
  warn: () => {
    haptic('warn');
    tone(330, 0.15, 0.09, 'sawtooth');
    setTimeout(() => tone(250, 0.2, 0.09, 'sawtooth'), 140);
  },
  good: () => {
    tone(520, 0.1);
    setTimeout(() => tone(780, 0.15), 90);
  },
};
