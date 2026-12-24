<script lang="ts">
  // An arm reaching out over the table and back, matching the arms in Figure.svelte. Placed from the
  // top left of whatever it's in.
  import { createEventDispatcher } from 'svelte';
  import { REACHED, REACH_EASING, type Point } from '../utils/characterMotion';

  export let from: Point;
  export let to: Point;
  export let ms: number;
  const dispatch = createEventDispatcher<{ done: void }>();

  function reach(node: HTMLElement) {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    node.style.transform = `translate(${from[0]}px, ${from[1]}px) rotate(${Math.atan2(dy, dx)}rad)`;
    const rest = 'calc(var(--w) * 0.2)';
    const animation = node.animate(
      [{ width: rest, easing: REACH_EASING }, { width: `${Math.hypot(dx, dy)}px`, offset: REACHED, easing: 'ease-in-out' }, { width: rest }],
      { duration: ms }
    );
    animation.onfinish = () => dispatch('done');
    return { destroy: () => animation.cancel() };
  }
</script>

<span class="reach" use:reach aria-hidden="true"></span>

<style>
  .reach {
    --thick: calc(var(--w) * 0.055);
    position: absolute;
    top: calc(var(--thick) / -2);
    left: 0;
    width: calc(var(--w) * 0.2);
    height: var(--thick);
    border-radius: 999px;
    background: #56636e;
    transform-origin: 0 50%;
    pointer-events: none;
  }
  .reach::after {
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
</style>
