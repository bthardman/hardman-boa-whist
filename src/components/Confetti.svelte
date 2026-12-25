<script lang="ts">
  // A few seconds of confetti in the logo's colours. Nothing at all for anyone who's asked for less movement.
  import { isCalm } from '../utils/characterMotion';
  const COLOURS = ['#8fddfb', '#ffd36b', '#e2384d', '#f4f7fa', '#2fae7f'];
  const pieces = isCalm()
    ? []
    : Array.from({ length: 46 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 2.6,
        time: 2.6 + Math.random() * 1.8,
        drift: (Math.random() - 0.5) * 30,
        spin: 360 + Math.random() * 720,
        size: 7 + Math.random() * 7,
        colour: COLOURS[i % COLOURS.length]
      }));
</script>

<div class="confetti" aria-hidden="true">
  {#each pieces as p}
    <i style="left: {p.left}%; width: {p.size}px; height: {p.size * 1.6}px; background: {p.colour}; --drift: {p.drift}vw; --spin: {p.spin}deg; animation-delay: {p.delay}s; animation-duration: {p.time}s"></i>
  {/each}
</div>

<style>
  .confetti {
    position: fixed;
    inset: 0;
    z-index: 5;
    overflow: hidden;
    pointer-events: none;
  }
  i {
    position: absolute;
    top: -24px;
    border-radius: 2px;
    animation: fall linear 2 both;
  }
  @keyframes fall {
    to {
      transform: translate(var(--drift), calc(100vh + 48px)) rotate(var(--spin));
    }
  }
</style>
