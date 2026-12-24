<script lang="ts">
  // The "your bid" panel shown in the middle of the table when it's your turn to bid. Everyone's
  // characters stay in view above it, with the bids they've made.
  import type { Player } from '../../shared/types';
  import BidSelector from './BidSelector.svelte';
  import { displayName } from '../../shared/players';
  import { getPlayerAvatarUrl } from '../avatarUtils';
  import { TRICKS_PER_ROUND, totalBids } from '../utils/gameUtils';
  import { createEventDispatcher, onDestroy } from 'svelte';
  import { registerErrorHandler } from '../utils/socketHandlers';
  import { showToast } from '../utils/toast';

  export let players: Player[];
  export let localPlayerId: string;
  export let forbiddenBid: number | null;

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
  $: waiting = others.filter((p) => typeof p.bid !== 'number').length;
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

<section class="sheet bid-panel" aria-labelledby="bid-title">
  <h2 id="bid-title">How many tricks will you win?</h2>
  <p class="context">
    {#if total === 0 && waiting === others.length}
      You're first to bid. There are {TRICKS_PER_ROUND} tricks this round.
    {:else}
      Bids so far add up to <strong class="num">{total}</strong> of {TRICKS_PER_ROUND} tricks{waiting ? `, with ${waiting} still to bid` : ''}.
    {/if}
  </p>

  <BidSelector forbidden={forbiddenBid} {bidMarkers} disabled={submitted} on:bid={onBid} />

  {#if forbiddenBid !== null}
    <p class="rule">
      You're last, so you can't bid <strong class="num">{forbiddenBid}</strong>: the bids can't add up to {TRICKS_PER_ROUND}.
    </p>
  {/if}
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
