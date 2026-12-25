<script lang="ts" context="module">
  /** Someone standing at the table. */
  export type Person = {
    key: string;
    name: string;
    /** Just their head, with nothing behind it. */
    head: string;
    /** The person using this device. */
    me?: boolean;
    away?: boolean;
  };
</script>

<script lang="ts">
  // The card table with everyone's character standing round it: the lobby's waiting area and the
  // scoresheet's table. The first person is at the front and the rest go round clockwise.
  import { createEventDispatcher, onDestroy, onMount } from 'svelte';
  import { isCalm, jump as hop, type Point } from '../utils/characterMotion';
  import { soundEffects } from '../utils/soundEffects';
  import Figure from './Figure.svelte';
  import Icon from './ui/Icon.svelte';

  export let people: Person[];
  export let label: (i: number) => string;
  export let tappable: (i: number) => boolean = () => false;
  export let pressed: (i: number) => boolean | undefined = () => undefined;
  /** Picked out: whose go it is. */
  export let active: number | null = null;
  /** Arms in the air. */
  export let cheering: (i: number) => boolean = () => false;
  export let dimmed: (i: number) => boolean = () => false;
  /** Whose arm is out over the table (drawn by the parent, so it isn't drawn at their side too). */
  export let reaching = -1;
  /** Everyone already here drops in when the table appears. People who arrive later always do. */
  export let entrance = true;
  /** The pile of cards in the middle. */
  export let deck = true;
  /** Heads only when there's very little height (setting up the scoresheet on a small phone). */
  export let compact = false;

  const dispatch = createEventDispatcher<{ tap: number }>();
  const calm = isCalm();
  /** How far through the drop their feet first touch the ground. */
  const LANDS_AT = 0.45;
  const DROP_MS = 950;

  /** Everyone already here drops in one after another; later arrivals come straight away. */
  let opening = true;
  onMount(() => void (opening = false));

  let height = 400;
  let announcement = '';

  /** How far round the table someone is, from 0 at the front, clockwise to 1. */
  // An even number leaves a gap at the front, so nobody stands right in front of anybody.
  const turn = (i: number, count: number) => (i + (count % 2 ? 0 : 0.5)) / count;
  $: isLeft = (i: number) => turn(i, people.length) > 0 && turn(i, people.length) < 0.5;
  function place(i: number, count: number): string {
    const angle = turn(i, count) * 2 * Math.PI;
    const y = Math.cos(angle);
    // The far side is drawn in a little, so nobody at the back is hidden behind someone at the front.
    const x = -Math.sin(angle) * (y < 0 ? 1 + 0.32 * y : 1);
    return `--x: ${x.toFixed(4)}; --y: ${y.toFixed(4)}; z-index: ${Math.round((y + 1) * 50)}`;
  }

  // ---- Arriving and leaving ----
  function drop(_node: Element, { delay = 0, skip = false }: { delay?: number; skip?: boolean }) {
    const from = height * 1.1;
    const bounce = (t: number, start: number, length: number, high: number) => {
      const u = (t - start) / length;
      return u > 0 && u < 1 ? high * 4 * u * (1 - u) : 0;
    };
    const squash = (t: number, at: number, size: number) => size * Math.exp(-(((t - at) / 0.045) ** 2));
    return {
      delay: calm || skip ? 0 : delay,
      duration: calm || skip ? 0 : DROP_MS,
      css: (t: number) => {
        const fall = t < LANDS_AT ? from * (1 - (t / LANDS_AT) ** 2) : 0;
        const up = fall + bounce(t, LANDS_AT, 0.32, 34) + bounce(t, 0.77, 0.18, 9);
        const flat = squash(t, LANDS_AT + 0.02, 0.24) + squash(t, 0.78, 0.09);
        return `transform: translateY(${-up}px) scale(${1 + flat}, ${1 - flat})`;
      }
    };
  }
  function leave(_node: Element) {
    return { duration: calm ? 0 : 420, css: (t: number) => `transform: translateY(${-((1 - t) ** 2) * height * 1.1}px)` };
  }

  const timers = new Set<ReturnType<typeof setTimeout>>();
  function later(fn: () => void, ms: number) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  }
  onDestroy(() => timers.forEach(clearTimeout));

  /** Who was here last time, to notice who's new. Null until everyone already here has been shown. */
  let known: Set<string> | null = null;
  function noticeArrivals(now: Person[]) {
    const before = known;
    known = new Set(now.map((p) => p.key));
    const arrived = now.filter((p) => !before?.has(p.key));
    if (!arrived.length || (!before && !entrance)) return;
    later(() => soundEffects.playAvatarSelect(), calm ? 0 : DROP_MS * LANDS_AT);
    if (!before) return;
    announcement = `${arrived.map((p) => p.name).join(' and ')} joined the table`;
    // The thud makes everyone else jump.
    later(() => now.forEach((p) => before.has(p.key) && jump(p.key, 0.35)), DROP_MS * LANDS_AT);
  }
  $: noticeArrivals(people);

  // ---- Jumping ----
  const characters: Record<string, HTMLElement | null> = {};
  export function jump(key: string, size = 1): void {
    hop(characters[key], size);
  }

  // ---- Where things are, for cards that fly between people and the table ----
  let middle: HTMLElement;
  /** From the middle of the table to the shoulder someone reaches out from, in pixels. */
  export function shoulderOf(key: string): Point {
    const spot = characters[key]?.closest<HTMLElement>('.spot');
    if (!spot || !middle) return [0, 0];
    const width = spot.offsetWidth;
    const side = isLeft(people.findIndex((p) => p.key === key)) ? 0.09 : -0.09;
    return [spot.offsetLeft + width * (0.5 + side) - middle.offsetLeft, spot.offsetTop + spot.offsetHeight - width * 0.4 - middle.offsetTop];
  }
  let tableTop: SVGElement;
  export const tableWidth = (): number => tableTop?.getBoundingClientRect().width ?? 0;
  /** A place on the table, on someone's side of it: 0 is the centre, 1 is the edge. */
  export function tableSpot(key: string, out: number): Point {
    const width = tableWidth();
    const [x, y] = shoulderOf(key);
    const angle = Math.atan2(y, x);
    return [Math.cos(angle) * width * 0.44 * out, width * (Math.sin(angle) * 0.18 * out - 0.06)];
  }
</script>

<div class="plaza n{people.length}" class:compact bind:clientHeight={height}>
  <div class="ring">
    <div class="rug" aria-hidden="true"></div>
    <svg class="table" bind:this={tableTop} viewBox="0 0 300 170" aria-hidden="true">
      <path d="M118 90h64l10 62c0 10-84 10-84 0z" fill="#0a1c2c" />
      <ellipse cx="150" cy="78" rx="148" ry="66" fill="#3f2a1c" />
      <ellipse cx="150" cy="68" rx="148" ry="66" fill="#8a5a36" />
      <ellipse cx="150" cy="67" rx="134" ry="57" fill="#17654f" />
      <ellipse cx="150" cy="67" rx="118" ry="48" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="2" />
      {#if deck}
      <g transform="translate(150 66) scale(1 0.62)">
        <g fill="#f4f7fa" stroke="#0e2235" stroke-opacity="0.35">
          <rect x="-19" y="-27" width="38" height="54" rx="5" transform="rotate(-32) translate(-15 -4)" />
          <rect x="-19" y="-27" width="38" height="54" rx="5" transform="rotate(26) translate(17 -2)" />
          <rect x="-19" y="-27" width="38" height="54" rx="5" transform="rotate(-3)" />
        </g>
        <text y="2" text-anchor="middle" dominant-baseline="central" font-size="34" fill="#e2384d" transform="rotate(-3)">♥</text>
      </g>
      {/if}
    </svg>

    <div class="middle" bind:this={middle}><slot name="middle" /></div>

    {#each people as p, i (p.key)}
      {@const taps = tappable(i)}
      <div class="spot" class:left={isLeft(i)} class:active={active === i} class:dimmed={dimmed(i)} style={place(i, people.length)} data-player={p.name}>
        <span class="shadow" aria-hidden="true"></span>
        <div class="faller" in:drop|global={{ delay: opening ? i * 170 : 0, skip: opening && !entrance }} out:leave>
          <svelte:element
            this={taps ? 'button' : 'div'}
            type={taps ? 'button' : undefined}
            role={taps ? 'button' : 'group'}
            class="character"
            class:me={p.me}
            class:away={p.away}
            class:taps
            data-seat={i}
            data-no-button-sound="true"
            aria-label={label(i)}
            aria-pressed={pressed(i)}
            bind:this={characters[p.key]}
            on:click={taps ? () => dispatch('tap', i) : undefined}
          >
            <span class="name">{#if p.away}<Icon name="wifi-off" size={13} />{/if}<span>{p.name}</span><slot name="tag" {i} /></span>
            <Figure head={p.head} order={i} cheering={cheering(i)} armOut={reaching === i ? (isLeft(i) ? 'right' : 'left') : null} />
            <slot name="extras" {i} />
          </svelte:element>
        </div>
      </div>
    {/each}
  </div>
  <p class="visually-hidden" role="status">{announcement}</p>
</div>

<style>
  .plaza {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
    container-type: size;
  }
  .ring {
    /* A character is --w wide and --h tall including their name. */
    --w: min(36cqw, 36cqh, 210px);
    --h: calc(var(--w) * 1.32 + var(--tag));
    --tag: 1.55rem;
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: min(100cqw, 230cqh, 1050px);
    transform: translateX(-50%);
  }
  .n4 .ring,
  .n5 .ring {
    --w: min(29cqw, 31cqh, 188px);
  }
  .n6 .ring,
  .n7 .ring {
    --w: min(24cqw, 23cqh, 160px);
  }
  /* Shoulder to shoulder: names no wider than the people. */
  .n6 .name,
  .n7 .name {
    max-width: var(--w);
    padding: 0 0.45rem;
  }
  .rug {
    position: absolute;
    left: 2%;
    right: 2%;
    top: calc(var(--h) * 0.62);
    bottom: 0;
    border-radius: 50%;
    background: radial-gradient(closest-side, rgba(143, 221, 251, 0.2), rgba(143, 221, 251, 0.07) 70%, rgba(143, 221, 251, 0.03));
    box-shadow: inset 0 0 0 2px rgba(143, 221, 251, 0.14);
  }
  .table {
    position: absolute;
    left: 50%;
    top: calc(50% + var(--h) * 0.18);
    width: min(56%, 84cqh);
    transform: translate(-50%, -50%);
    z-index: 48;
    filter: drop-shadow(0 14px 14px rgba(3, 14, 24, 0.4));
  }
  /* Things on the table are placed from its middle: above the table, but behind people at the front. */
  .middle {
    position: absolute;
    left: 50%;
    top: calc(50% + var(--h) * 0.18);
    width: 0;
    height: 0;
    z-index: 49;
  }
  .spot {
    position: absolute;
    left: calc(50% + var(--x) * (50% - var(--w) / 2) - var(--w) / 2);
    top: calc(50% + var(--y) * (50% - var(--h) / 2) - var(--h) / 2);
    width: var(--w);
    height: var(--h);
    transition: left 600ms var(--ease-out), top 600ms var(--ease-out);
    pointer-events: none;
  }
  .shadow {
    position: absolute;
    left: 27%;
    right: 27%;
    bottom: calc(var(--w) * -0.05);
    height: calc(var(--w) * 0.12);
    border-radius: 50%;
    background: rgba(3, 14, 24, 0.45);
  }
  .active .shadow {
    left: 4%;
    right: 4%;
    bottom: calc(var(--w) * -0.1);
    height: calc(var(--w) * 0.3);
    background: radial-gradient(closest-side, rgba(143, 221, 251, 0.95), rgba(143, 221, 251, 0.35) 70%, transparent);
  }
  .active .name {
    background: var(--ice);
    color: var(--ink);
  }
  .dimmed :global(.figure) {
    filter: grayscale(0.75) brightness(0.72);
  }
  .faller {
    height: 100%;
    transform-origin: 50% 100%;
  }
  .character {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: var(--on-felt);
    transform-origin: 50% 100%;
    pointer-events: auto;
    touch-action: manipulation;
    user-select: none;
  }
  .taps {
    cursor: pointer;
  }
  .name {
    flex: 0 0 auto;
    display: inline-flex;
    white-space: nowrap;
    align-items: center;
    gap: 3px;
    max-width: calc(var(--w) * 1.25);
    height: calc(var(--tag) - 0.15rem);
    padding: 0 0.6rem;
    border-radius: 999px;
    background: var(--ink);
    box-shadow: 0 2px 8px rgba(3, 14, 24, 0.5);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.05rem;
    line-height: 1;
    position: relative;
    z-index: 1;
  }
  .name span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 1.2;
  }
  .me .name {
    background: var(--ice);
    color: var(--ink);
  }
  .away :global(.figure) {
    filter: grayscale(1) brightness(0.65);
    animation-play-state: paused;
  }
  @container (max-height: 260px) {
    .compact .ring {
      --tag: 0px;
      --w: min(24cqw, 33cqh);
      --h: calc(var(--w) * 1.05);
    }
    .compact .name,
    .compact :global(.body) {
      display: none;
    }
  }
</style>
