<script lang="ts">
  import { gameState, localSocketId, localPlayer } from './store';
  import { isSeated } from '../shared/players';
  import Lobby from './components/Lobby.svelte';
  import GameBoard from './components/GameBoard.svelte';
  import WinnerScreen from './components/WinnerScreen.svelte';
  import WakeScreen from './components/WakeScreen.svelte';
  import Scoresheet from './components/Scoresheet.svelte';
  import SoloPlay from './components/SoloPlay.svelte';
  import { askingSolo } from './offline/offlineGame';
  import { backToTable, page } from './utils/pages';
  import RunOver from './components/run/RunOver.svelte';
  import { reloadWhen } from './utils/savedApp';
  import './utils/localGames'; // sends any finished scoresheet and offline games still waiting for a connection
  import { soundEffects } from './utils/soundEffects';
  import { toasts } from './utils/toast';
  import { keepScreenOn } from './utils/prefs'; // also applies the saved text size before anything renders
  import { retryKeepAwake, setKeepAwake } from './utils/wakeLock';
  import { useInitialsIfMissing } from './avatarUtils';
  import './utils/installApp'; // catches the browser's install offer, which comes once, early
  import { onMount, onDestroy } from 'svelte';
  import { fly } from 'svelte/transition';
  import { setupSocketHandlers, cleanupSocketHandlers, registerErrorHandler } from './utils/socketHandlers';

  let joinBlockedMessage = '';
  let everConnected = false;
  let stopJoinErrors: (() => void) | null = null;

  $: if ($localSocketId) everConnected = true;
  // Coming back from another page is a fresh start: the server may have gone to sleep meanwhile.
  $: if ($page !== 'table') everConnected = false;
  $: phase = $gameState?.state;
  $: inGame = phase === 'bidding' || phase === 'tricks' || phase === 'round_end';
  // Keep the screen on while at the table (playing, watching, the result, seated in the lobby, or scoring),
  // so a phone doesn't go to sleep and drop out of the game.
  $: atTable = $page === 'scoresheet' || inGame || phase === 'winner' || (phase === 'lobby' && !!$localPlayer && isSeated($localPlayer));
  $: setKeepAwake($keepScreenOn && atTable);

  /** Lost the connection somewhere you'd otherwise just be waiting (not in a game with other people). */
  $: couldPlayOffline = phase === 'lobby';

  // Playing the computer goes straight into a game, so once it has been dealt, being back at its
  // lobby (the game was ended, or its start cancelled) means it's over.
  $: dealing = $page === 'offline' && phase === 'lobby' && !$gameState?.startCountdown;
  let dealt = false;
  $: if ($page !== 'offline' || !$gameState) dealt = false;
  else if ($gameState && !dealing) dealt = true;
  else if ($gameState && dealt) backToTable();

  // New versions: fine as soon as the page opens, or while it's put away at the lobby, but never during an online game.
  reloadWhen((untouched) => {
    const online = $page === 'table';
    if (online && (inGame || !!$gameState?.startCountdown)) return false;
    return untouched || (online && phase !== 'winner');
  });

  function onDocumentClick(event: MouseEvent) {
    // Browsers only allow sound after a tap: the first one switches audio on.
    soundEffects.unlock();
    retryKeepAwake();
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('button');
    if (!button || button.disabled || button.dataset.noButtonSound === 'true') return;
    soundEffects.playButton();
  }

  onMount(() => {
    useInitialsIfMissing();
    setupSocketHandlers();
    // Only for real problems: arriving during a game now just watches it until it ends.
    stopJoinErrors = registerErrorHandler('join_error', (message) => {
      joinBlockedMessage = message || "That table isn't available.";
    });
  });

  onDestroy(() => {
    stopJoinErrors?.();
    cleanupSocketHandlers();
  });
</script>

<svelte:document on:click={onDocumentClick} />

{#if $page === 'scoresheet'}
  <Scoresheet />
{:else if joinBlockedMessage}
  <main class="notice" role="alert">
    <img src="/logo/logo.webp" alt="Hardman Boa-Whist" />
    <h1>Can't join the table</h1>
    <p>{joinBlockedMessage}</p>
    <button class="btn btn-primary" type="button" on:click={() => window.location.reload()}>Try again</button>
  </main>
{:else if !$gameState || dealing}
  <WakeScreen reconnecting={everConnected} />
{:else if phase === 'lobby'}
  <Lobby />
{:else if inGame}
  <GameBoard />
{:else if phase === 'winner' && $gameState.run}
  <RunOver />
{:else if phase === 'winner'}
  <WinnerScreen />
{/if}

{#if $gameState && everConnected && !$localSocketId}
  <div class="connection" role="status">
    Reconnecting…
    {#if couldPlayOffline}
      <button type="button" on:click={() => askingSolo.set(true)}>Practice</button>
    {/if}
  </div>
{/if}

{#if $askingSolo && !inGame}
  <SoloPlay />
{/if}

<div class="toasts" aria-live="polite">
  {#each $toasts as toast (toast.id)}
    <div class="toast {toast.kind}" role={toast.kind === 'error' ? 'alert' : 'status'} transition:fly={{ y: -16, duration: 200 }}>
      <span class="toast-icon" aria-hidden="true">{toast.kind === 'error' ? '!' : 'i'}</span>
      <span>{toast.message}</span>
    </div>
  {/each}
</div>

<style>
  .notice {
    height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 0.75rem;
    padding: 24px;
    text-align: center;
  }
  .notice img {
    width: clamp(180px, 45vw, 280px);
    margin-bottom: 1rem;
    filter: drop-shadow(0 10px 24px rgba(3, 14, 24, 0.45));
  }
  .notice h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 2.4rem;
    line-height: 1;
  }
  .notice p {
    margin: 0 0 0.5rem;
    max-width: 36ch;
    color: var(--on-felt-muted);
  }
  .connection {
    position: fixed;
    left: 50%;
    bottom: max(16px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 500;
    padding: 0.4rem 1rem;
    border-radius: 999px;
    background: var(--ink);
    color: var(--on-felt);
    box-shadow: var(--shadow-chip);
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    white-space: nowrap;
  }
  .connection button {
    min-height: 40px;
    margin: -0.1rem -0.7rem -0.1rem 0;
    padding: 0 0.9rem;
    border: 0;
    border-radius: 999px;
    background: var(--ice);
    color: var(--ink);
    font-weight: 700;
    cursor: pointer;
  }
  .toasts {
    position: fixed;
    top: max(12px, env(safe-area-inset-top));
    left: 50%;
    transform: translateX(-50%);
    z-index: 600;
    display: grid;
    gap: 8px;
    width: min(92vw, 420px);
    pointer-events: none;
  }
  .toast {
    padding: 0.7rem 1rem;
    border-radius: 14px;
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-sheet);
    border-left: 4px solid var(--ice-strong);
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  .toast.error {
    border-left-color: var(--heart);
  }
  .toast-icon {
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--ice-strong);
    color: white;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 0.95rem;
    line-height: 1;
  }
  .toast.error .toast-icon {
    background: var(--heart);
  }
</style>
