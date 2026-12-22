<script lang="ts">
  // The game written out the way the family does it on paper: a column each, a row per hand, the bid
  // small in the corner and the running score big, with whoever dealt down the left-hand side.
  // The bottom row is the hand being played. Tapping an older box corrects it.
  import { afterUpdate, createEventDispatcher } from 'svelte';
  import { AvatarChoice } from '../../shared/types';
  import { getAvatarData } from '../avatarData';
  import { guestAvatarUrl } from '../avatarUtils';
  import { dealerOf, runningScores, winnerOf, type Sheet, type SheetPlayer } from '../utils/scoresheet';

  export let sheet: Sheet;
  /** The seat being asked for a bid. */
  export let active: number | null = null;
  const dispatch = createEventDispatcher<{ flip: { round: number; seat: number }; seat: number; restart: void }>();

  let scroller: HTMLElement;
  let shownRounds = -1;
  let confirming = false;
  $: running = runningScores(sheet);
  $: last = running[running.length - 1] ?? sheet.players.map(() => 0);
  $: playing = winnerOf(sheet) === null;
  $: if (sheet) confirming = false;

  // Keep the current hand in view as the sheet gets longer.
  afterUpdate(() => {
    if (sheet.rounds.length === shownRounds) return;
    shownRounds = sheet.rounds.length;
    scroller.scrollTop = scroller.scrollHeight;
  });

  const picture = (p: SheetPlayer) =>
    p.key.startsWith('guest:') ? guestAvatarUrl(p.name) : getAvatarData(p.key as AvatarChoice).avatar1;
  const restart = () => (confirming ? dispatch('restart') : (confirming = true));
</script>

<div class="page">
  <div class="scroller" bind:this={scroller}>
    <table class:crowded={sheet.players.length > 5}>
      <thead>
        <tr>
          <th class="deals">Deals</th>
          {#each sheet.players as p (p.key)}
            <th scope="col"><img src={picture(p)} alt="" /><span>{p.name}</span></th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each sheet.rounds as round, r}
          {@const dealer = sheet.players[dealerOf(sheet, r)]}
          <tr>
            <th scope="row"><img src={picture(dealer)} alt="Hand {r + 1}, {dealer.name} dealt" title="{dealer.name} dealt" /></th>
            {#each sheet.players as p, seat (p.key)}
              <td>
                <button
                  type="button"
                  class="box num"
                  class:made={round.made[seat]}
                  aria-label="Hand {r + 1}, {p.name}: bid {round.bids[seat]}, {round.made[seat] ? 'got it' : 'missed'}, score {running[r][seat]}. Tap to correct"
                  on:click={() => dispatch('flip', { round: r, seat })}
                >
                  <span class="bid">{round.bids[seat]}</span>{running[r][seat]}
                </button>
              </td>
            {/each}
          </tr>
        {/each}
        {#if playing}
          {@const dealer = sheet.players[dealerOf(sheet)]}
          <tr class="now" class:marking={sheet.marking}>
            <th scope="row"><img src={picture(dealer)} alt="This hand, {dealer.name} deals" title="{dealer.name} deals" /></th>
            {#each sheet.players as p, seat (p.key)}
              <td>
                <button
                  type="button"
                  class="box num"
                  class:active={active === seat}
                  class:made={sheet.marking?.[seat]}
                  aria-label="{p.name}, this hand: {sheet.bids[seat] === null ? 'no bid yet' : `bid ${sheet.bids[seat]}`}"
                  aria-pressed={sheet.marking ? sheet.marking[seat] : undefined}
                  data-seat={seat}
                  on:click={() => dispatch('seat', seat)}
                >
                  <span class="bid">{sheet.bids[seat] ?? ''}</span>{sheet.marking ? last[seat] + (sheet.marking[seat] ? 1 : 0) : ''}
                </button>
              </td>
            {/each}
          </tr>
        {/if}
      </tbody>
    </table>
  </div>
  <footer>
    <span>{sheet.rounds.length ? 'Green: got their bid. Tap an old one to correct it.' : 'Small number: the bid. Big number: the score.'}</span>
    <button type="button" on:click={restart}>{confirming ? 'Tap again to end' : 'End game'}</button>
  </footer>
</div>

<style>
  .page {
    height: 100%;
    max-width: 760px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  /* Long games scroll here, with the faces staying put. */
  .scroller {
    min-height: 0;
    overflow: auto;
    border-radius: 14px;
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-sheet);
  }
  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
    text-align: center;
  }
  thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 6px 2px 4px;
    border-bottom: 2px solid #b8c6d3;
    background: var(--paper);
    vertical-align: bottom;
    font-family: var(--font-display);
    font-size: min(1.05rem, 4vw);
    line-height: 1.1;
  }
  img {
    display: block;
    width: 38px;
    height: 38px;
    max-width: 100%;
    margin: 0 auto 2px;
    border-radius: 50%;
    object-fit: cover;
  }
  thead span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  tr > :first-child {
    width: 2.9rem;
    border-left: 0;
  }
  .deals {
    color: var(--ink-soft);
    font-size: 0.85rem;
  }
  tbody th img {
    width: 28px;
    height: 28px;
    margin: 0 auto;
  }
  th,
  td {
    border-left: 1px solid #ccd7e1;
  }
  tbody th,
  td {
    padding: 0;
    border-bottom: 1px solid #ccd7e1;
  }
  .box {
    position: relative;
    display: block;
    width: 100%;
    height: clamp(44px, 3rem, 60px);
    padding: 0.35rem 0 0 0.3rem;
    border: 0;
    background: none;
    color: #8493a1;
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    touch-action: manipulation;
  }
  .bid {
    position: absolute;
    left: 5px;
    top: 4px;
    color: var(--ink);
    font-size: 1.1rem;
    font-weight: 600;
    line-height: 1;
  }
  .box.made {
    background: #d3f1e4;
    color: #0c5a3d;
  }
  .now .box {
    color: var(--ink);
  }
  /* The bids everyone's playing to, until there's a score to write in. */
  .now:not(.marking) .bid {
    font-size: 1.45rem;
    font-weight: 800;
  }
  /* Six or seven players on a phone: keep the bid and score apart, and fit everyone's name. */
  @media (max-width: 520px) {
    .crowded thead th {
      font-size: min(1.05rem, 3vw);
    }
    .crowded .box {
      padding: 1.05rem 4px 0 0;
      font-size: 1.45rem;
      text-align: right;
    }
    .crowded .bid {
      left: 4px;
      font-size: 0.95rem;
    }
  }
  .now th,
  .now td {
    background: #eaf6fc;
  }
  .now .active {
    box-shadow: inset 0 0 0 3px var(--ice-strong);
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.35rem 0.3rem 0;
    color: var(--on-felt-muted);
    font-size: 0.85rem;
    line-height: 1.2;
  }
  footer button {
    flex: 0 0 auto;
    min-height: 40px;
    border: 0;
    background: none;
    color: #ff9aa7;
    font-weight: 700;
    cursor: pointer;
  }
</style>
