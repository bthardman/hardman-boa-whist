<script lang="ts">
  // The "your bid" panel shown in the middle of the table when it's your turn to bid. Everyone's
  // characters stay in view above it, with the bids they've made.
  import type { Player } from '../../shared/types';
  import type { BarredBid } from '../../shared/run';
  import BidSelector from './BidSelector.svelte';
  import { displayName } from '../../shared/players';
  import { getPlayerAvatarUrl } from '../avatarUtils';
  import { TRICKS_PER_ROUND, totalBids } from '../utils/gameUtils';
  import { createEventDispatcher, onDestroy } from 'svelte';
  import { registerErrorHandler } from '../utils/socketHandlers';
  import { showToast } from '../utils/toast';

  export let players: Player[];
  export let localPlayerId: string;
  /** Bids you can't make, and why. */
  export let barred: BarredBid[] = [];

  /** There's more on the screen than usual (The Run), so leave out what isn't needed on short screens. */
  export let tight = false;

  const dispatch = createEventDispatcher<{ bid: { bid: number } }>();
  let submitted = false;

  // If the server rejects the bid, unlock the keypad so a different number can be chosen.
  const stopListening = registerErrorHandler('bid_error', (message) => {
    submitted = false;
    showToast(message, 'error');
  });
  onDestroy(stopListening);

  $: others = players.filter((p) => p.playerId !== localPlayerId);
  $: total = totalBids(players);
  $: waiting = others.filter((p) => typeof p.bid !== 'number' && !p.bidHidden).length;
  $: secret = others.some((p) => p.bidHidden);
  $: bidMarkers = (() => {
    const markers: Record<number, { avatarUrl: string; label: string }[]> = {};
    for (const p of others) {
      if (typeof p.bid !== 'number') continue;
      (markers[p.bid] ??= []).push({ avatarUrl: getPlayerAvatarUrl(p), label: displayName(p) });
    }
    return markers;
  })();

  function onBid(e: CustomEvent<{ bid: number }>) {
    if (submitted) return;
    submitted = true;
    dispatch('bid', e.detail);
  }
</script>

<section class="sheet bid-panel" class:tight aria-labelledby="bid-title">
  <h2 id="bid-title">How many tricks will you win?</h2>
  <p class="context">
    {#if total === 0 && waiting === others.length}
      You're first to bid. There are {TRICKS_PER_ROUND} tricks this round.
    {:else if secret}
      The bids are secret{waiting ? `, with ${waiting} still to bid` : ''}.
    {:else}
      Bids so far add up to <strong class="num">{total}</strong> of {TRICKS_PER_ROUND} tricks{waiting ? `, with ${waiting} still to bid` : ''}.
    {/if}
  </p>

  <BidSelector forbidden={barred.map((b) => b.bid)} {bidMarkers} disabled={submitted} on:bid={onBid} />

  {#if barred.length > 1}
    <p class="rule">
      You can't bid {#each barred as { bid, why }, i (why)}{i ? ' or ' : ''}<strong class="num">{bid}</strong> ({why === 'total' ? `it would make ${TRICKS_PER_ROUND}` : why === 'zero' ? 'No Zeros' : 'same as last hand'}){/each}.
    </p>
  {/if}
  {#each barred.length === 1 ? barred : [] as { bid, why } (why)}
    <p class="rule">
      {#if why === 'total'}
        You're last, so you can't bid <strong class="num">{bid}</strong>: the bids can't add up to {TRICKS_PER_ROUND}.
      {:else if why === 'zero'}
        No Zeros: nobody can bid <strong class="num">0</strong> this hand.
      {:else}
        No Repeats: you bid <strong class="num">{bid}</strong> last hand.
      {/if}
    </p>
  {/each}
</section>

<style>
  .bid-panel {
    width: min(100%, 520px);
    padding: 1.2rem 1.2rem 1.1rem;
    text-align: center;
  }
  h2 {
    font-size: clamp(1.6rem, 6vw, 2.1rem);
  }
  .context {
    margin: 0.4rem 0 0.6rem;
    color: var(--ink-soft);
  }
  .context strong {
    color: var(--ink);
    font-size: 1.2em;
  }
  @media (min-width: 700px) and (min-height: 700px) {
    .bid-panel {
      width: min(100%, 640px);
      padding: 1.6rem 1.6rem 1.4rem;
    }
    h2 {
      font-size: 2.5rem;
    }
    .context {
      font-size: 1.15rem;
    }
  }
  @media (max-width: 520px) {
    .bid-panel h2 {
      font-size: min(1.45rem, 6.2vw);
    }
    .rule {
      font-size: 0.85rem;
      line-height: 1.3;
    }
  }
  .rule {
    margin: 0.85rem 0 0;
    padding: 0.55rem 0.75rem;
    border-radius: 10px;
    background: var(--heart-soft);
    color: #8f1d2c;
    font-size: 0.92rem;
    text-align: left;
  }
  /*
   * Screens under 900px tall (phones, landscape tablets and laptops): tighter spacing so the panel
   * fits between everyone's faces and the hand.
   */
  @media (max-height: 899px) {
    .bid-panel {
      width: min(100%, 720px);
      padding: 0.9rem 1.2rem;
    }
    h2 {
      font-size: 1.6rem;
    }
    .context {
      margin: 0.2rem 0 0.7rem;
      font-size: 1rem;
    }
    .rule {
      margin-top: 0.6rem;
      padding: 0.4rem 0.7rem;
    }
  }
  /* The markers above the numbers already show who's bid what. */
  @media (max-height: 700px) {
    .tight {
      padding: 0.5rem 0.7rem 0.6rem;
    }
    .tight h2 {
      font-size: min(1.45rem, 22px);
    }
    .tight .context {
      display: none;
    }
    .tight .rule {
      margin-top: 0.4rem;
      padding: 0.25rem 0.5rem;
      font-size: min(0.85rem, 15px);
      line-height: 1.2;
    }
  }
  /* Sideways phones. */
  @media (max-height: 520px) {
    .bid-panel {
      padding: 0.35rem 0.8rem 0.5rem;
    }
    .bid-panel :global(.key) {
      min-height: 44px;
    }
    .bid-panel h2 {
      font-size: min(1.15rem, 3.4vw);
    }
    .context {
      margin: 0;
      font-size: 0.85rem;
    }
    .rule {
      margin-top: 0.4rem;
      padding: 0.25rem 0.5rem;
      font-size: 0.8rem;
      line-height: 1.25;
    }
  }
</style>
