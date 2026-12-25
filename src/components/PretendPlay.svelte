<script lang="ts">
  // Something to watch: everyone at a CharacterTable reaches out in turn and throws in a card, then
  // someone grabs the pile and starts the next one. Goes in the table's "middle" slot. On your own you
  // toss a few out and gather them up again.
  import { createEventDispatcher, onDestroy, onMount } from 'svelte';
  import { REACHED, REACH_EASING, isCalm, newId, type Point } from '../utils/characterMotion';
  import { SUIT_SYMBOL } from '../utils/gameUtils';
  import { pretendHand, type PretendTrick } from '../utils/pretendHand';
  import type CharacterTable from './CharacterTable.svelte';
  import Reach from './Reach.svelte';

  export let table: CharacterTable;
  /** Who's playing, in seat order. */
  export let keys: string[];
  /** Who throws the first card. */
  export let leader = 0;
  export let startAfter = 700;
  /** Whose arm is out, so the table doesn't draw it at their side as well. */
  export let reaching: string | null = null;

  const dispatch = createEventDispatcher<{ took: string }>();
  const alone = keys.length === 1;
  /** One card every so often, however many are playing. */
  const TURN_MS = 1100;
  const REACH_MS = 700;
  const GRAB_MS = 1000;

  type Thrown = PretendTrick['plays'][number] & { order: number };
  let trick: Thrown[] = [];
  /** Who's grabbing the trick. */
  let taking: number | null = null;
  let arm: { id: number; from: Point; to: Point; ms: number } | null = null;

  const timers = new Set<ReturnType<typeof setTimeout>>();
  function later(fn: () => void, ms: number) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  }
  onDestroy(() => {
    timers.forEach(clearTimeout);
    reaching = null;
  });

  const shoulderOf = (seat: number): Point => table.shoulderOf(keys[seat]);
  /** Where a card lands: on the table towards whoever threw it, or in a row in the middle if that's always you. */
  function landing(seat: number, order: number): Point {
    if (!alone) return table.tableSpot(keys[seat], 0.62);
    const [x, y] = table.tableSpot(keys[seat], -0.5);
    return [x + (order - 1.5) * table.tableWidth() * 0.13, y];
  }
  function reach(seat: number, to: Point, ms: number) {
    arm = { id: newId(), from: shoulderOf(seat), to, ms };
    reaching = keys[seat];
  }
  function putAway() {
    arm = null;
    reaching = null;
  }

  function playOn(from: number) {
    // Alone, it's a pretend hand for four with every card thrown by you.
    const tricks = pretendHand(alone ? 4 : keys.length, from).map((t) =>
      alone ? { winner: 0, plays: t.plays.map((p) => ({ ...p, seat: 0 })) } : t
    );
    let t = 0;
    const nextTrick = () => {
      const { plays, winner } = tricks[t++];
      plays.forEach((play, order) =>
        later(() => {
          trick = [...trick, { ...play, order }];
          reach(play.seat, landing(play.seat, order), REACH_MS);
        }, order * TURN_MS)
      );
      const allIn = plays.length * TURN_MS + 300;
      later(() => {
        taking = winner;
        reach(winner, table.tableSpot(keys[winner], 0), GRAB_MS);
      }, allIn);
      later(() => {
        trick = [];
        taking = null;
        dispatch('took', keys[winner]);
        if (t < tricks.length) nextTrick();
        else playOn(winner);
      }, allIn + GRAB_MS + 350);
    };
    nextTrick();
  }
  onMount(() => {
    if (!isCalm() && keys.length) later(() => playOn(leader % keys.length), startAfter);
  });

  /** A card goes out in someone's hand, stays where they drop it, and leaves in the winner's. */
  function played(node: HTMLElement, { play }: { play: Thrown; taker: number | null }) {
    const [x, y] = shoulderOf(play.seat);
    const [restX, restY] = landing(play.seat, play.order);
    const [midX, midY] = table.tableSpot(keys[play.seat], 0.15);
    const tilt = alone ? play.order * 47 : play.seat * 47;
    const rest = `translate(${restX}px, ${restY}px) rotate(${(tilt % 30) - 15}deg)`;
    node.style.transform = rest;
    node.animate([{ transform: `translate(${x}px, ${y}px) rotate(-60deg) scale(0.7)` }, { transform: rest }], { duration: REACH_MS * REACHED, easing: REACH_EASING });
    return {
      update({ taker }: { play: Thrown; taker: number | null }) {
        if (taker === null) return;
        const [tx, ty] = shoulderOf(taker);
        node.animate(
          [
            { transform: rest },
            { transform: `translate(${midX}px, ${midY}px) rotate(${play.order * 9 - 20}deg)`, offset: REACHED, easing: 'ease-in-out' },
            { transform: `translate(${tx}px, ${ty}px) scale(0.5)`, opacity: 1, offset: 0.97 },
            { transform: `translate(${tx}px, ${ty}px) scale(0.5)`, opacity: 0 }
          ],
          { duration: GRAB_MS, fill: 'forwards' }
        );
      }
    };
  }
  const isRed = (suit: string) => suit === 'hearts' || suit === 'diamonds';
</script>

{#each trick as play (play.card.id)}
  <span class="card" class:red={isRed(play.card.suit)} use:played={{ play, taker: taking }} aria-hidden="true">
    <b>{play.card.value}</b>{SUIT_SYMBOL[play.card.suit]}
  </span>
{/each}
{#if arm}
  {#key arm.id}<Reach from={arm.from} to={arm.to} ms={arm.ms} on:done={putAway} />{/key}
{/if}

<style>
  .card {
    --card: calc(var(--w) * 0.28);
    position: absolute;
    left: calc(var(--card) / -2);
    top: calc(var(--card) * -0.7);
    width: var(--card);
    height: calc(var(--card) * 1.4);
    border-radius: calc(var(--card) * 0.14);
    display: grid;
    place-content: center;
    justify-items: center;
    background: #fbfdfe;
    color: #14283a;
    box-shadow: 0 2px 5px rgba(3, 14, 24, 0.45);
    font-size: calc(var(--card) * 0.56);
    line-height: 0.95;
  }
  b {
    font-family: var(--font-display);
  }
  .red {
    color: #d5263c;
  }
</style>
