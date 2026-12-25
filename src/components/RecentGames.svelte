<script lang="ts">
  // The latest finished games: when, who won, and everyone's final score.
  import type { RecentGame } from '../../shared/stats';
  import { pictureForKey } from '../avatarUtils';
  import { profiles } from '../utils/profiles';
  import Icon from './ui/Icon.svelte';

  export let games: RecentGame[];

  $: picture = (p: RecentGame['players'][number]) => pictureForKey(p.key, p.name, $profiles);
  const when = (ms: number) =>
    new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const difficultyLabel = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;
</script>

<ol class="games">
  {#each games as game (game.id)}
    {@const winners = game.players.filter((p) => p.place === 1)}
    <li>
      <div class="game-head">
        <span class="when">{when(game.endedAt)}</span>
            {#if game.kind === 'local'}<span class="tag local">In person</span>{/if}
        {#if game.level}<span class="tag">Level {game.level}</span>{:else if game.botDifficulty}<span class="tag">{difficultyLabel[game.botDifficulty]} computer</span>{/if}
      </div>
      {#if winners.length}
        <p class="winner"><Icon name="trophy" size={16} /> <strong>{winners.map((p) => p.name).join(' and ')}</strong> {winners.length > 1 ? 'shared the win' : 'won'} · {winners[0].score < game.winningScore ? 'ended early' : `first to ${game.winningScore}`} · {game.rounds} {game.rounds === 1 ? 'round' : 'rounds'}</p>
      {/if}
      <ul class="scores">
        {#each game.players as p}
          <li class:first={p.place === 1}>
            {#if picture(p)}<img src={picture(p)} alt="" />{/if}
            {p.name} <span class="num">{p.score}</span>
          </li>
        {/each}
      </ul>
    </li>
  {/each}
</ol>

<style>
  .tag.local {
    background: #d9f1fb;
    color: #0f5876;
  }
  .games {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .games > li {
    border-radius: 12px;
    background: white;
    box-shadow: inset 0 0 0 1px var(--paper-line);
  }
  .games > li {
    padding: 0.6rem 0.8rem;
  }
  .game-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .when {
    font-weight: 700;
  }
  .tag {
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: var(--paper-line);
    color: var(--ink-soft);
    font-size: 0.8rem;
    font-weight: 700;
  }
  .winner {
    margin: 0.3rem 0;
    color: var(--ink-soft);
  }
  .winner :global(svg) {
    vertical-align: -2px;
    color: #a87800;
  }
  .winner strong {
    color: var(--ink);
  }
  .scores {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.8rem;
  }
  .scores li {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--ink-soft);
  }
  .scores li.first {
    color: var(--ink);
    font-weight: 700;
  }
  .scores img {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    object-fit: cover;
  }
</style>
