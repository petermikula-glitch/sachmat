<script lang="ts">
  // „Co hrají hráči tvé úrovně“: odpovědi soupeřů v kritických místech repertoáru podle partií
  // hráčů podobné síly (otevřená databáze Lichess) a „pasti“, na které soupeři té síly často skočí.
  // Kniha se stahuje až tady (není v instalaci aplikace) – bez sítě se ukáže, co se dá.
  import { Chess } from 'chess.js';
  import type { RepLine, Repertoire } from '../content/repertoire';
  import { loadBook } from '../lib/human';
  import { BANDS, criticalPoints, czLine, findTraps, hasResults, levelBand, pct, type LevelBook, type Trap } from '../lib/levelBook';
  import { editorLink } from '../lib/repcustom';
  import { estimateRating } from '../lib/level';
  import { levelInput } from '../lib/profileData.svelte';
  import { engine } from '../lib/engine';
  import { winPct } from '../lib/chessutil';
  import Illustration from './Illustration.svelte';

  interface Props {
    rep: Repertoire;
    /** varianty, proti kterým se kontroluje pokrytí (repertoáry, které se učíš, a Moje varianty) */
    cover: RepLine[];
  }
  let { rep, cover }: Props = $props();

  const myRating = estimateRating(levelInput()).rating;
  let band = $state<number>(levelBand(myRating));
  let book = $state<LevelBook | null>(null);
  let status = $state<'loading' | 'ok' | 'offline'>('loading');
  /** „Zkusit znovu“ po nepovedeném stažení */
  let attempt = $state(0);

  $effect(() => {
    const b = band;
    void attempt;
    status = 'loading';
    let stale = false;
    void loadBook(b).then((data) => {
      if (stale) return;
      book = data as LevelBook | null;
      status = data ? 'ok' : 'offline';
    });
    return () => (stale = true);
  });

  // varianty repertoáru můžou být za obě barvy (Moje varianty) – každou barvu bereme zvlášť
  const sides = $derived([...new Set(rep.lines.map((l) => l.side))]);
  const data = $derived.by(() => {
    if (!book) return [];
    return sides.map((side) => ({
      side,
      points: criticalPoints(book!, rep.lines, side, 8, [...rep.lines, ...cover]),
      traps: findTraps(book!, rep.lines, side, 5, [...rep.lines, ...cover]),
    }));
  });
  const results = $derived(!!book && hasResults(book));

  const where = (path: string[]) => (path.length ? `Po ${czLine(path)}` : 'Na začátku partie');
  const reply = (path: string[], san: string) => czLine([san], path.length);

  // ---------- pasti: odpověď na požádání, ověření motorem na požádání ----------
  let shown = $state<Record<string, boolean>>({});
  let check = $state<Record<string, string>>({});
  const trapKey = (t: Trap) => [...t.path, t.reply.san].join(' ');

  function fenAfter(sans: string[]): string {
    const c = new Chess();
    for (const s of sans) c.move(s);
    return c.fen();
  }

  async function verify(t: Trap, side: 'w' | 'b') {
    const k = trapKey(t);
    check = { ...check, [k]: 'Počítám…' };
    try {
      // malá hloubka: jde jen o hrubé ověření, ne o rozbor
      const before = await engine.analyse(fenAfter(t.path), { depth: 12 });
      const after = await engine.analyse(fenAfter([...t.path, t.reply.san]), { depth: 12 });
      if (!before.lines[0] || !after.lines[0]) throw new Error('engine');
      const opp = side === 'w' ? 'b' : 'w';
      const drop = winPct(before.lines[0].score, opp) - winPct(after.lines[0].score, opp);
      const d = Math.round(drop);
      check = {
        ...check,
        [k]:
          drop >= 20
            ? `Motor (hloubka 12): je to chyba – soupeř tím ztratí asi ${d} % šance na výhru.`
            : drop >= 8
              ? `Motor (hloubka 12): nepřesnost – soupeř tím ztratí asi ${d} % šance na výhru.`
              : 'Motor (hloubka 12) ho za chybu nepovažuje. Soupeři té síly se po něm ale statisticky hraje hůř – pozice je pro ně záludná.',
      };
    } catch {
      check = { ...check, [k]: 'Motor teď není k dispozici – zkus to za chvíli znovu.' };
    }
  }

  /** Kde past trénovat: varianta z repertoáru, nebo editor s předvyplněnou odpovědí. */
  function trainLink(t: Trap, side: 'w' | 'b'): { href: string; label: string } {
    if (t.lineId) {
      const repId = rep.lines.some((l) => l.id === t.lineId) ? rep.id : null;
      if (repId) return { href: `#/trenink/repertoar/${repId}?varianta=${encodeURIComponent(t.lineId)}`, label: 'Trénovat na šachovnici →' };
    }
    const uci = [...t.uci, t.reply.uci, ...(t.answer ? [t.answer.uci] : [])];
    return { href: editorLink({ uci, side, from: t.answer ? undefined : 'odchylka' }), label: t.answer ? 'Přidat do repertoáru a trénovat →' : 'Přidat odpověď do repertoáru' };
  }
</script>

<section class="level">
  <p class="muted small">
    Podle partií z otevřené databáze Lichess (hry na čas delší než bullet). Tvůj odhad síly je kolem {myRating}, proto
    ukazuju partie hráčů kolem {band}.
  </p>
  <div class="bands" role="group" aria-label="Síla hráčů ve statistice">
    {#each BANDS as b}
      <button class:primary={b === band} aria-pressed={b === band} onclick={() => (band = b)}>{b}</button>
    {/each}
  </div>

  {#if status === 'loading'}
    <p class="muted" role="status">Načítám statistiku partií…</p>
  {:else if status === 'offline'}
    <div class="card offline" role="status">
      <Illustration name="offline" size={80} decorative />
      <div>
        <strong>Statistiku se nepodařilo stáhnout.</strong>
        <p class="muted small">Nejspíš jsi bez připojení. Statistika se stahuje až při prvním otevření, pak už funguje i offline.</p>
        <button class="primary" onclick={() => attempt++}>Zkusit znovu</button>
      </div>
    </div>
  {:else}
    {#each data as d (d.side)}
      {#if sides.length > 1}<h3>Varianty za {d.side === 'w' ? 'bílého' : 'černého'}</h3>{/if}
      {#if !d.points.length}
        <p class="muted small">V partiích hráčů kolem {band} se do pozic z těchhle variant dostane málo partií – statistika by nic neřekla.</p>
      {/if}
      {#each d.points as p (p.path.join(' '))}
        <div class="card point">
          <strong>{where(p.path)}</strong>
          <span class="muted small">{p.total.toLocaleString('cs-CZ')} partií{#if p.score !== null} · ty pak celkem uhraješ {pct(p.score)}{/if}</span>
          <ul class="replies">
            {#each p.replies as r (r.san)}
              <li class:missing={!r.covered && p.uncovered.includes(r)}>
                <span class="mv">{reply(p.path, r.san)}</span>
                <span class="bar" aria-hidden="true"><span style="width: {Math.max(2, Math.round(r.share * 100))}%"></span></span>
                <span class="share">{pct(r.share)}</span>
                {#if r.score !== null}<span class="score muted small" title="Kolik pak uhraje tvoje strana">ty {pct(r.score)}</span>{/if}
                {#if r.covered}
                  <span class="ok small">✓ v repertoáru</span>
                {:else if p.uncovered.includes(r)}
                  <span class="warn small">Tohle v repertoáru nemáš – přidej odpověď.</span>
                  <a class="button answer" href={editorLink({ uci: [...p.uci, r.uci], side: d.side, from: 'odchylka' })}>Přidat odpověď do repertoáru</a>
                {/if}
              </li>
            {/each}
          </ul>
          {#if p.otherShare >= 0.01}<span class="muted small">ostatní tahy: {pct(p.otherShare)}</span>{/if}
        </div>
      {/each}

      <h2 class="traps">Pasti na tvé úrovni</h2>
      {#if !results}
        <p class="muted small">Stažená statistika neobsahuje výsledky partií, takže pasti poznat nejde. Zkus to znovu, až budeš online.</p>
      {:else if !d.traps.length}
        <p class="muted small">V těchhle variantách jsem nenašel častý tah soupeře, po kterém by tvoje strana statisticky skórovala výrazně líp.</p>
      {:else}
        <p class="muted small">
          Tahy, které hraje hodně soupeřů tvé síly, ale v jejich partiích pak tvoje strana skóruje výrazně líp. Je to statistika
          z partií, ne rozbor motorem – ten si můžeš u každé pasti pustit.
        </p>
        {#each d.traps as t (trapKey(t))}
          {@const k = trapKey(t)}
          {@const link = trainLink(t, d.side)}
          <div class="card trap">
            <p>
              {where(t.path)} hraje <strong>{pct(t.reply.share)}</strong> soupeřů <strong>{reply(t.path, t.reply.san)}</strong> – víš, co dál?
            </p>
            <p class="muted small">
              Statisticky se jim po něm nedaří: v {t.reply.n.toLocaleString('cs-CZ')} partiích hráčů kolem {band} pak tvoje strana uhraje {pct(t.reply.score ?? 0)},
              po ostatních tazích {pct(t.othersScore)}.
            </p>
            {#if shown[k]}
              {#if t.answer}
                <p>
                  {t.answer.fromRep ? 'V repertoáru hraješ' : 'Nejúspěšnější častá odpověď:'}
                  <strong>{reply([...t.path, t.reply.san], t.answer.san)}</strong>{#if t.answer.score !== null && t.answer.n}<span class="muted small"> (v {t.answer.n.toLocaleString('cs-CZ')} partiích tvoje strana uhraje {pct(t.answer.score)})</span>{/if}
                </p>
              {:else}
                <p class="muted small">Na odpověď je v partiích tvé úrovně málo dat. Zkus ji najít sám na šachovnici.</p>
              {/if}
            {/if}
            <div class="row">
              {#if !shown[k]}<button onclick={() => (shown = { ...shown, [k]: true })}>Ukaž odpověď</button>{/if}
              <a class="button primary" href={link.href}>{link.label}</a>
              {#if !check[k]}<button class="link" onclick={() => verify(t, d.side)}>Ověřit motorem</button>{/if}
            </div>
            {#if check[k]}<p class="small" role="status">{check[k]}</p>{/if}
          </div>
        {/each}
      {/if}
    {/each}
  {/if}
</section>

<style>
  .offline {
    display: flex;
    align-items: center;
    gap: 0.9rem;
  }
  .offline p {
    margin: 0.2rem 0 0.5rem;
  }
  .level {
    display: grid;
    gap: 0.6rem;
  }
  .bands {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .point,
  .trap {
    display: grid;
    gap: 0.3rem;
  }
  .trap p {
    margin: 0;
  }
  .replies {
    list-style: none;
    padding: 0;
    margin: 0.2rem 0 0;
    display: grid;
    gap: 0.35rem;
  }
  .replies li {
    display: grid;
    grid-template-columns: 4.6rem 1fr 3rem auto;
    align-items: center;
    gap: 0.4rem;
  }
  .replies li > .ok,
  .replies li > .warn,
  .replies li > .answer {
    grid-column: 1 / -1;
  }
  .replies li > .ok {
    grid-column: 2 / -1;
  }
  .missing .mv {
    color: var(--bad);
  }
  .mv {
    font-weight: 600;
    white-space: nowrap;
  }
  .bar {
    height: 0.55rem;
    border-radius: 0.3rem;
    background: color-mix(in srgb, var(--accent) 15%, transparent);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .share {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .ok {
    color: var(--good);
  }
  .warn {
    color: var(--bad);
  }
  .answer {
    justify-self: start;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .small {
    font-size: var(--fs-sm);
  }
  h2.traps {
    margin: 0.8rem 0 0;
    font-size: var(--fs-md);
  }
  h3 {
    margin: 0.6rem 0 0;
    font-size: var(--fs-base);
  }
</style>
