<script lang="ts">
  // A speech bubble, for reactions and bids. Its tail points up at whoever is above it, or down.
  export let emoji = '';
  export let text: string;
  export let tail: 'up' | 'down' = 'up';
</script>

<div class="bubble {tail}" role="status">{#if emoji}<span class="emoji" aria-hidden="true">{emoji}</span>{/if} {text}</div>

<style>
  .bubble {
    position: relative;
    width: max-content;
    padding: 0.3rem 0.7rem;
    border-radius: 999px;
    background: var(--paper);
    color: var(--ink);
    font-weight: 700;
    font-size: 0.95rem;
    white-space: nowrap;
    box-shadow: var(--shadow-chip);
    pointer-events: none;
    animation: bubble 2.8s var(--ease-out) forwards;
  }
  .bubble::after {
    content: '';
    position: absolute;
    left: calc(50% + var(--tail, 0px) - 7px);
    border: 7px solid transparent;
  }
  .up::after {
    bottom: 100%;
    border-bottom-color: var(--paper);
  }
  .down::after {
    top: 100%;
    border-top-color: var(--paper);
  }
  .emoji {
    font-size: 1.25em;
  }
  @keyframes bubble {
    0% {
      opacity: 0;
      transform: scale(0.7);
    }
    10%,
    85% {
      opacity: 1;
      transform: scale(1);
    }
    100% {
      opacity: 0;
      transform: scale(0.95);
    }
  }
</style>
