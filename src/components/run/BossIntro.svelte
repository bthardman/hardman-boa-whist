<script lang="ts">
  // Fills the screen for a moment at the start of a boss hand. Tap to get on with it.
  import { createEventDispatcher, onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { BOSSES, type BossId } from '../../../shared/run';

  export let boss: BossId;
  export let ms = 2600;

  const dispatch = createEventDispatcher<{ close: void }>();
  onMount(() => {
    const timer = setTimeout(() => dispatch('close'), ms);
    return () => clearTimeout(timer);
  });
</script>

<button type="button" class="intro" out:fade={{ duration: 250 }} on:click={() => dispatch('close')}>
  <span class="label">Boss hand</span>
  <span class="icon" aria-hidden="true">{BOSSES[boss].icon}</span>
  <span class="name">{BOSSES[boss].name}</span>
  <span class="twist">{BOSSES[boss].twist}</span>
</button>

<style>
  .intro {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 0.3rem;
    width: 100%;
    padding: 1.5rem;
    border: 0;
    background: radial-gradient(circle at 50% 45%, #5a3f16, #1c1408 75%);
    color: #ffe9b8;
    font: inherit;
    text-align: center;
    cursor: pointer;
    animation: in 220ms ease-out;
  }
  .label {
    font-weight: 700;
    font-size: 1.1rem;
  }
  .icon {
    font-size: min(6rem, 26vh);
    line-height: 1.15;
    animation: pop 600ms var(--ease-out) both;
  }
  .name {
    color: #ffd36b;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: min(4.2rem, 15vw, 20vh);
    line-height: 1;
  }
  .twist {
    max-width: 26ch;
    font-size: 1.25rem;
    line-height: 1.3;
  }
  @keyframes in {
    from {
      opacity: 0;
    }
  }
  @keyframes pop {
    from {
      transform: scale(0.3) rotate(-20deg);
      opacity: 0;
    }
  }
</style>
