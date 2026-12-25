// What's kept on the device so an offline game can be carried on later.
import { FAMILY_ROOM_ID, practiceRoomId } from '../../shared/players.ts';
import type { BotDifficulty, GameSpeed, GameState } from '../../shared/types.ts';
import { LEVELS, difficultyOf } from '../../shared/ladder.ts';
import type { RoundLogEntry } from '../../server/bot/index.ts';
import type { SeatTally } from '../../server/stats.ts';

/** This device's id at the offline table: there's only ever one person. */
export const ME = 'offline';

/** What someone picks before playing alone. `level`: it's a game on the ladder, which decides the rest. `run`: it's The Run. */
export type SoloSetup = { computers: number; difficulty: BotDifficulty; winningScore: number; gameSpeed: GameSpeed; level?: number; run?: boolean };

export function setupForLevel(level: number, gameSpeed: GameSpeed): SoloSetup {
  const { computers, winningScore } = LEVELS[level - 1];
  return { computers: computers.length, difficulty: difficultyOf(LEVELS[level - 1]), winningScore, gameSpeed, level };
}

export const setupForRun = (gameSpeed: GameSpeed): SoloSetup => ({ computers: 3, difficulty: 'medium', winningScore: 5, gameSpeed, run: true });

/** Everything needed to carry on later: the tables, the cards played this round and the stats so far. */
export type SavedOffline = {
  version: 1;
  rooms: GameState[];
  roundLogs: [string, RoundLogEntry[]][];
  tallies: [string, SeatTally[]][];
};

/** The table to open: the game in progress if there is one, otherwise the lobby. */
export function offlineRoomId(saved: SavedOffline | null | undefined): string {
  return saved?.rooms.find((r) => r.isPractice)?.roomId ?? FAMILY_ROOM_ID;
}

/** Is there a table worth going back to: a game part-way through, or its result? */
export function hasGame(saved: SavedOffline | null | undefined): boolean {
  return !!saved?.rooms.some((r) => r.isPractice && r.state !== 'lobby');
}

/** The game that's part-way through, if there is one. */
export function gameInProgress(saved: SavedOffline | null | undefined): GameState | undefined {
  return saved?.rooms.find((r) => r.isPractice && r.state !== 'winner' && r.state !== 'lobby');
}
export const hasGameInProgress = (saved: SavedOffline | null | undefined): boolean => !!gameInProgress(saved);

/** Reads a saved game, or null if there isn't a usable one. */
export function parseSaved(json: string | null): SavedOffline | null {
  try {
    const saved = JSON.parse(json ?? 'null');
    const usable =
      saved?.version === 1 &&
      Array.isArray(saved.roundLogs) &&
      Array.isArray(saved.tallies) &&
      Array.isArray(saved.rooms) &&
      saved.rooms.every((r: Partial<GameState>) => (r.roomId === FAMILY_ROOM_ID || r.roomId === practiceRoomId(ME)) && Array.isArray(r.players));
    return usable ? saved : null;
  } catch {
    return null;
  }
}
