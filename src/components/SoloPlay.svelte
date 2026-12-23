<script lang="ts">
  // Pressing Play on your own: climb the ladder, or choose how many computers and how good they are.
  // The game runs on this device, so it needs no signal.
  import { onMount } from 'svelte';
  import { gameState } from '../store';
  import { MAX_PLAYERS, type BotDifficulty } from '../../shared/types';
  import { botAvatarUrl } from '../avatarUtils';
  import { askingSolo, offlineGameInProgress } from '../offline/offlineGame';
  import { setupForLevel, type SoloSetup } from '../offline/saved';
  import { me, statsKeyOf } from '../utils/me';
  import { playSolo } from '../utils/pages';
  import GuestSheet from './GuestSheet.svelte';
  import Ladder from './Ladder.svelte';
  import ProfileSheet from './ProfileSheet.svelte';
  import Icon from './ui/Icon.svelte';

  const KEY = 'boa_whist_solo';
  const difficulties: { value: BotDifficulty; label: string; hint: string }[] = [
    { value: 'easy', label: 'Easy', hint: 'Plays by rules of thumb and makes the odd slip.' },
    { value: 'medium', label: 'Medium', hint: 'Looks ahead a little before each bid and card.' },
    { value: 'hard', label: 'Hard', hint: 'Thinks through hundreds of possible deals every move.' }
  ];

  /** The same as last time, or the family table's settings the first time. */
  function load(): SoloSetup {
    const table = $gameState;
    const setup: SoloSetup = {
      computers: 3,
      difficulty: table?.botDifficulty ?? 'medium',
      winningScore: table?.winningScore ?? 5,
      gameSpeed: table?.gameSpeed ?? 'normal'
    };
    try {
      const last = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      if (Number.isInteger(last.computers) && last.computers >= 1 && last.computers < MAX_PLAYERS) setup.computers = last.computers;
      if (difficulties.some((d) => d.value === last.difficulty)) setup.difficulty = last.difficulty;
      if ([1, 2, 3, 4, 5].includes(last.winningScore)) setup.winningScore = last.winningScore;
      if (!table && ['slow', 'normal', 'fast'].includes(last.gameSpeed)) setup.gameSpeed = last.gameSpeed;
    } catch {
      /* nothing saved, or storage blocked */
    }
    return setup;
  }
  const setup = load();
  $: hint = difficulties.find((d) => d.value === setup.difficulty)?.hint;

  /** With a game under way, the choices only show if they'd rather start again. */
  let startAgain = !$offlineGameInProgress;
  let guest = false;
  let custom = false;
  const close = () => askingSolo.set(false);
  onMount(() => close); // gone from the screen for any reason: no longer asking

  function play() {
    try {
      localStorage.setItem(KEY, JSON.stringify(setup));
    } catch {
      /* storage blocked: it just isn't remembered */
    }
    close();
    playSolo(setup);
  }
  function playLevel(level: number) {
    close();
    playSolo(setupForLevel(level, setup.gameSpeed));
  }
  function carryOn() {
    close();
    playSolo();
  }
</script>

<svelte:window on:keydown={(e) => e.key === 'Escape' && close()} />

{#if guest && !$me}
  <GuestSheet on:close={() => ((guest = false), $me || close())} />
{:else if !$me}
  <ProfileSheet on:close={() => $me || close()} on:guest={() => (guest = true)} />
{:else}
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="solo-title">
    <button class="overlay-dismiss" type="button" aria-label="Close" on:click={close}></button>
    <div class="sheet solo">
      <header>
        <h3 id="solo-title">Practice</h3>
        <button class="close" type="button" aria-label="Close" on:click={close}><Icon name="close" /></button>
      </header>
      {#if !startAgain}
        <button class="btn btn-primary btn-block carry-on" type="button" on:click={carryOn}>Carry on your game</button>
        <button class="btn btn-ghost btn-block carry-on" type="button" on:click={() => (startAgain = true)}>Start a new game</button>
      {:else}
      <div class="segmented two" role="group" aria-label="Which kind of practice">
        <button type="button" class:active={!custom} aria-pressed={!custom} on:click={() => (custom = false)}>Ladder</button>
        <button type="button" class:active={custom} aria-pressed={custom} on:click={() => (custom = true)}>Custom game</button>
      </div>
      {#if !custom}
        <Ladder person={statsKeyOf($me)} on:play={(e) => playLevel(e.detail)} />
      {:else}
      <fieldset>
        <legend>How many computers?</legend>
        <div class="segmented six">
          {#each Array(MAX_PLAYERS - 1) as _, i}
            <button type="button" class="num" class:active={setup.computers === i + 1} aria-pressed={setup.computers === i + 1} on:click={() => (setup.computers = i + 1)}>{i + 1}</button>
          {/each}
        </div>
        <div class="robots" aria-hidden="true">
          {#each Array(setup.computers) as _, i (i)}<img src={botAvatarUrl(`Player ${i + 2}`)} alt="" />{/each}
        </div>
      </fieldset>
      <fieldset>
        <legend>How good are they?</legend>
        <div class="segmented three">
          {#each difficulties as d}
            <button type="button" class:active={setup.difficulty === d.value} aria-pressed={setup.difficulty === d.value} on:click={() => (setup.difficulty = d.value)}>{d.label}</button>
          {/each}
        </div>
        <p class="note">{hint}</p>
      </fieldset>
      <fieldset class="row">
        <legend>First to</legend>
        <div class="segmented five">
          {#each [1, 2, 3, 4, 5] as n}
            <button type="button" class="num" class:active={setup.winningScore === n} aria-pressed={setup.winningScore === n} on:click={() => (setup.winningScore = n)}>{n}</button>
          {/each}
        </div>
      </fieldset>
      <button class="btn btn-primary btn-block deal" type="button" data-no-button-sound="true" on:click={play}>Play</button>
      {/if}
      {/if}
    </div>
  </div>
{/if}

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
  .close:hover {
    background: var(--paper-line);
  }
  .carry-on {
    margin-top: 0.9rem;
  }
  fieldset {
    margin: 0.8rem 0 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 0.35rem;
    font-weight: 700;
  }
  .segmented {
    display: grid;
    gap: 4px;
    padding: 4px;
    border-radius: 14px;
    background: var(--paper-line);
  }
  .two {
    grid-template-columns: repeat(2, 1fr);
    margin-top: 0.6rem;
  }
  .six {
    grid-template-columns: repeat(6, 1fr);
  }
  .five {
    grid-template-columns: repeat(5, 1fr);
  }
  .three {
    grid-template-columns: repeat(3, 1fr);
  }
  .segmented button {
    min-height: 44px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--ink-soft);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.15rem;
    cursor: pointer;
  }
  .segmented button.active {
    background: white;
    color: var(--ink);
    box-shadow: 0 2px 6px rgba(14, 34, 53, 0.18);
  }
  .robots {
    display: flex;
    justify-content: center;
    gap: 6px;
    margin-top: 0.5rem;
  }
  .robots img {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    animation: pop 260ms var(--ease-out) both;
  }
  @keyframes pop {
    from {
      transform: scale(0);
    }
  }
  .note {
    margin: 0.35rem 0 0;
    color: var(--ink-soft);
    font-size: 0.92rem;
  }
  .deal {
    margin-top: 1.1rem;
  }
  @media (max-height: 700px) {
    .solo {
      max-height: calc(100dvh - 12px);
      padding: 0.8rem 1.2rem 1rem;
    }
  }
  /* Sideways phones: no room for the extras. */
  @media (max-height: 520px) {
    .solo {
      width: min(100%, 640px);
      max-height: calc(100dvh - 12px);
      padding: 0.5rem 1.2rem 0.8rem;
    }
    .two {
      margin-top: 0;
    }
    .robots,
    .note {
      display: none;
    }
    fieldset {
      display: grid;
      grid-template-columns: 11rem 1fr;
      align-items: center;
      margin-top: 0.4rem;
    }
    legend {
      float: left;
      margin: 0;
    }
    .segmented button {
      min-height: 40px;
    }
    .deal,
    .carry-on {
      margin-top: 0.6rem;
    }
  }
</style>
