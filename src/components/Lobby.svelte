<script lang="ts">
  import { onMount, onDestroy, afterUpdate } from 'svelte';
  import { connecting, gameState, roomId, localPlayer, localSocketId, introDone } from '../store';
  import { get } from 'svelte/store';
  import { displayName, isSeated } from '../../shared/players';
  import { getPlayerAvatarUrl } from '../avatarUtils';
  import { MAX_PLAYERS } from '../../shared/types';
  import type { Player } from '../../shared/types';
  import { socket } from '../socket';
  import { familyFaces, getAvatarData } from '../avatarData';
  import { asMe, isElsewhere, looksSame, me, nameOfMe, sitDown, sittingOut, standUp } from '../utils/me';
  import { askingSolo } from '../offline/offlineGame';
  import { registerErrorHandler } from '../utils/socketHandlers';
  import { soundEffects } from '../utils/soundEffects';
  import { showToast } from '../utils/toast';
  import { openPage, page } from '../utils/pages';
  import { unreachable } from '../utils/reachTable';
  import SettingsSheet from './SettingsSheet.svelte';
  import GuestSheet from './GuestSheet.svelte';
  import Plaza from './Plaza.svelte';
  import ProfileSheet from './ProfileSheet.svelte';
  import StatsSheet from './StatsSheet.svelte';
  import Icon from './ui/Icon.svelte';

  let settingsOpen = false;
  let guestOpen = false;
  let profileOpen = false;
  let statsOpen = false;

  // ---------------------------------------------------------------------------
  // Intro: tap the logo -> logo burst with flying faces -> logo docks -> everyone drops in
  // ---------------------------------------------------------------------------
  type IntroStage = 'pending' | 'pending_shrink' | 'splash' | 'dock' | 'seats' | 'done';
  let introStage: IntroStage = get(introDone) ? 'done' : 'pending';
  const introTimers: ReturnType<typeof setTimeout>[] = [];
  let pendingShrinkFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  /** Safety net if animationend doesn't fire; ~one frame longer than the CSS shrink. */
  const PENDING_SHRINK_MS = 240;
  const TAP_LOGO_HINT_IDLE_MS = 5000;
  let tapHintIdleTimer: ReturnType<typeof setTimeout> | null = null;
  let showPendingTapHint = false;
  let introFaceFrame: 1 | 2 = 1;
  let introFaceTimer: ReturnType<typeof setInterval> | null = null;

  const introBubbles = familyFaces.flatMap((avatarChoice, idx) =>
    [0, 1].map((wave) => {
      const seed = idx * 3;
      const angle = (((seed * 137.508) % 360) + (wave ? 192 : 0)) * (Math.PI / 180);
      const distVw = (wave ? 50 : 58) + (seed % 6) * (wave ? 1.2 : 1.6);
      const distVh = (wave ? 42 : 48) + (seed % 5) * (wave ? 1.4 : 1.8);
      return {
        avatarChoice,
        tx: `${(Math.cos(angle) * distVw).toFixed(2)}vw`,
        ty: `${(Math.sin(angle) * distVh).toFixed(2)}vh`,
        duration: `${(4.1 + (seed % 5) * 0.22).toFixed(2)}s`,
        delay: wave ? '1s' : '0s',
        size: `${50 + (seed % 5) * 6}px`
      };
    })
  );

  $: introPlaying = introStage !== 'done';
  $: chromeHidden = introStage === 'pending' || introStage === 'pending_shrink' || introStage === 'splash';
  $: seatsHidden = chromeHidden || introStage === 'dock';

  function beginLobbyIntro() {
    if (introStage !== 'pending') return;
    clearTapHintTimer();
    showPendingTapHint = false;
    soundEffects.playGameStart();
    introStage = 'pending_shrink';
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    pendingShrinkFallbackTimer = setTimeout(finishPendingShrink, reduced ? 60 : PENDING_SHRINK_MS);
  }

  function finishPendingShrink() {
    if (introStage !== 'pending_shrink') return;
    if (pendingShrinkFallbackTimer) clearTimeout(pendingShrinkFallbackTimer);
    pendingShrinkFallbackTimer = null;
    introStage = 'splash';
    introTimers.push(setTimeout(() => (introStage = 'dock'), 3000));
    introTimers.push(setTimeout(() => (introStage = 'seats'), 3700));
    introTimers.push(
      setTimeout(() => {
        introStage = 'done';
        introDone.set(true);
      }, 4900)
    );
  }

  $: {
    if (introStage === 'splash' && !introFaceTimer) {
      introFaceTimer = setInterval(() => (introFaceFrame = introFaceFrame === 1 ? 2 : 1), 820);
    } else if (introStage !== 'splash' && introFaceTimer) {
      clearInterval(introFaceTimer);
      introFaceTimer = null;
    }
  }

  /** Shows "Tap the logo" only if nobody has tapped it after a few seconds. */
  let lastStageForHint: IntroStage | null = null;
  afterUpdate(() => {
    if (lastStageForHint === introStage) return;
    lastStageForHint = introStage;
    clearTapHintTimer();
    showPendingTapHint = false;
    if (introStage === 'pending') tapHintIdleTimer = setTimeout(() => (showPendingTapHint = true), TAP_LOGO_HINT_IDLE_MS);
  });

  function clearTapHintTimer() {
    if (tapHintIdleTimer !== null) clearTimeout(tapHintIdleTimer);
    tapHintIdleTimer = null;
  }

  // ---------------------------------------------------------------------------
  // Seats
  // ---------------------------------------------------------------------------
  $: offline = $page === 'offline';
  $: players = $gameState?.players ?? [];
  $: seatedCount = players.filter(isSeated).length;
  $: iAmSeated = !!$localPlayer && isSeated($localPlayer);
  $: seated = players.filter(isSeated);
  $: solo = iAmSeated && seatedCount === 1;
  $: target = $gameState?.winningScore ?? 5;
  $: paceLabel = $gameState?.gameSpeed === 'slow' ? 'Relaxed pace' : $gameState?.gameSpeed === 'fast' ? 'Quick pace' : 'Normal pace';

  // This device remembers who uses it, so you join as soon as you're past the logo (and again if your
  // name or photo changes, or after losing the connection). One try each time something changes, so
  // a refusal is never repeated.
  $: elsewhere = !!$me && isElsewhere($me, $gameState);
  $: full = !iAmSeated && seatedCount >= MAX_PLAYERS;
  let lastTry = '';
  $: if (!seatsHidden && $localPlayer && !offline && !$connecting) {
    const now = asMe($localPlayer);
    if (!$me || $sittingOut || elsewhere || full || looksSame(now, $me)) lastTry = '';
    else {
      const attempt = JSON.stringify([$localSocketId, $roomId, now, $me]);
      if (attempt !== lastTry) {
        lastTry = attempt;
        sitDown($roomId, $me);
      }
    }
  }
  $: if ($sittingOut && iAmSeated && !offline && !$connecting) standUp($roomId);

  // First time on this device: ask who it is.
  let asked = false;
  $: if (!seatsHidden && $localPlayer && !$me && !iAmSeated && !asked) {
    asked = true;
    profileOpen = true;
  }

  function join() {
    if (!$me || elsewhere) profileOpen = true;
    else sittingOut.set(false);
  }

  $: problem = $connecting && !seatsHidden ? $unreachable : null;
  /** Said only if the server doesn't answer straight away. */
  let slow = false;
  let slowTimer: ReturnType<typeof setTimeout> | undefined;
  $: watchWait($connecting);
  function watchWait(waiting: boolean) {
    clearTimeout(slowTimer);
    slow = false;
    if (waiting) slowTimer = setTimeout(() => (slow = true), 1500);
  }
  onDestroy(() => clearTimeout(slowTimer));
  $: status = $connecting
    ? slow ? "The table's waking up. You'll join it by yourself." : ''
    : elsewhere && $me
    ? `${nameOfMe($me)} is already here on another device.`
    : full
      ? 'The table is full. You can watch the game.'
      : !seatedCount
        ? "Nobody's here yet."
        : solo
          ? "You're first here! Wait for the family, or press Play to practice."
          : '';

  /** With other people here, deal everyone in. On your own, play the computer. */
  function play() {
    if (introPlaying || countdown) return;
    if (!iAmSeated) join();
    else if (solo) askingSolo.set(true);
    else socket.emit('start_game', { roomId: $roomId });
  }

  // ---------------------------------------------------------------------------
  // Start countdown: 3, 2, 1 with everyone's faces. Anyone can cancel; the server
  // also cancels it if someone joins, leaves or changes seat.
  // ---------------------------------------------------------------------------
  $: countdown = $gameState?.startCountdown;
  let countdownId: number | null = null;
  let countdownStartedAt = 0;
  let countdownNow = 0;
  let countdownTimer: ReturnType<typeof setInterval> | null = null;
  $: if (countdown && countdown.id !== countdownId) {
    countdownId = countdown.id;
    countdownStartedAt = Date.now(); // local clock, so phones with the wrong time still count properly
    countdownNow = countdownStartedAt;
    settingsOpen = guestOpen = statsOpen = profileOpen = false;
    soundEffects.playGameStart();
    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = setInterval(() => (countdownNow = Date.now()), 100);
  } else if (!countdown && countdownId !== null) {
    countdownId = null;
    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = null;
  }
  $: countdownLeft = countdown ? Math.max(1, Math.ceil((countdown.durationMs - (countdownNow - countdownStartedAt)) / 1000)) : 0;
  $: countdownPlayers = countdown ? countdown.playerIds.map((id) => players.find((p) => p.playerId === id)).filter((p): p is Player => !!p) : [];

  function cancelStart() {
    socket.emit('cancel_start', { roomId: $roomId });
  }

  $: startLabel = iAmSeated
    ? solo ? 'Play' : `Play with ${seatedCount} people`
    : elsewhere && $me ? `Not ${nameOfMe($me)}?` : full ? 'The table is full' : !$me || $sittingOut ? 'Join the table' : 'Joining…';
  $: startBlocked = introPlaying || (!iAmSeated && !elsewhere && (full || (!!$me && !$sittingOut)));

  const cleanups: Array<() => void> = [];
  onMount(() => {
    cleanups.push(registerErrorHandler('start_game_error', (m) => showToast(m, 'error')));
    cleanups.push(registerErrorHandler('avatar_selection_error', (m) => showToast(m, 'error')));
  });

  onDestroy(() => {
    cleanups.forEach((fn) => fn());
    clearTapHintTimer();
    if (pendingShrinkFallbackTimer) clearTimeout(pendingShrinkFallbackTimer);
    introTimers.forEach((t) => clearTimeout(t));
    if (introFaceTimer) clearInterval(introFaceTimer);
    if (countdownTimer) clearInterval(countdownTimer);
  });
</script>

<div class="lobby stage-{introStage}">
  {#if introStage === 'pending' || introStage === 'pending_shrink'}
    <div class="intro-layer">
      <button
        type="button"
        class="intro-pending-hit"
        disabled={introStage === 'pending_shrink'}
        on:click={beginLobbyIntro}
        aria-label="Tap the logo to start"
      >
        <img
          src="/logo/logo.webp"
          alt="Hardman Boa-Whist"
          class="intro-pending-logo"
          class:shrink={introStage === 'pending_shrink'}
          on:animationend={finishPendingShrink}
        />
        <span class="tap-hint" class:visible={introStage === 'pending' && showPendingTapHint} aria-live="polite">
          Tap the logo to start
        </span>
      </button>
    </div>
  {/if}

  {#if introStage === 'splash'}
    <div class="intro-layer" aria-hidden="true">
      <div class="burst">
        {#each introBubbles as b}
          <div class="bubble" style="--tx: {b.tx}; --ty: {b.ty}; --dur: {b.duration}; --delay: {b.delay}; --size: {b.size}">
            <img src={introFaceFrame === 1 ? getAvatarData(b.avatarChoice).avatar1 : getAvatarData(b.avatarChoice).avatar2} alt="" />
          </div>
        {/each}
      </div>
      <img src="/logo/logo.webp" alt="" class="intro-logo" />
    </div>
  {/if}

  <header class="brand" class:hidden={chromeHidden}>
    <img src="/logo/logo.webp" alt="Hardman Boa-Whist" />
    {#if $me && !seatsHidden}
      <button type="button" class="who" aria-label="You're {nameOfMe($me)}. Change your profile" on:click={() => (profileOpen = true)}>
        {#if iAmSeated && $localPlayer}<img src={getPlayerAvatarUrl($localPlayer)} alt="" />{/if}
        <span>{nameOfMe($me)}</span>
        <Icon name="settings" size={16} />
      </button>
    {/if}
  </header>

  <main class="seats" class:hidden={seatsHidden} aria-label="Waiting for the game">
    {#if problem}
      <div class="banner" role="alert">
        <Icon name="wifi-off" size={24} />
        <p>
          <strong>{problem === 'internet' ? 'No internet connection' : "Can't reach the game server"}</strong>
          You can still practice or use the scoresheet.
        </p>
      </div>
    {:else}
      <p class="lede" role="status">{seatsHidden ? '' : status}</p>
    {/if}
    <div class="scene">
      {#if $gameState && !seatsHidden}
        <Plaza players={seated} myId={$localPlayer?.playerId} />
      {/if}
    </div>
  </main>

  {#if $gameState}
    <div class="controls" class:hidden={seatsHidden}>
      <button class="btn btn-ghost" type="button" disabled={introPlaying || $connecting} on:click={() => (settingsOpen = true)}>
        <Icon name="settings" size={20} /> Settings
      </button>
      <button class="btn btn-ghost" type="button" disabled={introPlaying} on:click={() => (statsOpen = true)}>
        <Icon name="trophy" size={20} /> Stats
      </button>
      <button class="btn btn-ghost" type="button" disabled={introPlaying} on:click={() => openPage('scoresheet')}>
        <Icon name="sheet" size={20} /> Scoresheet
      </button>
    </div>
  {/if}

  {#if $gameState}
    <footer class="dock" class:hidden={seatsHidden}>
      <div class="rules">
        <span>First to {target} {target === 1 ? 'point' : 'points'}</span>
        <span>{paceLabel}</span>
        {#if iAmSeated && !solo}
          <button type="button" class="alone" on:click={() => askingSolo.set(true)}>Practice instead</button>
        {/if}
      </div>
      <div class="dock-row">
        <button class="btn btn-primary start-button" type="button" data-no-button-sound="true" disabled={startBlocked} on:click={play}>
          {startLabel}
        </button>
      </div>
    </footer>
  {/if}

  {#if countdown}
    <div class="countdown" role="dialog" aria-modal="true" aria-labelledby="countdown-title">
      <p class="countdown-label" id="countdown-title">{$gameState?.run ? 'The Run' : $gameState?.ladder ? `Level ${$gameState.ladder.level}` : 'Dealing in'}</p>
      {#key countdownLeft}
        <div class="countdown-number num" aria-live="assertive">{countdownLeft}</div>
      {/key}
      <ul class="countdown-players" aria-label="Players">
        {#each countdownPlayers as p, i (p.playerId)}
          <li style="--i: {i}">
            <img class="avatar" src={getPlayerAvatarUrl(p)} alt="" />
            <span>{p.playerId === $localPlayer?.playerId ? 'You' : displayName(p)}</span>
          </li>
        {/each}
      </ul>
      <button class="btn btn-ghost" type="button" on:click={cancelStart}>Cancel</button>
    </div>
  {/if}

  {#if settingsOpen}
    <SettingsSheet context="lobby" on:close={() => (settingsOpen = false)} />
  {/if}

  {#if guestOpen}
    <GuestSheet on:close={() => (guestOpen = false)} />
  {/if}

  {#if profileOpen}
    <ProfileSheet
      on:close={() => (profileOpen = false)}
      on:guest={() => {
        profileOpen = false;
        guestOpen = true;
      }}
    />
  {/if}

  {#if statsOpen}
    <StatsSheet on:close={() => (statsOpen = false)} />
  {/if}
</div>

<style>
  .lobby {
    position: relative;
    height: 100dvh;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto auto;
    grid-template-columns: minmax(0, 1fr);
    overflow: hidden;
  }

  /* ---------- Brand + waiting area ---------- */
  .brand {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));
    transition: opacity 0.55s ease, transform 0.55s var(--ease-out);
  }
  .brand > img {
    width: clamp(110px, 20vh, 190px);
    height: auto;
    filter: drop-shadow(0 6px 14px rgba(3, 14, 24, 0.45));
  }
  .who {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
    min-height: 44px;
    padding: 4px 12px 4px 5px;
    border: 1.5px solid rgba(234, 244, 251, 0.25);
    border-radius: 999px;
    background: rgba(4, 16, 27, 0.45);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.15rem;
    cursor: pointer;
  }
  .who:hover {
    border-color: var(--ice);
  }
  .who span {
    padding-left: 4px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .who img {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: cover;
    background: var(--felt-light);
  }
  .seats {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
    padding: 0 10px;
    transition: opacity 0.4s;
  }
  .lede {
    margin: 0.3rem auto 0.2rem;
    min-height: 1.4em;
    text-align: center;
    line-height: 1.3;
    color: var(--on-felt-muted);
  }
  .banner {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    width: fit-content;
    max-width: min(100%, 460px);
    margin: 0.5rem auto 0.2rem;
    padding: 0.55rem 0.9rem;
    border-radius: 14px;
    background: #b3263a;
    color: #fff;
    box-shadow: var(--shadow-chip);
  }
  .banner :global(svg) {
    flex: 0 0 auto;
  }
  .banner p {
    margin: 0;
    font-size: 0.95rem;
    line-height: 1.25;
  }
  .banner strong {
    display: block;
    font-size: 1.05rem;
  }
  .scene {
    min-height: 0;
  }

  /* ---------- Dock ---------- */
  .dock {
    padding: 12px 16px max(16px, env(safe-area-inset-bottom));
    background: linear-gradient(to top, rgba(4, 16, 27, 0.75) 40%, rgba(4, 16, 27, 0));
    transition: opacity 0.6s ease, transform 0.6s var(--ease-out);
  }
  .rules {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem 0.5rem;
    margin-bottom: 0.7rem;
    font-size: 0.88rem;
    color: var(--on-felt-muted);
  }
  .rules span {
    white-space: nowrap;
    padding: 0.15rem 0.65rem;
    border-radius: 999px;
    background: rgba(4, 16, 27, 0.45);
  }
  .alone {
    padding: 0.15rem 0.65rem;
    border: 0;
    border-radius: 999px;
    background: rgba(143, 221, 251, 0.18);
    color: var(--ice);
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
  }
  .dock-row {
    display: flex;
    gap: 10px;
    justify-content: center;
    width: min(100%, 460px);
    margin: 0 auto;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin: 0.8rem auto 0;
    padding: 0 16px;
    transition: opacity 0.6s ease, transform 0.6s var(--ease-out);
  }
  .controls .btn {
    min-height: 44px;
    padding: 0 1rem;
    font-size: 1.1rem;
    white-space: nowrap;
  }
  .start-button {
    flex: 1;
  }

  /* ---------- Start countdown ---------- */
  .countdown {
    position: fixed;
    inset: 0;
    z-index: 400;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    padding: 24px;
    text-align: center;
    background: radial-gradient(80% 60% at 50% 45%, #1d4d70, #071827) var(--felt-deep);
    animation: countdown-in 260ms ease-out;
  }
  .countdown-label {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.6rem;
    color: var(--on-felt-muted);
  }
  .countdown-number {
    font-size: clamp(7rem, 30vw, 11rem);
    line-height: 0.85;
    color: var(--ice);
    text-shadow: 0 0 40px rgba(143, 221, 251, 0.45);
    animation: tick-pop 900ms var(--ease-out) both;
  }
  .countdown-players {
    list-style: none;
    margin: 0.5rem 0 1rem;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 14px;
    max-width: 560px;
  }
  .countdown-players li {
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.15rem;
    animation: seat-in 420ms var(--ease-out) both;
    animation-delay: calc(var(--i) * 90ms);
  }
  .countdown-players .avatar {
    width: clamp(52px, 13vw, 96px);
    height: clamp(52px, 13vw, 96px);
    border-color: var(--ice);
  }
  .countdown .btn {
    min-width: 180px;
  }
  @keyframes countdown-in {
    from {
      opacity: 0;
    }
  }
  @keyframes tick-pop {
    0% {
      opacity: 0;
      transform: scale(1.6);
    }
    30% {
      opacity: 1;
      transform: scale(1);
    }
    100% {
      opacity: 0.85;
      transform: scale(0.94);
    }
  }

  /* ---------- Intro choreography ---------- */
  .hidden {
    opacity: 0;
    transform: translateY(24px) scale(0.985);
    pointer-events: none;
  }
  .brand.hidden {
    transform: translateY(50px) scale(0.86);
  }
  @keyframes seat-in {
    from {
      opacity: 0;
      transform: translateY(18px) scale(0.9);
    }
  }
  .intro-layer {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .intro-pending-hit {
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    padding: 1rem;
    border: 0;
    border-radius: 18px;
    background: transparent;
    cursor: pointer;
  }
  .intro-pending-hit:disabled {
    cursor: default;
  }
  .intro-pending-logo {
    width: clamp(220px, 50vw, 340px);
    height: auto;
    filter: drop-shadow(0 14px 30px rgba(3, 14, 24, 0.5));
  }
  .intro-pending-logo.shrink {
    animation: logo-shrink 0.16s cubic-bezier(0.32, 0, 0.2, 1) forwards;
  }
  .tap-hint {
    min-height: 1.6em;
    font-weight: 600;
    color: var(--on-felt-muted);
    opacity: 0;
    transition: opacity 0.4s;
  }
  .tap-hint.visible {
    opacity: 1;
    animation: hint-bob 1.6s ease-in-out infinite;
  }
  .burst {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .bubble {
    position: absolute;
    left: 50%;
    top: 50%;
    width: var(--size);
    height: var(--size);
    margin: calc(var(--size) / -2) 0 0 calc(var(--size) / -2);
    animation: burst var(--dur) cubic-bezier(0.06, 0.82, 0.17, 1) var(--delay) infinite;
    opacity: 0;
  }
  .bubble img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
    border: 2px solid rgba(234, 244, 251, 0.8);
    box-shadow: 0 10px 20px rgba(3, 14, 24, 0.4);
  }
  .intro-logo {
    position: relative;
    z-index: 2;
    width: clamp(180px, 36vw, 320px);
    height: auto;
    filter: drop-shadow(0 14px 30px rgba(3, 14, 24, 0.5));
    animation: logo-grow 3s cubic-bezier(0.17, 0.9, 0.32, 1) forwards;
  }
  @keyframes logo-shrink {
    to {
      transform: scale(0.4);
    }
  }
  @keyframes logo-grow {
    0% {
      transform: scale(0.4);
    }
    64% {
      transform: scale(2.1);
    }
    100% {
      transform: scale(1);
    }
  }
  @keyframes burst {
    0% {
      transform: translate(0, 0) scale(0.35);
      opacity: 0;
    }
    5% {
      opacity: 1;
      transform: translate(0, 0) scale(0.95);
    }
    100% {
      transform: translate(var(--tx), var(--ty)) scale(1);
      opacity: 0.85;
    }
  }
  @keyframes hint-bob {
    50% {
      transform: translateY(-3px);
    }
  }

  /* Narrow phones: the buttons on one row, icon above the label. */
  @media (max-width: 520px) {
    .controls {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      width: 100%;
    }
    .controls .btn {
      flex-direction: column;
      gap: 0.1rem;
      min-height: 48px;
      padding: 0.25rem 0;
      border-radius: 14px;
      font-size: min(1rem, 5vw);
      line-height: 1.05;
      letter-spacing: 0;
    }
  }
  /* Sideways phones: everything else on the left, so the table gets the full height. */
  @media (orientation: landscape) and (max-height: 520px) {
    .lobby {
      grid-template-columns: minmax(0, 46%) minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr) auto;
      grid-template-areas:
        'brand seats'
        'controls seats'
        'dock seats';
    }
    .brand {
      grid-area: brand;
    }
    .brand > img {
      width: 120px;
    }
    .seats {
      grid-area: seats;
      padding: 8px max(10px, env(safe-area-inset-right)) 8px 0;
    }
    .dock {
      grid-area: dock;
      padding-top: 6px;
      padding-bottom: max(12px, env(safe-area-inset-bottom));
      background: none;
    }
    .rules {
      margin-bottom: 0.5rem;
    }
    .controls {
      grid-area: controls;
      align-self: center;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      width: 100%;
      margin: 0;
    }
    .controls .btn {
      position: relative;
      flex-direction: column;
      gap: 0.1rem;
      min-width: 0;
      min-height: 50px;
      padding: 0.3rem;
      border-radius: 16px;
      font-size: min(1rem, 2.1vw);
      line-height: 1.05;
    }
  }
</style>
