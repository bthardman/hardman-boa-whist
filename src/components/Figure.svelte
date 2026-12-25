<script lang="ts">
  // One little person: a big head on a small, thin, grey body. As wide as --w, and 1.32 times as tall.
  export let head: string;
  /** Everyone sways at a different moment. */
  export let order = 0;
  /** The arm that's out over the table, drawn separately (see Reach.svelte). */
  export let armOut: 'left' | 'right' | null = null;
  /** Arms in the air. */
  export let cheering = false;
  export let dancing = false;
  export let crown = false;
</script>

<span class="figure" class:dancing style="--wait: {-order * 0.7}s">
  <svg class="body" viewBox="0 0 100 56" aria-hidden="true">
    <g class="legs">
      <g class="leg one"><rect x="42" y="32" width="6" height="19" rx="2.5" /><path class="pale" d="M37 56c0-4 3-5 6-5h5v5z" /></g>
      <g class="leg two"><rect x="52" y="32" width="6" height="19" rx="2.5" /><path class="pale" d="M63 56c0-4-3-5-6-5h-5v5z" /></g>
    </g>
    {#if dancing}
      <g class="wave one"><path class="arm" d="M42 10C28 13 10 8 1-3" /><circle class="pale" cx="0" cy="-5" r="4.2" /></g>
      <g class="wave two"><path class="arm" d="M58 10c14 3 32-2 41-13" /><circle class="pale" cx="100" cy="-5" r="4.2" /></g>
    {:else if cheering}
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
  <span class="head">
    <img src={head} alt="" draggable="false" />
    {#if crown}
      <svg class="crown" viewBox="0 0 60 40" aria-hidden="true">
        <path d="M4 10l13 11L30 3l13 18 13-11-5 27H9z" fill="#ffd36b" stroke="#b97f0c" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M10 32h40" stroke="#b97f0c" stroke-width="2.5" />
        <circle cx="30" cy="25" r="3.4" fill="#e2384d" /><circle cx="18" cy="27" r="2.4" fill="#4fc3ef" /><circle cx="42" cy="27" r="2.4" fill="#4fc3ef" />
      </svg>
    {/if}
  </span>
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
    width: 100%;
    height: 100%;
    object-fit: contain;
    filter: drop-shadow(0 3px 3px rgba(3, 14, 24, 0.35));
  }
  .crown {
    position: absolute;
    left: 26%;
    top: calc(var(--w) * -0.2);
    width: 48%;
    transform: rotate(-5deg);
    filter: drop-shadow(0 2px 3px rgba(3, 14, 24, 0.5));
  }
  .head {
    position: absolute;
    left: 2%;
    top: 0;
    width: 96%;
    height: calc(var(--w) * 0.96);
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
  /* Side to side on the beat, with a kick each way and an arm up after the other. */
  .dancing {
    animation: boogie 1.1s ease-in-out infinite;
  }
  .dancing .head {
    animation: bop 0.55s ease-in-out infinite;
  }
  .leg {
    transform-origin: 50px 32px;
  }
  .dancing .leg {
    animation: kick 1.1s ease-in-out infinite;
  }
  .dancing .leg.two {
    animation-name: kick-two;
  }
  .wave {
    transform-origin: 50px 10px;
    animation: wave 0.55s ease-in-out infinite alternate;
  }
  .wave.two {
    animation-name: wave-two;
  }
  @keyframes boogie {
    0%,
    100% {
      transform: translateX(-9%) rotate(-5deg);
    }
    25%,
    75% {
      transform: translateY(-7%) scale(0.97, 1.04);
    }
    50% {
      transform: translateX(9%) rotate(5deg);
    }
  }
  @keyframes bop {
    0%,
    100% {
      transform: translateY(2%);
    }
    50% {
      transform: translateY(-3%);
    }
  }
  @keyframes kick {
    25%,
    100% {
      transform: none;
    }
    60% {
      transform: rotate(28deg);
    }
  }
  @keyframes kick-two {
    0%,
    75% {
      transform: none;
    }
    10% {
      transform: rotate(-28deg);
    }
  }
  @keyframes wave {
    to {
      transform: rotate(-22deg);
    }
  }
  @keyframes wave-two {
    from {
      transform: rotate(22deg);
    }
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
