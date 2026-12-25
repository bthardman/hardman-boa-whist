<script lang="ts">
  // The run so far: lives, your charms and what they do, and the next boss. Opened from the strip.
  import { createEventDispatcher } from 'svelte';
  import { BOSSES, CHARMS, MAX_LIVES, handsToBoss, type Run } from '../../../shared/run';
  import type { Player } from '../../../shared/types';
  import Icon from '../ui/Icon.svelte';
  import Lives from './Lives.svelte';

  export let run: Run;
  export let hand: number;
  export let player: Player;

  const dispatch = createEventDispatcher<{ close: void }>();
  const close = () => dispatch('close');
  $: away = handsToBoss(hand);
  $: boss = BOSSES[run.boss ?? run.bosses[0]];
</script>

<svelte:window on:keydown={(e) => e.key === 'Escape' && close()} />

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="run-title">
  <button class="overlay-dismiss" type="button" aria-label="Close" on:click={close}></button>
  <div class="sheet">
    <header>
      <h3 id="run-title">The Run: hand {hand}</h3>
      <button class="close" type="button" aria-label="Close" on:click={close}><Icon name="close" /></button>
    </header>
    <div class="lives"><Lives {player} lives={run.lives} /><span>{run.lives} of {MAX_LIVES} lives. Miss your bid and you lose one, unless everybody missed.</span></div>
    <dl>
      <div>
        <dt><span aria-hidden="true">{boss.icon}</span> {boss.name}</dt>
        <dd><strong>{run.boss ? 'Boss this hand' : away === 1 ? 'Boss next hand' : `Boss in ${away || 5} hands`}.</strong> {boss.twist} Make your bid to get a life back.</dd>
      </div>
      {#each run.charms as c (c.id)}
        <div class:used={c.used}>
          <dt><span aria-hidden="true">{CHARMS[c.id].icon}</span> {CHARMS[c.id].name}</dt>
          <dd>{CHARMS[c.id].does} {c.used ? 'Used: it comes back after the next boss hand.' : ''}</dd>
        </div>
      {:else}
        <div><dt>No charms yet</dt><dd>You pick your first after hand 2.</dd></div>
      {/each}
    </dl>
  </div>
</div>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .close {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--ink-soft);
    cursor: pointer;
  }
  .lives {
    --life: 34px;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    margin: 0.5rem 0 0.8rem;
    color: var(--ink-soft);
    line-height: 1.25;
  }
  dl {
    display: grid;
    gap: 8px;
    margin: 0;
  }
  dl > div {
    padding: 0.6rem 0.8rem;
    border-radius: 12px;
    background: white;
  }
  dt {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.2rem;
    line-height: 1.1;
  }
  dd {
    margin: 0.15rem 0 0;
    color: var(--ink-soft);
    line-height: 1.3;
  }
  @media (max-height: 800px) {
    .overlay {
      padding: 6px 12px;
    }
    .sheet {
      max-height: calc(100dvh - 12px);
      padding: 0.8rem 1rem;
    }
    .lives {
      --life: 28px;
      margin: 0.3rem 0 0.6rem;
    }
    .lives span,
    dd {
      font-size: min(1rem, 16px);
      line-height: 1.22;
    }
    dt {
      font-size: min(1.2rem, 20px);
    }
  }
  @media (max-height: 520px) {
    .sheet {
      width: min(100%, 800px);
    }
    dl {
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    }
    dl > div {
      padding: 0.5rem 0.7rem;
    }
  }
  .used dt {
    opacity: 0.55;
  }
</style>
