<script lang="ts">
  import Icon from '../components/Icon.svelte';
  import type { IllustrationName } from '../content/illustrations';
  import Illustration from '../components/Illustration.svelte';
  // Cesta: čtyři stupně od „nepřehlížej“ po strategii a techniku, poskládané z lekcí kurzu, kapitol knížky
  // a trenažéru koncovek. Ukazuje, co je hotové, co je na řadě a kam podle odhadu síly hráč patří.
  import { PATH, type PathItem } from '../content/path';
  import { LESSONS } from '../content/curriculum';
  import { BOOK } from '../content/book';
  import { ENDGAMES } from '../content/endgames';
  import { course, isUnlocked } from '../lib/course.svelte';
  import { stats } from '../lib/store.svelte';
  import { endgameProgress } from '../lib/training.svelte';
  import { levelInput } from '../lib/profileData.svelte';
  import { estimateRating } from '../lib/level';
  import { currentStage, itemDone, pathProgress, stageByStrength, STAGE_DONE_SHARE, type PathState } from '../lib/path';
  import { pathStateNow, firstStepsProgress } from '../lib/pathState.svelte';
  import { PATH_GOALS } from '../content/path';
  import { FIRST_UNITS } from '../lib/firstStepsState';

  const state = $derived<PathState>(pathStateNow());
  const progress = $derived(pathProgress(state));
  const cur = $derived(currentStage(progress));
  const est = $derived(estimateRating(levelInput()));
  const byStrength = $derived(stageByStrength(est.confidence > 0 ? est.rating : null));

  const KIND = { lesson: 'lekce', chapter: 'čtení', endgame: 'koncovka', step: 'první kroky', goal: 'cíl' } as const;
  const steps = firstStepsProgress();
  const unitOf = (id: string) => FIRST_UNITS.find((u) => u.id === id);
  const title = (it: PathItem) =>
    (it.kind === 'goal'
      ? `${PATH_GOALS[it.id]?.title} (${Math.min(state.goals?.[it.id] ?? 0, PATH_GOALS[it.id]?.need ?? 0)} / ${PATH_GOALS[it.id]?.need} ${PATH_GOALS[it.id]?.unit})`
      : it.kind === 'step'
      ? unitOf(it.id)?.title
      : it.kind === 'lesson'
        ? LESSONS.find((l) => l.id === it.id)?.title
        : it.kind === 'chapter'
          ? BOOK.find((c) => c.id === it.id)?.title
          : ENDGAMES.find((e) => e.id === it.id)?.title) ?? it.id;
  const href = (it: PathItem) => {
    if (it.kind === 'goal') return PATH_GOALS[it.id]?.href ?? '#/trenink';
    if (it.kind === 'step') {
      // první nesplněná úloha okruhu, jinak jeho první úloha
      const u = unitOf(it.id);
      return `#/prvni-kroky/${u?.tasks.find((t) => !((steps[t] ?? 0) > 0)) ?? u?.tasks[0] ?? ''}`;
    }
    return it.kind === 'lesson' ? `#/kurz/${it.id}` : it.kind === 'chapter' ? `#/knizka/${it.id}` : `#/trenink/koncovky/${it.id}`;
  };
  /** lekce, kterou kurz ještě nepustí (předchozí není splněná) */
  const locked = (it: PathItem) => it.kind === 'lesson' && !isUnlocked(LESSONS, it.id, course);
  /** obrázek zastávky na cestě do kopce (stupně 0–5) */
  const scene = (n: number) => `cesta-${Math.min(5, Math.max(0, n))}` as IllustrationName;
</script>

<section class="narrow cols path">
  <a class="back" href="#/trenink">← Trénink</a>
  <h1>Moje cesta</h1>
  <p class="muted">
    Od prvních tahů po strategii a techniku. Stupně 1–4 míchají taktiku, koncovky a čtení; stupeň je hotový, když máš splněné všechny jeho
    lekce a aspoň {Math.round(STAGE_DONE_SHARE * 100)} % položek.
  </p>

  <div class="card now" data-testid="path-now">
    <div class="scene" data-testid="path-scene"><Illustration name={scene(cur.stage.n)} size={150} decorative eager /></div>
    <p class="muted small">Teď pracuješ na</p>
    <h2>Stupeň {cur.stage.n}: {cur.stage.title}</h2>
    <progress max={cur.total} value={cur.done} aria-label="Hotovo {cur.done} z {cur.total}"></progress>
    <p class="small">Hotovo {cur.done} z {cur.total}.</p>
    {#if cur.next}
      <a class="button primary" href={href(cur.next)}>Na řadě: {title(cur.next)} →</a>
    {:else}
      <p>Všechno z cesty máš za sebou. Odtud vedou hlavně vlastní partie a jejich rozbor.</p>
    {/if}
    {#if byStrength && byStrength.n !== cur.stage.n}
      <p class="muted small strength" data-testid="path-strength">
        {#if byStrength.n > cur.stage.n}
          Podle odhadu síly (kolem {est.rating}) patříš spíš na stupeň {byStrength.n}. Nižší stupně můžeš projít rychle – testy lekcí ukážou, jestli v nich něco nechybí.
        {:else}
          Podle odhadu síly (kolem {est.rating}) je pro tebe stupeň {cur.stage.n} náročný. Neuškodí vrátit se k opakování stupně {byStrength.n}.
        {/if}
      </p>
    {/if}
  </div>

  {#each progress as p (p.stage.n)}
    <details class="card stage" open={p.stage.n === cur.stage.n}>
      <summary>
        <span class="num" class:done={p.complete}>{p.complete ? '✓' : p.stage.n}</span>
        <span class="head">
          <strong>Stupeň {p.stage.n}: {p.stage.title}</strong>
          <span class="muted small"
            >{p.stage.n === 0 ? (state.novice ? 'pro úplné začátečníky' : 'pro úplné začátečníky – přeskočeno, hrát už umíš') : `pro sílu ${p.stage.range[0]}–${p.stage.range[1]}`} · {p.done} / {p.total}</span
          >
        </span>
      </summary>
      {#if p.stage.n !== cur.stage.n}<div class="scene small"><Illustration name={scene(p.stage.n)} size={96} decorative /></div>{/if}
      <p class="muted small">{p.stage.goal}</p>
      <ul class="items">
        {#each p.stage.items as it (it.kind + it.id)}
          {@const done = itemDone(it, state)}
          <li>
            <a href={href(it)} class:done class:locked={locked(it)}>
              <span class="mark" aria-hidden="true">{#if done}✓{:else if locked(it)}<Icon name="lock" size={16} />{:else}○{/if}</span>
              <span class="t">{title(it)}</span>
              <span class="muted small kind">{KIND[it.kind]}{locked(it) ? ' · zatím zamčená' : ''}</span>
            </a>
          </li>
        {/each}
      </ul>
    </details>
  {/each}

  <p class="muted small">
    Stupeň 5 nemá lekce – jsou to výkonové cíle a splní se sám, jak hraješ a trénuješ. Běžná cvičení z Tréninku na cestě nejsou – ta ti vybírá denní plán podle toho, co ti v partiích utíká.
  </p>
</section>

<style>
  .scene {
    display: grid;
    justify-items: center;
    margin-block-end: 0.4rem;
  }
  .scene.small {
    margin-block: 0.3rem;
  }
  .path {
    display: grid;
    gap: 0.8rem;
  }
  .now h2 {
    margin: 0.1rem 0 0.4rem;
  }
  .now progress {
    width: 100%;
    accent-color: var(--accent);
  }
  .strength {
    margin-top: 0.6rem;
  }
  summary {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    cursor: pointer;
    min-block-size: 48px;
  }
  .num {
    flex: none;
    width: 2.1rem;
    height: 2.1rem;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-weight: 700;
    background: color-mix(in srgb, var(--muted) 18%, transparent);
  }
  .num.done {
    background: var(--good);
    color: #fff;
  }
  .head {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .items {
    list-style: none;
    padding: 0;
    margin: 0.4rem 0 0;
    display: grid;
    gap: 0.15rem;
  }
  .items a {
    display: grid;
    /* název se zalomí, popisek vpravo taky – při zvětšeném písmu se jinak řádek nevešel */
    grid-template-columns: 1.6rem minmax(0, 1fr) minmax(0, auto);
    align-items: center;
    gap: 0.4rem;
    min-block-size: 44px;
    padding: 0.2rem 0.3rem;
    border-radius: 0.5rem;
    color: inherit;
    text-decoration: none;
  }
  .items a.done .t {
    color: var(--muted);
  }
  .items a.done .mark {
    color: var(--good);
    font-weight: 700;
  }
  /* zamčená lekce je utlumená, ale popisek „zatím zamčená“ musí zůstat čitelný (v tmavém vzhledu měl kontrast 3,2) */
  /* (ve světlém vzhledu dávalo 0,6 kontrast 4,3 – těsně pod hranicí) */
  .items a.locked > :not(.kind) {
    opacity: 0.68;
  }
  .kind {
    text-align: right;
  }
</style>
