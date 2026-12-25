<script lang="ts">
  // The slim line at the top of the table during a run: lives, and the boss that's coming (or here).
  import { createEventDispatcher } from 'svelte';
  import { BOSSES, handsToBoss, type Run } from '../../../shared/run';
  import type { Player } from '../../../shared/types';
  import Lives from './Lives.svelte';

  export let run: Run;
  export let hand: number;
  export let player: Player;

  const dispatch = createEventDispatcher<{ open: void }>();
  $: away = handsToBoss(hand);
  $: boss = run.boss ? BOSSES[run.boss] : null;
  $: next = run.bosses[0] ? BOSSES[run.bosses[0]] : null;
</script>

<button type="button" class="strip" class:boss={!!boss} on:click={() => dispatch('open')}>
  <Lives {player} lives={run.lives} before={run.result?.before} />
  {#if boss}
    <span class="text"><strong>{boss.icon} {boss.name}</strong> <span class="more">{boss.twist}</span></span>
  {:else if next}
    <span class="text">{away === 1 ? 'Next hand' : `In ${away || 5} hands`}: <strong>{next.icon} {next.name}</strong></span>
  {/if}
</button>

<style>
  .strip {
    --life: min(1.5rem, 26px);
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    max-width: 100%;
    min-height: 1.9rem;
    padding: 0.1rem 0.75rem 0.1rem 0.4rem;
    border: 0;
    border-radius: 999px;
    background: rgba(4, 16, 27, 0.5);
    color: var(--on-felt-muted);
    font: inherit;
    font-size: min(0.9rem, 17px);
    line-height: 1.15;
    text-align: left;
    cursor: pointer;
  }
  .strip.boss {
    background: #4a3413;
    box-shadow: inset 0 0 0 1.5px #ffd36b;
    color: #ffe9b8;
  }
  strong {
    color: var(--on-felt);
    white-space: nowrap;
  }
  .boss strong {
    color: #ffd36b;
  }
  /* Its name is enough on a phone; the bid panel says which bids it rules out. */
  @media (max-width: 899px) {
    .more {
      display: none;
    }
  }
</style>
