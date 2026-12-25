<script lang="ts">
  // After each hand of a run: how it went, and sometimes a charm to pick.
  import { createEventDispatcher } from 'svelte';
  import { BOSSES, CHARMS, MAX_CHARMS, getsHarderAfter, type CharmId, type Run } from '../../../shared/run';
  import type { Player } from '../../../shared/types';
  import Icon from '../ui/Icon.svelte';
  import Lives from './Lives.svelte';

  export let run: Run;
  export let player: Player;
  export let secondsLeft: number;

  const dispatch = createEventDispatcher<{ leave: void; deal: void; pick: { charm: CharmId | null; drop?: CharmId } }>();
  $: result = run.result;
  $: boss = result?.boss ? BOSSES[result.boss] : null;
  $: full = run.charms.length >= MAX_CHARMS;
  /** Hands are full: this one, once they've said which to give up. */
  let wanted: CharmId | null = null;
  function pick(charm: CharmId) {
    if (full) wanted = charm;
    else dispatch('pick', { charm });
  }
  $: title = !result ? '' : result.made ? (boss ? `You beat ${boss.name}!` : 'You made it!') : `Missed by ${Math.abs(result.bid - result.won)}`;
  $: outcome = !result
    ? ''
    : result.savedBy === 'wiggle'
      ? 'Wiggle Room covered the one you were out by.'
      : result.savedBy === 'shield'
        ? 'Boss Shield saved your life.'
        : result.savedBy === 'nobody'
          ? 'Nobody else made their bid either, so you keep your life.'
        : result.after > result.before
          ? 'You get a life back.'
          : '';
</script>

{#if result}
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="hand-title">
    <div class="sheet over" class:picking={!!run.offer}>
      <button class="leave" type="button" aria-label="Leave or end the run" on:click={() => dispatch('leave')}><Icon name="close" /></button>
      <div class="how">
        <h2 id="hand-title" class:missed={!result.made}>{title}</h2>
        <p>You bid <strong class="num">{result.bid}</strong> and won <strong class="num">{result.won}</strong>. {outcome}</p>
        <Lives {player} lives={result.after} before={result.before} />
        {#if getsHarderAfter(result.hand)}<p class="harder">The computers get better from here.</p>{/if}
      </div>
      {#if run.offer}
        <div class="choose">
          {#if wanted}
            <h3>Swap which one for {CHARMS[wanted].name}?</h3>
          {:else}
            <h3>{full ? 'Swap a charm?' : 'Pick a charm'}</h3>
            {#if run.charms.length}<p class="have">You have {run.charms.map((c) => CHARMS[c.id].name).join(' and ')}.</p>{/if}
          {/if}
          <div class="cards">
            {#each wanted ? run.charms.map((c) => c.id) : run.offer as id (id)}
              <button type="button" class="charm" on:click={() => (wanted ? dispatch('pick', { charm: wanted, drop: id }) : pick(id))}>
                <span class="icon" aria-hidden="true">{CHARMS[id].icon}</span>
                <span class="words"><strong>{CHARMS[id].name}</strong><span>{CHARMS[id].does}</span></span>
              </button>
            {/each}
          </div>
          {#if wanted}
            <button type="button" class="btn btn-ghost btn-block" on:click={() => (wanted = null)}>Back</button>
          {:else if full}
            <button type="button" class="btn btn-ghost btn-block" on:click={() => dispatch('pick', { charm: null })}>Keep both</button>
          {/if}
        </div>
      {:else}
        <div class="go">
          <button class="btn btn-primary btn-block" type="button" on:click={() => dispatch('deal')}>Deal hand {result.hand + 1}</button>
          <p class="countdown">Dealing automatically in <span class="num">{secondsLeft}</span>s</p>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .over {
    --life: 46px;
    width: min(100%, 460px);
    text-align: center;
  }
  .how {
    display: grid;
    justify-items: center;
    gap: 0.55rem;
  }
  /* In the corner, over the edge of the title's space, so it takes no room of its own. */
  .leave {
    position: absolute;
    z-index: 1;
    top: 4px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--ink-soft);
    cursor: pointer;
  }
  h2 {
    padding: 0 26px;
  }
  h2.missed {
    color: #a5202f;
  }
  p {
    margin: 0;
    color: var(--ink-soft);
    line-height: 1.3;
  }
  p strong {
    color: var(--ink);
    font-size: 1.15em;
  }
  .harder {
    padding: 0.25rem 0.8rem;
    border-radius: 999px;
    background: #fff3d1;
    color: #6d4c00;
    font-weight: 600;
    font-size: 0.95rem;
  }
  .go {
    margin-top: 1.1rem;
  }
  .countdown {
    margin-top: 0.6rem;
    font-size: 0.9rem;
  }
  .choose {
    margin-top: 1rem;
    padding-top: 0.9rem;
    border-top: 1px solid var(--paper-line);
  }
  .have {
    margin-top: 0.25rem;
    font-size: 0.95rem;
  }
  .cards {
    display: grid;
    gap: 8px;
    margin: 0.6rem 0;
  }
  .charm {
    display: grid;
    grid-template-columns: 2.6rem 1fr;
    align-items: center;
    gap: 0.6rem;
    padding: 0.55rem 0.8rem 0.55rem 0.6rem;
    border: 0;
    border-radius: 14px;
    background: white;
    box-shadow:
      inset 0 0 0 1.5px var(--paper-line),
      0 3px 0 #c9d6e2;
    color: var(--ink);
    font: inherit;
    line-height: 1.2;
    text-align: left;
    cursor: pointer;
  }
  .charm:hover {
    box-shadow:
      inset 0 0 0 2px var(--ice-strong),
      0 3px 0 #c9d6e2;
  }
  .charm:active {
    transform: translateY(3px);
  }
  .icon {
    font-size: 1.9rem;
    line-height: 1;
    text-align: center;
  }
  .words {
    display: grid;
    gap: 0.1rem;
  }
  .words strong {
    font-family: var(--font-display);
    font-size: 1.3rem;
    line-height: 1;
  }
  .words span {
    color: var(--ink-soft);
    font-size: 0.95rem;
  }
  @media (max-height: 800px) {
    .overlay {
      padding: 6px 12px;
    }
    .over {
      --life: 34px;
      max-height: calc(100dvh - 12px);
      padding: min(1rem, 14px) 1rem;
    }
    .how {
      gap: 0.35rem;
    }
    .over h2 {
      font-size: min(2.1rem, 32px);
    }
    .over h3 {
      font-size: min(1.6rem, 24px);
    }
    .how p,
    .have,
    .words span {
      font-size: min(0.95rem, 15.5px);
      line-height: 1.2;
    }
    .words strong {
      font-size: min(1.3rem, 21px);
    }
    .charm {
      grid-template-columns: 32px 1fr;
      gap: 0.5rem;
      padding: 0.4rem 0.7rem;
    }
    .icon {
      font-size: min(1.9rem, 28px);
    }
    .choose .btn {
      min-height: 44px;
    }
    .choose {
      margin-top: 0.7rem;
      padding-top: 0.7rem;
    }
  }
  /* Anywhere wide: how it went on the left, the charms on the right. */
  @media (orientation: landscape) and (min-width: 600px) {
    .picking {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
      align-items: center;
      gap: 1.2rem;
      width: min(100%, 860px);
    }
    .choose {
      margin: 0;
      padding: 0 0 0 1.2rem;
      border-top: 0;
      border-left: 1px solid var(--paper-line);
    }
  }
  @media (max-height: 520px) {
    .over {
      padding: 0.6rem 1rem;
    }
    .over h2 {
      font-size: min(1.7rem, 27px);
    }
    .over h3 {
      font-size: min(1.25rem, 21px);
    }
    .cards {
      gap: 6px;
      margin: 0.4rem 0;
    }
    .charm {
      padding: 0.3rem 0.6rem;
    }
    .choose .btn {
      min-height: 42px;
    }
  }
</style>
