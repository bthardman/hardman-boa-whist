<script lang="ts">
  // Someone's bid, and how they're getting on with it. While tricks are being played, tapping it
  // shows the ones they've won.
  import { createEventDispatcher } from 'svelte';
  import type { Player } from '../../shared/types';
  import { displayName } from '../../shared/players';

  export let player: Player;
  export let showTricks = true;
  /** The bid can no longer be made. */
  export let trouble = false;
  /** Tight spaces (many players on a phone): "1/2" instead of "Won 1 of 2". */
  export let compact = false;
  /** They're choosing a bid. */
  export let thinking = false;

  /** Say so if they haven't bid yet. */
  export let waiting = false;

  const dispatch = createEventDispatcher<{ open: void }>();

  $: bid = player.bid ?? 0;
  $: won = player.tricksWon ?? 0;
  // One pip per trick bid; extra red pips for tricks taken beyond the bid.
  $: pips = Array.from({ length: Math.max(bid, won) }, (_, i) => (i < Math.min(won, bid) ? 'won' : i < bid ? 'open' : 'over'));
  $: showPips = pips.length > 0 && pips.length <= (compact ? 2 : 5);
</script>

{#if player.bidHidden}
  <button type="button" class="tally" disabled={!showTricks} aria-label="{displayName(player)}: secret bid{showTricks ? `, won ${won}. Show tricks won` : ''}" on:click={() => dispatch('open')}>
    <span class="count num">{#if showTricks}{#if !compact}<span class="of">Won</span> {/if}{won}<span class="of">{compact ? '/' : ' of '}</span>?{:else}<span class="of">Bid</span> ?{/if}</span>
  </button>
{:else if typeof player.bid !== 'number'}
  {#if thinking}
    <div class="thinking" aria-hidden="true"><i></i><i></i><i></i></div>
  {:else if waiting}
    <div class="tally yet">To bid</div>
  {/if}
{:else if !showTricks}
  <div class="tally"><span class="count num"><span class="of">Bid</span> {bid}</span></div>
{:else}
  <button type="button" class="tally" class:trouble aria-label="{displayName(player)}: won {won} of {bid} bid. Show tricks won" on:click={() => dispatch('open')}>
    {#if compact}
      <span class="count num">{won}<span class="of">/{bid}</span></span>
    {:else if bid === 0}
      <span class="count num"><span class="of">Bid</span> 0<span class="of">, won</span> {won}</span>
    {:else}
      <span class="count num"><span class="of">Won</span> {won} <span class="of">of</span> {bid}</span>
    {/if}
    {#if showPips}
      <span class="pips">{#each pips as pip}<i class={pip}></i>{/each}</span>
    {/if}
  </button>
{/if}

<style>
  .tally {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    max-width: 100%;
    height: 1.55rem;
    padding: 0 0.55rem;
    border: 0;
    border-radius: 999px;
    background: rgba(4, 16, 27, 0.62);
    color: var(--on-felt);
    font: inherit;
    pointer-events: auto;
  }
  button.tally {
    position: relative;
    cursor: pointer;
  }
  /* Easier to hit than it looks. */
  button.tally::after {
    content: '';
    position: absolute;
    inset: -8px -6px;
  }
  button.tally:hover {
    background: rgba(4, 16, 27, 0.85);
  }
  .yet {
    background: none;
    color: var(--on-felt-muted);
    font-size: 0.95rem;
    white-space: nowrap;
  }
  .count {
    font-size: var(--seat-tally, 1.1rem);
    line-height: 1.2;
    white-space: nowrap;
  }
  .of {
    color: var(--on-felt-muted);
    font-weight: 600;
  }
  .pips {
    display: flex;
    gap: 3px;
  }
  .pips i {
    display: block;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
  }
  .pips .won {
    background: var(--ice);
  }
  .pips .open {
    box-shadow: inset 0 0 0 1.5px rgba(234, 244, 251, 0.6);
  }
  .pips .over {
    background: var(--heart);
  }
  .tally.trouble {
    background: #5b2334;
    box-shadow: inset 0 0 0 1px rgba(226, 56, 77, 0.8);
  }
  .tally.trouble .open {
    box-shadow: inset 0 0 0 1.5px var(--heart);
  }
  .thinking {
    display: flex;
    gap: 4px;
    height: 1.55rem;
    align-items: center;
  }
  .thinking i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ice);
    animation: think 1.2s infinite ease-in-out;
  }
  .thinking i:nth-child(2) {
    animation-delay: 0.15s;
  }
  .thinking i:nth-child(3) {
    animation-delay: 0.3s;
  }
  @keyframes think {
    0%,
    80%,
    100% {
      opacity: 0.25;
      transform: translateY(0);
    }
    40% {
      opacity: 1;
      transform: translateY(-3px);
    }
  }
</style>
