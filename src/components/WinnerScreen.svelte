<script lang="ts">
  import { gameState, localPlayer, roomId } from '../store';
  import { socket } from '../socket';
  import { page } from '../utils/pages';
  import { localGameStatus } from '../utils/localGames';
  import { getPlayerAvatarUrl } from '../avatarUtils';
  import { displayName } from '../../shared/players';
  import { LEVELS, goalsOf, hasStar } from '../../shared/ladder';
  import { setupForLevel } from '../offline/saved';
  import { ladderStars } from '../utils/ladder';
  import { me, statsKeyOf } from '../utils/me';
  import { playSolo } from '../utils/pages';
  import { registerErrorHandler } from '../utils/socketHandlers';
  import { showToast } from '../utils/toast';
  import { onMount, onDestroy } from 'svelte';
  import { soundEffects } from '../utils/soundEffects';
  import Icon from './ui/Icon.svelte';
  import StatsSheet from './StatsSheet.svelte';

  let statsOpen = false;
  let confirmMode: 'lobby' | 'rematch' | null = null;
  let stopListening: (() => void) | null = null;

  onMount(() => {
    soundEffects.playGameEnd();
    stopListening = registerErrorHandler('start_game_error', (message) => {
      confirmMode = null;
      showToast(message, 'error');
    });
  });
  onDestroy(() => stopListening?.());

  $: state = $gameState;
  $: winner = state?.winner;
  $: winnerName = winner ? displayName(winner) : '';
  $: youWon = !!winner && winner.playerId === $localPlayer?.playerId;
  $: standings = state
    ? state.players
        .map((player, index) => ({ player, score: state?.scoreboard?.[index] ?? 0 }))
        .sort((a, b) => b.score - a.score)
    : [];
  // Shared places for ties: 3, 2, 2, 0 -> 1st, 2nd, 2nd, 4th.
  $: places = standings.map((s) => standings.findIndex((o) => o.score === s.score) + 1);

  // On the ladder: the stars for this level, and straight on to the next.
  $: level = state?.ladder?.level;
  $: earned = state?.ladder?.stars ?? 0;
  /** Stars from this game and any before it. */
  $: kept = level ? earned | ($me ? ($ladderStars[statsKeyOf($me)]?.[level - 1] ?? 0) : 0) : 0;
  $: goals = level ? goalsOf(level) : [];
  $: stillToGet = goals.find((g) => !hasStar(kept, g.star));
  $: nextLevel = level && youWon && level < LEVELS.length ? level + 1 : level;
  function playLevel() {
    if (nextLevel) playSolo(setupForLevel(nextLevel, state?.gameSpeed ?? 'normal'));
  }
  function leave() {
    if (level) socket.emit('cancel_game', { roomId: $roomId }); // nothing to lose, so no need to ask
    else confirmMode = 'lobby';
  }

  function confirm() {
    if (!state || !confirmMode) return;
    if (confirmMode === 'rematch') {
      soundEffects.playGameStart();
      socket.emit('rematch_game', { roomId: $roomId });
    } else {
      socket.emit('cancel_game', { roomId: $roomId });
    }
    confirmMode = null;
  }

  const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);
</script>

<div class="winner-screen">
  <div class="content">
    {#if winner}
      <section class="hero" aria-labelledby="winner-title">
        <div class="crown"><Icon name="crown" size={44} /></div>
        <div class="portrait">
          <img class="avatar" src={getPlayerAvatarUrl(winner)} alt="" />
        </div>
        <h1 id="winner-title">{youWon ? 'You win!' : `${winnerName} wins!`}</h1>
        <p class="sub">{#if level}Level {level}{youWon ? ' beaten' : ''} · {/if}After {state?.roundNumber} {state?.roundNumber === 1 ? 'round' : 'rounds'}</p>
        {#if level}
          <div class="stars" role="img" aria-label="{goals.filter((g) => hasStar(kept, g.star)).length} of 3 stars">
            {#each goals as goal, i}
              <span class:got={hasStar(kept, goal.star)} class:now={hasStar(earned, goal.star)} style="--i: {i}"><Icon name="star" size={34} /></span>
            {/each}
          </div>
          {#if youWon && level === LEVELS.length}
            <p class="sub">That's the whole ladder!</p>
          {:else if youWon && stillToGet}
            <p class="sub">Next star here: {stillToGet.text}</p>
          {/if}
        {/if}
      </section>
    {/if}

    <ol class="standings" class:many={standings.length > 4} style="--rows: {Math.ceil(standings.length / 2)}" aria-label="Final scores">
      {#each standings as { player, score }, i (player.playerId)}
        <li class:first={places[i] === 1} class:me={player.playerId === $localPlayer?.playerId}>
          <span class="place num">{ordinal(places[i])}</span>
          <img class="avatar" src={getPlayerAvatarUrl(player)} alt="" />
          <span class="name">{displayName(player)}</span>
          <span class="score num">{score}<span class="pts"> {score === 1 ? 'pt' : 'pts'}</span></span>
        </li>
      {/each}
    </ol>

    <div class="actions">
      {#if level}
        <button class="btn btn-primary" type="button" data-no-button-sound="true" on:click={playLevel}>{nextLevel !== level ? `Level ${nextLevel}` : youWon ? 'Play again' : 'Try again'}</button>
      {:else}
        <button class="btn btn-primary" type="button" on:click={() => (confirmMode = 'rematch')}>Play again</button>
      {/if}
      <button class="btn btn-ghost" type="button" on:click={leave}>Back to lobby</button>
      {#if $page === 'offline' && ($localGameStatus === 'waiting' || $localGameStatus === 'saving')}
        <p class="stats-note">This game goes into your Practice stats when you're back online.</p>
      {:else}
        <button class="stats-link" type="button" on:click={() => (statsOpen = true)}>
          <Icon name="trophy" size={18} /> See everyone's stats
        </button>
      {/if}
    </div>
  </div>

  {#if statsOpen}
    <StatsSheet tab={$page === 'offline' ? 'practice' : 'family'} on:close={() => (statsOpen = false)} />
  {/if}

  {#if confirmMode}
    <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <button class="overlay-dismiss" type="button" aria-label="Cancel" on:click={() => (confirmMode = null)}></button>
      <div class="sheet confirm">
        <h3 id="confirm-title">{confirmMode === 'rematch' ? 'Play again?' : 'Back to the lobby?'}</h3>
        <p>
          {#if confirmMode === 'rematch'}
            A new game starts straight away with the same players. Scores go back to zero.
          {:else}
            {$page === 'offline' ? 'You go' : 'Everyone goes'} back to the lobby and scores go back to zero.
          {/if}
        </p>
        <div class="confirm-actions">
          <button class="btn btn-ghost" type="button" on:click={() => (confirmMode = null)}>Cancel</button>
          <button class="btn btn-primary" type="button" on:click={confirm}>
            {confirmMode === 'rematch' ? 'Deal a new game' : 'Go to lobby'}
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .winner-screen {
    height: 100dvh;
    overflow-y: auto;
    display: grid;
    align-content: center;
    padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
  }
  .content {
    width: min(100%, 460px);
    margin: 0 auto;
    display: grid;
    gap: clamp(0.8rem, 2.5vh, 1.6rem);
  }
  .hero {
    display: grid;
    justify-items: center;
    text-align: center;
  }
  .crown {
    color: #ffd36b;
    margin-bottom: -10px;
    filter: drop-shadow(0 4px 10px rgba(255, 211, 107, 0.5));
    animation: crown-drop 700ms 200ms var(--ease-out) both;
  }
  .portrait {
    position: relative;
    /* Shrinks on shorter screens so the whole result fits without scrolling. */
    width: clamp(96px, min(42vw, 22vh), 200px);
    aspect-ratio: 1;
    border-radius: 50%;
    animation: winner-pop 700ms var(--ease-out) both;
  }
  .portrait::before {
    content: '';
    position: absolute;
    inset: -14px;
    border-radius: 50%;
    background: conic-gradient(from 0deg, var(--ice), #ffd36b, var(--ice), #ffd36b, var(--ice));
    filter: blur(14px);
    opacity: 0.55;
    animation: halo 6s linear infinite;
  }
  .portrait .avatar {
    position: relative;
    width: 100%;
    height: 100%;
    border: 5px solid #ffd36b;
  }
  h1 {
    margin: 1rem 0 0;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: clamp(2.1rem, 8vw, 2.9rem);
    line-height: 1;
  }
  .sub {
    margin: 0.4rem 0 0;
    color: var(--on-felt-muted);
  }
  .stars {
    display: flex;
    gap: 6px;
    margin-top: 0.5rem;
    color: rgba(255, 255, 255, 0.35);
  }
  .stars .got {
    color: #ffd36b;
  }
  .stars .got :global(svg) {
    display: block;
    fill: currentColor;
  }
  .stars .now {
    animation: star-in 420ms calc(500ms + var(--i) * 220ms) var(--ease-out) both;
  }
  @keyframes star-in {
    from {
      opacity: 0;
      transform: scale(2.2) rotate(-30deg);
    }
  }
  .standings {
    list-style: none;
    margin: 0;
    padding: 0.4rem;
    border-radius: var(--radius-lg);
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-sheet);
  }
  .standings li {
    display: grid;
    grid-template-columns: 2.6rem 40px 1fr auto;
    align-items: center;
    gap: 0.7rem;
    padding: clamp(0.3rem, 1vh, 0.55rem) 0.8rem clamp(0.3rem, 1vh, 0.55rem) 0.6rem;
    border-radius: 14px;
  }
  .standings li + li {
    border-top: 1px solid var(--paper-line);
  }
  .standings li.first {
    background: #fff6d8;
  }
  .standings li.first + li {
    border-top-color: transparent;
  }
  .place {
    font-size: 1.1rem;
    color: var(--ink-soft);
  }
  .first .place {
    color: #a87800;
  }
  .standings .avatar {
    width: 40px;
    height: 40px;
    border-width: 2px;
    border-color: white;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }
  .name {
    font-weight: 600;
  }
  .me .name {
    font-weight: 800;
  }
  .score {
    font-size: 1.7rem;
    line-height: 1;
  }
  .pts {
    font-size: 0.55em;
    color: var(--ink-soft);
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .actions .btn {
    padding: 0 0.8rem;
  }
  .stats-note {
    grid-column: 1 / -1;
    margin: 0;
    text-align: center;
    color: var(--on-felt-muted);
  }
  .stats-link {
    grid-column: 1 / -1;
    justify-self: center;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 40px;
    padding: 0 0.6rem;
    border: 0;
    background: none;
    color: var(--ice);
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  /* Landscape: the winner on the left, scores and buttons on the right. */
  @media (orientation: landscape) and (min-width: 600px) {
    .content {
      width: min(100%, 960px);
      grid-template-columns: 1fr minmax(0, 460px);
      grid-template-rows: auto auto;
      align-items: center;
      column-gap: clamp(24px, 5vw, 64px);
    }
    .hero {
      grid-row: 1 / span 2;
    }
    .portrait {
      width: clamp(120px, 30vh, 220px);
    }
  }
  /* Big tables on phones: scores in two columns, reading down the first and then the second. */
  @media (max-width: 599px), (max-height: 599px) {
    .standings.many {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: repeat(var(--rows), auto);
      grid-auto-flow: column;
      column-gap: 4px;
    }
    .many li {
      grid-template-columns: 28px minmax(0, 1fr) auto;
      gap: 0.4rem;
      padding: 0.25rem 0.5rem;
    }
    .many li + li {
      border-top-color: transparent;
    }
    .many .place,
    .many .pts {
      display: none;
    }
    .many .avatar {
      width: 28px;
      height: 28px;
    }
    .many .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .many .score {
      font-size: 1.4rem;
    }
  }
  /* Short screens: a smaller winner, so everything still fits. */
  @media (max-height: 700px) and (orientation: portrait), (max-height: 520px) {
    .winner-screen {
      padding-top: 8px;
      padding-bottom: 8px;
    }
    .content {
      row-gap: 0.6rem;
    }
    .crown {
      height: 34px;
    }
    .portrait {
      width: clamp(64px, 17vh, 110px);
    }
    h1 {
      margin-top: 0.7rem;
      font-size: min(2.1rem, 36px);
    }
    .sub {
      margin-top: 0.2rem;
      line-height: 1.2;
    }
    .stars {
      margin-top: 0.25rem;
    }
  }
  .confirm p {
    margin: 0.6rem 0 1.2rem;
    color: var(--ink-soft);
  }
  .confirm-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .confirm-actions .btn {
    padding: 0 0.8rem;
    font-size: 1.1rem;
  }
  @keyframes winner-pop {
    from {
      opacity: 0;
      transform: scale(0.6);
    }
  }
  @keyframes crown-drop {
    from {
      opacity: 0;
      transform: translateY(-30px) rotate(-12deg);
    }
  }
  @keyframes halo {
    to {
      transform: rotate(360deg);
    }
  }
</style>
