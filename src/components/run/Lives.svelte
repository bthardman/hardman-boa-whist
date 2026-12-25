<script lang="ts">
  // Lives left in a run, as small copies of your own character's head. Losing one, it falls off.
  import { MAX_LIVES } from '../../../shared/run';
  import type { Player } from '../../../shared/types';
  import { getPlayerHeadUrl } from '../../avatarUtils';

  export let player: Player;
  export let lives: number;
  /** Lives before the hand, to show the one that went or came back. */
  export let before = lives;
</script>

<span class="lives" role="img" aria-label="{lives} of {MAX_LIVES} lives left">
  {#each Array(MAX_LIVES) as _, i}
    <span class="life" class:gone={i >= lives} class:falls={i >= lives && i < before} class:back={i < lives && i >= before}>
      <img class="spent" src={getPlayerHeadUrl(player)} alt="" />
      <img class="head" src={getPlayerHeadUrl(player)} alt="" />
    </span>
  {/each}
</span>

<style>
  .lives {
    display: inline-flex;
    flex: 0 0 auto;
    gap: calc(var(--life, 26px) * 0.12);
  }
  .life {
    position: relative;
    width: var(--life, 26px);
    height: var(--life, 26px);
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .spent {
    filter: grayscale(1) brightness(0.5);
    opacity: 0.35;
  }
  .gone .head {
    visibility: hidden;
  }
  .falls .head {
    visibility: visible;
    animation: fall 1100ms 350ms ease-in both;
  }
  .back .head {
    animation: back 600ms 350ms var(--ease-out) both;
  }
  @keyframes fall {
    20% {
      transform: translateY(-25%) rotate(-12deg);
      opacity: 1;
    }
    to {
      transform: translateY(130%) rotate(110deg);
      opacity: 0;
    }
  }
  @keyframes back {
    from {
      transform: scale(0);
    }
    60% {
      transform: scale(1.3);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .falls .head {
      visibility: hidden;
      animation: none;
    }
    .back .head {
      animation: none;
    }
  }
</style>
