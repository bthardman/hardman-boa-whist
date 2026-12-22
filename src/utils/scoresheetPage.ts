// Opening and closing the scoresheet. It has its own address (#scoresheet), so it can be
// bookmarked, survives a refresh, and the phone's Back button leaves it.
import { get, writable } from 'svelte/store';
import { AvatarChoice } from '../../shared/types';
import { isSeated } from '../../shared/players';
import { gameState, localPlayer, localSocketId, roomId } from '../store';
import { socket } from '../socket';

const HASH = '#scoresheet';
export const scoresheetOpen = writable(typeof window !== 'undefined' && window.location.hash === HASH);

/** The scoresheet doesn't need the game server: leave the online table so nobody waits for us there. */
function enter() {
  const me = get(localPlayer);
  if (socket.connected && me && isSeated(me)) {
    socket.emit('select_avatar', { roomId: get(roomId), avatarChoice: AvatarChoice.UNDEFINED });
  }
  socket.disconnect();
  gameState.set(undefined);
  localSocketId.set(undefined);
}

export function openScoresheet(): void {
  window.location.hash = HASH;
}

export function closeScoresheet(): void {
  history.replaceState(null, '', window.location.pathname + window.location.search);
  scoresheetOpen.set(false);
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => scoresheetOpen.set(window.location.hash === HASH));
  scoresheetOpen.subscribe((open) => {
    if (open) enter();
    else if (!socket.active) socket.connect();
  });
}
