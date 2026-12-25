// Centralized socket event handlers
import { connecting, gameState, introDone, localSocketId, playerToken, roomId, serverClockOffset, watching } from '../store';
import { get } from 'svelte/store';
import { MAX_PLAYERS, type GameState } from '../../shared/types';
import { isSeated } from '../../shared/players';
import { socket } from '../socket';
import { isElsewhere, me, sitDown, sittingOut } from './me';
import { sendWaitingSettings } from './tableSettings';
import { showToast } from './toast';

type ErrorHandler = (message: string) => void;
type ErrorEvent = 'avatar_selection_error' | 'start_game_error' | 'play_card_error' | 'bid_error' | 'join_error';
const ERROR_EVENTS: ErrorEvent[] = [
  'avatar_selection_error',
  'start_game_error',
  'play_card_error',
  'bid_error',
  'join_error'
];

// Several components can listen to the same event; each gets its own entry.
const errorHandlers = new Map<string, Set<ErrorHandler>>();
let periodicSyncTimer: ReturnType<typeof setInterval> | null = null;
let visibilityHandler: (() => void) | null = null;
let onlineHandler: (() => void) | null = null;
/** Watching, the game has ended, and we've asked to join: don't ask again until we hear back. */
let joinRequested = false;
let seatAsked = false;

/** Re-joins the room (refreshes this socket's membership) and asks for the latest state. */
export function rejoinRoom() {
  const currentRoomId = get(roomId);
  if (!currentRoomId || !socket.connected) return; // connecting joins the room anyway
  socket.emit('join_lobby', { roomId: currentRoomId, token: playerToken });
}

/**
 * Registers a handler for a server error event and returns a function that removes it.
 * Events with no registered handler fall back to a toast, so errors are never silent.
 */
export function registerErrorHandler(event: ErrorEvent, handler: ErrorHandler): () => void {
  if (!errorHandlers.has(event)) errorHandlers.set(event, new Set());
  errorHandlers.get(event)!.add(handler);
  return () => errorHandlers.get(event)?.delete(handler);
}

/**
 * The lobby is already showing us sitting down while it connects, so take the seat before showing the
 * real table. Otherwise we'd vanish and drop in all over again. Asks once per connection.
 */
function takeSeatFirst(state: GameState): boolean {
  const who = get(me);
  if (seatAsked || !who || state.state !== 'lobby' || !get(introDone) || get(sittingOut) || isElsewhere(who, state)) return false;
  const seated = state.players.filter(isSeated);
  if (seated.length >= MAX_PLAYERS || seated.some((p) => p.playerId === state.viewerId)) return false;
  seatAsked = true;
  sitDown(state.roomId, who);
  return true;
}

function onState(state: GameState) {
  if (get(connecting)) {
    if (takeSeatFirst(state)) return;
    connecting.set(false);
    sendWaitingSettings();
  }
  if (typeof state.serverNow === 'number') serverClockOffset.set(state.serverNow - Date.now());
  // Always assign a new array reference for Svelte reactivity
  gameState.set({ ...state, players: [...state.players] });

  if (state.players.some((p) => p.playerId === state.viewerId)) {
    watching.set(false);
    joinRequested = false;
  } else if (get(watching) && !joinRequested && (state.state === 'lobby' || state.state === 'winner')) {
    // The game we were watching has finished: join the table.
    joinRequested = true;
    rejoinRoom();
  }
}

export function setupSocketHandlers() {
  // Avoid duplicate listeners in HMR/remount scenarios.
  cleanupSocketHandlers();

  socket.on('state_updated', onState);

  // We ALWAYS re-send join_lobby on (re)connect so the server re-adds this socket to the
  // room's broadcast group and refreshes the player's socketId. Without this, reconnected
  // sockets silently miss room broadcasts and the UI appears frozen until a refresh.
  socket.on('connect', () => {
    localSocketId.set(socket.id);
    seatAsked = false;
    rejoinRoom();
  });

  socket.on('disconnect', () => {
    localSocketId.set(undefined);
  });

  for (const event of ERROR_EVENTS) {
    socket.on(event, (data: { message: string }) => {
      const handlers = errorHandlers.get(event);
      if (handlers && handlers.size > 0) handlers.forEach((h) => h(data.message));
      else showToast(data.message, 'error');
    });
  }

  // A game is under way at this table: watch it until it finishes.
  socket.on('watching', () => {
    watching.set(true);
    joinRequested = false;
  });

  // The server moved this device to another table (a private game against computer players, or back).
  socket.on('room_changed', (data: { roomId: string }) => {
    if (get(roomId) === data.roomId) return;
    roomId.set(data.roomId);
    rejoinRoom();
  });

  // Room-wide announcements, e.g. "Start cancelled: Carol joined the table."
  socket.on('notice', (data: { message: string }) => showToast(data.message));

  // Initial sync: catches cases where connect fired before handlers were attached.
  if (socket.connected) {
    localSocketId.set(socket.id);
    rejoinRoom();
  }

  // Phones suspend background tabs; resync as soon as the game is visible or back online.
  if (typeof window !== 'undefined') {
    visibilityHandler = () => {
      if (document.visibilityState === 'visible') rejoinRoom();
    };
    onlineHandler = () => rejoinRoom();
    document.addEventListener('visibilitychange', visibilityHandler);
    window.addEventListener('online', onlineHandler);
  }

  // Lightweight safety net for any missed room broadcasts. The server only answers
  // this socket (not the whole room) when nothing has changed.
  periodicSyncTimer = setInterval(() => {
    if (socket.connected) socket.emit('get_state', { roomId: get(roomId) });
  }, 5000);
}

export function cleanupSocketHandlers() {
  socket.off('state_updated');
  socket.off('connect');
  socket.off('disconnect');
  socket.off('notice');
  socket.off('room_changed');
  socket.off('watching');
  for (const event of ERROR_EVENTS) socket.off(event);

  if (periodicSyncTimer) {
    clearInterval(periodicSyncTimer);
    periodicSyncTimer = null;
  }
  if (typeof window !== 'undefined') {
    if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
    if (onlineHandler) window.removeEventListener('online', onlineHandler);
  }
  visibilityHandler = null;
  onlineHandler = null;
}
