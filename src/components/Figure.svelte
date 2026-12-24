<script lang="ts">
  // One little person: a big head on a small, thin, grey body. As wide as --w, and 1.32 times as tall.
  export let head: string;
  /** Everyone sways at a different moment. */
  export let order = 0;
  /** The arm that's out over the table, drawn separately (see Reach.svelte). */
  export let armOut: 'left' | 'right' | null = null;
  /** Arms in the air. */
  export let cheering = false;
</script>

<span class="figure" style="--wait: {-order * 0.7}s">
  <svg class="body" viewBox="0 0 100 56" aria-hidden="true">
    <g class="legs">
      <rect x="42" y="32" width="6" height="19" rx="2.5" />
      <rect x="52" y="32" width="6" height="19" rx="2.5" />
    </g>
    <path class="pale" d="M37 56c0-4 3-5 6-5h5v5zM63 56c0-4-3-5-6-5h-5v5z" />
    {#if cheering}
      <path class="arm" d="M42 10C28 13 10 8 1-3M58 10c14 3 32-2 41-13" />
      <circle class="pale" cx="0" cy="-5" r="4.2" />
      <circle class="pale" cx="100" cy="-5" r="4.2" />
    {:else}
      {#if armOut !== 'right'}
        <path class="arm" d="M59 10c7 4 10 11 11 18" />
        <circle class="pale" cx="70" cy="30" r="4.2" />
      {/if}
      {#if armOut !== 'left'}
        <path class="arm" d="M41 10C34 14 31 21 30 28" />
        <circle class="pale" cx="30" cy="30" r="4.2" />
      {/if}
    {/if}
    <path class="torso" d="M44 3h12c4 0 6 3 6 7l-1.5 23c0 2-1.5 3-3 3h-15c-1.5 0-3-1-3-3L38 10c0-4 2-7 6-7z" />
  </svg>
  <img src={head} alt="" draggable="false" />
</span>

<style>
  .figure {
    position: relative;
    display: block;
    flex: 0 0 auto;
    width: var(--w);
    height: calc(var(--w) * 1.32);
    transform-origin: 50% 100%;
    animation: sway 2.8s ease-in-out var(--wait) infinite;
  }
  img {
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
  /* Small, thin and grey on purpose: the faces are the fun part. */
  .body {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 100%;
    overflow: visible;
  }
  .torso {
    fill: #66747f;
  }
  .arm {
    fill: none;
    stroke: #56636e;
    stroke-width: 5.5;
    stroke-linecap: round;
  }
  .legs {
    fill: #38444f;
  }
  .pale {
    fill: #cfd8df;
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
