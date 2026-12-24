<script lang="ts">
  // Face-down cards in the air: being dealt, or swept off the table. Each one goes once it lands.
  import type { Flight, Point } from '../utils/characterMotion';

  export let flights: Flight[];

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
</script>

{#each flights as f (f.id)}
  <span class="back" use:fly={f} aria-hidden="true"></span>
{/each}

<style>
  .back {
    --card: calc(var(--w) * 0.28);
    position: absolute;
    left: calc(var(--card) / -2);
    top: calc(var(--card) * -0.7);
    width: var(--card);
    height: calc(var(--card) * 1.4);
    border: max(1px, calc(var(--card) * 0.07)) solid #eef4f8;
    border-radius: calc(var(--card) * 0.14);
    background: repeating-linear-gradient(45deg, #1f6f9c 0 3px, #2f8fc4 3px 6px);
    box-shadow: 0 1px 3px rgba(3, 14, 24, 0.5);
    pointer-events: none;
  }
</style>
