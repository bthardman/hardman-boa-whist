<script lang="ts">
  import { gameState, localPlayer, roomId } from '../store';
  import { socket } from '../socket';
  import { page } from '../utils/pages';
  import { getPlayerAvatarUrl, getPlayerHeadUrl } from '../avatarUtils';
  import { avatarFrame } from '../utils/avatarFrame';
  import { displayName } from '../../shared/players';
  import { registerErrorHandler } from '../utils/socketHandlers';
  import { showToast } from '../utils/toast';
  import { onMount, onDestroy } from 'svelte';
  import { soundEffects } from '../utils/soundEffects';
  import Confetti from './Confetti.svelte';
  import Figure from './Figure.svelte';
  import Icon from './ui/Icon.svelte';
  import ShareButton from './ui/ShareButton.svelte';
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

  $: card = winner &&
    state && {
      title: `${winnerName} wins!`,
      subtitle: `First to ${state.winningScore ?? 5} · ${state.roundNumber} ${state.roundNumber === 1 ? 'round' : 'rounds'}${$page === 'offline' ? ' · Practice' : ''}`,
      heroes: [getPlayerHeadUrl(winner)],
      rows: standings.map(({ player, score }, i) => ({ picture: getPlayerAvatarUrl(player), name: displayName(player), value: String(score), first: places[i] === 1 }))
    };

  /** Online it affects everybody, so it checks first. */
  function ask(mode: 'rematch' | 'lobby') {
    confirmMode = mode;
    if ($page === 'offline') confirm();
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
  <Confetti />
  <div class="content">
    {#if winner}
      <section class="hero" aria-labelledby="winner-title">
        <div class="stage"><Figure head={getPlayerHeadUrl(winner, $avatarFrame)} dancing crown /></div>
        <h1 id="winner-title">{youWon ? 'You win!' : `${winnerName} wins!`}</h1>
        <p class="sub">After {state?.roundNumber} {state?.roundNumber === 1 ? 'round' : 'rounds'}</p>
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
      <button class="btn btn-primary" type="button" on:click={() => ask('rematch')}>Play again</button>
      <button class="btn btn-ghost" type="button" on:click={() => ask('lobby')}>Back to lobby</button>
      {#if card}<ShareButton {card} />{/if}
      {#if $page !== 'offline'}
        <button class="stats-link" type="button" on:click={() => (statsOpen = true)}>
          <Icon name="trophy" size={18} /> Stats
        </button>
      {/if}
    </div>
  </div>

  {#if statsOpen}
    <StatsSheet on:close={() => (statsOpen = false)} />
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
  /* As big as fits on shorter screens without scrolling. */
  .stage {
    --w: clamp(84px, min(38vw, 18vh), 200px);
    position: relative;
    padding-top: calc(var(--w) * 0.22);
    animation: winner-pop 700ms var(--ease-out) both;
  }
  .stage::before {
    content: '';
    position: absolute;
    left: 50%;
    bottom: calc(var(--w) * -0.12);
    width: calc(var(--w) * 2.2);
    height: calc(var(--w) * 0.4);
    border-radius: 50%;
    background: radial-gradient(closest-side, rgba(255, 211, 107, 0.75), rgba(255, 211, 107, 0.2) 65%, transparent);
    transform: translateX(-50%);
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
  .actions :global(.btn) {
    padding: 0 0.3rem;
    white-space: nowrap;
  }
  /* Beside the link to the stats, or on its own row in practice. */
  .actions :global(.share:last-child) {
    grid-column: 1 / -1;
  }
  .stats-link {
    justify-content: center;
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
    .stage {
      --w: clamp(100px, 32vh, 260px);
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
    .stage {
      --w: clamp(62px, 23vh, 120px);
    }
    h1 {
      margin-top: 0.7rem;
      font-size: min(2.1rem, 36px);
    }
    .sub {
      margin-top: 0.2rem;
      line-height: 1.2;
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
</style>
