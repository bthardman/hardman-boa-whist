<script lang="ts">
  // The lobby's waiting area: everyone who's joined stands round the card table. New people drop in
  // from above, and tapping your own character makes it jump on everyone's screen.
  import { onDestroy, onMount } from 'svelte';
  import type { Player } from '../../shared/types';
  import { displayName } from '../../shared/players';
  import { getPlayerHeadUrl } from '../avatarUtils';
  import { connecting, roomId } from '../store';
  import { socket } from '../socket';
  import { avatarFrame } from '../utils/avatarFrame';
  import CharacterTable from './CharacterTable.svelte';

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
  tappable={(i) => people[i].me}
  label={(i) => people[i].name + (people[i].me ? ' (you). Jump' : people[i].away ? ', away' : '')}
  on:tap={jumpMe}
/>
