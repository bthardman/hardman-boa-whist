<script lang="ts">
  // The scoresheet's table: everyone's face where they're sitting, with their bid, points and the
  // dealer. Seat 1 is at the bottom (whoever is keeping score) and the rest go round clockwise.
  import { createEventDispatcher } from 'svelte';
  import { AvatarChoice } from '../../shared/types';
  import { getAvatarData } from '../avatarData';
  import { guestAvatarUrl } from '../avatarUtils';
  import type { SheetPlayer } from '../utils/scoresheet';
  import Icon from './ui/Icon.svelte';

  export let players: SheetPlayer[];
  export let scores: number[] | null = null;
  export let bids: (number | null)[] = [];
  export let dealer: number | null = null;
  /** The seat being asked for a bid (or picked up, while setting up). */
  export let active: number | null = null;
  /** Who got their bid, while results are being entered. */
  export let marking: boolean[] | null = null;
  /** What tapping a seat does, for screen readers. */
  export let action: ((seat: number) => string) | null = null;

  const dispatch = createEventDispatcher<{ seat: number }>();
  const picture = (p: SheetPlayer) =>
    p.key.startsWith('guest:') ? guestAvatarUrl(p.name) : getAvatarData(p.key as AvatarChoice).avatar1;

  function place(seat: number, count: number): string {
    const angle = (seat / count) * 2 * Math.PI;
    // Slightly squarer than an oval, which leaves more room between the seats down the sides.
    const square = (v: number) => (Math.sign(v) * Math.abs(v) ** 0.8).toFixed(4);
    return `--x: ${(-Math.sin(angle)).toFixed(4)}; --y: ${square(Math.cos(angle))}`;
  }
  function describe(p: SheetPlayer, seat: number): string {
    const parts = [p.name];
    if (seat === dealer) parts.push('dealer');
    if (scores) parts.push(`${scores[seat]} ${scores[seat] === 1 ? 'point' : 'points'}`);
    if (typeof bids[seat] === 'number') parts.push(`bid ${bids[seat]}`);
    if (marking) parts.push(marking[seat] ? 'got it' : 'missed');
    return parts.join(', ') + (action ? `. ${action(seat)}` : '');
  }
</script>

<div class="table" class:crowded={players.length > 5}>
  <div class="felt" aria-hidden="true"></div>
  <div class="middle"><slot /></div>
  {#each players as p, seat (p.key)}
    <button
      type="button"
      class="seat"
      class:active={active === seat}
      class:got={marking?.[seat]}
      class:missed={marking && !marking[seat]}
      style={place(seat, players.length)}
      disabled={!action}
      aria-label={describe(p, seat)}
      aria-pressed={marking ? marking[seat] : undefined}
      data-seat={seat}
      on:click={() => dispatch('seat', seat)}
    >
      <span class="face">
        <img src={picture(p)} alt="" />
        {#if seat === dealer}<span class="dealer">D</span>{/if}
        {#if typeof bids[seat] === 'number'}<span class="bid num">{bids[seat]}</span>{/if}
        {#if marking}<span class="mark"><Icon name={marking[seat] ? 'check' : 'x'} size={18} /></span>{/if}
      </span>
      <span class="name">{p.name}</span>
      {#if scores}<span class="points num">{scores[seat]} {scores[seat] === 1 ? 'pt' : 'pts'}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .table {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
    container-type: size;
    --face: clamp(46px, min(25cqw, 19cqh), 120px);
  }
  .table.crowded {
    --face: clamp(42px, min(19cqw, 14.5cqh), 100px);
  }
  .felt {
    position: absolute;
    inset: calc(var(--face) * 0.5) calc(var(--face) * 0.62) calc(var(--face) * 0.95);
    border-radius: 50%;
    background: radial-gradient(closest-side, rgba(143, 221, 251, 0.1), rgba(4, 16, 27, 0.34));
    box-shadow: inset 0 0 0 2px rgba(234, 244, 251, 0.14);
  }
  .middle {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 42%;
    transform: translate(-50%, -50%);
    text-align: center;
  }
  /* Each seat is a box this big, kept wholly inside the table area. */
  .seat {
    --w: calc(var(--face) + 1.9rem);
    --h: calc(var(--face) + 2.7rem);
    position: absolute;
    left: calc(50% + var(--x) * (50% - var(--w) / 2) - var(--w) / 2);
    top: calc(50% + var(--y) * (50% - var(--h) / 2) - var(--h) / 2);
    width: var(--w);
    height: var(--h);
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: var(--on-felt);
    cursor: pointer;
    touch-action: manipulation;
  }
  .seat:disabled {
    cursor: default;
  }
  .face {
    position: relative;
    flex: 0 0 auto;
    width: var(--face);
    height: var(--face);
    border-radius: 50%;
    background: linear-gradient(160deg, var(--felt-light), var(--felt-deep));
    box-shadow:
      0 0 0 3px rgba(234, 244, 251, 0.55),
      0 6px 16px rgba(3, 14, 24, 0.45);
    transition: box-shadow 160ms;
  }
  .face img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
    transition: filter 160ms;
  }
  .active .face {
    box-shadow:
      0 0 0 4px var(--ice),
      0 0 26px rgba(143, 221, 251, 0.7);
  }
  .active .name {
    color: var(--ice);
  }
  .got .face {
    box-shadow:
      0 0 0 4px #4fd6a2,
      0 0 22px rgba(79, 214, 162, 0.5);
  }
  .missed .face img {
    filter: grayscale(0.8) brightness(0.65);
  }
  .bid,
  .dealer,
  .mark {
    position: absolute;
    display: grid;
    place-items: center;
    border-radius: 50%;
    line-height: 1;
    box-shadow: 0 2px 8px rgba(3, 14, 24, 0.5);
  }
  /* The bids are what everyone looks across for, so they're as big as will fit. */
  .bid {
    right: calc(var(--face) * -0.22);
    bottom: calc(var(--face) * -0.06);
    width: calc(var(--face) * 0.56);
    height: calc(var(--face) * 0.56);
    background: var(--paper);
    color: var(--ink);
    font-size: calc(var(--face) * 0.46);
    font-weight: 800;
  }
  .dealer {
    left: calc(var(--face) * -0.14);
    top: calc(var(--face) * -0.06);
    width: max(24px, calc(var(--face) * 0.36));
    height: max(24px, calc(var(--face) * 0.36));
    background: #ffd36b;
    color: #4d3500;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: max(15px, calc(var(--face) * 0.24));
  }
  .mark {
    left: calc(var(--face) * -0.12);
    bottom: calc(var(--face) * -0.04);
    width: 28px;
    height: 28px;
    background: #7c8b9a;
    color: white;
  }
  .got .mark {
    background: var(--made);
  }
  .name {
    max-width: 100%;
    margin-top: 0.4rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.1rem;
    line-height: 1.1;
  }
  .points {
    color: #ffd36b;
    font-size: 1rem;
    line-height: 1;
  }
  /* Short tables: smaller labels, so nobody's name ends up behind the next face. */
  @container (max-height: 400px) {
    .seat {
      --h: calc(var(--face) + 2.1rem);
    }
    .name {
      margin-top: 0.25rem;
      font-size: 0.95rem;
      line-height: 1;
    }
    .points {
      font-size: 0.85rem;
    }
  }
  /* Setting up on a small phone: just the faces (the names are right below, where they're picked). */
  @container (max-height: 245px) {
    .seat {
      --h: calc(var(--face) + 8px);
    }
    .name,
    .middle {
      display: none;
    }
  }
</style>
