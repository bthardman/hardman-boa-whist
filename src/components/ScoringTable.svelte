<script lang="ts">
  // The scoresheet's main screen: everyone's character round the table, acting out the hand. The dealer
  // deals, they throw in cards one by one while the family plays the real ones, the table is swept
  // clear, and then you tap whoever got their bid. Seat 1 is at the front (whoever is keeping score).
  import { createEventDispatcher, onDestroy, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { headForKey } from '../avatarUtils';
  import { avatarFrame } from '../utils/avatarFrame';
  import { SUIT_SYMBOL, TRICKS_PER_ROUND } from '../utils/gameUtils';
  import { pretendHand, type PretendTrick } from '../utils/pretendHand';
  import { profiles } from '../utils/profiles';
  import type { SheetPlayer } from '../utils/scoresheet';
  import { soundEffects } from '../utils/soundEffects';
  import CharacterTable from './CharacterTable.svelte';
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
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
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
  type Point = [number, number];
  type Flight = { id: number; from: Point; to: Point; delay: number; ms: number; spin: number };
  /** Cards in the air, face down. */
  let flights: Flight[] = [];
  /** The trick on the table. */
  let trick: PretendTrick['plays'] = [];
  /** Who's grabbing the trick. */
  let taking: number | null = null;
  /** An arm out over the table: throwing in a card, or grabbing the trick. */
  let arm: { id: number; seat: number; from: Point; to: Point; ms: number } | null = null;
  /** Seats with a "+1" floating up. */
  let plusOnes: number[] = [];
  let nextId = 0;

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
    trick = [];
    taking = null;
    arm = null;
    plusOnes = [];
  }
  onDestroy(clearShow);

  const shoulderOf = (seat: number): Point => table.shoulderOf(players[seat].key);
  /** Where someone's card lands: on the table, towards them. */
  const landing = (seat: number): Point => table.tableSpot(players[seat].key, 0.62);

  function deal(from: number) {
    if (calm) return;
    const n = players.length;
    const gap = Math.min(75, 1600 / (n * TRICKS_PER_ROUND));
    const start = shoulderOf(from);
    flights = Array.from({ length: n * TRICKS_PER_ROUND }, (_, i) => ({
      id: nextId++,
      from: start,
      to: shoulderOf((from + 1 + i) % n),
      delay: i * gap,
      ms: 300,
      spin: 200
    }));
  }

  /** One card every so often, however many are playing. */
  const TURN_MS = 1100;
  const REACH_MS = 700;
  const GRAB_MS = 1000;
  /** Something to watch while the real hand is played: trick after trick until it's time to score. */
  function playOn(leader: number) {
    if (calm) return;
    const tricks = pretendHand(players.length, leader);
    let t = 0;
    const nextTrick = () => {
      const { plays, winner: takes } = tricks[t++];
      plays.forEach((play, i) =>
        later(() => {
          trick = [...trick, play];
          arm = { id: nextId++, seat: play.seat, from: shoulderOf(play.seat), to: landing(play.seat), ms: REACH_MS };
        }, i * TURN_MS)
      );
      const allIn = plays.length * TURN_MS + 300;
      later(() => {
        taking = takes;
        arm = { id: nextId++, seat: takes, from: shoulderOf(takes), to: table.tableSpot(players[takes].key, 0), ms: GRAB_MS };
      }, allIn);
      later(() => {
        trick = [];
        taking = null;
        if (t < tricks.length) nextTrick();
        else playOn(takes);
      }, allIn + GRAB_MS + 350);
    };
    nextTrick();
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
      id: nextId++,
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
    else if (now === 'playing') later(() => dealer !== null && playOn((dealer + 1) % players.length), 700);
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

  function fly(node: HTMLElement, f: Flight) {
    const at = ([x, y]: Point, turn: number) => `translate(${x}px, ${y}px) rotate(${turn}deg)`;
    const animation = node.animate([{ transform: at(f.from, 0) }, { transform: at(f.to, f.spin) }], {
      delay: f.delay,
      duration: f.ms,
      easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)',
      fill: 'both'
    });
    animation.onfinish = () => {
      flights = flights.filter((other) => other !== f);
    };
    return { destroy: () => animation.cancel() };
  }
  /** A card goes out in someone's hand, stays where they drop it, and leaves in the winner's. */
  function played(node: HTMLElement, { seat }: { seat: number; taker: number | null }) {
    const [x, y] = shoulderOf(seat);
    const [restX, restY] = landing(seat);
    const [midX, midY] = table.tableSpot(players[seat].key, 0.15);
    const rest = `translate(${restX}px, ${restY}px) rotate(${((seat * 47) % 30) - 15}deg)`;
    node.style.transform = rest;
    node.animate([{ transform: `translate(${x}px, ${y}px) rotate(-60deg) scale(0.7)` }, { transform: rest }], { duration: REACH_MS * REACHED, easing: REACH_EASING });
    return {
      update({ taker }: { seat: number; taker: number | null }) {
        if (taker === null) return;
        const [tx, ty] = shoulderOf(taker);
        node.animate(
          [
            { transform: rest },
            { transform: `translate(${midX}px, ${midY}px) rotate(${seat * 9 - 20}deg)`, offset: REACHED, easing: 'ease-in-out' },
            { transform: `translate(${tx}px, ${ty}px) scale(0.5)`, opacity: 1, offset: 0.97 },
            { transform: `translate(${tx}px, ${ty}px) scale(0.5)`, opacity: 0 }
          ],
          { duration: GRAB_MS, fill: 'forwards' }
        );
      }
    };
  }
  /** How far through the movement the hand gets there; the rest is bringing it back. */
  const REACHED = 0.45;
  const REACH_EASING = 'cubic-bezier(0.3, 0, 0.3, 1)';
  function reach(node: HTMLElement, { from: [x, y], to, ms }: NonNullable<typeof arm>) {
    const [dx, dy] = [to[0] - x, to[1] - y];
    node.style.transform = `translate(${x}px, ${y}px) rotate(${Math.atan2(dy, dx)}rad)`;
    const rest = `calc(var(--w) * 0.2)`;
    node.animate([{ width: rest, easing: REACH_EASING }, { width: `${Math.hypot(dx, dy)}px`, offset: REACHED, easing: 'ease-in-out' }, { width: rest }], { duration: ms }).onfinish = () => (arm = null);
  }
  const isRed = (suit: string) => suit === 'hearts' || suit === 'diamonds';
</script>

<div class="scoring" class:resting={!action}>
  <CharacterTable
    bind:this={table}
    {people}
    {entrance}
    compact={stage === 'setup' || stage === 'won'}
    active={stage === 'won' ? null : active}
    reaching={arm?.seat ?? null}
    tappable={() => !!action}
    label={(seat) => (players[seat], scores, bids, marking, dealer, action, describe(seat))}
    pressed={(seat) => marking?.[seat]}
    cheering={(seat) => !!marking?.[seat] || plusOnes.includes(seat) || (stage === 'won' && seat === winner)}
    dimmed={(seat) => !!marking && marking.includes(true) && !marking[seat]}
    on:tap={(e) => tap(e.detail)}
  >
    <svelte:fragment slot="middle">
      {#if stage !== 'playing'}<div class="words"><slot /></div>{/if}
      {#each trick as play (play.card.id)}
        <span class="card face" class:red={isRed(play.card.suit)} use:played={{ seat: play.seat, taker: taking }} aria-hidden="true">
          <b>{play.card.value}</b>{SUIT_SYMBOL[play.card.suit]}
        </span>
      {/each}
      {#if arm}
        {#key arm.id}<span class="arm" use:reach={arm} aria-hidden="true"></span>{/key}
      {/if}
      {#each flights as f (f.id)}
        <span class="card back" use:fly={f} aria-hidden="true"></span>
      {/each}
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
  .card {
    --card: calc(var(--w) * 0.28);
    position: absolute;
    left: calc(var(--card) / -2);
    top: calc(var(--card) * -0.7);
    width: var(--card);
    height: calc(var(--card) * 1.4);
    border-radius: calc(var(--card) * 0.14);
  }
  .back {
    border: max(1px, calc(var(--card) * 0.07)) solid #eef4f8;
    background: repeating-linear-gradient(45deg, #1f6f9c 0 3px, #2f8fc4 3px 6px);
    box-shadow: 0 1px 3px rgba(3, 14, 24, 0.5);
  }
  .face {
    display: grid;
    place-content: center;
    justify-items: center;
    background: #fbfdfe;
    color: #14283a;
    box-shadow: 0 2px 5px rgba(3, 14, 24, 0.45);
    font-size: calc(var(--card) * 0.56);
    line-height: 0.95;
  }
  .face b {
    font-family: var(--font-display);
  }
  .face.red {
    color: #d5263c;
  }
  /* Matches the arms in CharacterTable. */
  .arm {
    --thick: calc(var(--w) * 0.055);
    position: absolute;
    top: calc(var(--thick) / -2);
    left: 0;
    width: calc(var(--w) * 0.2);
    height: var(--thick);
    border-radius: 999px;
    background: #56636e;
    transform-origin: 0 50%;
  }
  .arm::after {
    content: '';
    position: absolute;
    right: calc(var(--w) * -0.05);
    top: 50%;
    width: calc(var(--w) * 0.1);
    height: calc(var(--w) * 0.1);
    border-radius: 50%;
    background: #cfd8df;
    transform: translateY(-50%);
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
