<script lang="ts">
  import { gameState, localPlayer, localPlayerIndex, roomId, serverClockOffset, introDone } from '../store';
  import { onMount, onDestroy } from 'svelte';
  import { fly, fade, scale } from 'svelte/transition';
  import type { EmoteId, OwnedCard, Player } from '../../shared/types';
  import { EMOTES } from '../../shared/types';
  import Card from './Card.svelte';
  import GameTable from './GameTable.svelte';
  import Seat from './Seat.svelte';
  import BidModal from './BidModal.svelte';
  import Scoreboard from './Scoreboard.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import LeaveSheet from './ui/LeaveSheet.svelte';
  import { backToTable, page } from '../utils/pages';
  import { handsLasted } from '../../shared/run';
  import TricksSheet from './TricksSheet.svelte';
  import Icon from './ui/Icon.svelte';
  import BossIntro from './run/BossIntro.svelte';
  import Charms from './run/Charms.svelte';
  import HandOver from './run/HandOver.svelte';
  import RunSheet from './run/RunSheet.svelte';
  import RunStrip from './run/RunStrip.svelte';
  import { CHARMS, type BarredBid, type CharmId } from '../../shared/run';
  import { socket } from '../socket';
  import { displayName } from '../../shared/players';
  import { getPlayerAvatarUrl } from '../avatarUtils';
  import { isCalm, newId, type Saying } from '../utils/characterMotion';
  import { paceOf, scaleMs as scaled } from '../../shared/pace';
  import { playInFlight } from '../utils/playInFlight';
  import { registerErrorHandler } from '../utils/socketHandlers';
  import { showToast } from '../utils/toast';
  import {
    SUIT_SYMBOL,
    TRICKS_PER_ROUND,
    bidBalanceLabel,
    bidInTrouble,
    calculateTrickWinner,
    getForbiddenBid,
    isRedSuit,
    sortHand,
    totalBids
  } from '../utils/gameUtils';
  import { fitText } from '../utils/fitText';
  import { soundEffects } from '../utils/soundEffects';
  import { turnFlash, textSize } from '../utils/prefs';

  const TURN_REMINDER_MS = 20000;

  let scoreboardOpen = false;
  let settingsOpen = false;
  let leaving = false;
  $: practice = $page === 'offline';
  /** No room for another button along the top: Settings moves in with the ways to leave. */
  $: snug = practice && viewportW <= 520;
  $: handsSoFar = state?.run ? handsLasted(state) : 0;
  $: endingMeans = !state?.run
    ? "Practice games don't go in the stats, so there's nothing to lose."
    : handsSoFar
      ? `The ${handsSoFar === 1 ? 'hand' : `${handsSoFar} hands`} you've finished still ${handsSoFar === 1 ? 'counts' : 'count'}.`
      : "You haven't finished a hand yet, so it won't count.";
  function endPractice() {
    leaving = false;
    socket.emit('cancel_game', { roomId: $roomId }); // the app goes back to the menu once it's over
  }
  const timers = new Set<ReturnType<typeof setTimeout>>();

  /** setTimeout that is cleared automatically when the board unmounts. */
  function later(fn: () => void, ms: number) {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
    return t;
  }

  // ---- Game pace (the same as the server's timing, so animations line up) ----
  const scaleMs = (ms: number): number => scaled(ms, $gameState?.gameSpeed);

  // ---- Derived game facts ----
  $: state = $gameState;
  $: players = state?.players ?? [];
  $: phase = state?.state;
  $: isBiddingPhase = phase === 'bidding';
  $: currentPlayer = state ? players[state.currentPlayer] : undefined;
  $: isTrickResolving = phase === 'tricks' && players.length > 0 && (state?.currentTrick.length ?? 0) === players.length;
  $: isLocalTurn =
    !!$localPlayer &&
    (phase === 'bidding' || phase === 'tricks') &&
    !isTrickResolving &&
    currentPlayer?.playerId === $localPlayer.playerId;
  $: isBiddingLocal = isBiddingPhase && isLocalTurn;
  $: isLocalTurnToPlay = phase === 'tricks' && isLocalTurn;
  $: opponents = (() => {
    const n = players.length;
    if (n <= 1 || $localPlayerIndex < 0) return players.filter((p) => p.playerId !== $localPlayer?.playerId);
    // Clockwise from the player after you, so the table reads in play order left to right.
    return Array.from({ length: n - 1 }, (_, i) => players[($localPlayerIndex + 1 + i) % n]);
  })();
  $: trick = state?.currentTrick ?? [];
  $: winningIndex = calculateTrickWinner(trick);
  $: ledSuit = trick[0]?.card.suit ?? null;
  $: hand = $localPlayer ? sortHand($localPlayer.hand) : [];
  $: mustFollow = isLocalTurnToPlay && !!ledSuit && hand.some((c) => c.card.suit === ledSuit);
  /** Watching a game you're not in: no hand, no actions (you join when it ends). */
  $: spectating = !$localPlayer;
  /** People who've lost connection: a watcher can carry on their seat from this device. */
  $: awaySeats = players.filter((p) => !p.isBot && p.disconnected);
  let takeOverTarget: Player | null = null;
  // Close the confirm if that person comes back (or someone else takes the seat).
  $: if (takeOverTarget && !awaySeats.some((p) => p.playerId === takeOverTarget?.playerId)) takeOverTarget = null;
  function takeOver() {
    if (!takeOverTarget) return;
    socket.emit('take_seat', { roomId: $roomId, playerId: takeOverTarget.playerId });
    takeOverTarget = null;
  }

  // ---- The Run: lives, charms and boss hands (see shared/run.ts) ----
  $: run = state?.run;
  /** A run is made of hands; other games are made of rounds. */
  $: roundWord = run ? 'Hand' : 'Round';
  const total = (forbidden: number | null): BarredBid[] => (forbidden === null ? [] : [{ bid: forbidden, why: 'total' }]);
  $: barred = run ? (state?.barred ?? []) : total(getForbiddenBid(state));
  /** Bids are being kept secret, so there's no total to show. */
  $: secretBids = players.some((p) => p.bidHidden);
  const hasBid = (p: Player) => typeof p.bid === 'number' || !!p.bidHidden;

  /** Charms you can use at this moment. */
  $: usable = (() => {
    const now = new Set<CharmId>();
    if (!run || !$localPlayer) return now;
    const beforeBid = isBiddingPhase && !hasBid($localPlayer);
    for (const { id, used } of run.charms) {
      if (used) continue;
      if (id === 'wind' || id === 'peek' ? beforeBid : id === 'last' ? beforeBid && !run.waiting && opponents.some((p) => !hasBid(p)) : id === 'thoughts' && phase === 'tricks' && state?.completedTricks?.length === 1) now.add(id);
    }
    return now;
  })();
  /** Tapped a charm that needs a choice: which card to swap, or which way to change your bid. */
  let choosing: CharmId | null = null;
  $: if (choosing && !usable.has(choosing)) choosing = null;
  function useCharm(id: CharmId, choice: { cardId?: string; bid?: number } = {}) {
    socket.emit('use_charm', { roomId: $roomId, charm: id, ...choice });
    choosing = null;
  }
  function tapCharm(id: CharmId) {
    if (id === 'wind' || id === 'thoughts') choosing = choosing === id ? null : id;
    else useCharm(id);
  }
  $: newBids = typeof $localPlayer?.bid === 'number' ? [$localPlayer.bid - 1, $localPlayer.bid + 1].filter((b) => b >= 0 && b <= TRICKS_PER_ROUND) : [];

  /** Cards seen with Peek that are still in someone's hand. */
  $: seen = (() => {
    const gone = new Set([...(state?.completedTricks ?? []).flatMap((t) => t.cards), ...trick].map((c) => c.card.id));
    return Object.fromEntries((run?.peeked ?? []).filter((c) => !gone.has(c.card.id)).map((c) => [c.playerId, c])) as Record<string, OwnedCard>;
  })();

  let runOpen = false;
  /** The boss hand that's been announced. */
  let announced = 0;
  $: announcing = !!run?.boss && isBiddingPhase && state!.roundNumber !== announced && !players.some(hasBid);

  // A card on its way to the server blocks further taps until the turn moves on or it's rejected.
  $: if (!isLocalTurnToPlay) playInFlight.set(false);

  /** Players who've already played to the trick in progress (dimmed so those still to play stand out). */
  $: playedIds = new Set(phase === 'tricks' && !isTrickResolving ? trick.map((c) => c.playerId) : []);

  // ---- "Won 1 of 2" opens the tricks that player has won this round ----
  let tricksFor: string | null = null;
  $: tricksPlayer = tricksFor ? players.find((p) => p.playerId === tricksFor) : undefined;

  // ---- Reactions: tap your picture to pick one; everyone sees it as a speech bubble ----
  const emoteIds = Object.keys(EMOTES) as EmoteId[];
  let emotePickerOpen = false;
  let emotes: Record<string, Saying> = {};
  const emoteTimers = new Map<string, ReturnType<typeof setTimeout>>();
  function onEmote({ playerId, emote }: { playerId: string; emote: EmoteId }) {
    const e = EMOTES[emote];
    if (!e) return;
    emotes = { ...emotes, [playerId]: { ...e, id: newId() } };
    const old = emoteTimers.get(playerId);
    if (old) clearTimeout(old);
    emoteTimers.set(
      playerId,
      later(() => {
        const { [playerId]: _gone, ...rest } = emotes;
        emotes = rest;
      }, 2900)
    );
  }
  function sendEmote(emote: EmoteId) {
    socket.emit('emote', { roomId: $roomId, emote });
    emotePickerOpen = false;
  }
  /** Close the picker when tapping anywhere else (cards stay playable while it's open). */
  function onWindowPointerDown(e: PointerEvent) {
    if (!emotePickerOpen) return;
    const target = e.target as Element | null;
    if (!target?.closest('.emote-picker, .portrait-btn')) emotePickerOpen = false;
  }

  function nameOf(player: Player | undefined): string {
    return displayName(player);
  }
  function playerById(id: string): Player | undefined {
    return players.find((p) => p.playerId === id);
  }

  $: statusText = (() => {
    if (!state) return '';
    if (choosing === 'wind') return 'Tap the card to swap';
    if (isBiddingLocal) return 'Your turn to bid';
    if (isLocalTurnToPlay) return mustFollow ? `Your turn: follow ${ledSuit}` : trick.length ? 'Your turn to play' : 'Your turn to lead';
    if (isTrickResolving) {
      const w = trick[winningIndex];
      return w ? `${nameOf(playerById(w.playerId))} takes the trick` : '';
    }
    if (phase === 'bidding') return `${nameOf(currentPlayer)} is choosing a bid`;
    if (phase === 'tricks') return trick.length ? `${nameOf(currentPlayer)} to play` : `${nameOf(currentPlayer)} to lead`;
    if (phase === 'round_end') return `${roundWord} ${state.roundNumber} finished`;
    return '';
  })();

  // ---- Hand layout: size and fan the cards to fit the space available ----
  let handWidth = 360;
  let viewportH = 800;
  let viewportW = 1024;
  $: isTablet = viewportW >= 700 && viewportH >= 700;
  /** On small phones the bid panel goes over your own picture, so it covers less of the table. */
  $: smallPhone = viewportW <= 520 && viewportH <= 800;
  $: overSeat = smallPhone && !(run?.charms.length && usable.size);
  let seatHeight = 0;
  $: cardW = Math.round(Math.max(58, Math.min(isTablet ? 132 : 108, handWidth / 4.6, viewportH * 0.15)));
  $: textScale = $textSize === 'largest' ? 1.3 : $textSize === 'large' ? 1.15 : 1;
  $: isShortLandscape = viewportW > viewportH && viewportW >= 700 && viewportH >= 521 && viewportH < 800;
  $: spread = hand.length > 1 ? Math.min(cardW * 0.72, (handWidth - cardW - 36) / (hand.length - 1)) : 0;

  // ---- Screen-edge flash when your turn starts ----
  let flashKey = 0;
  function triggerTurnFlash() {
    if (!$turnFlash) return;
    flashKey += 1;
    const k = flashKey;
    later(() => {
      if (flashKey === k) flashKey = 0;
    }, scaleMs(1000));
  }

  // ---- Your-turn sound, flash and 20s reminder ----
  let prevLocalTurnToPlay = false;
  let showTurnReminder = false;
  let reminderTimer: ReturnType<typeof setTimeout> | null = null;
  $: {
    if (isLocalTurnToPlay && !prevLocalTurnToPlay) {
      soundEffects.playYourGo();
      triggerTurnFlash();
      showTurnReminder = false;
      if (reminderTimer) clearTimeout(reminderTimer);
      reminderTimer = later(() => {
        showTurnReminder = true;
        soundEffects.playYourTurn();
      }, TURN_REMINDER_MS);
    }
    if (!isLocalTurnToPlay && prevLocalTurnToPlay) {
      showTurnReminder = false;
      if (reminderTimer) clearTimeout(reminderTimer);
      reminderTimer = null;
    }
    prevLocalTurnToPlay = isLocalTurnToPlay;
  }

  // ---- Everyone says their bid ----
  let bidSaid: Record<string, Saying> = {};
  let prevBids: Record<string, boolean> = {};
  let bidTimer: ReturnType<typeof setTimeout> | null = null;
  $: if (state) {
    if (phase === 'bidding') {
      const newlyBid = players.find((p) => hasBid(p) && !prevBids[p.playerId]);
      if (newlyBid && newlyBid.playerId !== $localPlayer?.playerId) {
        bidSaid = { [newlyBid.playerId]: { id: newId(), text: `Bid ${newlyBid.bid ?? '?'}` } };
        if (bidTimer) clearTimeout(bidTimer);
        bidTimer = later(() => (bidSaid = {}), 2800);
      }
      prevBids = Object.fromEntries(players.map((p) => [p.playerId, hasBid(p)]));
      // Never over the bid panel. It's gone for good, so it can't pop up again once you've bid.
      if (isBiddingLocal) bidSaid = {};
    } else {
      prevBids = {};
    }
  }

  // ---- Phase-change sounds ----
  let prevPhase: string | undefined;
  let prevBiddingLocal = false;
  $: if (state) {
    if (phase === 'bidding' && prevPhase !== 'bidding') soundEffects.playRoundHandStart();
    if (isBiddingLocal && !prevBiddingLocal) {
      soundEffects.playBidDisplay();
      triggerTurnFlash();
    }
    if (prevPhase === 'tricks' && phase === 'round_end' && $localPlayer) {
      if (run ? run.result?.made : typeof $localPlayer.bid === 'number' && $localPlayer.bid === $localPlayer.tricksWon) soundEffects.playHandWin();
      else soundEffects.playHandLose();
    }
    prevPhase = phase;
    prevBiddingLocal = isBiddingLocal;
  }

  // ---- Card played sound (any player) ----
  let prevTrickLength = 0;
  let prevRound = 0;
  $: if (state) {
    const len = trick.length;
    if (phase === 'tricks' && len > prevTrickLength && state.roundNumber === prevRound) soundEffects.playCard();
    prevTrickLength = phase === 'tricks' ? len : 0;
    prevRound = state.roundNumber;
  }

  // ---- Trick result: a sound once the last card lands ----
  let resolvedKey = '';
  let trickWinnerId: string | null = null;
  let myArea: HTMLElement | null = null;
  /** Whose arms are out over the table. */
  let reaching: string[] = [];

  $: if (isTrickResolving && state) {
    const key = `${state.roundNumber}-${state.players.map((p) => p.hand.length).join('')}`;
    if (key !== resolvedKey) {
      resolvedKey = key;
      const winnerCard = trick[winningIndex];
      trickWinnerId = winnerCard?.playerId ?? null;
      const youWon = trickWinnerId === $localPlayer?.playerId;
      later(() => (youWon ? soundEffects.playTrickWin() : soundEffects.playTrickLose()), 500);
    }
  }

  // Whoever won it is lit up while they gather the cards in.
  let wasResolving = false;
  $: {
    if (wasResolving && !isTrickResolving && trickWinnerId) {
      const id = trickWinnerId;
      if (id === $localPlayer?.playerId) later(() => seat?.jump(0.6), scaleMs(700));
      later(() => trickWinnerId === id && !isTrickResolving && (trickWinnerId = null), scaleMs(1600));
    }
    wasResolving = isTrickResolving;
  }

  // ---- End of the round: a moment to cheer whoever made their bid, then the scores ----
  let seat: Seat | undefined;
  const made = (p: Player) => phase === 'round_end' && typeof p.bid === 'number' && p.bid === p.tricksWon;
  let showSummary = false;
  let lastPhase: string | undefined;
  $: if (phase !== lastPhase) {
    const round = state?.roundNumber;
    if (phase !== 'round_end') showSummary = false;
    else if (lastPhase === undefined || isCalm()) showSummary = true;
    else {
      later(() => (showSummary = phase === 'round_end' && state?.roundNumber === round), scaleMs(2100));
      if ($localPlayer && made($localPlayer)) later(() => seat?.jump(), 60);
    }
    lastPhase = phase;
  }

  // ---- Round summary countdown (to the server's deal time, on this device's clock) ----
  let now = Date.now();
  let clock: ReturnType<typeof setInterval> | null = null;
  $: inSummary = phase === 'round_end';
  $: if (inSummary && !clock) {
    now = Date.now();
    clock = setInterval(() => (now = Date.now()), 250);
  } else if (!inSummary && clock) {
    clearInterval(clock);
    clock = null;
  }
  $: summaryEndsAt = state?.roundEndsAt ? state.roundEndsAt - $serverClockOffset : now;
  $: secondsLeft = Math.max(0, Math.ceil((summaryEndsAt - now) / 1000));
  $: roundRows = state
    ? players
        .map((player, index) => ({
          player,
          bid: player.bid ?? 0,
          won: player.tricksWon,
          made: (player.bid ?? 0) === player.tricksWon,
          total: state?.scoreboard?.[index] ?? 0
        }))
        .sort((a, b) => b.total - a.total)
    : [];

  // ---- Offline player: their turn is played automatically, or anyone can do it now ----
  $: absentPlayer =
    (phase === 'bidding' || phase === 'tricks') && !isTrickResolving && currentPlayer?.disconnected && currentPlayer.playerId !== $localPlayer?.playerId
      ? currentPlayer
      : undefined;
  let absentClock: ReturnType<typeof setInterval> | null = null;
  let absentNow = Date.now();
  $: if (absentPlayer && !absentClock) {
    absentClock = setInterval(() => (absentNow = Date.now()), 500);
  } else if (!absentPlayer && absentClock) {
    clearInterval(absentClock);
    absentClock = null;
  }
  $: absentSeconds = state?.absentTurnDeadline
    ? Math.max(0, Math.ceil((state.absentTurnDeadline - $serverClockOffset - absentNow) / 1000))
    : null;

  function playForAbsent() {
    socket.emit('play_for_absent', { roomId: $roomId });
  }

  function pickCharm(charm: CharmId | null, drop?: CharmId) {
    socket.emit('pick_charm', { roomId: $roomId, charm, drop });
  }

  function dealNextRound() {
    socket.emit('next_round', { roomId: $roomId });
  }

  function submitBid(bid: number) {
    soundEffects.playBidReceived();
    socket.emit('submit_bid', { roomId: $roomId, bid });
  }

  let stopPlayErrors: (() => void) | null = null;
  onMount(() => {
    introDone.set(true); // been at the table: no logo intro when the lobby comes back
    socket.on('emote', onEmote);
    // A rejected play: say why, and let any card be tapped again.
    stopPlayErrors = registerErrorHandler('play_card_error', (message) => {
      playInFlight.set(false);
      showToast(message, 'error');
    });
  });

  onDestroy(() => {
    socket.off('emote', onEmote);
    stopPlayErrors?.();
    playInFlight.set(false);
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    if (clock) clearInterval(clock);
    if (absentClock) clearInterval(absentClock);
  });

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') scoreboardOpen = false;
  }
</script>

<svelte:window bind:innerHeight={viewportH} bind:innerWidth={viewportW} on:keydown={onKeydown} on:pointerdown={onWindowPointerDown} />

{#if state}
  <div class="board" class:my-turn={isLocalTurn}>
    {#key flashKey}
      {#if flashKey > 0}
        <div class="turn-flash" style="--flash-ms: {scaleMs(1000)}ms" aria-hidden="true"></div>
      {/if}
    {/key}

    <header class="topbar">
      <div class="lead">
      {#if practice}
        <button class="icon-btn" type="button" aria-label="Leave or end the game" on:click={() => (leaving = true)}><Icon name="close" /></button>
      {/if}
      <div class="round">
        <span class="round-label num">{roundWord} {state.roundNumber}</span>
        <span class="round-meta">
          {#if !run}<span class="round-target">First to {state.winningScore ?? 5}</span>{/if}
          <span class="trumps" title="Hearts are always trumps"><span role="img" aria-label="Hearts">❤️</span> is trumps</span>
          <!-- Always a line here, or the table would move when it came and went. -->
          <span class="round-bids" title="Total bid against the 7 tricks">{secretBids ? 'Secret bids' : phase === 'bidding' ? `Bids ${totalBids(players)}/${TRICKS_PER_ROUND}` : bidBalanceLabel(players)}</span>
        </span>
      </div>
      </div>
      <!-- Turn status lives in the shared top bar so it never looks attached to a player's seat. -->
      <div class="status" class:mine={isLocalTurn} role="status" aria-live="polite">
        {#key statusText}
          <span in:fade={{ duration: 160 }} use:fitText={statusText}>{statusText || '\u00A0'}</span>
        {/key}
      </div>
      <div class="actions">
        <button class="icon-btn" type="button" aria-label={run ? 'Your run' : 'Scores'} on:click={() => (run ? (runOpen = true) : (scoreboardOpen = true))}>
          <Icon name="scores" />
        </button>
        {#if !snug}
          <button class="icon-btn" type="button" aria-label="Settings" on:click={() => (settingsOpen = true)}>
            <Icon name="settings" />
          </button>
        {/if}
      </div>
      {#if run && $localPlayer}
        <div class="run-strip"><RunStrip {run} hand={state.roundNumber} player={$localPlayer} on:open={() => (runOpen = true)} /></div>
      {/if}
    </header>

    <section class="table-zone" aria-label="The table">
      <GameTable
        {state}
        others={opponents}
        me={myArea}
        bidding={isBiddingLocal}
        panelDrop={overSeat ? seatHeight : 0}
        activeId={(isBiddingPhase || phase === 'tricks') && !isTrickResolving ? (currentPlayer?.playerId ?? null) : null}
        justWonId={trickWinnerId}
        done={(p) => (isBiddingPhase ? hasBid(p) : playedIds.has(p.playerId))}
        {seen}
        cheering={(p) => made(p) && !!phase}
        sayings={{ ...bidSaid, ...emotes }}
        cardMax={isTablet || isShortLandscape ? 134 : 116}
        {textScale}
        pace={paceOf(state.gameSpeed)}
        bind:reaching
        on:tally={(e) => (tricksFor = e.detail)}
      >
        <svelte:fragment slot="panel">
          {#if isBiddingLocal && $localPlayer}
            <BidModal players={players} localPlayerId={$localPlayer.playerId} {barred} tight={!!run} on:bid={(e) => submitBid(e.detail.bid)} />
          {/if}
        </svelte:fragment>
        <svelte:fragment slot="caption">
          {#if isTrickResolving}
            {@const w = trick[winningIndex]}
            {nameOf(playerById(w.playerId))} wins with
            <strong class:red-suit={isRedSuit(w.card.suit)}>{w.card.value}{SUIT_SYMBOL[w.card.suit]}</strong>
          {:else if ledSuit}
            {nameOf(playerById(trick[0].playerId))} led
            <strong class:red-suit={isRedSuit(ledSuit)}>{SUIT_SYMBOL[ledSuit]} {ledSuit}</strong>
          {/if}
        </svelte:fragment>
        <svelte:fragment slot="note">
          {#if isBiddingPhase}
            <div class="table-note">
              {#if secretBids}
                <span class="big num">?<span class="of">/{TRICKS_PER_ROUND}</span></span>
                <span>The bids are secret</span>
              {:else}
                <span class="big num">{totalBids(players)}<span class="of">/{TRICKS_PER_ROUND}</span></span>
                <span>tricks bid so far</span>
              {/if}
            </div>
          {:else if phase === 'tricks'}
            <div class="table-note quiet">
              <span class="balance">{secretBids ? 'Secret bids' : bidBalanceLabel(players)}</span>
              <span>{TRICKS_PER_ROUND - Math.max(0, ...players.map((p) => p.hand.length))} of {TRICKS_PER_ROUND} tricks played</span>
            </div>
          {/if}
        </svelte:fragment>
      </GameTable>

      {#if absentPlayer}
        <div class="absent-note" transition:fly={{ y: -10, duration: 200 }} role="status">
          <span>
            {nameOf(absentPlayer)} lost connection{#if absentSeconds !== null}: playing for them in <span class="num">{absentSeconds}</span>s{/if}
          </span>
          <button class="btn btn-primary" type="button" on:click={playForAbsent}>Play now</button>
        </div>
      {/if}
      {#if showTurnReminder}
        <div class="pill-note" transition:fly={{ y: 10, duration: 200 }}>Still your turn: tap a card to play it</div>
      {/if}
    </section>

    {#if $localPlayer}
      <section class="my-area" class:with-charms={!!run?.charms.length} class:idle-charms={!usable.size} class:turn={isLocalTurnToPlay} class:bidding={isBiddingLocal && smallPhone} aria-label="Your hand" bind:this={myArea}>
        <div class="me-seat" bind:clientHeight={seatHeight}>
          <Seat
            bind:this={seat}
            player={$localPlayer}
            active={isLocalTurn}
            justWon={trickWinnerId === $localPlayer.playerId}
            trouble={bidInTrouble(state, $localPlayer)}
            showTricks={!isBiddingPhase}
            done={isBiddingPhase ? typeof $localPlayer.bid === 'number' : playedIds.has($localPlayer.playerId)}
            armOut={reaching.includes($localPlayer.playerId) ? 'right' : null}
            cheering={made($localPlayer) && !!phase}
            emote={emotes[$localPlayer.playerId] ?? null}
            compact={!!run?.charms.length && (viewportW <= 520 || viewportH <= 520)}
            on:portrait={() => (emotePickerOpen = !emotePickerOpen)}
            on:tally={() => (tricksFor = $localPlayer?.playerId ?? null)}
          />
          {#if emotePickerOpen}
            <div class="emote-picker" role="menu" aria-label="Send a reaction" transition:scale={{ start: 0.9, duration: 140 }}>
              {#each emoteIds as id}
                <button type="button" role="menuitem" on:click={() => sendEmote(id)}>
                  <span class="emoji" aria-hidden="true">{EMOTES[id].emoji}</span>
                  {EMOTES[id].text}
                </button>
              {/each}
            </div>
          {/if}
        </div>
        {#if run?.charms.length}
          <div class="my-charms"><Charms charms={run.charms} canUse={(id) => usable.has(id)} {choosing} on:use={(e) => tapCharm(e.detail)} /></div>
          {#if choosing === 'thoughts'}
            <div class="emote-picker new-bid" role="group" aria-label="{CHARMS.thoughts.name}: change your bid" transition:scale={{ start: 0.9, duration: 140 }}>
              <span>You bid {$localPlayer.bid}. Change it to</span>
              {#each newBids as bid}
                <button type="button" disabled={barred.some((b) => b.bid === bid)} on:click={() => useCharm('thoughts', { bid })}><span class="num">{bid}</span></button>
              {/each}
            </div>
          {/if}
        {/if}
        <div class="hand" bind:clientWidth={handWidth} style="--card-w: {cardW}px; height: {Math.round(cardW * 1.455 + 26)}px">
          {#each hand as owned, i (owned.card.id)}
            {@const offset = i - (hand.length - 1) / 2}
            <div
              class="fan"
              style="--x: {offset * spread}px; --r: {offset * 2.2}deg; --lift: {Math.abs(offset) * 1.5}px; z-index: {i + 1}"
              out:fly={{ y: -120, duration: owned.card.suit === 'hidden' ? 0 : 260 }}
            >
              <Card ownedCard={owned} interactive />
              {#if choosing === 'wind' && owned.card.suit !== 'hidden'}
                <button type="button" class="swap" aria-label="Swap the {owned.card.value} of {owned.card.suit}" on:click={() => useCharm('wind', { cardId: owned.card.id })}></button>
              {/if}
            </div>
          {/each}
        </div>
      </section>
    {:else}
      <section class="watch-panel" aria-label="Watching this game">
        <p class="watch-title"><span class="live-dot" aria-hidden="true"></span> Watching — you'll join automatically when this game ends.</p>
        {#if awaySeats.length}
          <p class="watch-sub">Playing on another device? Take over your seat:</p>
          <div class="away-seats">
            {#each awaySeats as p (p.playerId)}
              <button type="button" class="away-seat" on:click={() => (takeOverTarget = p)}>
                <img class="avatar" src={getPlayerAvatarUrl(p)} alt="" />
                {nameOf(p)}
              </button>
            {/each}
          </div>
        {/if}
      </section>
    {/if}

    {#if showSummary && run && $localPlayer}
      <HandOver {run} player={$localPlayer} {secondsLeft} on:leave={() => (leaving = true)} on:deal={dealNextRound} on:pick={(e) => pickCharm(e.detail.charm, e.detail.drop)} />
    {:else if showSummary}
      <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="round-title">
        <div class="sheet summary">
          {#if practice}
            <button class="close corner" type="button" aria-label="Leave or end the game" on:click={() => (leaving = true)}><Icon name="close" /></button>
          {/if}
          <h2 id="round-title">Round {state.roundNumber} scores</h2>
          <p class="summary-sub">Hit your bid exactly to score a point.</p>
          <table>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Bid</th>
                <th scope="col">Won</th>
                <th scope="col"><span class="visually-hidden">Result</span></th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {#each roundRows as row (row.player.playerId)}
                <tr class:made={row.made} class:me={row.player.playerId === $localPlayer?.playerId}>
                  <td class="who">
                    <img class="avatar" src={getPlayerAvatarUrl(row.player)} alt="" />
                    {nameOf(row.player)}
                  </td>
                  <td class="num">{row.bid}</td>
                  <td class="num">{row.won}</td>
                  <td class="result">
                    {#if row.made}
                      <span class="tag made"><Icon name="check" size={14} /> +1</span>
                    {:else}
                      <span class="tag missed">{row.won > row.bid ? 'Too many' : 'Too few'}</span>
                    {/if}
                  </td>
                  <td class="num total">{row.total}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          <div class="summary-actions">
            {#if !spectating}
              <button class="btn btn-primary btn-block" type="button" on:click={dealNextRound}>Deal round {state.roundNumber + 1}</button>
            {/if}
            <p class="countdown" aria-live="off">Dealing automatically in <span class="num">{secondsLeft}</span>s</p>
          </div>
        </div>
      </div>
    {/if}

    {#if tricksPlayer && state}
      <TricksSheet
        player={tricksPlayer}
        {players}
        tricks={state.completedTricks ?? []}
        isYou={tricksPlayer.playerId === $localPlayer?.playerId}
        on:close={() => (tricksFor = null)}
      />
    {/if}

    {#if announcing && run?.boss}
      <BossIntro boss={run.boss} ms={scaleMs(2600)} on:close={() => (announced = state?.roundNumber ?? 0)} />
    {/if}

    {#if runOpen && run && $localPlayer}
      <RunSheet {run} hand={state.roundNumber} player={$localPlayer} on:close={() => (runOpen = false)} />
    {/if}

    {#if scoreboardOpen}
      <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="scores-title">
        <button class="overlay-dismiss" type="button" aria-label="Close scores" on:click={() => (scoreboardOpen = false)}></button>
        <div class="sheet">
          <div class="sheet-head">
            <h3 id="scores-title">Scores</h3>
            <button class="close" type="button" aria-label="Close scores" on:click={() => (scoreboardOpen = false)}><Icon name="close" /></button>
          </div>
          <Scoreboard />
        </div>
      </div>
    {/if}

    {#if takeOverTarget}
      <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="takeover-title">
        <button class="overlay-dismiss" type="button" aria-label="Cancel" on:click={() => (takeOverTarget = null)}></button>
        <div class="sheet confirm">
          <h3 id="takeover-title">Take over {nameOf(takeOverTarget)}'s seat?</h3>
          <p>Only if you're {nameOf(takeOverTarget)}: you'll carry on with their cards on this device.</p>
          <div class="confirm-actions">
            <button class="btn btn-ghost" type="button" on:click={() => (takeOverTarget = null)}>Cancel</button>
            <button class="btn btn-primary" type="button" on:click={takeOver}>Take over</button>
          </div>
        </div>
      </div>
    {/if}

    {#if leaving}
      <LeaveSheet title={run ? 'Leave your run?' : 'Leave this game?'} on:close={() => (leaving = false)}>
        <button class="btn btn-primary btn-block" type="button" on:click={backToTable}>Exit to the menu</button>
        <p>It's saved, so you can carry on later.</p>
        <button class="btn btn-danger btn-block" type="button" on:click={endPractice}>{run ? 'End run' : 'End game'}</button>
        <p>{endingMeans}</p>
        {#if snug}
          <button class="btn btn-ghost btn-block" type="button" on:click={() => ((leaving = false), (settingsOpen = true))}><Icon name="settings" size={20} /> Settings</button>
        {/if}
      </LeaveSheet>
    {/if}

    {#if settingsOpen}
      <SettingsSheet context="game" member={!spectating} on:close={() => (settingsOpen = false)} />
    {/if}
  </div>
{/if}

<style>
  .board {
    position: relative;
    height: 100dvh;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);
    overflow: hidden;
  }

  /* ---------- Top bar ---------- */
  .topbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 0.75rem;
    padding: 10px 16px 4px;
  }
  .lead {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-width: 0;
  }
  .lead .icon-btn {
    flex: 0 0 auto;
  }
  .round {
    display: flex;
    flex-direction: column;
    line-height: 1.05;
  }
  .round-label {
    font-size: 1.35rem;
  }
  .round-meta {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    font-size: 0.82rem;
    color: var(--on-felt-muted);
  }
  .trumps,
  .round-bids {
    white-space: nowrap;
  }
  .round-bids {
    color: var(--on-felt);
    font-weight: 600;
  }
  .trumps span {
    font-size: 0.95em;
  }
  .actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  /* ---------- Table ---------- */
  .table-zone {
    position: relative;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    justify-items: center;
    align-items: center;
    padding: 6px 12px 14px;
    min-height: 0;
  }
  .status {
    justify-self: center;
    min-width: 0;
    max-width: 100%;
    text-align: center;
    padding: 0.4rem 1.1rem;
    border-radius: 1.4rem;
    background: rgba(4, 16, 27, 0.5);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: clamp(1.15rem, 3.6vw, 1.45rem);
    line-height: 1.2;
    color: var(--on-felt);
    /* Wraps to two lines rather than cutting off (large text sizes, narrow phones). */
    white-space: normal;
    transition: background-color 200ms, color 200ms;
  }
  .status:not(.mine) {
    border-radius: 1rem;
  }
  .status.mine {
    background: var(--ice);
    color: var(--ink);
    box-shadow: 0 0 0 4px rgba(143, 221, 251, 0.2), 0 8px 24px rgba(79, 195, 239, 0.35);
  }
  .table-zone :global(strong.red-suit) {
    color: #ff9aa6;
  }
  .table-zone strong {
    color: #fff;
    font-family: var(--font-display);
    font-size: 1.15em;
  }
  .table-note {
    display: flex;
    flex-direction: column;
    align-items: center;
    color: var(--on-felt-muted);
  }
  .table-note .big {
    font-size: clamp(3rem, 12vw, 4.5rem);
    line-height: 1;
    color: var(--on-felt);
  }
  .table-note .of {
    color: var(--on-felt-muted);
    font-size: 0.55em;
  }
  .table-note.quiet {
    gap: 0.15rem;
    font-size: 0.95rem;
  }
  .table-note .balance {
    color: var(--on-felt);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.35em;
  }
  .pill-note {
    position: absolute;
    bottom: 4px;
    z-index: 30;
    padding: 0.45rem 1rem;
    border-radius: 999px;
    background: var(--ice);
    color: var(--ink);
    font-weight: 600;
    text-align: center;
    box-shadow: var(--shadow-chip);
  }
  /* In the layout, not floating, so it never covers anyone or the cards. */
  .absent-note {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    width: fit-content;
    max-width: 100%;
    margin-top: 6px;
    padding: 0.35rem 0.4rem 0.35rem 0.8rem;
    border-radius: var(--radius-md);
    background: var(--paper);
    color: var(--ink);
    font-size: 0.95rem;
    line-height: 1.25;
    box-shadow: var(--shadow-sheet);
  }
  .absent-note .btn {
    flex: 0 0 auto;
    min-height: 40px;
    padding: 0 0.9rem;
    font-size: 1.05rem;
  }

  /* ---------- Your seat + hand ---------- */
  .my-area {
    --seat-avatar: clamp(44px, 7vh, 60px);
    position: relative;
    display: grid;
    justify-items: center;
    gap: 4px;
    padding: 0 12px max(10px, env(safe-area-inset-bottom));
    background: linear-gradient(to top, rgba(4, 16, 27, 0.55), transparent);
  }
  .me-seat {
    justify-self: center;
  }
  /* Opens above your hand: centred on phones, next to your picture in landscape (see below). */
  .emote-picker {
    position: absolute;
    z-index: 60;
    left: 12px;
    right: 12px;
    bottom: calc(100% + 6px);
    margin: 0 auto;
    max-width: max-content;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    padding: 8px;
    border-radius: 18px;
    background: var(--paper);
    box-shadow: var(--shadow-sheet);
  }
  .emote-picker button {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 44px;
    padding: 0 0.8rem;
    border: 0;
    border-radius: 12px;
    background: white;
    color: var(--ink);
    font-weight: 700;
    font-size: 0.95rem;
    white-space: nowrap;
    box-shadow: inset 0 0 0 1px var(--paper-line);
    cursor: pointer;
  }
  .emote-picker button:hover {
    background: var(--ice);
  }
  .emote-picker .emoji {
    font-size: 1.3em;
  }
  .hand {
    position: relative;
    width: min(100%, 760px);
  }

  /* ---------- The Run ---------- */
  .run-strip {
    grid-column: 1 / -1;
    display: flex;
    justify-content: center;
    margin-top: -0.4rem;
  }
  /* You on the left, your charms on the right. */
  .my-area.with-charms {
    grid-template-columns: minmax(0, 1fr) auto auto minmax(0, 1fr);
    align-items: center;
  }
  .with-charms .me-seat {
    grid-column: 2;
    margin-right: 12px;
  }
  .my-charms {
    grid-column: 3;
    min-width: 0;
  }
  .with-charms .hand {
    grid-column: 1 / -1;
    justify-self: center;
  }
  .new-bid {
    grid-template-columns: auto auto auto;
    align-items: center;
    color: var(--ink);
    font-weight: 600;
  }
  .new-bid > span {
    padding-left: 0.4rem;
  }
  .new-bid button {
    justify-content: center;
    font-size: 1.5rem;
  }
  .new-bid button:disabled {
    opacity: 0.4;
    text-decoration: line-through;
  }
  .swap {
    position: absolute;
    inset: 0;
    border: 0;
    border-radius: calc(var(--card-w) * 0.06);
    background: rgba(255, 211, 107, 0.18);
    box-shadow: inset 0 0 0 3px #ffd36b;
    cursor: pointer;
  }
  .fan {
    position: absolute;
    left: 50%;
    bottom: 6px;
    margin-left: calc(var(--card-w) / -2);
    transform-origin: 50% 120%;
    transform: translateX(var(--x)) translateY(calc(var(--lift) * -1)) rotate(var(--r));
  }
  .my-area.turn .hand {
    filter: drop-shadow(0 0 18px rgba(143, 221, 251, 0.25));
  }

  /* ---------- Watching (in place of your hand) ---------- */
  .watch-panel {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    padding: 12px 16px max(14px, env(safe-area-inset-bottom));
    text-align: center;
    background: linear-gradient(to top, rgba(4, 16, 27, 0.6), transparent);
  }
  .watch-title {
    margin: 0;
    max-width: 34ch;
    font-weight: 600;
  }
  /* Sits on the first line of the message, however it wraps. */
  .live-dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 0.45rem;
    vertical-align: 0.05em;
    border-radius: 50%;
    background: var(--heart);
    box-shadow: 0 0 0 0 rgba(226, 56, 77, 0.6);
    animation: live 1.6s ease-out infinite;
  }
  @keyframes live {
    70% {
      box-shadow: 0 0 0 8px rgba(226, 56, 77, 0);
    }
  }
  .watch-sub {
    margin: 0;
    color: var(--on-felt-muted);
    font-size: 0.92rem;
  }
  .away-seats {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .away-seat {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 4px 14px 4px 4px;
    border: 1.5px solid rgba(234, 244, 251, 0.35);
    border-radius: 999px;
    background: rgba(4, 16, 27, 0.45);
    color: var(--on-felt);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.1rem;
    cursor: pointer;
  }
  .away-seat:hover {
    border-color: var(--ice);
  }
  .away-seat .avatar {
    width: 34px;
    height: 34px;
    border-width: 2px;
  }
  .confirm {
    width: min(100%, 420px);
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
    white-space: nowrap;
  }

  /* ---------- Turn flash ---------- */
  .turn-flash {
    position: fixed;
    inset: 0;
    z-index: 150;
    pointer-events: none;
    animation: flash var(--flash-ms, 1000ms) ease-out forwards;
  }
  @keyframes flash {
    0%,
    100% {
      box-shadow: inset 0 0 0 0 transparent;
    }
    15% {
      box-shadow:
        inset 0 0 0 6px var(--ice),
        inset 0 0 60px rgba(143, 221, 251, 0.35);
    }
  }

  /* ---------- Sheets ---------- */
  .sheet-head {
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
  .close.corner {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 44px;
    height: 44px;
  }
  .close:hover {
    background: var(--paper-line);
  }
  .summary {
    width: min(100%, 480px);
  }
  .summary-sub {
    margin: 0.35rem 0 0.9rem;
    color: var(--ink-soft);
  }
  .summary table {
    width: 100%;
    border-collapse: collapse;
  }
  .summary th {
    padding: 0.3rem 0.4rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--ink-soft);
    text-align: center;
    border-bottom: 1px solid var(--paper-line);
  }
  .summary th:first-child {
    text-align: left;
  }
  .summary td {
    padding: 0.45rem 0.4rem;
    text-align: center;
    border-bottom: 1px solid var(--paper-line);
  }
  .summary td.num {
    font-size: 1.25rem;
  }
  .summary td.total {
    font-size: 1.6rem;
    font-weight: 800;
  }
  .summary tr.me .who {
    font-weight: 700;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    text-align: left !important;
    white-space: nowrap;
  }
  .who .avatar {
    width: 34px;
    height: 34px;
    border-width: 2px;
    border-color: white;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    font-size: 0.85rem;
    font-weight: 700;
    white-space: nowrap;
  }
  .tag.made {
    background: var(--made-soft);
    color: #17724f;
  }
  .tag.missed {
    background: var(--heart-soft);
    color: #a5202f;
  }
  .summary-actions {
    margin-top: 1.2rem;
  }
  .countdown {
    margin: 0.6rem 0 0;
    text-align: center;
    color: var(--ink-soft);
    font-size: 0.9rem;
  }

  /* ---------- Tablets (iPad and up): bigger seats, names and numbers ---------- */
  @media (min-width: 700px) and (min-height: 700px) {
    .topbar {
      padding: 16px 24px 4px;
    }
    .round-label {
      font-size: 1.7rem;
    }
    .round-meta {
      font-size: 1rem;
    }
    .status {
      font-size: 1.7rem;
      padding: 0.5rem 1.4rem;
    }
    .my-area {
      --seat-avatar: 80px;
      --seat-name: 1.45rem;
      --seat-tally: 1.35rem;
    }
  }

  /* ---------- Landscape tablets: your seat sits beside the hand, not above it ---------- */
  @media (orientation: landscape) and (min-width: 700px) and (min-height: 521px) {
    .my-area {
      --seat-avatar: clamp(56px, 10vh, 80px);
      grid-template-columns: minmax(0, 1fr) minmax(0, 640px) minmax(0, 1fr);
      align-items: center;
      column-gap: 12px;
    }
    .me-seat {
      grid-column: 1;
      grid-row: 1;
      justify-self: end;
    }
    .emote-picker {
      right: auto;
      margin: 0;
    }
    /* The strip sits under the hand number, out of the way. */
    .run-strip {
      grid-column: 1;
      justify-content: flex-start;
      margin-top: 0;
    }
    .my-area.with-charms {
      grid-template-columns: minmax(0, 1fr) minmax(0, 640px) minmax(0, 1fr);
    }
    .with-charms .me-seat {
      grid-column: 1;
      margin-right: 0;
    }
    .with-charms .hand {
      grid-column: 2;
    }
    .my-charms {
      grid-column: 3;
      grid-row: 1;
      justify-self: start;
    }
    .my-charms :global(.charms) {
      flex-direction: column;
    }
    .me-seat :global(.seat) {
      flex-direction: column;
      gap: 0.2rem;
    }
    .me-seat :global(.meta) {
      align-items: center;
    }
    .hand {
      grid-column: 2;
      grid-row: 1;
      width: 100%;
    }
  }
  /* ---------- Small / landscape phones ---------- */
  @media (max-width: 520px) {
    .topbar {
      padding: 8px 12px 0;
    }
    .topbar {
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 0.5rem;
    }
    .round-label {
      font-size: 1.15rem;
    }
    .round-target {
      display: none;
    }
    /* Always room for two lines: the text shrinks to fit rather than pushing the table down. */
    .status {
      display: grid;
      place-content: center;
      height: 2.6em;
      padding: 0 0.7rem;
      font-size: 1.05rem;
      line-height: 1.1;
    }
  }
  /* The bid panel's over these on small phones. They keep their place, so nothing else moves. */
  .my-area.bidding .me-seat,
  .my-area.bidding.idle-charms .my-charms {
    visibility: hidden;
  }
  @media (max-height: 520px) and (orientation: landscape) {
    .board {
      grid-template-columns: 1fr auto;
      grid-template-rows: auto minmax(0, 1fr);
    }
    .topbar {
      grid-column: 1 / -1;
    }
    .table-zone {
      padding: 4px 12px;
    }
    .my-area {
      background: none;
      align-content: end;
      width: min(46vw, 460px);
    }
    .round-target {
      display: none;
    }
    .run-strip {
      grid-row: 2;
      justify-content: flex-start;
      margin: 0;
    }
    .topbar {
      row-gap: 0;
      padding-top: 4px;
    }
    .lead,
    .status,
    .actions {
      grid-row: 1;
    }
    .lead {
      grid-column: 1;
    }
    .status {
      grid-column: 2;
    }
    .actions {
      grid-column: 3;
    }
    .watch-panel {
      align-content: center;
      width: 32vw;
      background: none;
    }
    .absent-note {
      padding: 0.2rem 0.25rem 0.2rem 0.6rem;
      font-size: 0.8rem;
    }
  }
</style>
