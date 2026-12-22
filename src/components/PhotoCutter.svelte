<script lang="ts">
  // Fits a face into the head outline (drag to move, pinch or slide to zoom), then cuts it out.
  // All on the device: only the small cut-out is ever sent.
  import { createEventDispatcher, onDestroy } from 'svelte';
  import { MAX_PICTURE_BYTES } from '../../shared/profiles';
  import { HEAD_PATH } from '../utils/headShape';

  export let file: File;
  export let busy = false;

  const dispatch = createEventDispatcher<{ cut: string; cancel: void; bad: void }>();
  const url = URL.createObjectURL(file);
  onDestroy(() => URL.revokeObjectURL(url));

  const MAX_ZOOM = 6;
  let img: HTMLImageElement;
  let size = 280;
  let ready = false;
  /** 1: the photo just covers the frame. */
  let zoom = 1;
  /** The point of the photo in the middle of the frame, from 0 to 1 each way. */
  let cx = 0.5;
  let cy = 0.5;

  $: cover = ready ? size / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  $: w = ready ? img.naturalWidth * cover * zoom : 0;
  $: h = ready ? img.naturalHeight * cover * zoom : 0;
  $: if (ready) {
    cx = Math.min(1 - size / 2 / w, Math.max(size / 2 / w, cx));
    cy = Math.min(1 - size / 2 / h, Math.max(size / 2 / h, cy));
  }

  const fingers = new Map<number, { x: number; y: number }>();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  function down(e: PointerEvent) {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function move(e: PointerEvent) {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const before = spread();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cx -= (e.clientX - old.x) / fingers.size / w;
    cy -= (e.clientY - old.y) / fingers.size / h;
    if (before) zoom = Math.min(MAX_ZOOM, Math.max(1, (zoom * spread()) / before));
  }
  const up = (e: PointerEvent) => void fingers.delete(e.pointerId);
  function wheel(e: WheelEvent) {
    zoom = Math.min(MAX_ZOOM, Math.max(1, zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
  }
  function keys(e: KeyboardEvent) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    cx -= (step[0] * 8) / w;
    cy -= (step[1] * 8) / h;
  }

  function cut() {
    // Safari can't write WebP and gives a (bigger) PNG instead, so shrink until it's small enough.
    for (const side of [360, 280, 220, 160]) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      const g = canvas.getContext('2d');
      if (!g) break;
      const k = side / size;
      const head = new Path2D();
      head.addPath(new Path2D(HEAD_PATH), new DOMMatrix().scale(side / 100));
      g.clip(head);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, (size / 2 - cx * w) * k, (size / 2 - cy * h) * k, w * k, h * k);
      const picture = canvas.toDataURL('image/webp', 0.86);
      if ((picture.length * 3) / 4 < MAX_PICTURE_BYTES) return dispatch('cut', picture);
    }
    dispatch('bad');
  }
</script>

<p class="how">Drag and zoom until the face fills the shape.</p>
<!-- svelte-ignore a11y-no-noninteractive-tabindex a11y-no-noninteractive-element-interactions -->
<div
  class="frame"
  role="group"
  aria-label="Your photo. Use the arrow keys to move it"
  tabindex="0"
  bind:clientWidth={size}
  on:pointerdown={down}
  on:pointermove={move}
  on:pointerup={up}
  on:pointercancel={up}
  on:wheel|preventDefault={wheel}
  on:keydown={keys}
>
  <img
    bind:this={img}
    src={url}
    alt=""
    draggable="false"
    style={ready ? `width: ${w}px; height: ${h}px; left: ${size / 2 - cx * w}px; top: ${size / 2 - cy * h}px` : 'visibility: hidden'}
    on:load={() => (ready = true)}
    on:error={() => dispatch('bad')}
  />
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M0 0H100V100H0Z {HEAD_PATH}" fill="#0b2236" fill-opacity="0.72" fill-rule="evenodd" />
    <path d={HEAD_PATH} fill="none" stroke="#8fddfb" stroke-width="1" />
  </svg>
</div>
<label class="zoom">
  <span>Zoom</span>
  <input type="range" min="1" max={MAX_ZOOM} step="0.01" bind:value={zoom} />
</label>
<div class="pair">
  <button class="btn btn-ghost" type="button" disabled={busy} on:click={() => dispatch('cancel')}>Cancel</button>
  <button class="btn btn-primary" type="button" disabled={!ready || busy} on:click={cut}>{busy ? 'Saving…' : 'Use this photo'}</button>
</div>

<style>
  .how {
    margin: 0.4rem 0 0.7rem;
    color: var(--ink-soft);
  }
  .frame {
    position: relative;
    width: min(100%, 300px, calc(100dvh - 17rem));
    aspect-ratio: 1;
    margin: 0 auto;
    overflow: hidden;
    border-radius: 18px;
    background: var(--felt-deep);
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  .frame img {
    position: absolute;
    max-width: none;
    pointer-events: none;
  }
  .frame svg {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .zoom {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    margin: 0.8rem 0;
    font-weight: 700;
  }
  .zoom input {
    flex: 1;
    min-height: 32px;
    accent-color: var(--ice-strong);
  }
  .pair {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 10px;
  }
</style>
