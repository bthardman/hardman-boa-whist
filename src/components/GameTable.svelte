<script lang="ts">
  // The game table: everyone else's character stands behind it, and the cards really get played. Arms
  // reach out to put each card in the row, and whoever wins the trick grabs the lot. You're at the
  // front, by your own hand, so your arm comes from there.
  import { createEventDispatcher, onDestroy } from 'svelte';
  import type { GameState, OwnedCard, Player } from '../../shared/types';
  import { displayName } from '../../shared/players';
  import { getPlayerHeadUrl } from '../avatarUtils';
  import { avatarFrame } from '../utils/avatarFrame';
  import { REACHED, REACH_EASING, dealFlights, isCalm, jump, newId, type Flight, type Point, type Saying } from '../utils/characterMotion';
  import { SUIT_SYMBOL, TRICKS_PER_ROUND, bidInTrouble, calculateTrickWinner, isRedSuit } from '../utils/gameUtils';
  import { FIGURE, RIM, layoutTable, type TableLayout } from '../utils/tableLayout';
  import Bubble from './Bubble.svelte';
  import Card from './Card.svelte';
  import Figure from './Figure.svelte';
  import FlyingCards from './FlyingCards.svelte';
  import Reach from './Reach.svelte';
  import Tally from './Tally.svelte';
  import Icon from './ui/Icon.svelte';

  export let state: GameState;
  /** It's your turn to bid: the bid panel lies over the table, and everything stays where it was. */
  export let bidding = false;
  /** Everyone but you, clockwise from the person after you. */
  export let others: Player[];
  /** Your own character, somewhere below the table (nobody, if you're watching). */
  export let me: HTMLElement | null = null;
  /** Whose go it is. */
  export let activeId: string | null = null;
  export let justWonId: string | null = null;
  /** Anyone who's already played to this trick, or already bid. */
  export let done: (p: Player) => boolean = () => false;
  export let cheering: (p: Player) => boolean = () => false;
  export let sayings: Record<string, Saying> = {};
  /** Cards you've peeked at, by whose hand they're in. */
  export let seen: Record<string, OwnedCard> = {};
  /** The largest the played cards may be. */
  export let cardMax = 96;
  export let textScale = 1;
  /** How far below the table the bid panel may go. */
  export let panelDrop = 0;
  /** Bigger for a slow game, smaller for a fast one. */
  export let pace = 1;
  /** Whose arm is out over the table, so your own character's arm isn't also at its side. */
  export let reaching: string[] = [];

  const dispatch = createEventDispatcher<{ tally: string }>();
  const calm = isCalm();

  $: trick = state.currentTrick;
  $: seats = state.players.length;
  $: resolving = state.state === 'tricks' && trick.length > 0 && trick.length === seats;
  $: winning = calculateTrickWinner(trick);

  // ---------------------------------------------------------------------------
  // Who and what goes where
  // ---------------------------------------------------------------------------
  let width = 0;
  let height = 0;
  let labelHeight = 50;

  const RATIO = 243 / 167;
  /** How much of each card shows. Where it's narrow they're tucked under each other a bit more, rather than made smaller. */
  const showing = (card: number, n: number, room: number) => (n < 2 ? 1 : Math.min(0.72, Math.max(0.52, (room / card - 1) / (n - 1))));
  /** Room for a card's slight tilt, and the ring round the one that's winning. */
  const spare = (card: number) => 10 + card * 0.08;
  /** The cards, the head of whoever played each one, and a line saying what was led. */
  const rowHeight = (card: number) => card * RATIO + 10 + card * 0.24 + 34 * textScale;

  /** The cards come first: they give up a little size to make people easy to see, and more only if there'd be no room for them at all. */
  function arrange(w: number, h: number, people: number, label: number, labelWidth: number, largest: number, n: number): Plan {
    let best: Plan | null = null;
    for (let card = largest; ; card *= 0.94) {
      const step = showing(card, n, w - 2 * RIM - spare(card) - 12);
      const centre = { width: card * (1 + step * (n - 1)) + spare(card), height: rowHeight(card), cards: 10 + card * RATIO + spare(card) / 2 };
      const layout = layoutTable({ width: w, height: h, people, label, labelWidth, centre });
      if (centre.width <= w - 2 * RIM && (!best || layout.person > best.layout.person + 3)) best = { card, step, layout };
      const enough = card > largest * 0.84 ? 76 : 46;
      if (best && (layout.person >= Math.min(enough, w / 7.5) || card < 40)) return best;
    }
  }
  // Only worked out again when something about the space changes, not with every card played.
  type Plan = { card: number; step: number; layout: TableLayout };
  let plan: Plan | null = null;
  let planned = '';
  $: plans(JSON.stringify([width, height, others.length, labelHeight, textScale, cardMax, seats]));
  function plans(space: string) {
    if (space === planned) return;
    planned = space;
    plan = width > 60 && height > 60 && others.length ? arrange(width, height, others.length, labelHeight, 66 * textScale, cardMax, seats) : null;
  }

  let root: HTMLElement;
  const characters: Record<string, HTMLElement | null> = {};
  /** Which way someone's outstretched arm goes: towards the middle of the table. */
  const armSide = (x: number): 'left' | 'right' => (x < width / 2 - 4 ? 'right' : 'left');
  function shoulderOf(id: string): Point {
    const i = others.findIndex((p) => p.playerId === id);
    if (plan && i >= 0) {
      const { x, y } = plan.layout.spots[i];
      const w = plan.layout.person;
      return [x + (armSide(x) === 'right' ? 0.09 : -0.09) * w, y + labelHeight + w * (FIGURE - 0.4)];
    }
    const mine = me?.querySelector('.figure')?.getBoundingClientRect();
    if (!mine) return [width / 2, height];
    const from = root.getBoundingClientRect();
    return [mine.left - from.left + mine.width / 2, mine.top - from.top + mine.height * 0.72];
  }
  const cardSpot = ({ card, step, layout }: Plan, i: number, n: number): Point => [
    layout.centre.x + (i - (n - 1) / 2) * card * step,
    layout.centre.top + 10 + (card * RATIO) / 2
  ];
  const tilt = (i: number) => ((i * 47) % 7) - 3;
  const placed = ([x, y]: Point, i: number, lift = 0) => `translate(${x}px, ${y - lift}px) rotate(${tilt(i)}deg)`;

  // ---------------------------------------------------------------------------
  // Playing, winning and dealing
  // ---------------------------------------------------------------------------
  const REACH_MS = 700;
  const GRAB_MS = 900;
  type Arm = { id: number; key: string; from: Point; to: Point; ms: number };
  let arms: Arm[] = [];
  function setArms(next: Arm[]) {
    arms = next;
    reaching = next.map((a) => a.key);
  }
  /** A finished trick on its way to whoever won it. */
  let taken: { id: number; cards: OwnedCard[]; by: string } | null = null;
  let flights: Flight[] = [];

  const timers = new Set<ReturnType<typeof setTimeout>>();
  function later(fn: () => void, ms: number) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  }
  onDestroy(() => timers.forEach(clearTimeout));

  let before: OwnedCard[] | null = null;
  /** Cards being put down at this moment. Any already there when you arrive are just there. */
  let arriving = new Set<string>();
  function watchTrick(now: OwnedCard[]) {
    if (!plan) return;
    const had = before;
    before = now;
    if (!had || calm) return;
    const sameTrick = had.length > 0 && now[0]?.card.id === had[0].card.id;
    const fresh = now.slice(sameTrick ? had.length : 0);
    arriving = new Set(fresh.map((c) => c.card.id));
    if (fresh.length) {
      const at = plan;
      setArms([
        ...arms,
        ...fresh.map((c): Arm => ({ id: newId(), key: c.playerId, from: shoulderOf(c.playerId), to: cardSpot(at, now.indexOf(c), seats), ms: REACH_MS * pace }))
      ]);
    }
    if (!sameTrick && had.length === seats) grab(had);
  }
  $: plan && watchTrick(trick);

  function grab(cards: OwnedCard[]) {
    if (!plan) return;
    const by = cards[calculateTrickWinner(cards)]?.playerId;
    if (!by) return;
    const id = newId();
    taken = { id, cards, by };
    setArms([...arms, { id: newId(), key: by, from: shoulderOf(by), to: cardSpot(plan, 0, 1), ms: GRAB_MS * pace }]);
    later(() => taken?.id === id && (taken = null), GRAB_MS * pace);
    later(() => jump(characters[by], 0.6), GRAB_MS * pace * 0.8);
  }

  /** The card goes out in someone's hand and stays where they put it. */
  function put(node: HTMLElement, { id, by, spot, i }: { id: string; by: string; spot: Point; i: number }) {
    if (!arriving.has(id)) return;
    const [x, y] = shoulderOf(by);
    node.animate([{ transform: `translate(${x}px, ${y}px) rotate(-50deg) scale(0.45)` }, { transform: placed(spot, i) }], { duration: REACH_MS * pace * REACHED, easing: REACH_EASING });
  }
  /** Every card is pulled into a pile, then away to the winner. */
  function pulled(node: HTMLElement, { by, spot, middle, i }: { by: string; spot: Point; middle: Point; i: number }) {
    const [x, y] = shoulderOf(by);
    const gone = `translate(${x}px, ${y}px) scale(0.3)`;
    node.animate(
      [
        { transform: placed(spot, i) },
        { transform: `translate(${middle[0] + i * 3}px, ${middle[1]}px) rotate(${i * 9 - 20}deg) scale(0.8)`, offset: REACHED, easing: 'ease-in-out' },
        { transform: gone, opacity: 1, offset: 0.95 },
        { transform: gone, opacity: 0 }
      ],
      { duration: GRAB_MS * pace, fill: 'forwards' }
    );
  }

  let dealtRound: number | null = null;
  $: if (plan && state.state === 'bidding' && dealtRound !== state.roundNumber) {
    dealtRound = state.roundNumber;
    if (!calm && state.players.every((p) => typeof p.bid !== 'number' && !p.bidHidden)) later(deal, 150);
  }
  /** The person before the first bidder deals. */
  function deal() {
    if (!plan) return;
    flights = dealFlights(state.players.map((p) => shoulderOf(p.playerId)), (state.firstPlayer + seats - 1) % seats, TRICKS_PER_ROUND);
  }

  // A jump with every reaction, and for everyone who made their bid.
  let said = sayings;
  function react(now: typeof sayings) {
    for (const id of Object.keys(now)) if (now[id] !== said[id] && now[id].emoji) jump(characters[id]);
    said = now;
  }
  $: react(sayings);
  let cheered = new Set<string>();
  $: {
    const now = new Set(others.filter(cheering).map((p) => p.playerId));
    for (const id of now) if (!cheered.has(id)) jump(characters[id]);
    cheered = now;
  }

  function describe(p: Player): string {
    const name = displayName(p);
    if (p.bidHidden) return `${name}: secret bid${state.state === 'bidding' ? '' : `, won ${p.tricksWon}`}`;
    if (typeof p.bid !== 'number') return `${name} hasn't bid yet`;
    return state.state === 'bidding' ? `${name} bid ${p.bid}` : `${name}: won ${p.tricksWon} of ${p.bid} bid`;
  }
  /** Under their chin, unless that would cover the cards. */
  const sayTop = (chin: number, cards: number) => (trick.length ? Math.min(chin, cards - 46 * textScale) : chin);
  /** Bubbles stay on screen even for someone at the edge; the tail still points at them. */
  function bubbleShift(x: number, text: string): number {
    const half = (text.length * 8.5 + 44) * textScale * 0.5;
    return Math.min(Math.max(x, half), Math.max(half, width - half)) - x;
  }
</script>

<div class="game-table" bind:this={root} bind:clientWidth={width} bind:clientHeight={height} style="--person: {plan?.layout.person ?? 60}px">
  <!-- Measures how tall a name and bid are, at whatever text size. -->
  <div class="label ruler" bind:clientHeight={labelHeight} aria-hidden="true"><span class="name">A</span><span class="gap"></span></div>

  {#if plan}
    {@const { layout, card } = plan}
    {@const { table, centre, spots } = layout}
    <div class="table" style="left: {table.left}px; top: {table.top}px; width: {table.width}px; height: {table.height}px; border-radius: {table.radius}px" aria-hidden="true"></div>

    {#each others as p, i (p.playerId)}
      {@const spot = spots[i]}
      <div
        class="person"
        class:active={activeId === p.playerId}
        class:just-won={justWonId === p.playerId}
        class:done={done(p)}
        class:away={p.disconnected}
        role="group"
        aria-label={describe(p)}
        data-seat-id={p.playerId}
        style="transform: translate({spot.x}px, {spot.y}px)"
      >
        <div class="hop" bind:this={characters[p.playerId]}>
          <div class="label" style="max-width: {Math.max(spot.room, 40)}px">
            <span class="name" class:small={spot.room < 72 * textScale}>{#if p.disconnected}<Icon name="wifi-off" size={13} />{/if}<span>{displayName(p)}</span></span>
            <Tally
              player={p}
              showTricks={state.state !== 'bidding'}
              trouble={bidInTrouble(state, p)}
              compact={spot.room < 132 * textScale}
              thinking={activeId === p.playerId}
              waiting={state.state === 'bidding'}
              on:open={() => dispatch('tally', p.playerId)}
            />
          </div>
          <div class="stand">
            <Figure head={getPlayerHeadUrl(p, $avatarFrame)} order={i} cheering={cheering(p)} armOut={reaching.includes(p.playerId) ? armSide(spot.x) : null} />
          </div>
          {#if cheering(p) && !state.run}<span class="plus num">+1</span>{/if}
          {#if seen[p.playerId]}
            {@const c = seen[p.playerId].card}
            <span class="seen num" class:red={isRedSuit(c.suit)} role="img" aria-label="{displayName(p)} has the {c.value} of {c.suit}">{c.value}{SUIT_SYMBOL[c.suit]}</span>
          {/if}
        </div>
      </div>
    {/each}

    {#if !bidding}
      <div class="cards" style="--card-w: {card}px">
        {#each trick as played, i (played.card.id)}
          {@const owner = state.players.find((p) => p.playerId === played.playerId)}
          {@const at = cardSpot(plan, i, seats)}
          <div class="slot" style="transform: {placed(at, i, i === winning ? 10 : 0)}; z-index: {i === winning ? 9 : i}" use:put={{ id: played.card.id, by: played.playerId, spot: at, i }}>
            <div class="played" class:winning={i === winning} class:losing={resolving && i !== winning} class:behind={!resolving && i !== winning}>
              <Card ownedCard={played} />
              {#if owner}<img class="owner" src={getPlayerHeadUrl(owner)} alt={displayName(owner)} title={displayName(owner)} />{/if}
            </div>
          </div>
        {/each}
        {#if taken}
          {#each taken.cards as c, i (`${taken.id}-${c.card.id}`)}
            <div class="slot" use:pulled={{ by: taken.by, spot: cardSpot(plan, i, seats), middle: cardSpot(plan, 0, 1), i }} aria-hidden="true">
              <Card ownedCard={c} />
            </div>
          {/each}
        {/if}
      </div>
      {#if trick.length}
        <p class="caption" style="left: {centre.x}px; top: {centre.top + rowHeight(card) - 32 * textScale}px; max-width: {width}px"><slot name="caption" /></p>
      {:else if !taken}
        <div class="note" style="left: {centre.x}px; top: {centre.top + rowHeight(card) / 2}px"><slot name="note" /></div>
      {/if}
    {/if}

    <div class="air">
      {#each arms as arm (arm.id)}
        <Reach from={arm.from} to={arm.to} ms={arm.ms} on:done={() => setArms(arms.filter((a) => a !== arm))} />
      {/each}
      <FlyingCards bind:flights />
    </div>

    {#each others as p, i (p.playerId)}
      {#if sayings[p.playerId]}
        {@const says = sayings[p.playerId]}
        {@const shift = bubbleShift(spots[i].x, says.text)}
        {#key says.id}
          <div class="says" style="left: {spots[i].x + shift}px; top: {sayTop(spots[i].y + labelHeight + layout.person * 0.98, centre.top)}px; --tail: {-shift}px"><Bubble emoji={says.emoji} text={says.text} /></div>
        {/key}
      {/if}
    {/each}
  {/if}

  {#if bidding}
    <div class="panel" style="--drop: {panelDrop}px"><slot name="panel" /></div>
  {/if}
</div>

<style>
  .game-table {
    /* Registered as a length in theme.css, so people grow and shrink smoothly when the space changes. */
    transition: --person 420ms var(--ease-out);
    --w: var(--person);
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  .table {
    pointer-events: none;
    position: absolute;
    z-index: 20;
    border: solid #8a5a36;
    border-width: clamp(6px, 1.4vh, 12px);
    background: radial-gradient(closest-side, #1b7159, #17654f 75%, #135643);
    box-shadow:
      0 9px 0 #3f2a1c,
      0 20px 24px rgba(3, 14, 24, 0.4),
      inset 0 3px 8px rgba(3, 14, 24, 0.45);
    transition: all 420ms var(--ease-out);
  }

  /* ---------- People ---------- */
  .person {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    z-index: 10;
    transition: transform 420ms var(--ease-out);
    pointer-events: none;
  }
  .hop {
    position: relative;
    left: calc(var(--w) / -2);
    display: flex;
    flex-direction: column;
    align-items: center;
    width: var(--w);
    transform-origin: 50% 100%;
  }
  .label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    width: max-content;
    height: calc(var(--seat-line, 1.4rem) + 1.55rem + 5px);
    position: relative;
    z-index: 1;
  }
  .ruler {
    position: absolute;
    visibility: hidden;
  }
  .name {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    max-width: 100%;
    height: var(--seat-line, 1.4rem);
    padding: 0 0.4rem;
    border-radius: 999px;
    color: var(--on-felt);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: var(--seat-name, 1.1rem);
    line-height: 1;
    transition: background-color 200ms, color 200ms;
  }
  .name.small {
    padding: 0 0.15rem;
    font-size: 0.95rem;
  }
  .name span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 1.2;
  }
  .active .name {
    background: var(--ice);
    color: var(--ink);
  }
  .stand {
    position: relative;
  }
  .stand::before {
    content: '';
    position: absolute;
    left: 50%;
    top: calc(var(--w) * 0.48);
    width: calc(var(--w) * 1.7);
    height: calc(var(--w) * 1.7);
    border-radius: 50%;
    background: radial-gradient(closest-side, var(--glow, transparent), transparent);
    transform: translate(-50%, -50%);
  }
  .active .stand {
    --glow: rgba(143, 221, 251, 0.75);
  }
  .just-won .stand {
    --glow: rgba(255, 211, 107, 0.9);
  }
  /* Already played or bid: still visible, just quieter than the players still to go. */
  .done .stand {
    filter: grayscale(0.7) brightness(0.78);
  }
  .away .stand {
    filter: grayscale(1) brightness(0.6);
  }
  .plus {
    position: absolute;
    left: 50%;
    top: 30%;
    z-index: 2;
    color: #ffd36b;
    font-size: max(2rem, calc(var(--w) * 0.5));
    font-weight: 800;
    text-shadow: 0 2px 8px rgba(3, 14, 24, 0.9);
    animation: rise 1300ms ease-out both;
  }
  /* A card you've peeked at, by their ear: the bid panel covers anything lower. */
  .seen {
    position: absolute;
    left: 88%;
    bottom: calc(var(--w) * 0.85);
    z-index: 2;
    padding: 0.15rem 0.5rem;
    border-radius: 6px;
    background: white;
    box-shadow: 0 0 0 2px #ffd36b, 0 4px 10px rgba(3, 14, 24, 0.5);
    color: #14202b;
    font-size: 1.35rem;
    line-height: 1.15;
    white-space: nowrap;
    transform: translateX(-50%) rotate(6deg);
  }
  .seen.red {
    color: #cc1f36;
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
      transform: translate(-50%, -30%);
      opacity: 1;
    }
  }

  /* ---------- Cards ---------- */
  .cards {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 30;
  }
  /* Cards on the move never get in the way of a tap. */
  .slot {
    pointer-events: none;
    position: absolute;
    left: calc(var(--card-w) / -2);
    top: calc(var(--card-w) * -0.7275);
    width: var(--card-w);
    transition: transform 240ms var(--ease-out);
  }
  .played {
    position: relative;
    transition: filter 240ms;
  }
  .played.winning :global(.card) {
    box-shadow:
      0 0 0 3px #ffd36b,
      0 12px 24px rgba(3, 14, 24, 0.5);
  }
  .played.losing {
    filter: brightness(0.6) saturate(0.7);
  }
  /* Mid-trick, cards that aren't currently winning are dimmed a touch (less than once it's decided). */
  .played.behind {
    filter: brightness(0.86) saturate(0.85);
  }
  .owner {
    position: absolute;
    left: 30%;
    bottom: calc(var(--card-w) * -0.24);
    width: calc(var(--card-w) * 0.46);
    height: calc(var(--card-w) * 0.46);
    object-fit: contain;
    transform: translateX(-50%);
    filter: drop-shadow(0 1px 3px rgba(3, 14, 24, 0.8));
  }
  .winning .owner {
    left: 50%;
  }
  .caption,
  .note {
    position: absolute;
    z-index: 29;
    width: max-content;
    margin: 0;
    color: rgba(255, 255, 255, 0.85);
    text-align: center;
  }
  .caption {
    transform: translateX(-50%);
    font-size: 0.95rem;
    line-height: 1.4;
  }
  .note {
    transform: translate(-50%, -50%);
  }
  /* Over the table, but under the cards on it. */
  .air {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 28;
    pointer-events: none;
  }
  .says {
    position: absolute;
    z-index: 50;
    transform: translateX(-50%);
    pointer-events: none;
  }
  /* At the bottom, so as many faces as possible stay in view above it. */
  .panel {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(var(--drop) * -1);
    z-index: 40;
    display: grid;
    justify-items: center;
    max-height: calc(100% + var(--drop));
    overflow-y: auto;
    pointer-events: none;
  }
  .panel > :global(*) {
    pointer-events: auto;
  }
</style>
