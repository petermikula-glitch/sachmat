<script lang="ts">
  // „Jak častá je tahle chyba u hráčů tvé úrovně?“ – jedna věta k chybě nebo hrubé chybě v rozboru partie.
  // Podíl hráčů, kteří by zahráli stejný tah (a kolik jich najde ten nejlepší), odhaduje síť Maia pro
  // hráčovu vlastní úroveň. Když síť v zařízení není, ukáže se jen nabídka ke stažení – samo se nestahuje nic.
  //
  // Použití (stačí partie a rozbor zobrazeného tahu):
  //   <HumanShare startFen={game.startFen} moves={game.moves} review={viewReview} />
  import { maiaFailText } from '../lib/maiaFail';
  import CoachText from './CoachText.svelte';
  import type { MoveReview } from '../lib/coach';
  import { estimateRating } from '../lib/level';
  import { levelInput } from '../lib/profileData.svelte';
  import { humanShare, shareLevel, SHARE_DOWNLOAD_MB, type HumanShare } from '../lib/humanShare';
  import { share, prepareShare, acceptShare, declineShare, shareProbs } from '../lib/humanShareState.svelte';

  let {
    startFen,
    moves,
    review,
    ply,
    rating,
  }: {
    /** výchozí pozice partie */
    startFen: string;
    /** tahy partie v UCI (stačí po hodnocený tah včetně) */
    moves: string[];
    /** rozbor tahu; věta se ukazuje jen u chyb a hrubých chyb */
    review: Pick<MoveReview, 'ply' | 'uci' | 'cls' | 'bestUci' | 'bestSan'> | null | undefined;
    /** pořadí hodnoceného půltahu v partii, 1 = první (výchozí: review.ply; stejné jako „zobrazená pozice po n-tém tahu“) */
    ply?: number;
    /** rating, pro který se odhaduje (výchozí: hráčova odhadnutá úroveň z profilu) */
    rating?: number;
  } = $props();

  /** chyba, ke které věta patří – jen když rozbor opravdu sedí na tah v zápisu */
  const target = $derived.by(() => {
    if (!review || (review.cls !== 'mistake' && review.cls !== 'blunder')) return null;
    const n = ply ?? review.ply;
    if (!(n >= 1) || moves[n - 1] !== review.uci) return null;
    return { uci: review.uci, before: n - 1, best: { uci: review.bestUci, san: review.bestSan } };
  });
  const level = $derived.by(() => {
    if (rating !== undefined) return shareLevel(rating);
    const est = estimateRating(levelInput());
    return shareLevel(est.rating, est.confidence > 0);
  });

  let result = $state<HumanShare | null>(null);

  $effect(() => {
    if (target) prepareShare();
  });

  $effect(() => {
    const t = target;
    const { elo, who } = level;
    result = null;
    if (!t || share.phase !== 'ready') return;
    let current = true;
    shareProbs(startFen, moves.slice(0, t.before), elo)
      .then((probs) => {
        if (current) result = humanShare(probs, t.uci, t.best, who);
      })
      .catch(() => {
        /* síť zrovna neodpověděla – věta se prostě neukáže, zbytek rozboru na ní nestojí */
      });
    return () => {
      current = false;
    };
  });
</script>

{#if target}
  {#if share.phase === 'ready'}
    {#if result}
      <p class="human-share">
        <CoachText tag="span" text={result.bestText ? `${result.text} ${result.bestText}` : result.text} />
        <span class="muted note">{level.note}</span>
      </p>
    {/if}
  {:else if share.phase === 'offer'}
    <p class="human-share ask muted">
      <span>Jak častá je tahle chyba u {level.who}?</span>
      <button
        class="link"
        onclick={acceptShare}
        title="Síť Maia naučená na partiích lidí odhadne, kolik hráčů by táhlo stejně. Stáhne se jednou, pak funguje i bez připojení."
      >
        Stáhnout Maiu (asi {SHARE_DOWNLOAD_MB} MB)
      </button>
      <button class="link no" onclick={declineShare}>Teď ne</button>
    </p>
  {:else if share.phase === 'loading'}
    <p class="human-share muted" role="status">
      {share.progress > 0 && share.progress < 1 ? `Stahuji Maiu… ${Math.round(share.progress * 100)} %` : 'Připravuji Maiu…'}
    </p>
  {:else if share.phase === 'failed'}
    <p class="human-share ask muted" role="status">
      <span>{maiaFailText(share.failKind ?? 'net', 'share')}</span>
      <button class="link" onclick={acceptShare}>Zkusit znovu</button>
      <button class="link no" onclick={declineShare}>Teď ne</button>
    </p>
  {:else if share.phase === 'unsupported'}
    <p class="human-share muted" role="status">Tenhle prohlížeč síť Maia nespustí, odhad „jak častá je tahle chyba“ tu proto není.</p>
  {/if}
{/if}

<style>
  .human-share {
    margin: 0.35rem 0 0;
    font-size: var(--fs-sm);
    line-height: 1.4;
  }
  .ask {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 0.9rem;
  }
  .note {
    display: block;
    margin-top: 0.15rem;
    font-size: var(--fs-xs);
  }
  .no {
    color: var(--muted);
  }
</style>
