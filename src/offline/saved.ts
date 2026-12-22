// What's kept on the device so an offline game can be carried on later.
import { FAMILY_ROOM_ID, practiceRoomId } from '../../shared/players.ts';
import type { GameState } from '../../shared/types.ts';
import type { RoundLogEntry } from '../../server/bot/index.ts';
import type { SeatTally } from '../../server/stats.ts';

/** This device's id at the offline table: there's only ever one person. */
export const ME = 'offline';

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

/** Is there a game part-way through? */
export function hasGameInProgress(saved: SavedOffline | null | undefined): boolean {
  return !!saved?.rooms.some((r) => r.isPractice && r.state !== 'winner' && r.state !== 'lobby');
}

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
