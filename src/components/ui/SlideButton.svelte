<script lang="ts">
  // Slide the knob across to do it: for something that's probably being pressed by accident.
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';

  export let label: string;
  const dispatch = createEventDispatcher<{ done: void }>();
  const KNOB = 52;

  let width = 300;
  let at = 0;
  let grabbedAt: number | null = null;
  $: end = Math.max(1, width - KNOB);

  function grab(e: PointerEvent) {
    grabbedAt = e.clientX - at;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent) {
    if (grabbedAt !== null) at = Math.min(end, Math.max(0, e.clientX - grabbedAt));
  }
  function letGo() {
    if (grabbedAt === null) return;
    grabbedAt = null;
    if (at > end * 0.85) dispatch('done');
    at = 0;
  }
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') at = Math.min(end, at + end / 5);
    else if (e.key === 'ArrowLeft') at = Math.max(0, at - end / 5);
    else return;
    e.preventDefault();
    if (at >= end) {
      at = 0;
      dispatch('done');
    }
  }
</script>

<div class="track" class:held={grabbedAt !== null} bind:clientWidth={width}>
  <div class="trail" style="width: {at + KNOB}px"></div>
  <span class="label" style="opacity: {1 - (at / end) * 1.4}">{label}</span>
  <div
    class="knob"
    role="slider"
    tabindex="0"
    aria-label={label}
    aria-valuemin="0"
    aria-valuemax="100"
    aria-valuenow={Math.round((at / end) * 100)}
    style="transform: translateX({at}px)"
    on:pointerdown={grab}
    on:pointermove={drag}
    on:pointerup={letGo}
    on:pointercancel={() => ((grabbedAt = null), (at = 0))}
    on:keydown={onKeydown}
  >
    <Icon name="chevrons" size={24} />
  </div>
</div>

<style>
  .track {
    position: relative;
    height: 56px;
    border-radius: 999px;
    background: rgba(4, 16, 27, 0.5);
    box-shadow: inset 0 0 0 2px rgba(143, 221, 251, 0.25);
  }
  .trail {
    position: absolute;
    inset: 2px auto 2px 2px;
    border-radius: 999px;
    background: rgba(143, 221, 251, 0.22);
  }
  .label {
    position: absolute;
    inset: 0 12px 0 58px;
    display: grid;
    place-items: center;
    color: var(--on-felt-muted);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.25rem;
    line-height: 1;
    text-align: center;
    pointer-events: none;
  }
  .knob {
    position: absolute;
    left: 2px;
    top: 4px;
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--ice);
    color: var(--ink);
    cursor: grab;
    touch-action: none;
  }
  .track:not(.held) .knob,
  .track:not(.held) .trail {
    transition: transform 220ms var(--ease-out), width 220ms var(--ease-out);
  }
</style>
