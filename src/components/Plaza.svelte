<script lang="ts">
  // The lobby's waiting area: everyone who's joined stands round the card table. New people drop in
  // from above, and tapping your own character makes it jump on everyone's screen. While they wait they
  // throw cards on the table, even if it's just you.
  import { onDestroy, onMount } from 'svelte';
  import type { Player } from '../../shared/types';
  import { displayName } from '../../shared/players';
  import { getPlayerHeadUrl } from '../avatarUtils';
  import { connecting, roomId } from '../store';
  import { socket } from '../socket';
  import { avatarFrame } from '../utils/avatarFrame';
  import { isCalm } from '../utils/characterMotion';
  import CharacterTable from './CharacterTable.svelte';
  import PretendPlay from './PretendPlay.svelte';

  /** Everyone at the table, in seat order. */
  export let players: Player[];
  export let myId: string | undefined;

  let table: CharacterTable;
  // You're always at the front, with everyone else going round from there.
  $: mine = Math.max(0, players.findIndex((p) => p.playerId === myId));
  $: people = [...players.slice(mine), ...players.slice(0, mine)].map((p) => ({
    key: p.playerId,
    name: displayName(p),
    head: getPlayerHeadUrl(p, $avatarFrame),
    me: p.playerId === myId,
    away: p.disconnected
  }));

  // Something to do while waiting. It starts again when someone comes or goes, once they've landed.
  const calm = isCalm();
  $: playing = people.filter((p) => !p.away).map((p) => p.key);
  let reaching: string | null = null;
  /** Whoever grabbed the pile is pleased about it. */
  let pleased: string | null = null;
  let pleasedTimer: ReturnType<typeof setTimeout> | undefined;
  function took(key: string) {
    pleased = key;
    table?.jump(key, 0.4);
    clearTimeout(pleasedTimer);
    pleasedTimer = setTimeout(() => (pleased = null), 900);
  }
  onDestroy(() => clearTimeout(pleasedTimer));

  function jumpMe() {
    if (!myId) return;
    table.jump(myId);
    if (!$connecting) socket.emit('hop', { roomId: $roomId });
  }
  const onHop = ({ playerId }: { playerId: string }) => {
    if (playerId !== myId) table?.jump(playerId);
  };
  onMount(() => socket.on('hop', onHop));
  onDestroy(() => socket.off('hop', onHop));
</script>

<CharacterTable
  bind:this={table}
  {people}
  deck={calm || !playing.length}
  reaching={people.findIndex((p) => p.key === reaching)}
  cheering={(i) => people[i].key === pleased && pleased !== reaching}
  tappable={(i) => people[i].me}
  label={(i) => people[i].name + (people[i].me ? ' (you). Jump' : people[i].away ? ', away' : '')}
  on:tap={jumpMe}
>
  <svelte:fragment slot="middle">
    {#if table && !calm && playing.length}
      {#key playing.join()}
        <PretendPlay {table} keys={playing} startAfter={1900} bind:reaching on:took={(e) => took(e.detail)} />
      {/key}
    {/if}
  </svelte:fragment>
</CharacterTable>
