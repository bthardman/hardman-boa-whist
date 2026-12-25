<script lang="ts">
  // The charms you're holding, beside your hand. One you can use right now lights up.
  import { createEventDispatcher } from 'svelte';
  import { CHARMS, type CharmId, type HeldCharm } from '../../../shared/run';

  export let charms: HeldCharm[];
  export let canUse: (id: CharmId) => boolean;
  /** Tapped, and waiting for a choice (which card, or up or down). */
  export let choosing: CharmId | null = null;

  const dispatch = createEventDispatcher<{ use: CharmId }>();
  function describe(c: HeldCharm, ready: boolean): string {
    const charm = CHARMS[c.id];
    return `${charm.name}: ${c.used ? 'used until after the next boss hand' : ready ? 'tap to use' : 'play' in charm ? 'not yet' : 'works by itself'}. ${charm.does}`;
  }
</script>

<div class="charms" role="group" aria-label="Your charms">
  {#each charms as c (c.id)}
    {@const ready = canUse(c.id)}
    <button type="button" class:used={c.used} class:ready class:choosing={choosing === c.id} disabled={!ready} aria-pressed={choosing === c.id} aria-label={describe(c, ready)} on:click={() => dispatch('use', c.id)}>
      <span class="icon" aria-hidden="true">{CHARMS[c.id].icon}</span>
      <span class="name">{CHARMS[c.id].name}</span>
    </button>
  {/each}
</div>

<style>
  .charms {
    display: flex;
    gap: 6px;
    min-width: 0;
  }
  button {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
    min-height: 46px;
    padding: 0.2rem 0.7rem 0.2rem 0.5rem;
    border: 0;
    border-radius: 12px;
    background: rgba(4, 16, 27, 0.55);
    box-shadow: inset 0 0 0 1.5px rgba(234, 244, 251, 0.28);
    color: var(--on-felt);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1rem;
    line-height: 1.02;
    text-align: left;
  }
  .icon {
    font-size: 1.3em;
  }
  /* Phones: two charms and your own character share one row, so a used one is just its picture. */
  @media (max-width: 520px) {
    button {
      gap: 0.25rem;
      padding: 0.2rem 0.5rem 0.2rem 0.4rem;
      font-size: min(1rem, 15px);
    }
    .used .name {
      display: none;
    }
  }
  .ready {
    background: var(--ice);
    box-shadow: 0 0 0 3px rgba(143, 221, 251, 0.25);
    color: var(--ink);
    cursor: pointer;
  }
  .choosing {
    background: #ffd36b;
  }
  .used {
    background: none;
    box-shadow: inset 0 0 0 1.5px rgba(234, 244, 251, 0.15);
    color: var(--on-felt-muted);
  }
  @media (max-width: 380px) {
    .charms {
      gap: 4px;
    }
    button {
      min-height: 40px;
      padding: 0.15rem 5px;
      font-size: min(1rem, 14px);
    }
  }
  /* Phones on their side: one above the other. */
  @media (max-height: 520px) and (orientation: landscape) {
    .charms {
      flex-direction: column;
      gap: 4px;
    }
    button {
      min-height: 40px;
      font-size: min(1rem, 16px);
    }
  }
  .used .icon {
    filter: grayscale(1);
    opacity: 0.6;
  }
  .used .name {
    text-decoration: line-through;
  }
</style>
