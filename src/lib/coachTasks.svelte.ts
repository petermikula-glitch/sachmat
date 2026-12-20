// Úkoly od trenéra během partie: navádění otázkami („Naveď mě“), „Co hrozí?“ a „Proč tento tah?“.
// Drží rozpracovaný úkol, pole, na která hráč ťukl, a značky na šachovnici; vyhodnocuje odpovědi.
// Kdy se trenér ptá, rozhoduje obrazovka partie (views/Game.svelte); zobrazení je v components/TaskSheet.svelte.
import type { Arrow, MoveReview } from './coach';
import { threatAnswerOk, whyFeedback, type ThreatQuiz, type MoveFacts, type Reason } from './why';
import { recordThinking } from './memory.svelte';

export type CoachTask =
  | { kind: 'socratic'; fen: string; best: string }
  | { kind: 'threat'; fen: string; quiz: ThreatQuiz; arrow: Arrow; result?: { ok: boolean; text: string } }
  | { kind: 'why'; review: MoveReview; facts: MoveFacts; answer?: { ok: boolean; text: string } };

export class CoachTasks {
  task = $state<CoachTask | null>(null);
  /** pole, na která hráč ťukl */
  picked = $state<string[]>([]);
  /** šipky a kroužky úkolu (na šachovnici místo běžných) */
  shapes = $state<{ orig: string; dest?: string; brush: string }[]>([]);

  /** Ťuknutí na pole šachovnice během úkolu. */
  tap(sq: string) {
    const task = this.task;
    if (!task || task.kind === 'why') return;
    if (task.kind === 'threat' && task.result) return;
    this.picked = this.picked.includes(sq) ? this.picked.filter((x) => x !== sq) : [...this.picked, sq];
    // „Co hrozí?“ – stačí jedno ťuknutí, hned vyhodnotíme
    if (task.kind === 'threat') this.answerThreat();
  }

  close() {
    this.task = null;
    this.picked = [];
    this.shapes = [];
  }

  answerThreat(giveUp = false) {
    const task = this.task;
    if (!task || task.kind !== 'threat') return;
    const ok = !giveUp && threatAnswerOk(task.quiz, this.picked);
    recordThinking('threat', ok);
    task.result = {
      ok,
      text: (ok ? 'Správně, vidíš to! ' : giveUp ? '' : 'Tohle to není. ') + task.quiz.text,
    };
    this.shapes = [
      { orig: task.arrow.orig, dest: task.arrow.dest, brush: 'red' },
      ...task.quiz.answer.map((s) => ({ orig: s, brush: 'red' })),
    ];
  }

  answerWhy(reason: Reason) {
    const task = this.task;
    if (!task || task.kind !== 'why' || task.answer) return;
    const fb = whyFeedback(task.review, reason, task.facts);
    recordThinking('why', fb.ok);
    task.answer = fb;
  }
}
