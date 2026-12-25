<script lang="ts">
  // The end of a run: how many hands you lasted, and whether that's your best.
  import { onMount } from 'svelte';
  import { gameState, localPlayer, roomId } from '../../store';
  import { socket } from '../../socket';
  import { BOSSES, CHARMS } from '../../../shared/run';
  import { statsKeyOfPlayer } from '../../../shared/players';
  import { getPlayerHeadUrl } from '../../avatarUtils';
  import { localGameStatus } from '../../utils/localGames';
  import { bestRuns } from '../../utils/runs';
  import { soundEffects } from '../../utils/soundEffects';
  import Figure from '../Figure.svelte';
  import StatsSheet from '../StatsSheet.svelte';
  import Icon from '../ui/Icon.svelte';

  let statsOpen = false;
  onMount(() => soundEffects.playGameEnd());

  $: run = $gameState?.run;
  $: hands = $gameState?.roundNumber ?? 0;
  $: mine = $localPlayer ? $bestRuns[statsKeyOfPlayer($localPlayer)] : undefined;
  $: best = Math.max(mine?.best ?? 0, hands);
  $: newBest = !!mine && hands > mine.beat;

  function again() {
    soundEffects.playGameStart();
    socket.emit('rematch_game', { roomId: $roomId });
  }
  const leave = () => socket.emit('cancel_game', { roomId: $roomId });
</script>

{#if run && $localPlayer}
  <div class="run-over">
    <div class="content">
      <section class="hero">
        <div class="you"><Figure head={getPlayerHeadUrl($localPlayer)} cheering={newBest} /></div>
        <h1><span class="num">{hands}</span> {hands === 1 ? 'hand' : 'hands'}</h1>
        {#if newBest}
          <p class="best new"><Icon name="trophy" size={20} /> {(mine?.beat ?? 0) > 0 ? `New best! It was ${mine?.beat}.` : 'Your first run. That’s the one to beat.'}</p>
        {:else}
          <p class="best">{hands === best ? 'That equals your best.' : `Your best is ${best}.`}</p>
        {/if}
      </section>
      <section class="card">
        {#if run.result}
          <p>Your last life went on {run.result.boss ? BOSSES[run.result.boss].name : `hand ${hands}`}: you bid <strong class="num">{run.result.bid}</strong> and won <strong class="num">{run.result.won}</strong>.</p>
        {/if}
        <dl>
          <dt>Bosses beaten</dt>
          <dd>{#each run.beaten.slice(-6) as b}<span class="chip">{BOSSES[b].icon} {BOSSES[b].name}</span>{:else}None this time{/each}{#if run.beaten.length > 6}<span class="chip">+{run.beaten.length - 6}</span>{/if}</dd>
          <dt>Charms</dt>
          <dd>{#each run.charms as c}<span class="chip">{CHARMS[c.id].icon} {CHARMS[c.id].name}</span>{:else}None yet{/each}</dd>
        </dl>
      </section>
      <div class="actions">
        <button class="btn btn-primary" type="button" data-no-button-sound="true" on:click={again}>Go again</button>
        <button class="btn btn-ghost" type="button" on:click={leave}>Back to the table</button>
        {#if $localGameStatus === 'waiting' || $localGameStatus === 'saving'}
          <p class="note">This run goes into your Practice stats when you're back online.</p>
        {:else}
          <button class="link" type="button" on:click={() => (statsOpen = true)}><Icon name="trophy" size={18} /> See everyone's best runs</button>
        {/if}
      </div>
    </div>
    {#if statsOpen}<StatsSheet tab="practice" on:close={() => (statsOpen = false)} />{/if}
  </div>
{/if}

<style>
  .run-over {
    height: 100dvh;
    overflow-y: auto;
    display: grid;
    align-content: center;
    padding: max(12px, env(safe-area-inset-top)) 16px max(12px, env(safe-area-inset-bottom));
  }
  .content {
    display: grid;
    gap: clamp(0.7rem, 2.5vh, 1.4rem);
    width: min(100%, 460px);
    margin: 0 auto;
  }
  .hero {
    display: grid;
    justify-items: center;
    text-align: center;
  }
  .you {
    --w: clamp(70px, 17vh, 170px);
    padding-top: 6px;
  }
  h1 {
    margin: 0.5rem 0 0;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: min(3.4rem, 13vh);
    line-height: 1;
  }
  .best {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0.4rem 0 0;
    color: var(--on-felt-muted);
    font-size: 1.1rem;
    line-height: 1.2;
  }
  .best.new {
    color: #ffd36b;
    font-weight: 700;
  }
  .card {
    padding: 0.9rem 1.1rem;
    border-radius: var(--radius-lg);
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-sheet);
    line-height: 1.3;
  }
  .card p {
    margin: 0 0 0.6rem;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 0.45rem 0.9rem;
    margin: 0;
  }
  dt {
    color: var(--ink-soft);
    font-size: 0.95rem;
  }
  dd {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin: 0;
  }
  .chip {
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    background: white;
    box-shadow: inset 0 0 0 1px var(--paper-line);
    font-weight: 600;
    font-size: 0.92rem;
    white-space: nowrap;
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .actions .btn {
    padding: 0 0.6rem;
  }
  .note {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--on-felt-muted);
    text-align: center;
  }
  .link {
    grid-column: 1 / -1;
    justify-self: center;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 40px;
    border: 0;
    background: none;
    color: var(--ice);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  @media (max-height: 800px) {
    .you {
      --w: clamp(60px, 13vh, 120px);
    }
    h1 {
      font-size: min(3rem, 11vh);
    }
    .card {
      padding: 0.6rem 0.9rem;
    }
    .card p,
    dt,
    .chip,
    .best {
      font-size: min(1rem, 16px);
    }
    .chip {
      padding: 0.05rem 0.5rem;
    }
    dl {
      gap: 0.35rem 0.6rem;
    }
    .note,
    .link {
      font-size: min(1rem, 17px);
    }
  }
  @media (max-height: 520px) {
    .content {
      row-gap: 8px;
    }
    .card p {
      margin-bottom: 0.3rem;
    }
    .card p,
    dt,
    .chip {
      font-size: min(1rem, 14.5px);
    }
    dl {
      gap: 4px 0.6rem;
    }
    .actions {
      row-gap: 4px;
    }
    .actions .btn {
      min-height: 44px;
      font-size: min(1.2rem, 20px);
      line-height: 1;
    }
    .link {
      min-height: 32px;
    }
  }
  @media (orientation: landscape) and (min-width: 600px) {
    .content {
      grid-template-columns: 1fr minmax(0, 1.4fr);
      align-items: center;
      column-gap: clamp(20px, 5vw, 64px);
      width: min(100%, 920px);
    }
    .hero {
      grid-row: 1 / span 2;
    }
    .you {
      --w: clamp(70px, 26vh, 220px);
    }
  }
</style>
