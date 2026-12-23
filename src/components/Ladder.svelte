<script lang="ts">
  // The practice ladder: every level with its stars, and what the chosen one involves.
  import { createEventDispatcher } from 'svelte';
  import { LEVELS, STAR, countStars, goalsOf, hasStar, levelReached } from '../../shared/ladder';
  import { botAvatarUrl } from '../avatarUtils';
  import { fetchLadder, ladderStars } from '../utils/ladder';
  import Icon from './ui/Icon.svelte';

  /** Whose ladder, by their stats key. */
  export let person: string;
  const dispatch = createEventDispatcher<{ play: number }>();

  $: void fetchLadder(person);
  $: stars = $ladderStars[person] ?? [];
  $: reached = levelReached(stars);
  let picked: number | null = null;
  $: chosen = picked ?? reached;
  $: level = LEVELS[chosen - 1];
  /** A Hard player among easier ones is the one to watch. */
  $: hasBoss = level.computers.includes('hard') && level.computers.some((c) => c !== 'hard');
</script>

<div class="ladder">
  <div class="climb">
    <p class="total"><Icon name="star" size={16} /> {countStars(stars)} of {LEVELS.length * 3} stars</p>
    <ol class="levels">
      {#each LEVELS as _, i}
        {@const n = i + 1}
        {@const locked = n > reached}
        <li>
          <button
            type="button"
            class:chosen={n === chosen}
            class:beaten={hasStar(stars[i], STAR.win)}
            aria-pressed={n === chosen}
            aria-label={locked ? `Level ${n}, locked` : `Level ${n}, ${countStars([stars[i] ?? 0])} of 3 stars`}
            disabled={locked}
            on:click={() => (picked = n)}
          >
            <span class="num">{n}</span>
            <span class="stars">
              {#if locked}
                <Icon name="lock" size={12} />
              {:else}
                {#each Object.values(STAR) as star}<i class:got={hasStar(stars[i], star)}><Icon name="star" size={12} /></i>{/each}
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ol>
  </div>

  <div class="chosen-level">
    <div class="who">
      <h4>Level {chosen}</h4>
      <span class="robots" aria-hidden="true">
        {#each level.computers as skill, i}
          <span class:boss={hasBoss && skill === 'hard'}>
            {#if hasBoss && skill === 'hard'}<Icon name="crown" size={14} />{/if}
            <img src={botAvatarUrl(`Player ${i + 2}`)} alt="" />
          </span>
        {/each}
      </span>
    </div>
    <p class="note">{level.computers.length} computers, first to {level.winningScore}{hasBoss ? '. Watch out for the crown.' : '.'}</p>
    <ul class="goals">
      {#each goalsOf(chosen) as goal}
        <li class:got={hasStar(stars[chosen - 1], goal.star)}><Icon name="star" size={18} /> {goal.text}</li>
      {/each}
    </ul>
    <button class="btn btn-primary btn-block deal" type="button" data-no-button-sound="true" on:click={() => dispatch('play', chosen)}>Play level {chosen}</button>
  </div>
</div>

<style>
  .total {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0.6rem 0 0.4rem;
    color: var(--ink-soft);
    font-weight: 600;
    font-size: 0.95rem;
  }
  .total :global(svg),
  .got :global(svg) {
    fill: #f2b632;
    color: #d9981b;
  }
  .levels {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 5px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .levels button {
    display: grid;
    place-content: center;
    justify-items: center;
    width: 100%;
    min-height: 46px;
    padding: 0;
    border: 0;
    border-radius: 11px;
    background: white;
    box-shadow: inset 0 0 0 1px var(--paper-line);
    color: var(--ink);
    cursor: pointer;
  }
  .levels .num {
    font-size: min(1.2rem, 22px);
    line-height: 1.1;
  }
  .levels button.beaten {
    background: #fff8e2;
    box-shadow: inset 0 0 0 1px #f0cf6b;
  }
  .levels button.chosen {
    background: var(--ink);
    box-shadow: 0 2px 8px rgba(14, 34, 53, 0.3);
    color: var(--ice);
  }
  .levels button:disabled {
    background: var(--paper-line);
    box-shadow: none;
    color: var(--ink-soft);
    opacity: 0.65;
    cursor: default;
  }
  .stars {
    display: flex;
    height: 12px;
    opacity: 0.9;
  }
  .stars i {
    display: flex;
    color: #9fb0bf;
  }
  .stars i.got {
    color: #d9981b;
  }
  .chosen-level {
    margin-top: 0.8rem;
  }
  .who {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
  }
  h4 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 1.45rem;
    line-height: 1;
    white-space: nowrap;
  }
  .robots {
    display: flex;
    gap: 3px;
  }
  .robots span {
    position: relative;
  }
  .robots img {
    display: block;
    width: 30px;
    height: 30px;
    border-radius: 50%;
  }
  .robots .boss :global(svg) {
    position: absolute;
    top: -10px;
    left: 8px;
    color: #d9981b;
  }
  .note {
    margin: 0.3rem 0 0.45rem;
    color: var(--ink-soft);
    font-size: 0.95rem;
  }
  .goals {
    display: grid;
    gap: 0.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
    line-height: 1.2;
  }
  .goals li {
    display: grid;
    grid-template-columns: 18px 1fr;
    gap: 0.5rem;
  }
  .goals :global(svg) {
    color: #9fb0bf;
  }
  .goals .got :global(svg) {
    color: #d9981b;
  }
  .deal {
    margin-top: 0.9rem;
  }
  /* Sideways phones: the level beside the ladder. */
  @media (orientation: landscape) and (max-height: 520px) {
    .ladder {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.2rem;
    }
    .total {
      margin-top: 0.2rem;
    }
    .chosen-level {
      margin-top: 0.2rem;
    }
    .levels button {
      min-height: 44px;
    }
    .deal {
      margin-top: 0.6rem;
      min-height: 44px;
    }
  }
</style>
