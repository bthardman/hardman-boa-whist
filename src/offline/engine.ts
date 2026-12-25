// The game server, running on this device for one person against computer players. It's the very
// same code the real server runs (server/handlers.ts and everything behind it), talking to one
// pretend connection instead of the internet, so the rules and the computer players are identical.
import type { Server, Socket } from 'socket.io';
import { FAMILY_ROOM_ID } from '../../shared/players.ts';
import type { GameRecord } from '../../shared/stats.ts';
import { computersFor, newRun, type RunRecord } from '../../shared/run.ts';
import { createContext, type SocketData, type Timings } from '../../server/context.ts';
import { pauseGames, resumeGame } from '../../server/flow.ts';
import { registerSocketHandlers } from '../../server/handlers.ts';
import { addBot } from '../../server/tables.ts';
import { LEVELS } from '../../shared/ladder.ts';
import { ME, type SavedOffline, type SoloSetup } from './saved.ts';

const DEFAULT_SETUP: SoloSetup = { computers: 3, difficulty: 'medium', winningScore: 5, gameSpeed: 'normal' };

export type OfflineEngineOptions = {
  saved?: SavedOffline | null;
  /** For a new game: who to play against, and how. */
  setup?: SoloSetup;
  /** An event for the app, exactly as the online server would send it. */
  send: (event: string, data: unknown) => void;
  /** Called after every change with everything needed to carry on later (as JSON). */
  save: (saved: string) => void;
  /** A game has just been won. */
  finished: (game: GameRecord | RunRecord) => void;
  timings?: Partial<Timings>;
};

export type OfflineEngine = {
  /** An event from the app, exactly as it would be sent to the online server. */
  receive(event: string, data: unknown): void;
  /** Stops the clock while the app isn't on screen. */
  pause(): void;
  resume(): void;
};

export function createOfflineEngine({ saved, setup = DEFAULT_SETUP, send, save, finished, timings }: OfflineEngineOptions): OfflineEngine {
  const handlers = new Map<string, (data: unknown) => void>();
  const members = new Map<string, Set<string>>();

  // The one pretend connection. Data is copied, as it would be by the internet, so the app never
  // holds the engine's own live objects.
  const socket = {
    id: ME,
    data: {} as SocketData,
    on: (event: string, handler: (data: unknown) => void) => void handlers.set(event, handler),
    join: (roomId: string) => void members.set(roomId, new Set([ME])),
    leave: (roomId: string) => void members.delete(roomId),
    emit(event: string, data?: unknown) {
      send(event, data === undefined ? undefined : JSON.parse(JSON.stringify(data)));
      if (event === 'state_updated') saveSoon();
    }
  };
  const io = {
    sockets: { sockets: new Map([[ME, socket]]), adapter: { rooms: members } },
    to: (roomId: string) => ({
      emit: (event: string, data: unknown) => {
        if (members.has(roomId)) socket.emit(event, data);
      }
    })
  };

  const ctx = createContext(io as unknown as Server, () => ME, timings);
  ctx.reportGame = finished;
  ctx.reportRun = finished;
  ctx.computers = true;

  let lastSaved = '';
  let savePending = false;
  /** Saves once the current step has finished, so it never catches a table half-way through a change. */
  function saveSoon() {
    if (savePending) return;
    savePending = true;
    queueMicrotask(() => {
      savePending = false;
      const snapshot: SavedOffline = {
        version: 1,
        rooms: ctx.rooms.allRooms(),
        roundLogs: [...ctx.roundLogs],
        tallies: [...ctx.tallies]
      };
      const json = JSON.stringify(snapshot);
      if (json === lastSaved) return;
      lastSaved = json;
      save(json);
    });
  }

  registerSocketHandlers(ctx, socket as unknown as Socket);
  if (saved) {
    saved.rooms.forEach((room) => ctx.rooms.restoreRoom(room));
    saved.roundLogs.forEach(([id, log]) => ctx.roundLogs.set(id, log));
    saved.tallies.forEach(([id, tallies]) => ctx.tallies.set(id, tallies));
  } else {
    const table = ctx.rooms.createRoom(FAMILY_ROOM_ID);
    table.botDifficulty = setup.difficulty;
    table.winningScore = setup.winningScore;
    table.gameSpeed = setup.gameSpeed;
    if (setup.level) table.ladder = { level: setup.level };
    if (setup.run) table.run = newRun();
    const skills = setup.run ? computersFor(1) : setup.level ? LEVELS[setup.level - 1].computers : [];
    for (let i = 0; i < setup.computers; i++) addBot(table, skills[i]);
  }
  ctx.rooms.allRooms().forEach((room) => resumeGame(ctx, room));

  let paused = false;
  return {
    receive: (event, data) => handlers.get(event)?.(data),
    pause() {
      paused = true;
      pauseGames(ctx);
    },
    resume() {
      if (!paused) return;
      paused = false;
      ctx.rooms.allRooms().forEach((room) => resumeGame(ctx, room));
    }
  };
}
