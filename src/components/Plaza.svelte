<script lang="ts">
  // The waiting area: everyone who's joined stands round the card table. New people drop in from
  // above, and tapping your own character makes it jump on everyone's screen.
  import { onDestroy, onMount } from 'svelte';
  import type { Player } from '../../shared/types';
  import { displayName } from '../../shared/players';
  import { getPlayerHeadUrl, playerColour } from '../avatarUtils';
  import { roomId } from '../store';
  import { socket } from '../socket';
  import { avatarFrame } from '../utils/avatarFrame';
  import { soundEffects } from '../utils/soundEffects';
  import Icon from './ui/Icon.svelte';

  /** Everyone at the table, in seat order. */
  export let players: Player[];
  export let myId: string | undefined;

  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const SUITS = ['♠', '♥', '♣', '♦'];
  /** How far through the drop their feet first touch the ground. */
  const LANDS_AT = 0.45;
  const DROP_MS = 950;

  /** Everyone already here drops in one after another; later arrivals come straight away. */
  let opening = true;
  onMount(() => void (opening = false));

  let height = 400;
  let announcement = '';

  // You're always at the front, with everyone else going round from there.
  $: mine = Math.max(0, players.findIndex((p) => p.playerId === myId));
  $: standing = [...players.slice(mine), ...players.slice(0, mine)];

  function place(i: number, count: number): string {
    // An even number leaves a gap at the front, so nobody stands right in front of anybody.
    const angle = ((i + (count % 2 ? 0 : 0.5)) / count) * 2 * Math.PI;
    const y = Math.cos(angle);
    // The far side is drawn in a little, so nobody at the back is hidden behind someone at the front.
    const x = -Math.sin(angle) * (y < 0 ? 1 + 0.32 * y : 1);
    return `--x: ${x.toFixed(4)}; --y: ${y.toFixed(4)}; z-index: ${Math.round((y + 1) * 50)}`;
  }

  // ---- Arriving and leaving ----
  function drop(_node: Element, { delay = 0 }: { delay?: number }) {
    const from = height * 1.1;
    const bounce = (t: number, start: number, length: number, high: number) => {
      const u = (t - start) / length;
      return u > 0 && u < 1 ? high * 4 * u * (1 - u) : 0;
    };
    const squash = (t: number, at: number, size: number) => size * Math.exp(-(((t - at) / 0.045) ** 2));
    return {
      delay: calm ? 0 : delay,
      duration: calm ? 0 : DROP_MS,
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
  function noticeArrivals(now: Player[]) {
    const before = known;
    known = new Set(now.map((p) => p.playerId));
    const arrived = now.filter((p) => !before?.has(p.playerId));
    if (!arrived.length) return;
    later(() => soundEffects.playAvatarSelect(), calm ? 0 : DROP_MS * LANDS_AT);
    if (!before) return;
    announcement = `${arrived.map((p) => displayName(p)).join(' and ')} joined the table`;
    // The thud makes everyone else jump.
    later(() => now.forEach((p) => before.has(p.playerId) && jump(p.playerId, 0.35)), DROP_MS * LANDS_AT);
  }
  $: noticeArrivals(players);

  // ---- Jumping ----
  const characters: Record<string, HTMLElement | null> = {};
  function jump(playerId: string, size = 1) {
    if (calm) return;
    const up = `translateY(${-34 * size}%) scale(0.97, 1.04)`;
    const flat = `scale(${1 + 0.1 * size}, ${1 - 0.12 * size})`;
    characters[playerId]?.animate?.(
      [
        { transform: 'none' },
        { transform: flat, offset: 0.15, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
        { transform: up, offset: 0.48, easing: 'cubic-bezier(0.6, 0, 0.8, 0.4)' },
        { transform: flat, offset: 0.82 },
        { transform: 'none' }
      ],
      { duration: 380 + 180 * size }
    );
  }
  function jumpMe() {
    if (!myId) return;
    jump(myId);
    socket.emit('hop', { roomId: $roomId });
  }
  const onHop = ({ playerId }: { playerId: string }) => {
    if (playerId !== myId) jump(playerId);
  };
  onMount(() => socket.on('hop', onHop));
  onDestroy(() => socket.off('hop', onHop));
</script>

<div class="plaza n{players.length}" bind:clientHeight={height}>
  <div class="ring">
    <div class="rug" aria-hidden="true"></div>
    <svg class="table" viewBox="0 0 300 170" aria-hidden="true">
      <path d="M118 90h64l10 62c0 10-84 10-84 0z" fill="#0a1c2c" />
      <ellipse cx="150" cy="78" rx="148" ry="66" fill="#3f2a1c" />
      <ellipse cx="150" cy="68" rx="148" ry="66" fill="#8a5a36" />
      <ellipse cx="150" cy="67" rx="134" ry="57" fill="#17654f" />
      <ellipse cx="150" cy="67" rx="118" ry="48" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="2" />
      <g transform="translate(150 66) scale(1 0.62)">
        <g fill="#f4f7fa" stroke="#0e2235" stroke-opacity="0.35">
          <rect x="-19" y="-27" width="38" height="54" rx="5" transform="rotate(-32) translate(-15 -4)" />
          <rect x="-19" y="-27" width="38" height="54" rx="5" transform="rotate(26) translate(17 -2)" />
          <rect x="-19" y="-27" width="38" height="54" rx="5" transform="rotate(-3)" />
        </g>
        <text y="2" text-anchor="middle" dominant-baseline="central" font-size="34" fill="#e2384d" transform="rotate(-3)">♥</text>
      </g>
    </svg>

    {#each standing as p, i (p.playerId)}
      {@const isMe = p.playerId === myId}
      {@const colour = playerColour(p)}
      <div class="spot" style={place(i, standing.length)} data-player={displayName(p)}>
        <span class="shadow" aria-hidden="true"></span>
        <div class="faller" in:drop|global={{ delay: opening ? i * 170 : 0 }} out:leave>
          <svelte:element
            this={isMe ? 'button' : 'div'}
            type={isMe ? 'button' : undefined}
            role={isMe ? 'button' : 'group'}
            class="character"
            class:me={isMe}
            class:away={p.disconnected}
            data-no-button-sound="true"
            aria-label="{displayName(p)}{isMe ? ' (you). Jump' : p.disconnected ? ', away' : ''}"
            bind:this={characters[p.playerId]}
            on:click={isMe ? jumpMe : undefined}
          >
            <span class="name">{#if p.disconnected}<Icon name="wifi-off" size={13} />{/if}<span>{displayName(p)}</span></span>
            <span class="sway" style="--wait: {-i * 0.7}s">
              <svg class="body" viewBox="0 0 100 92" aria-hidden="true">
                <g fill="#0a1826">
                  <rect x="31" y="54" width="16" height="32" rx="6" />
                  <rect x="53" y="54" width="16" height="32" rx="6" />
                  <path d="M25 92c0-9 6-11 13-11h9v11zM75 92c0-9-6-11-13-11h-9v11z" fill="#eef4f8" />
                </g>
                <path d="M30 20C19 26 13 38 12 51M70 20c11 6 17 18 18 31" fill="none" stroke={colour} stroke-width="14" stroke-linecap="round" />
                <circle cx="12" cy="55" r="8" fill="#eef4f8" />
                <circle cx="88" cy="55" r="8" fill="#eef4f8" />
                <path d="M36 6h28c11 0 15 8 15 18l-3 40c0 4-3 6-7 6H31c-4 0-7-2-7-6l-3-40C21 14 25 6 36 6z" fill={colour} />
                <text x="50" y="46" text-anchor="middle" dominant-baseline="central" font-size="24" fill="#fff" fill-opacity="0.85">{SUITS[i % 4]}</text>
              </svg>
              <img src={getPlayerHeadUrl(p, $avatarFrame)} alt="" draggable="false" />
            </span>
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
    --w: min(34cqw, 32cqh, 190px);
    --h: calc(var(--w) * 1.5 + var(--tag));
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
    --w: min(27cqw, 28cqh, 170px);
  }
  .n6 .ring,
  .n7 .ring {
    --w: min(23cqw, 22.5cqh, 150px);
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
    left: 14%;
    right: 14%;
    bottom: calc(var(--w) * -0.05);
    height: calc(var(--w) * 0.17);
    border-radius: 50%;
    background: rgba(3, 14, 24, 0.45);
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
  .me {
    cursor: pointer;
  }
  .name {
    flex: 0 0 auto;
    display: inline-flex;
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
  .sway {
    position: relative;
    display: block;
    width: 100%;
    flex: 1;
    min-height: 0;
    transform-origin: 50% 100%;
    animation: sway 2.8s ease-in-out var(--wait) infinite;
  }
  .sway img {
    position: absolute;
    left: 2%;
    top: 0;
    width: 96%;
    height: calc(var(--w) * 0.96);
    object-fit: contain;
    filter: drop-shadow(0 3px 3px rgba(3, 14, 24, 0.35));
    transform-origin: 50% 90%;
    animation: nod 2.8s ease-in-out var(--wait) infinite;
  }
  .body {
    position: absolute;
    left: 10%;
    bottom: 0;
    width: 80%;
    overflow: visible;
  }
  .away .sway {
    filter: grayscale(1) brightness(0.65);
    animation-play-state: paused;
  }
  @keyframes sway {
    50% {
      transform: scale(1.015, 0.98);
    }
  }
  @keyframes nod {
    0%,
    100% {
      transform: rotate(-2.5deg);
    }
    50% {
      transform: rotate(2.5deg) translateY(2%);
    }
  }
</style>
