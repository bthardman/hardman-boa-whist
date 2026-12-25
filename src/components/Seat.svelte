<script lang="ts">
  // You, beside your hand: your character, your name, and how your bid is going.
  import { createEventDispatcher } from 'svelte';
  import type { Player } from '../../shared/types';
  import { getPlayerHeadUrl } from '../avatarUtils';
  import { avatarFrame } from '../utils/avatarFrame';
  import { jump as hop, type Saying } from '../utils/characterMotion';
  import Bubble from './Bubble.svelte';
  import Figure from './Figure.svelte';
  import Tally from './Tally.svelte';

  export let player: Player;
  export let active = false;
  /** Brief highlight after taking a trick. */
  export let justWon = false;
  export let trouble = false;
  export let showTricks = true;
  /** Short of space: "1/2" instead of "Won 1 of 2". */
  export let compact = false;
  /** Already played this trick (or already bid). */
  export let done = false;
  export let armOut: 'left' | 'right' | null = null;
  export let cheering = false;
  /** A reaction to show in a speech bubble, if any. */
  export let emote: Saying | null = null;

  const dispatch = createEventDispatcher<{ tally: void; portrait: void }>();
  let button: HTMLElement;
  export const jump = (size?: number): void => hop(button, size);
</script>

<div class="seat" class:active class:just-won={justWon} class:done data-seat-id={player.playerId}>
  <div class="portrait">
    <button type="button" class="portrait-btn" aria-label="Send a reaction" bind:this={button} on:click={() => dispatch('portrait')}>
      <Figure head={getPlayerHeadUrl(player, $avatarFrame)} {armOut} {cheering} />
    </button>
    {#if emote}
      {#key emote.id}<div class="says"><Bubble emoji={emote.emoji} text={emote.text} tail="down" /></div>{/key}
    {/if}
  </div>
  <div class="meta">
    <div class="name">You</div>
    <Tally {player} {showTricks} {trouble} {compact} on:open={() => dispatch('tally')} />
  </div>
</div>

<style>
  .seat {
    --w: var(--seat-avatar, 56px);
    display: flex;
    align-items: center;
    gap: 0.7rem;
    min-width: 0;
    color: var(--on-felt);
  }
  .portrait {
    position: relative;
  }
  /* A glow behind your head when it's your go, or you've just won the trick. */
  .portrait::before {
    content: '';
    position: absolute;
    left: 50%;
    top: calc(var(--w) * 0.48);
    width: calc(var(--w) * 1.9);
    height: calc(var(--w) * 1.9);
    border-radius: 50%;
    background: radial-gradient(closest-side, var(--glow, transparent), transparent);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .active .portrait {
    --glow: rgba(143, 221, 251, 0.75);
  }
  .just-won .portrait {
    --glow: rgba(255, 211, 107, 0.85);
  }
  .portrait-btn {
    position: relative;
    display: block;
    padding: 0;
    border: 0;
    background: none;
    transform-origin: 50% 100%;
    cursor: pointer;
  }
  .done :global(.figure) {
    filter: grayscale(0.7) brightness(0.78);
  }
  .says {
    position: absolute;
    z-index: 40;
    left: 50%;
    bottom: calc(100% + 8px);
    transform: translateX(-50%);
  }
  .meta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.2rem;
    min-width: 0;
  }
  .name {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: var(--seat-name, 1.1rem);
    line-height: 1;
  }
  .active .name {
    color: var(--ice);
  }
</style>
