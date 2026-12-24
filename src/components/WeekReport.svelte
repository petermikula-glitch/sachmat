<script lang="ts">
  import Icon from './Icon.svelte';
  // Týdenní zpráva AI trenéra za uplynulý týden (pondělí–neděle). Jen s přístupovým kódem k AI trenérovi.
  // Vytvoří se sama jednou týdně (jde vypnout), nebo na tlačítko. Stojí jeden dotaz z denního limitu.
  import { settings, saveSettings, stats, today, persist } from '../lib/store.svelte';
  import { history, kindDays } from '../lib/training.svelte';
  import { archive, hydrate } from '../lib/archive.svelte';
  import { course } from '../lib/course.svelte';
  import { currentLesson } from '../lib/courseutil';
  import { LESSON_INDEX } from '../content/contentIndex';
  import { KIND_INFO } from '../lib/coach';
  import { prevWeek, weekRange, weekStats, goalLines, type WeekGoal } from '../lib/week';
  import { buildWeekContext, weekHasActivity, WEEK_QUESTION, type WeekMoment } from '../lib/weekReport';
  import { askCoach } from '../lib/aicoach';
  import { md } from '../lib/md';
  import { kv } from '../lib/kv';
  import { markWeekReportSeen } from '../lib/weekReportState';

  let {
    auto = false,
    seen = false,
  }: {
    /** zkusit zprávu vytvořit samo (jednou za týden) */
    auto?: boolean;
    /** zobrazení zprávy se počítá jako přečtení (profil) – úvodní obrazovka na ni pak přestane upozorňovat */
    seen?: boolean;
  } = $props();

  interface Saved {
    /** pondělí týdne, o kterém zpráva je */
    week: string;
    text: string;
    at: number;
  }
  const KEY = 'sachmat.weekReport';
  const TRIED = 'sachmat.weekReportTried';
  const week = prevWeek(today());
  const before = weekRange(
    (() => {
      const d = new Date(week.from + 'T12:00:00');
      d.setDate(d.getDate() - 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })(),
  );

  function load(): Saved | null {
    try {
      const v = JSON.parse(kv.getItem(KEY) ?? 'null') as Saved | null;
      return v && typeof v.text === 'string' && v.week === week.from ? v : null;
    } catch {
      return null;
    }
  }
  let saved = $state<Saved | null>(load());
  let busy = $state(false);
  let draft = $state('');
  let error = $state('');

  const active = $derived(weekHasActivity({ history, days: stats.days, from: week.from, to: week.to }));
  const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
  const paragraphs = (t: string) => t.split(/\n{2,}/).filter((p) => p.trim());

  function moments(): WeekMoment[] {
    const out: WeekMoment[] = [];
    for (const g of archive) {
      if (g.date < week.from || g.date > week.to) continue;
      const h = hydrate(g);
      for (const r of h.reviews) {
        if (!r || (r.cls !== 'blunder' && r.cls !== 'mistake') || !r.bestSan) continue;
        out.push({
          date: g.date,
          opponent: g.opponent,
          moveNo: Math.ceil(r.ply / 2),
          fen: r.fenBefore,
          played: h.sans[r.ply - 1] ?? r.san,
          best: r.bestSan,
          cls: r.cls,
          kind: r.kind,
          drop: r.drop,
        });
      }
    }
    return out;
  }

  function goalText(): string | undefined {
    try {
      const g = JSON.parse(kv.getItem('sachmat.weekGoalPrev') ?? 'null') as WeekGoal | null;
      if (!g || g.week !== week.from) return undefined;
      const cur = weekStats(history, stats.days, week.from, week.to);
      return goalLines(g, cur)
        .map((l) => `${l.label}: ${l.done ? 'splněno' : 'nesplněno'}`)
        .join('; ');
    } catch {
      return undefined;
    }
  }

  async function generate() {
    if (busy) return;
    busy = true;
    error = '';
    draft = '';
    try {
      const lesson = currentLesson(LESSON_INDEX, course);
      const context = buildWeekContext({
        from: week.from,
        to: week.to,
        prevFrom: before.from,
        prevTo: before.to,
        history,
        days: stats.days,
        kindDays,
        kindLabels: Object.fromEntries(Object.entries(KIND_INFO).map(([k, v]) => [k, v.label])),
        moments: moments(),
        goal: goalText(),
        lesson: lesson ? `rozdělaná lekce „${lesson.title}“` : undefined,
      });
      await askCoach({ kind: 'week', context, question: WEEK_QUESTION, history: [] }, (t) => (draft += t));
      if (draft.trim().length > 40) {
        saved = { week: week.from, text: draft.trim(), at: Date.now() };
        persist(KEY, saved);
      } else error = 'Trenér neodpověděl. Zkus to později.';
    } catch (e) {
      error = (e as Error).message || 'Zprávu se nepodařilo vytvořit.';
    } finally {
      busy = false;
    }
  }

  $effect(() => {
    if (seen && saved) markWeekReportSeen(today());
  });

  // automaticky: jednou za týden, jen když je o čem psát a hráč to nevypnul
  $effect(() => {
    if (!auto || saved || busy || !settings.aiCode?.trim() || settings.weekReportAuto === false || !active) return;
    if (!navigator.onLine || kv.getItem(TRIED) === week.from) return;
    try {
      kv.setItem(TRIED, week.from);
    } catch {
      return;
    }
    void generate();
  });
</script>

{#if settings.aiCode?.trim() && (saved || busy || active)}
  <section class="card report" aria-label="Zpráva trenéra za minulý týden">
    <h2><Icon name="chat" size={18} /> Zpráva trenéra <span class="muted small">{fmt(week.from)} – {fmt(week.to)}</span></h2>
    {#if busy}
      {#if draft}
        <div class="coach-text">{#each paragraphs(draft) as p}<p>{@html md(p).replace(/\n/g, '<br>')}</p>{/each}</div>
      {:else}
        <p class="muted">Trenér píše zprávu za minulý týden…</p>
      {/if}
    {:else if saved}
      <div class="coach-text">{#each paragraphs(saved.text) as p}<p>{@html md(p).replace(/\n/g, '<br>')}</p>{/each}</div>
      <p class="muted small">
        Napsáno {new Date(saved.at).toLocaleDateString('cs-CZ')} z tvých čísel a partií za minulý týden.
        <button class="link" onclick={generate}>Napsat znovu</button>
      </p>
    {:else}
      <p class="muted small">Trenér projde minulý týden – čísla, typy chyb a nejhorší momenty z partií – a navrhne tři úkoly na tento týden. Stojí jednu otázku z denního limitu.</p>
      <button class="primary" onclick={generate}>Zhodnotit minulý týden</button>
    {/if}
    {#if error}<p class="bad-text small" role="alert">{error}</p>{/if}
    <label class="switch small">
      <input type="checkbox" checked={settings.weekReportAuto !== false} onchange={(e) => ((settings.weekReportAuto = e.currentTarget.checked), saveSettings())} />
      Psát zprávu každý týden samo
    </label>
  </section>
{/if}

<style>
  h2 span {
    font-weight: 400;
  }
  .coach-text :global(p) {
    margin: 0.4rem 0;
    line-height: 1.5;
  }
  .coach-text :global(ul) {
    margin: 0.3rem 0;
    padding-left: 1.2rem;
  }
  .switch {
    margin-top: 0.6rem;
  }
</style>
