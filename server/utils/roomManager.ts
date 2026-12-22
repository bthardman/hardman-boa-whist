// Room management and state
import type { GameState, Player } from '../../shared/types.ts';
import type { TableSettings } from '../../shared/stats.ts';
import { AvatarChoice } from '../../shared/types.ts';
import { isSeated } from '../../shared/players.ts';

export class RoomManager {
  private rooms: Record<string, GameState> = {};
  /** The family's saved settings, which new tables start with. */
  settingsForNewRooms: TableSettings = { winningScore: 5, gameSpeed: 'normal', botDifficulty: 'medium' };

  getRoom(roomId: string): GameState | undefined {
    return this.rooms[roomId];
  }

  createRoom(roomId: string): GameState {
    if (this.rooms[roomId]) {
      return this.rooms[roomId];
    }

    this.rooms[roomId] = {
      roomId,
      players: [],
      currentPlayer: 0,
      firstPlayer: 0,
      currentTrick: [],
      state: 'lobby',
      scoreboard: {},
      roundNumber: 0,
      ...this.settingsForNewRooms,
      gameId: 0
    };

    return this.rooms[roomId];
  }

  joinPlayer(roomId: string, playerId: string, socketId: string): Player {
    const room = this.createRoom(roomId);
    
    // Check if this player already exists (reconnect)
    let player = room.players.find(p => p.playerId === playerId);
    if (player) {
      // Reconnection: update socket ID and mark as connected
      player.socketId = socketId;
      player.disconnected = false;
      player.disconnectedAt = undefined;
      // Note: player's hand and game state are preserved from room state
    } else {
      // New player joining
      player = {
        playerId,
        socketId,
        selectedAvatar: AvatarChoice.UNDEFINED,
        hand: [],
        tricksWon: 0
      };
      room.players.push(player);
    }

    return player;
  }

  findPlayerBySocketId(socketId: string): { room: GameState; player: Player } | null {
    for (const roomId in this.rooms) {
      const room = this.rooms[roomId];
      const player = room.players.find(p => p.socketId === socketId);
      if (player) {
        return { room, player };
      }
    }
    return null;
  }

  allRooms(): GameState[] {
    return Object.values(this.rooms);
  }

  /** Puts back a room that was saved earlier (offline play). */
  restoreRoom(room: GameState): void {
    this.rooms[room.roomId] = room;
  }

  deleteRoom(roomId: string): void {
    delete this.rooms[roomId];
  }

  canStartGame(room: GameState): boolean {
    return room.players.filter(isSeated).length >= 2;
  }

  isProfileTaken(room: GameState, profileId: string, excludePlayerId: string): boolean {
    return room.players.some((p) => p.playerId !== excludePlayerId && p.profile?.id === profileId);
  }

  isAvatarTaken(room: GameState, avatarChoice: AvatarChoice, excludePlayerId: string): boolean {
    if (avatarChoice === AvatarChoice.UNDEFINED) return false;
    return room.players.some(
      p => p.playerId !== excludePlayerId && p.selectedAvatar === avatarChoice
    );
  }
}
