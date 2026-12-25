<script lang="ts">
  // The choices when leaving a game that's part-way through: each is a button with a line under it.
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';

  export let title: string;
  const dispatch = createEventDispatcher<{ close: void }>();
  const close = () => dispatch('close');
</script>

<svelte:window on:keydown={(e) => e.key === 'Escape' && close()} />

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="leave-title">
  <button class="overlay-dismiss" type="button" aria-label="Keep playing" on:click={close}></button>
  <div class="sheet leave">
    <header>
      <h3 id="leave-title">{title}</h3>
      <button class="close" type="button" aria-label="Keep playing" on:click={close}><Icon name="close" /></button>
    </header>
    <slot />
  </div>
</div>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.9rem;
  }
  .close {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--ink-soft);
    cursor: pointer;
  }
  .leave :global(p) {
    margin: 0.6rem 0 1.1rem;
    color: var(--ink-soft);
    line-height: 1.3;
    text-align: center;
  }
  .leave :global(p:last-child) {
    margin-bottom: 0;
  }
  @media (max-height: 520px) {
    .leave {
      padding: 0.9rem 1.2rem;
    }
    header {
      margin-bottom: 0.4rem;
    }
    .leave :global(p) {
      margin: 0.4rem 0 0.6rem;
      font-size: min(1rem, 16px);
    }
  }
</style>
