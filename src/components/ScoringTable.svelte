<script lang="ts">
  // The scoresheet's main screen: everyone's character round the table, acting out the hand. The dealer
  // deals, they throw in cards one by one while the family plays the real ones, the table is swept
  // clear, and then you tap whoever got their bid. Seat 1 is at the front (whoever is keeping score).
  import { createEventDispatcher, onDestroy, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { headForKey } from '../avatarUtils';
  import { avatarFrame } from '../utils/avatarFrame';
  import { dealFlights, isCalm, newId, type Flight, type Point } from '../utils/characterMotion';
  import { TRICKS_PER_ROUND } from '../utils/gameUtils';
  import { profiles } from '../utils/profiles';
  import type { SheetPlayer } from '../utils/scoresheet';
  import { soundEffects } from '../utils/soundEffects';
  import CharacterTable from './CharacterTable.svelte';
  import FlyingCards from './FlyingCards.svelte';
  import PretendPlay from './PretendPlay.svelte';
  import Icon from './ui/Icon.svelte';

  export let players: SheetPlayer[];
  export let stage: 'setup' | 'draw' | 'bidding' | 'playing' | 'marking' | 'won';
  /** Hands finished so far. */
  export let hand = 0;
  export let scores: number[] | null = null;
  export let bids: (number | null)[] = [];
  export let dealer: number | null = null;
  /** The seat being asked for a bid (or picked up, while setting up). */
  export let active: number | null = null;
  /** Who got their bid, while results are being entered. */
  export let marking: boolean[] | null = null;
  /** Who got their bid in the hand before this one. */
  export let lastMade: boolean[] | null = null;
  export let winner: number | null = null;
  /** What tapping a seat does, for screen readers. */
  export let action: ((seat: number) => string) | null = null;

  const dispatch = createEventDispatcher<{ seat: number }>();
  const calm = isCalm();
  const entrance = stage === 'setup';
  let table: CharacterTable;

  $: people = players.map((p) => ({
    key: p.key,
    name: p.name,
    head: headForKey(p.key, p.name, $profiles, $avatarFrame)
  }));

  function describe(seat: number): string {
    const parts = [players[seat].name];
    if (seat === dealer) parts.push('dealer');
    if (scores) parts.push(`${scores[seat]} ${scores[seat] === 1 ? 'point' : 'points'}`);
    if (typeof bids[seat] === 'number') parts.push(`bid ${bids[seat]}`);
    if (marking) parts.push(marking[seat] ? 'got it' : 'missed');
    return parts.join(', ') + (action ? `. ${action(seat)}` : '');
  }
  function tap(seat: number) {
    if (marking && !marking[seat]) table.jump(players[seat].key);
    dispatch('seat', seat);
  }

  // ---------------------------------------------------------------------------
  // The show. Each stage starts from a clean table, so nothing carries over from the last one.
  // ---------------------------------------------------------------------------
  /** Cards in the air, face down. */
  let flights: Flight[] = [];
  /** Whose arm is out over the table: throwing in a card, or grabbing the trick. */
  let reaching: string | null = null;
  /** Seats with a "+1" floating up. */
  let plusOnes: number[] = [];

  const timers = new Set<ReturnType<typeof setTimeout>>();
  function later(fn: () => void, ms: number) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  }
  function clearShow() {
    timers.forEach(clearTimeout);
    timers.clear();
    flights = [];
    plusOnes = [];
  }
  onDestroy(clearShow);

  const shoulderOf = (seat: number): Point => table.shoulderOf(players[seat].key);
  /** Where someone's card lands: on the table, towards them. */
  const landing = (seat: number): Point => table.tableSpot(players[seat].key, 0.62);

  function deal(from: number) {
    if (calm) return;
    flights = dealFlights(players.map((_, seat) => shoulderOf(seat)), from, TRICKS_PER_ROUND);
  }

  /** The hand's over: every card is swept off the table, left to right, as if by someone's arm. */
  function sweep() {
    if (calm) return;
    const jitter = (size: number) => (Math.random() - 0.5) * size;
    const cards = players.flatMap((_, seat) => Array.from({ length: 4 }, (): Point => {
      const [x, y] = landing(seat);
      return [x + jitter(60), y + jitter(30)];
    }));
    flights = cards.map((from, i) => ({
      id: newId(),
      from,
      to: [900 + Math.random() * 200, -120 + Math.random() * 240],
      delay: 150 + Math.max(0, from[0] + 80) * 1.5 + i * 6,
      ms: 850,
      spin: 300 + Math.random() * 400
    }));
    soundEffects.playCard();
    players.forEach((p, i) => later(() => table.jump(p.key, 0.45), 350 + i * 60));
  }

  function celebrate(made: boolean[]) {
    plusOnes = made.flatMap((m, seat) => (m ? [seat] : []));
    for (const seat of plusOnes) table.jump(players[seat].key);
    later(() => (plusOnes = []), 1300);
  }

  let shown: { stage: typeof stage; hand: number } | null = null;
  function show(now: typeof stage, handNow: number) {
    if (!table || (shown?.stage === now && shown.hand === handNow)) return;
    const before = shown;
    shown = { stage: now, hand: handNow };
    clearShow();
    const justSaved = before?.stage === 'marking' && handNow === before.hand + 1;
    if (justSaved && lastMade) celebrate(lastMade);
    if (now === 'bidding' && bids.every((b) => b === null)) later(() => dealer !== null && deal(dealer), justSaved ? 1000 : 250);
    else if (now === 'marking' && before?.stage === 'playing') sweep();
    else if (now === 'won') later(party, justSaved ? 1200 : 300);
  }
  function party() {
    if (winner !== null) table.jump(players[winner].key);
    later(party, 1500);
  }
  let ready = false;
  onMount(() => void (ready = true));
  $: if (ready) show(stage, hand);

</script>

<div class="scoring" class:resting={!action}>
  <CharacterTable
    bind:this={table}
    {people}
    {entrance}
    compact={stage === 'setup' || stage === 'won'}
    active={stage === 'won' ? null : active}
    deck={false}
    reaching={players.findIndex((p) => p.key === reaching)}
    tappable={() => !!action}
    label={(seat) => (players[seat], scores, bids, marking, dealer, action, describe(seat))}
    pressed={(seat) => marking?.[seat]}
    cheering={(seat) => !!marking?.[seat] || plusOnes.includes(seat) || (stage === 'won' && seat === winner)}
    dimmed={(seat) => !!marking && marking.includes(true) && !marking[seat]}
    on:tap={(e) => tap(e.detail)}
  >
    <svelte:fragment slot="middle">
      {#if stage !== 'playing'}<div class="words"><slot /></div>{/if}
      {#if stage === 'playing' && ready && dealer !== null}
        {#key hand}<PretendPlay {table} keys={players.map((p) => p.key)} leader={dealer + 1} bind:reaching />{/key}
      {/if}
      <FlyingCards bind:flights />
    </svelte:fragment>

    <svelte:fragment slot="tag" let:i>
      {#if scores}<span class="points num">{scores[i]}</span>{/if}
      {#if i === dealer && stage !== 'won'}<span class="dealer">D</span>{/if}
    </svelte:fragment>

    <svelte:fragment slot="extras" let:i>
      {#if typeof bids[i] === 'number' && stage !== 'won'}
        {#key bids[i]}<span class="bid num">{bids[i]}</span>{/key}
      {/if}
      {#if marking?.[i]}<span class="mark"><Icon name="check" size={20} /></span>{/if}
      {#if stage === 'won' && i === winner}<span class="crown"><Icon name="crown" /></span>{/if}
      {#if plusOnes.includes(i)}<span class="plus num" out:fade={{ duration: 150 }}>+1</span>{/if}
    </svelte:fragment>
  </CharacterTable>
</div>

<style>
  .scoring {
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  .words {
    position: absolute;
    width: max(130px, calc(var(--w) * 1.5));
    transform: translate(-50%, -62%);
    text-align: center;
  }
  .points {
    color: #ffd36b;
    font-size: 1.15em;
  }
  :global(.spot.active) .points {
    color: inherit;
  }
  .bid,
  .mark {
    position: absolute;
    display: grid;
    place-items: center;
    border-radius: 50%;
    line-height: 1;
    box-shadow: 0 2px 8px rgba(3, 14, 24, 0.5);
  }
  /* The bids are what everyone looks across for, so they're as big as will fit, and on the outside
     of the circle so the next person round never stands in front of them. */
  .bid {
    --size: max(30px, calc(var(--w) * 0.46));
    right: calc(var(--w) * -0.06);
    top: calc(var(--tag) + var(--w) * 0.44);
    width: var(--size);
    height: var(--size);
    background: var(--paper);
    color: var(--ink);
    font-size: calc(var(--size) * 0.82);
    font-weight: 800;
    animation: pop 320ms var(--ease-out);
  }
  :global(.spot.left) .bid {
    right: auto;
    left: calc(var(--w) * -0.06);
  }
  :global(.spot.left) .mark {
    left: auto;
    right: 10%;
  }
  .dealer {
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    width: 1.25em;
    height: 1.25em;
    margin-right: -0.35rem;
    border-radius: 50%;
    background: #ffd36b;
    color: #4d3500;
    font-family: var(--font-display);
    font-weight: 800;
    line-height: 1;
  }
  .mark {
    left: 10%;
    top: calc(var(--tag) + var(--w) * 0.02);
    width: 30px;
    height: 30px;
    background: var(--made);
    color: white;
    animation: pop 260ms var(--ease-out);
  }
  .crown {
    position: absolute;
    left: 50%;
    top: calc(var(--w) * -0.32);
    color: #ffd36b;
    transform: translateX(-50%) rotate(-6deg);
    filter: drop-shadow(0 2px 4px rgba(3, 14, 24, 0.6));
  }
  .crown :global(svg) {
    display: block;
    width: calc(var(--w) * 0.4);
    height: calc(var(--w) * 0.4);
  }
  .plus {
    position: absolute;
    left: 50%;
    top: 0;
    z-index: 2;
    color: #ffd36b;
    font-size: calc(var(--w) * 0.5);
    font-weight: 800;
    text-shadow: 0 2px 8px rgba(3, 14, 24, 0.9);
    animation: rise 1300ms ease-out both;
  }
  @keyframes pop {
    from {
      transform: scale(0.2);
    }
    60% {
      transform: scale(1.18);
    }
  }
  @keyframes rise {
    from {
      transform: translate(-50%, 60%) scale(0.5);
      opacity: 0;
    }
    25% {
      transform: translate(-50%, 10%) scale(1.1);
      opacity: 1;
    }
    to {
      transform: translate(-50%, -45%);
      opacity: 1;
    }
  }
  /* Packed closer together: higher up, clear of the next person's name. */
  @container (max-height: 350px) {
    .bid {
      top: calc(var(--tag) + var(--w) * 0.18);
    }
  }
  @container (max-height: 260px) {
    .scoring .words {
      display: none;
    }
  }
</style>
