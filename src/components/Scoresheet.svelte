<script lang="ts">
  // The scoresheet for playing with real cards: seat everyone, draw the first dealer, then take the
  // bids and tick who got them, hand after hand. Runs entirely on this device (no game server) and
  // is saved after every tap, so it survives a refresh or a locked phone.
  import { onDestroy } from 'svelte';
  import { fly } from 'svelte/transition';
  import { MAX_PLAYERS } from '../../shared/types';
  import { MAX_GUEST_NAME_LENGTH, cleanGuestName } from '../../shared/players';
  import { v4 as uuidv4 } from 'uuid';
  import { isFamilyFace, profileKey } from '../../shared/players';
  import { familyFaces, getPlayerName } from '../avatarData';
  import { headForKey, pictureForKey } from '../avatarUtils';
  import { profiles } from '../utils/profiles';
  import { holdLocalGame, localGameStatus, saveLocalGame } from '../utils/localGames';
  import { backToTable } from '../utils/pages';
  import { bidBalanceText, TRICKS_PER_ROUND } from '../utils/gameUtils';
  import {
    dealerOf,
    emptySheet,
    moveSeat,
    SHORTEST_HAND_MS,
    endSheet,
    flipResult,
    forbiddenFor,
    isOver,
    isSheet,
    leadersOf,
    lowestTarget,
    MAX_TARGET,
    nextBidder,
    recordOf,
    resultPossible,
    saveRound,
    scoresOf,
    setBid,
    setTarget,
    startSheet,
    totalOf,
    winnerOf,
    type Sheet
  } from '../utils/scoresheet';
  import { soundEffects } from '../utils/soundEffects';
  import { showToast } from '../utils/toast';
  import BidSelector from './BidSelector.svelte';
  import ScoringTable from './ScoringTable.svelte';
  import ScoresheetGrid from './ScoresheetGrid.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import StatsSheet from './StatsSheet.svelte';
  import LeaveSheet from './ui/LeaveSheet.svelte';
  import ShareButton from './ui/ShareButton.svelte';
  import SlideButton from './ui/SlideButton.svelte';
  import Icon from './ui/Icon.svelte';

  const STORAGE_KEY = 'boa_whist_scoresheet';
  const MAX_UNDO = 40;

  function load(): { sheet: Sheet; past: Sheet[] } {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (isSheet(saved?.sheet)) {
        // Only a game that's part-way through waits here. Otherwise everyone's picked afresh.
        if (saved.sheet.firstDealer !== null && !isOver(saved.sheet)) return { sheet: saved.sheet, past: (saved.past ?? []).filter(isSheet) };
        return { sheet: { ...emptySheet(), target: saved.sheet.target }, past: [] };
      }
    } catch {
      /* nothing saved, or storage blocked: start afresh */
    }
    return { sheet: emptySheet(), past: [] };
  }
  let { sheet, past } = load();
  $: keep(sheet, past);
  function keep(sheet: Sheet, past: Sheet[]) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sheet, past }));
    } catch {
      /* storage blocked: it just won't survive a refresh */
    }
  }

  /** Moves on one step, remembering the last one for Undo. */
  function step(next: Sheet) {
    past = [...past, sheet].slice(-MAX_UNDO);
    sheet = next;
    editing = null;
    showingResult = false;
  }
  function undo() {
    if (!past.length) return;
    sheet = past[past.length - 1];
    past = past.slice(0, -1);
    editing = null;
    showingResult = false;
  }

  // ---------------------------------------------------------------------------
  // Where we are
  // ---------------------------------------------------------------------------
  /** A seat picked out by tapping, to change its bid. */
  let editing: number | null = null;
  /** The hand's just been scored: a moment to see who got it before the next one. */
  let showingResult = false;
  /** Everyone round the table (to start with), or the paper-style sheet. Remembered on this device. */
  const VIEW_KEY = 'boa_whist_scoresheet_main';
  let paper = false;
  try {
    paper = localStorage.getItem(VIEW_KEY) === 'sheet';
  } catch {
    /* storage blocked: start with the table */
  }
  function switchView() {
    paper = !paper;
    try {
      localStorage.setItem(VIEW_KEY, paper ? 'sheet' : 'table');
    } catch {
      /* storage blocked: it just isn't remembered */
    }
  }
  let statsOpen = false;

  // Leaving: a game that's part-way through can wait here, or be ended and saved.
  let leaving = false;
  let confirmingReset = false;
  function leave() {
    if (settingUp || over) return backToTable();
    confirmingReset = false;
    leaving = true;
  }
  function endAndSave() {
    leaving = false;
    step(endSheet(sheet));
    soundEffects.playGameEnd();
  }
  function resetAndExit() {
    if (!confirmingReset) return void (confirmingReset = true);
    keep({ ...emptySheet(), target: sheet.target }, []);
    backToTable();
  }
  const listNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  $: leaders = leadersOf(sheet).map((seat) => sheet.players[seat].name);
  $: topScore = Math.max(0, ...scores);
  $: gotNames = sheet.players.filter((_, seat) => lastRound?.made[seat]).map((p) => p.name);

  // Settings: the points to win can go up or down, but never low enough to finish the game.
  let settingsOpen = false;
  let target = 0;
  function openSettings() {
    target = sheet.target;
    settingsOpen = true;
  }
  function closeSettings() {
    settingsOpen = false;
    const next = setTarget(sheet, target);
    if (next !== sheet) step(next);
  }

  $: settingUp = sheet.firstDealer === null;
  $: scores = scoresOf(sheet);
  $: winner = settingUp ? null : winnerOf(sheet);
  $: lastRound = sheet.rounds[sheet.rounds.length - 1];
  $: over = !settingUp && isOver(sheet);
  $: dealer = settingUp ? null : dealerOf(sheet);
  $: bidding = editing ?? nextBidder(sheet);
  /** "Bids 9/7", then "2 over" once everyone has bid. */
  $: [bidsLabel, overUnder] = bidBalanceText(totalOf(sheet.bids)).split(' · ');
  $: gotIt = sheet.marking?.filter(Boolean).length ?? 0;
  $: adds = !sheet.marking || resultPossible(sheet.bids as number[], sheet.marking);
  let stage: 'setup' | 'draw' | 'bidding' | 'playing' | 'marking' | 'result' | 'won';
  $: stage = settingUp
    ? 'setup'
    : drawing !== null
      ? 'draw'
      : over
        ? 'won'
        : showingResult
          ? 'result'
          : sheet.marking
            ? 'marking'
            : bidding !== null
              ? 'bidding'
              : 'playing';
  $: seatAction = {
    setup: () => 'Drag to another seat, or use the arrow keys',
    draw: null,
    result: null,
    won: null,
    marking: () => 'Change',
    bidding: () => 'Set this bid',
    playing: () => 'Change this bid'
  }[stage];

  // Two quick taps on one button mustn't press the next one, which is in the same place.
  let changedAt = 0;
  $: stage, bidding, (changedAt = Date.now());
  const tooSoon = (ms = 500) => Date.now() - changedAt < ms;

  // Nobody plays a whole hand in a few seconds, so to begin with it takes a slide to score it, not a tap.
  let clock = Date.now();
  const clockTimer = setInterval(() => (clock = Date.now()), 1000);
  onDestroy(() => clearInterval(clockTimer));
  $: playedFor = Math.max(clock, changedAt) - (sheet.playingSince ?? 0);
  $: justDealt = playedFor >= 0 && playedFor < SHORTEST_HAND_MS;

  function tapSeat(seat: number) {
    if (stage === 'result' || stage === 'setup') return;
    if (stage === 'marking' && sheet.marking) {
      sheet = { ...sheet, marking: sheet.marking.map((m, i) => (i === seat ? !m : m)) };
    } else {
      editing = editing === seat ? null : seat;
    }
  }

  // A finished game goes to the family's stats, tagged as played in person. A correction made
  // afterwards replaces it.
  $: if (stage === 'won') {
    const record = recordOf(sheet, Date.now());
    if (record) saveLocalGame(record);
  } else if (sheet.id) holdLocalGame(sheet.id);
  const SAVE_TEXT = {
    saving: 'Saving to Stats…',
    saved: 'Saved to Stats.',
    waiting: 'No connection: this game will be saved to Stats later.',
    refused: "This game couldn't be saved to Stats."
  };

  // ---------------------------------------------------------------------------
  // Setting up
  // ---------------------------------------------------------------------------
  let guestName = '';
  $: guests = sheet.players.filter((p) => !isFamilyFace(p.key));
  /** People who've made their own profile and aren't seated yet: one tap adds them. */
  $: waiting = $profiles.filter((p) => !seatOf.has(profileKey(p.id)));
  $: seatOf = new Map(sheet.players.map((p, i) => [p.key, i]));

  function addPlayer(key: string, name: string): boolean {
    if (sheet.players.length >= MAX_PLAYERS) {
      showToast(`${MAX_PLAYERS} players is the most that 7 cards each allows.`);
      return false;
    }
    sheet = { ...sheet, players: [...sheet.players, { key, name }] };
    return true;
  }
  function removePlayer(key: string) {
    sheet = { ...sheet, players: sheet.players.filter((p) => p.key !== key) };
    editing = null;
  }
  function addGuest() {
    const name = cleanGuestName(guestName);
    if (!name) {
      showToast(`Use up to ${MAX_GUEST_NAME_LENGTH} letters or numbers. For family, tap their picture.`, 'error');
      return;
    }
    const key = `guest:${name.toLowerCase()}`;
    if (seatOf.has(key)) showToast(`${name} is already at the table.`);
    else if (addPlayer(key, name)) guestName = '';
  }

  // ---------------------------------------------------------------------------
  // Drawing the first dealer: a highlight runs round the table and slows to a stop
  // ---------------------------------------------------------------------------
  let drawing: number | null = null;
  let drawn = false;
  let drawTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(drawTimer));

  function start() {
    if (sheet.players.length < 2) return;
    step(startSheet(sheet, Math.random(), uuidv4()));
    const n = sheet.players.length;
    const landing = dealerOf(sheet);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // It sets off from anywhere, so where it starts doesn't give away where it will stop.
    let left = calm ? 0 : 14 + Math.floor(Math.random() * n);
    drawn = false;
    const hop = () => {
      drawing = (((landing - left) % n) + n) % n;
      if (left === 0) {
        drawn = true;
        soundEffects.playAvatarSelect();
        drawTimer = setTimeout(() => (drawing = null), 1800);
        return;
      }
      soundEffects.playCard();
      left--;
      drawTimer = setTimeout(hop, left > 6 ? 70 : 90 + (6 - left) * 45);
    };
    hop();
  }

  // ---------------------------------------------------------------------------
  // Each hand
  // ---------------------------------------------------------------------------
  function bid(value: number) {
    if (bidding === null || dealer === null || tooSoon(250)) return;
    const seat = bidding;
    const dealerHadBid = sheet.bids[dealer] !== null;
    const next = setBid(sheet, seat, value);
    const allIn = next.bids.every((b) => b !== null);
    step({ ...next, playingSince: allIn ? (sheet.playingSince ?? Date.now()) : undefined });
    soundEffects.playBidReceived();
    if (seat !== dealer && dealerHadBid && sheet.bids[dealer] === null) {
      showToast(`That makes ${TRICKS_PER_ROUND}, so ${sheet.players[dealer].name} has to bid again.`);
    }
  }
  function finishHand() {
    if (tooSoon()) return;
    step({ ...sheet, marking: sheet.players.map(() => false) });
  }
  function saveHand() {
    if (tooSoon()) return;
    step(saveRound(sheet));
    if (isOver(sheet)) return soundEffects.playGameEnd();
    showingResult = true;
    if (lastOf(sheet).made.includes(true)) soundEffects.playHandWin();
    else soundEffects.playHandLose();
  }
  const lastOf = (s: Sheet) => s.rounds[s.rounds.length - 1];
  /** Puts right an earlier hand, without moving on from wherever we are. */
  function correct(round: number, seat: number) {
    const showing = showingResult;
    step(flipResult(sheet, round, seat));
    showingResult = showing;
  }
  function nextHand() {
    if (!tooSoon()) showingResult = false;
  }
  function newTable() {
    step({ ...emptySheet(), target: sheet.target, players: sheet.players });
  }

  $: setupHint = sheet.players.length < 2 ? 'Tap yourself, then everyone clockwise' : 'Clockwise from you. Drag people to move them.';

  $: finalCard = {
    title: winner !== null ? `${sheet.players[winner].name} wins!` : `${listNames(leaders)} tie!`,
    subtitle: `First to ${sheet.target} · ${sheet.rounds.length} ${sheet.rounds.length === 1 ? 'hand' : 'hands'}`,
    heroes: leadersOf(sheet).map((seat) => headForKey(sheet.players[seat].key, sheet.players[seat].name, $profiles)),
    rows: standings.map((s) => ({ picture: pictureForKey(s.key, s.name, $profiles), name: s.name, value: String(s.score), first: s.score === topScore }))
  };
  $: standings = sheet.players.map((p, seat) => ({ ...p, seat, score: scores[seat] })).sort((a, b) => b.score - a.score);
</script>

<main class="sheet-page {stage}">
  <header class="top">
    <button class="icon-btn" type="button" aria-label={settingUp || over ? 'Back to the menu' : 'Leave or end the game'} on:click={leave}><Icon name="close" /></button>
    <div class="title">
      <h1>{settingUp ? 'Scoresheet' : over ? 'Final scores' : stage === 'result' ? `Hand ${sheet.rounds.length} finished` : `Hand ${sheet.rounds.length + 1}${stage === 'marking' ? ' finished' : ''}`}</h1>
      <p role={settingUp ? 'status' : undefined}>{settingUp ? setupHint : `First to ${sheet.target}${dealer !== null && drawing === null && !over ? ` · ${sheet.players[dealer].name} deals${stage === 'result' ? ' next' : ''}` : ''}`}</p>
    </div>
    {#if !settingUp}
      <button class="icon-btn" type="button" aria-label="Undo" disabled={!past.length || drawing !== null} on:click={undo}><Icon name="undo" /></button>
      <button class="view" type="button" aria-label={paper ? 'Show everyone round the table' : 'Show the scoresheet'} disabled={drawing !== null} on:click={switchView}>
        <Icon name={paper ? 'table' : 'sheet'} size={20} /> <span>{paper ? 'Table' : 'Sheet'}</span>
      </button>
      <button class="icon-btn" type="button" aria-label="Settings" disabled={drawing !== null} on:click={openSettings}><Icon name="settings" /></button>
    {/if}
  </header>

  <section class="board" aria-label={paper ? 'The scores' : 'The table'}>
    {#if paper && !settingUp && stage !== 'draw'}
      <ScoresheetGrid
        {sheet}
        active={stage === 'bidding' ? bidding : null}
        on:seat={(e) => tapSeat(e.detail)}
        on:flip={(e) => correct(e.detail.round, e.detail.seat)}
        on:end={leave}
      />
    {:else}
    <ScoringTable
      {stage}
      hand={sheet.rounds.length}
      winners={over ? leadersOf(sheet) : []}
      lastMade={lastRound?.made ?? null}
      players={sheet.players}
      scores={settingUp || stage === 'draw' ? null : scores}
      bids={stage === 'result' ? lastRound.bids : sheet.bids}
      dealer={stage === 'draw' || stage === 'won' ? (drawn ? dealer : null) : dealer}
      active={drawing ?? (stage === 'bidding' || stage === 'playing' ? bidding : null)}
      marking={stage === 'result' ? lastRound.made : sheet.marking}
      action={seatAction}
      on:seat={(e) => tapSeat(e.detail)}
      on:arrange={(e) => (sheet = { ...sheet, players: moveSeat(sheet.players, e.detail.from, e.detail.to) })}
    >
      {#if settingUp && !sheet.players.length}
        <p class="mid">Nobody's sat down yet</p>
      {:else if stage === 'draw'}
        <p class="mid big">{drawn && dealer !== null ? `${sheet.players[dealer].name} deals!` : 'Who deals first?'}</p>
      {:else if stage === 'bidding' || stage === 'marking'}
        <p class="mid big">{bidsLabel}</p>
        {#if stage !== 'bidding' && overUnder}<p class="mid big">{overUnder}</p>{/if}
      {/if}
    </ScoringTable>
    {/if}
  </section>

  <section class="panel">
    {#if stage === 'setup'}
      <ul class="tray">
        {#each familyFaces as face (face)}
          {@const seat = seatOf.get(face)}
          <li>
            <button
              type="button"
              class="pick"
              class:in={seat !== undefined}
              data-face={face}
              data-no-button-sound="true"
              aria-pressed={seat !== undefined}
              on:click={() => (seat === undefined ? addPlayer(face, getPlayerName(face)) : removePlayer(face))}
            >
              <span class="photo">
                <img src={pictureForKey(face, getPlayerName(face), $profiles)} alt="" />
                {#if seat !== undefined}<span class="order num">{seat + 1}</span>{/if}
              </span>
              <span>{getPlayerName(face)}</span>
            </button>
          </li>
        {/each}
      </ul>
      <div class="extras">
        <form class="guest" on:submit|preventDefault={addGuest}>
          <input bind:value={guestName} maxlength={MAX_GUEST_NAME_LENGTH} placeholder="Add a guest" aria-label="Someone else’s name" autocapitalize="words" enterkeyhint="done" />
          <button type="submit" disabled={!guestName.trim()}>Add</button>
        </form>
        {#each waiting as p (p.id)}
          <button type="button" class="chip add" data-no-button-sound="true" aria-label="Add {p.name}" on:click={() => addPlayer(profileKey(p.id), p.name)}><Icon name="plus" size={14} /> {p.name}</button>
        {/each}
        {#each guests as g (g.key)}
          <button type="button" class="chip" aria-label="Remove {g.name}" on:click={() => removePlayer(g.key)}>{g.name} <Icon name="x" size={14} /></button>
        {/each}
        <div class="target" role="group" aria-label="Points to win">
          <span>First to</span>
          {#each [...new Set([1, 2, 3, 4, 5, sheet.target])] as n}
            <button type="button" class="num" class:on={sheet.target === n} aria-pressed={sheet.target === n} on:click={() => (sheet = { ...sheet, target: n })}>{n}</button>
          {/each}
        </div>
      </div>
      <button class="btn btn-primary btn-block go" type="button" disabled={sheet.players.length < 2} on:click={start}>
        {sheet.players.length < 2 ? 'Seat at least 2 players' : 'Draw the first dealer'}
      </button>
    {:else if stage === 'draw'}
      <p class="prompt">{drawn ? 'The deal moves clockwise after every hand.' : 'Drawing…'}</p>
    {:else if stage === 'bidding' && bidding !== null}
      {@const forbidden = forbiddenFor(sheet, bidding)}
      <div class="paper">
        <!-- New for each person, so nothing's left looking chosen from the one before. -->
        {#key bidding}
          <div class="asking" in:fly={{ x: 28, duration: 200 }}>
            <h2>What does {sheet.players[bidding].name} bid?</h2>
            <BidSelector forbidden={forbidden === null ? [] : [forbidden]} on:bid={(e) => bid(e.detail.bid)} />
          </div>
        {/key}
        <p class="note">
          {#if forbidden !== null}
            Bidding last, so not {forbidden}: that would make the total {TRICKS_PER_ROUND}.
          {:else}
            Tap anyone {paper ? 'in the bottom row' : 'at the table'} to set or change their bid.
          {/if}
        </p>
      </div>
    {:else if stage === 'playing'}
      <p class="prompt">{bidsLabel}{overUnder ? `, ${overUnder}` : ''}. Play the hand!</p>
      {#if justDealt}
        <SlideButton label="Slide to score the hand" on:done={finishHand} />
      {:else}
        <button class="btn btn-primary btn-block" type="button" on:click={finishHand}>Score the hand</button>
      {/if}
    {:else if stage === 'marking'}
      <p class="prompt">Tap everyone who <strong>got their bid</strong></p>
      {#if !adds}<p class="warn" role="status">Is that right? It doesn't add up to {TRICKS_PER_ROUND} tricks.</p>{/if}
      <button class="btn btn-primary btn-block" type="button" on:click={saveHand}>
        {gotIt === 0 ? 'Nobody got it: save' : `Save: ${gotIt} got ${gotIt === 1 ? 'their bid' : 'their bids'}`}
      </button>
    {:else if stage === 'result'}
      <div class="paper finished">
        <h2>{gotNames.length === 0 ? 'Nobody got it!' : gotNames.length === sheet.players.length ? 'Everyone got it!' : `${listNames(gotNames)} got it!`}</h2>
        <p class="note">{topScore ? `${listNames(leaders)} ${leaders.length > 1 ? 'lead' : 'leads'} with ${topScore} of ${sheet.target}.` : 'No points yet.'}</p>
      </div>
      <button class="btn btn-primary btn-block" type="button" on:click={nextHand}>Next hand</button>
    {:else if over}
      <div class="paper">
        <h2 class="wins"><Icon name="trophy" size={26} /> {winner !== null ? `${sheet.players[winner].name} wins!` : `${listNames(leaders)} tie!`}</h2>
        <ol class="standings">
          {#each standings as s (s.key)}
            <li class:first={s.score === topScore}><span>{s.name}</span><span class="num">{s.score}</span></li>
          {/each}
        </ol>
      </div>
      <p class="hint" role="status">
        {SAVE_TEXT[$localGameStatus]}
      </p>
      <div class="pair">
        <button class="btn btn-primary" type="button" on:click={start}>Play again</button>
        <button class="btn btn-ghost" type="button" on:click={newTable}>Change players</button>
        <ShareButton card={finalCard} />
        <button class="btn btn-ghost" type="button" on:click={() => (statsOpen = true)}>Stats</button>
      </div>
    {/if}
  </section>
</main>

{#if leaving}
  <LeaveSheet title="Finished playing?" on:close={() => (leaving = false)}>
    <button class="btn btn-primary btn-block" type="button" disabled={!leaders.length} on:click={endAndSave}>End here and save</button>
    <p>
      {#if leaders.length}
        {listNames(leaders)} {leaders.length > 1 ? 'share the win' : 'wins'} with {topScore}.{sheet.bids.some((b) => b !== null) ? " The hand you're on won't count." : ''}
      {:else}
        Nobody has a point yet, so there's nothing to save.
      {/if}
    </p>
    <button class="btn btn-ghost btn-block" type="button" on:click={backToTable}>Exit to the menu</button>
    <p>The game stays here, so you can carry on later.</p>
    <button class="btn btn-danger btn-block" type="button" on:click={resetAndExit}>{confirmingReset ? 'Tap again to throw it away' : 'Reset and exit without saving'}</button>
  </LeaveSheet>
{/if}

{#if settingsOpen}
  <SettingsSheet context="scoresheet" on:close={closeSettings}>
    {#if !over}
      <div class="goal" role="group" aria-label="Points to win">
        <strong>Points to win</strong>
        <button type="button" aria-label="One less" disabled={target <= lowestTarget(sheet)} on:click={() => target--}><Icon name="minus" /></button>
        <output class="num" aria-live="polite">{target}</output>
        <button type="button" aria-label="One more" disabled={target >= MAX_TARGET} on:click={() => target++}><Icon name="plus" /></button>
        {#if topScore}<span>The top score is {topScore}, so it can be {lowestTarget(sheet)} or more.</span>{/if}
      </div>
    {/if}
  </SettingsSheet>
{/if}

{#if statsOpen}
  <StatsSheet where="local" on:close={() => (statsOpen = false)} />
{/if}

<style>
  .sheet-page {
    height: 100dvh;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
    padding: max(10px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
    overflow: hidden;
  }
  /* The hand's over: the whole screen warms up, so it's plain it isn't being played any more. */
  .sheet-page::before {
    content: '';
    position: fixed;
    inset: 0;
    z-index: -1;
    background: radial-gradient(100% 80% at 50% 42%, #a8641f, #6b3a1c 55%, #35202a);
    opacity: 0;
    transition: opacity 500ms;
    pointer-events: none;
  }
  .marking::before,
  .result::before {
    opacity: 1;
  }
  .finished {
    animation: finished 420ms var(--ease-out);
  }
  @keyframes finished {
    from {
      opacity: 0;
      transform: scale(0.8);
    }
    60% {
      transform: scale(1.04);
    }
  }
  .top {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .title {
    flex: 1;
    min-width: 0;
  }
  .title h1,
  .title p {
    margin: 0;
    line-height: 1.1;
  }
  .title h1 {
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 1.6rem;
  }
  .title p {
    color: var(--on-felt-muted);
    font-size: 0.92rem;
  }
  .icon-btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .view {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 44px;
    padding: 0 0.8rem;
    border: 1.5px solid rgba(234, 244, 251, 0.22);
    border-radius: 999px;
    background: rgba(11, 34, 54, 0.55);
    color: var(--on-felt);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.1rem;
    cursor: pointer;
  }
  .view:disabled {
    opacity: 0.4;
  }
  .goal {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.7rem 0;
    border-top: 1px solid var(--paper-line);
    color: var(--ink);
  }
  .goal strong {
    flex: 1;
    line-height: 1.15;
  }
  .goal span {
    flex: 1 0 100%;
    color: var(--ink-soft);
    font-size: 0.9rem;
  }
  .goal button {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border: 0;
    border-radius: 12px;
    background: var(--ink);
    color: var(--ice);
    cursor: pointer;
  }
  .goal button:disabled {
    background: #e4ebf2;
    color: #9aabba;
    cursor: default;
  }
  .goal output {
    min-width: 1.4em;
    text-align: center;
    font-size: 1.9rem;
    line-height: 1;
  }
  .board {
    min-height: 0;
  }
  .mid {
    margin: 0;
    color: var(--on-felt-muted);
    line-height: 1.2;
  }
  .mid.big {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.35rem;
    color: var(--on-felt);
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    width: min(100%, 560px);
    margin: 0 auto;
    min-height: 0;
  }
  .prompt,
  .warn {
    margin: 0;
    text-align: center;
  }
  .prompt {
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 1.45rem;
    line-height: 1.15;
  }
  .warn {
    color: #ffd36b;
    line-height: 1.3;
  }

  .hint {
    margin: 0;
    color: var(--on-felt-muted);
    font-size: 0.92rem;
    line-height: 1.3;
    text-align: center;
  }
  .link {
    padding: 0.3rem 0;
    border: 0;
    background: none;
    color: var(--ice);
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  /* ---------- Setting up ---------- */
  .tray {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 6px;
  }
  .pick {
    width: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    gap: 0.25rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--on-felt);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: min(1.05rem, 4.2vw);
    line-height: 1.1;
    cursor: pointer;
    touch-action: manipulation;
  }
  .photo {
    position: relative;
    width: min(100%, 60px);
    aspect-ratio: 1;
  }
  .photo img {
    width: 100%;
    height: 100%;
    border-radius: 28%;
    object-fit: cover;
    background: linear-gradient(160deg, var(--felt-light), var(--felt-deep));
    box-shadow: inset 0 0 0 2px rgba(234, 244, 251, 0.12);
  }
  .pick.in img {
    box-shadow: 0 0 0 3px var(--ice);
  }
  .pick.in {
    color: var(--ice);
  }
  .order {
    position: absolute;
    right: -5px;
    top: -5px;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--ice);
    color: var(--ink);
    font-size: 15px;
    line-height: 1;
  }
  .extras {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px 14px;
  }
  .guest {
    display: flex;
    flex: 1 1 170px;
    max-width: 280px;
  }
  .guest input,
  .guest button {
    min-height: 42px;
    border: 1.5px solid rgba(234, 244, 251, 0.3);
    background: rgba(4, 16, 27, 0.45);
    color: var(--on-felt);
    font: inherit;
  }
  .guest input {
    flex: 1;
    min-width: 0;
    padding: 0 0.8rem;
    border-right: 0;
    border-radius: 999px 0 0 999px;
    font-size: max(16px, 1rem); /* smaller makes iPhones zoom in */
  }
  .guest input::placeholder {
    color: var(--on-felt-muted);
  }
  .guest button {
    padding: 0 1rem;
    border-radius: 0 999px 999px 0;
    font-weight: 700;
    cursor: pointer;
  }
  .guest button:disabled {
    color: var(--on-felt-muted);
    cursor: default;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 38px;
    padding: 0 0.8rem;
    border: 0;
    border-radius: 999px;
    background: rgba(143, 221, 251, 0.18);
    color: var(--ice);
    font-weight: 700;
    cursor: pointer;
  }
  .target {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .target span {
    margin-right: 0.3rem;
    white-space: nowrap;
  }
  .target button {
    width: 36px;
    height: 42px;
    border: 0;
    border-radius: 10px;
    background: rgba(4, 16, 27, 0.45);
    color: var(--on-felt-muted);
    font-size: 1.2rem;
    cursor: pointer;
  }
  .target button.on {
    background: var(--ice);
    color: var(--ink);
  }

  /* ---------- Bids and results ---------- */
  .paper {
    padding: 0.9rem 0.9rem 0.8rem;
    border-radius: var(--radius-lg);
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-sheet);
  }
  .paper h2 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 1.5rem;
    line-height: 1.05;
    text-align: center;
  }
  .note {
    margin: 0.6rem 0 0;
    color: var(--ink-soft);
    font-size: 0.9rem;
    line-height: 1.3;
    text-align: center;
  }
  .wins {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
  }
  .standings {
    list-style: none;
    margin: 0.6rem 0 0;
    padding: 0;
    columns: 2;
    column-gap: 1.2rem;
  }
  .standings li {
    display: flex;
    justify-content: space-between;
    padding: 0.2rem 0.5rem;
    break-inside: avoid;
  }
  .standings span:first-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .standings .num {
    font-size: 1.2rem;
    line-height: 1.2;
  }
  .standings .first {
    border-radius: 8px;
    background: #fff1c9;
    font-weight: 800;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .pair :global(.btn) {
    padding: 0 0.4rem;
    font-size: 1.15rem;
    white-space: nowrap;
  }

  /* Just the picture, so the hand and the points to win have room. */
  @media (max-width: 520px) {
    .view {
      width: 44px;
      padding: 0;
      justify-content: center;
    }
    .view span {
      display: none;
    }
    .tray {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  /* Small phones: the setup panel scrolls if it has to, but the table always keeps some room. */
  .setup {
    grid-template-rows: auto minmax(140px, 1fr) minmax(0, auto);
  }
  .setup .panel {
    overflow-y: auto;
    padding: 6px 6px 8px; /* so the number badges and the button's edge aren't clipped */
  }
  .setup .go {
    position: sticky;
    bottom: 0;
    z-index: 1;
    flex: 0 0 auto;
  }
  .setup .go:disabled {
    background: #1b4261;
  }

  @media (max-height: 700px) {
    .setup .panel {
      gap: 0.4rem;
    }
  }

  /* Landscape: the table on the left, what to do next on the right. */
  @media (orientation: landscape) and (min-width: 640px) {
    .sheet-page {
      grid-template-columns: minmax(0, 1fr) minmax(300px, 42%);
      grid-template-rows: auto minmax(0, 1fr);
      column-gap: 1.5rem;
    }
    .top {
      grid-column: 1 / -1;
    }
    .panel {
      align-self: center;
      max-height: 100%;
    }
    .tray {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .photo {
      width: min(100%, 76px);
    }
  }
  @media (orientation: landscape) and (max-height: 520px) {
    .tray {
      grid-template-columns: repeat(8, minmax(0, 1fr));
    }
    .pick {
      font-size: min(0.8rem, 1.6vw);
    }
    .won .panel {
      gap: 0.25rem;
    }
    .pair {
      gap: 6px;
    }
    .pair :global(.btn) {
      min-height: 42px;
    }
    .extras {
      gap: 4px 10px;
    }
    .won .paper {
      padding: 0.5rem 0.8rem;
    }
    .won .paper h2 {
      font-size: 1.25rem;
    }
    .won .standings {
      margin-top: 0.3rem;
      font-size: 0.9rem;
    }
    .won .standings li {
      padding: 0 0.5rem;
      line-height: 1.25;
    }
    .won .standings .num {
      font-size: 1rem;
    }
  }
</style>
