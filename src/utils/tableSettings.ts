// The table's settings from this device: how many points win, and the pace. They can be changed before
// the game server has answered; the table gets them as soon as it does.
import { get, writable } from 'svelte/store';
import type { GameSpeed, GameState } from '../../shared/types';
import { connecting, gameState, roomId } from '../store';
import { socket } from '../socket';

type Settings = Pick<GameState, 'winningScore' | 'gameSpeed'>;
const KEY = 'boa_whist_table';
const PACE_KEY = 'boa_whist_pace';
const isPace = (v: unknown): v is GameSpeed => v === 'slow' || v === 'normal' || v === 'fast';
function read<T>(key: string, tidy: (saved: unknown) => T): T {
  try {
    return tidy(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return tidy(null); // nothing saved, or storage blocked
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: it just isn't remembered */
  }
}

/** The family table's settings as this device last saw them, to show until the server answers. */
export const lastSettings = writable<Settings>(
  read(KEY, (saved) => {
    const s = (saved ?? {}) as Settings;
    return { winningScore: [1, 2, 3, 4, 5].includes(s.winningScore ?? 0) ? s.winningScore : undefined, gameSpeed: isPace(s.gameSpeed) ? s.gameSpeed : undefined };
  })
);
export function rememberSettings({ winningScore, gameSpeed }: Settings): void {
  const last = get(lastSettings);
  if (last.winningScore === winningScore && last.gameSpeed === gameSpeed) return;
  lastSettings.set({ winningScore, gameSpeed });
  write(KEY, { winningScore, gameSpeed });
}

/** The pace last chosen on this device, which practice games start at. */
export const chosenPace = (): GameSpeed | undefined => read(PACE_KEY, (saved) => (isPace(saved) ? saved : undefined));

/** Changed while waiting for the server. */
let toSend: Settings = {};
function send({ winningScore, gameSpeed }: Settings) {
  if (winningScore) socket.emit('set_winning_score', { roomId: get(roomId), winningScore });
  if (gameSpeed) socket.emit('set_game_speed', { roomId: get(roomId), gameSpeed });
}
export function changeSettings(change: Settings): void {
  if (change.gameSpeed) write(PACE_KEY, change.gameSpeed);
  if (!get(connecting)) return send(change);
  toSend = { ...toSend, ...change };
  rememberSettings({ ...get(lastSettings), ...change });
  gameState.update((state) => state && { ...state, ...change });
}
/** The real table has just answered. */
export function sendWaitingSettings(): void {
  send(toSend);
  toSend = {};
}
