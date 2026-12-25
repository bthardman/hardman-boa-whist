// Playing offline: starts the game on this device (in a background worker), saves it after every
// move, and pauses it while the app isn't on screen.
import { derived, readonly, writable } from 'svelte/store';
import { v4 as uuidv4 } from 'uuid';
import { runRecord } from '../../shared/run';
import type { GameState } from '../../shared/types';
import { roomId } from '../store';
import { connectOffline, disconnectOffline } from '../socket';
import { saveOfflineGame } from '../utils/localGames';
import { recordLadderGame } from '../utils/ladder';
import { recordRun } from '../utils/runs';
import { showToast } from '../utils/toast';
import { get } from 'svelte/store';
import { me, sitDown } from '../utils/me';
import { gameInProgress, hasGame, offlineRoomId, parseSaved, type SoloSetup } from './saved';
import type { FromWorker, ToWorker } from './worker';

const KEY = 'boa_whist_offline_game';
function readSaved() {
  try {
    return parseSaved(localStorage.getItem(KEY));
  } catch {
    return null; // storage blocked
  }
}

const inProgress = writable<GameState | undefined>(typeof localStorage === 'undefined' ? undefined : gameInProgress(readSaved()));
/** The offline game that's part-way through, ready to carry on. */
export const savedGame = readonly(inProgress);
export const offlineGameInProgress = derived(inProgress, (game) => !!game);

let worker: Worker | null = null;
const tell = (message: ToWorker) => worker?.postMessage(message);
const onVisibility = () => tell({ type: document.visibilityState === 'visible' ? 'resume' : 'pause' });

/** The "how many computers?" question is showing. */
export const askingSolo = writable(false);

let newGame: SoloSetup | null = null;
/** The next game started here is a new one, played like this (otherwise the saved one carries on). */
export function setUpNewGame(setup: SoloSetup): void {
  newGame = setup;
}

/** The saved game is over: nothing to carry on. */
export function forgetOfflineGame(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

/** Starting something else ends a run that was part-way through. It still counts. */
function giveUpRun() {
  const run = gameInProgress(readSaved());
  const record = run && runRecord(run, uuidv4());
  if (!record) return;
  recordRun(record);
  saveOfflineGame(record);
  forgetOfflineGame(); // so it can't be counted twice
}

/** `onFail` is called if the game can't run here (e.g. a very old browser), `onNothing` if there isn't one to play. */
export function startOfflineGame(onFail: () => void, onNothing: () => void): void {
  if (worker) return;
  const setup = newGame;
  newGame = null;
  if (setup) giveUpRun();
  const saved = setup ? null : readSaved();
  if (!setup && !hasGame(saved)) {
    onNothing();
    return;
  }
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch {
    onFail();
    return;
  }
  const mine = worker;
  let warned = false;
  mine.onerror = () => {
    if (worker === mine) onFail();
  };
  tell({ type: 'start', saved, setup: setup ?? undefined });
  roomId.set(offlineRoomId(saved));
  const deliver = connectOffline({ emit: (event, data) => tell({ type: 'event', event, data }) });
  mine.onmessage = ({ data: message }: MessageEvent<FromWorker>) => {
    if (worker !== mine) return;
    if (message.type === 'event') deliver(message.event, message.data);
    else if (message.type === 'finished') {
      if (message.game.kind === 'run') recordRun(message.game);
      else recordLadderGame(message.game);
      saveOfflineGame(message.game);
    } else {
      try {
        localStorage.setItem(KEY, message.saved);
      } catch {
        if (!warned) showToast("This browser won't let the game be saved, so keep this page open until you finish.", 'error');
        warned = true;
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  // Connecting has already joined the table: now sit down and deal.
  const who = get(me);
  if (setup && who) {
    sitDown(get(roomId), who);
    tell({ type: 'event', event: 'start_game', data: { roomId: get(roomId) } });
  }
}

export function stopOfflineGame(): void {
  if (!worker) return;
  document.removeEventListener('visibilitychange', onVisibility);
  worker.terminate();
  worker = null;
  disconnectOffline();
  inProgress.set(gameInProgress(readSaved()));
}
