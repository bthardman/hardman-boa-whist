<script lang="ts">
  // The Run in the practice menu: your best, how it works, and one button.
  import { createEventDispatcher } from 'svelte';
  import { botAvatarUrl, headForKey } from '../../avatarUtils';
  import { me, nameOfMe } from '../../utils/me';
  import { profiles } from '../../utils/profiles';
  import { bestRuns, fetchRuns } from '../../utils/runs';
  import Icon from '../ui/Icon.svelte';

  /** Whose runs, by their stats key. */
  export let person: string;
  const dispatch = createEventDispatcher<{ play: void }>();
  $: void fetchRuns(person);
  $: mine = $bestRuns[person];
</script>

<div class="run">
  <p class="best">
    {#if mine}
      <Icon name="trophy" size={22} /> Best run: <strong class="num">{mine.best}</strong> {mine.best === 1 ? 'hand' : 'hands'}
    {:else}
      How many hands can you last?
    {/if}
  </p>
  <ul>
    <li><span class="robot"><img src={headForKey(person, $me ? nameOfMe($me) : '', $profiles)} alt="" /></span> Three lives. Miss your bid and you lose one, unless everybody missed.</li>
    <li><span aria-hidden="true">🎁</span> Pick charms along the way that bend the rules.</li>
    <li><span aria-hidden="true">👑</span> Every fifth hand is a boss with a twist. Beat it to get a life back.</li>
    <li><span class="robot"><img src={botAvatarUrl('Player 2')} alt="" /></span> Three computers, and they keep getting better.</li>
  </ul>
  <button class="btn btn-primary btn-block" type="button" data-no-button-sound="true" on:click={() => dispatch('play')}>Start a run</button>
</div>

<style>
  .best {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0.9rem 0 0.7rem;
    font-weight: 700;
    font-size: 1.15rem;
  }
  .best strong {
    font-size: 1.5em;
    line-height: 1;
  }
  .best :global(svg) {
    color: #d9981b;
  }
  ul {
    display: grid;
    gap: 0.55rem;
    margin: 0 0 1.1rem;
    padding: 0;
    list-style: none;
    line-height: 1.25;
  }
  li {
    display: grid;
    grid-template-columns: 1.7rem 1fr;
    align-items: center;
    gap: 0.6rem;
  }
  li > span {
    font-size: 1.35rem;
    line-height: 1;
    text-align: center;
  }
  .robot img {
    display: block;
    width: 1.7rem;
    height: 1.7rem;
    object-fit: contain;
  }
  @media (max-height: 520px) {
    .best {
      margin: 0.4rem 0;
    }
    ul {
      grid-template-columns: 1fr 1fr;
      gap: 0.4rem 1rem;
      margin-bottom: 0.6rem;
      font-size: min(1rem, 17px);
    }
  }
</style>
