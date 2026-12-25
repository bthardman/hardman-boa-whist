// The app's three places: the online table, playing the computer on this device (#offline) and the scoresheet
// (#scoresheet). The last two have their own address, so they can be bookmarked, survive a refresh,
// and the phone's Back button leaves them.
import { get, writable } from 'svelte/store';
import { AvatarChoice, type GameState } from '../../shared/types';
import { FAMILY_ROOM_ID, isSeated } from '../../shared/players';
import { connecting, gameState, introDone, localPlayer, localSocketId, roomId, watching } from '../store';
import { socket } from '../socket';
import { setUpNewGame, startOfflineGame, stopOfflineGame } from '../offline/offlineGame';
import type { SoloSetup } from '../offline/saved';
import { asPlayer, me, sittingOut } from './me';
import { showToast } from './toast';
import { reachTable, unreachable } from './reachTable';
import { lastSettings, rememberSettings } from './tableSettings';

export type Page = 'table' | 'offline' | 'scoresheet';
const pageFromAddress = (): Page =>
  window.location.hash === '#offline' ? 'offline' : window.location.hash === '#scoresheet' ? 'scoresheet' : 'table';

export const page = writable<Page>(pageFromAddress());

export function openPage(next: 'offline' | 'scoresheet'): void {
  window.location.hash = `#${next}`;
}

/** Plays the computer on this device: a new game, or (without `setup`) the one already under way. */
export function playSolo(setup?: SoloSetup): void {
  if (setup) setUpNewGame(setup);
  if (current !== 'offline') return openPage('offline');
  // Straight from one practice game into the next.
  stopOfflineGame();
  startPractice();
}

function startPractice() {
  clearTable();
  introDone.set(true); // straight to the table
  startOfflineGame(() => {
    showToast("Practice doesn't work in this browser. Try updating it.", 'error');
    backToTable();
  }, backToTable);
}

function clearTable() {
  connecting.set(false);
  gameState.set(undefined);
  localSocketId.set(undefined);
  watching.set(false);
}

export function backToTable(): void {
  history.replaceState(null, '', window.location.pathname + window.location.search);
  page.set('table');
}

/** The lobby as it was, but with only this device's person in it. */
function lobbyWhileConnecting(): GameState {
  const viewerId = lastOnline?.viewerId ?? 'me';
  return {
    ...get(lastSettings),
    botDifficulty: lastOnline?.botDifficulty,
    roomId: onlineRoom,
    state: 'lobby',
    viewerId,
    players: [asPlayer(get(sittingOut) ? null : get(me), viewerId)],
    currentPlayer: 0,
    firstPlayer: 0,
    currentTrick: [],
    scoreboard: {},
    roundNumber: 0
  };
}

function showLobbyWhileConnecting() {
  connecting.set(true);
  gameState.set(lobbyWhileConnecting());
}

/** To the online table. The server may be asleep, so don't make anyone wait for it. */
function returnToTable() {
  showLobbyWhileConnecting();
  socket.connect();
  reachTable(atTable);
}
for (const changed of [me, sittingOut]) {
  changed.subscribe(() => {
    if (get(connecting)) gameState.set(lobbyWhileConnecting());
  });
}

/** The other pages don't need the game server: leave the online table so nobody waits for us there. */
function leaveOnlineTable() {
  const me = get(localPlayer);
  if (socket.connected && me && isSeated(me)) {
    socket.emit('select_avatar', { roomId: get(roomId), avatarChoice: AvatarChoice.UNDEFINED });
  }
  socket.disconnect();
}

let current: Page = 'table';
/** The online table to go back to. */
let onlineRoom = FAMILY_ROOM_ID;
/** That table as we last saw it. */
let lastOnline: GameState | undefined;

page.subscribe((next) => {
  if (next === current) return;
  if (current === 'table') {
    onlineRoom = get(roomId);
    lastOnline = get(gameState) ?? lastOnline;
    leaveOnlineTable();
  } else if (current === 'offline') {
    stopOfflineGame();
    roomId.set(onlineRoom);
  }
  current = next;
  if (next === 'offline') return startPractice();
  clearTable();
  if (next === 'table') returnToTable();
});

/** Nothing left to wait for: the real table is on screen, or they've gone to another page. */
const atTable = () => current !== 'table' || (socket.connected && !!get(gameState) && !get(connecting));

// Lost the table while waiting in the lobby: everyone else goes, and it says what's wrong. You can still
// practice or use the scoresheet, and the real table takes over again as soon as it answers.
unreachable.subscribe((problem) => {
  if (!problem || current !== 'table' || get(connecting) || socket.connected) return;
  const state = get(gameState);
  if (state?.state !== 'lobby') return; // in a game with other people: keep it on screen and keep trying
  onlineRoom = get(roomId);
  lastOnline = state;
  showLobbyWhileConnecting();
});
gameState.subscribe((state) => {
  if (state && current === 'table' && !state.isPractice && !get(connecting)) rememberSettings(state);
});
// Losing the connection in the lobby.
localSocketId.subscribe((id) => {
  if (!id && current === 'table' && !get(connecting) && get(gameState)?.state === 'lobby') reachTable(atTable);
});
// Opening the app: the lobby's there straight away, and the real table takes its place when it answers.
if (current === 'table') returnToTable();

window.addEventListener('hashchange', () => page.set(pageFromAddress()));
