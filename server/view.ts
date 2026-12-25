// What each device is sent: the room as that viewer is allowed to see it.
import type { GameState, Player } from '../shared/types.ts';
import { displayName } from '../shared/players.ts';
import type { Ctx, GameSocket } from './context.ts';
import { HALF_BLIND_SEES } from '../shared/run.ts';
import { barredBids } from './utils/biddingRules.ts';
import { scheduleAbandonCheck, scheduleAbsentAutoplay, scheduleBotTurn } from './automation.ts';

/**
 * The room as `viewerId` may see it: their own hand in full, everyone else's hand as face-down
 * placeholders (so card counts still work), and nothing server-only (socket ids, timestamps).
 */
export function viewFor(ctx: Ctx, room: GameState, viewerId: string | undefined): GameState {
  const { run } = room;
  const secretBids = run?.boss === 'secret' && (room.state === 'bidding' || room.state === 'tricks');
  const faceDown = (player: Player, i: number) => ({
    card: { suit: 'hidden', value: '', id: `hidden-${player.playerId}-${i}` },
    playerId: player.playerId
  });
  const hide = (player: Player): Player => {
    const { socketId: _socketId, disconnectedAt: _disconnectedAt, ...rest } = player;
    if (player.playerId === viewerId) {
      const halfBlind = run?.boss === 'halfblind' && room.state === 'bidding' && typeof player.bid !== 'number';
      return halfBlind ? { ...rest, hand: player.hand.map((c, i) => (i < HALF_BLIND_SEES ? c : faceDown(player, i))) } : { ...rest };
    }
    return {
      ...rest,
      hand: player.hand.map((_, i) => faceDown(player, i)),
      ...(secretBids && typeof player.bid === 'number' && { bid: undefined, bidHidden: true })
    };
  };
  return {
    ...room,
    players: room.players.map(hide),
    winner: room.winner ? hide(room.winner) : undefined,
    // Only the next boss is announced.
    ...(run && { run: { ...run, bosses: run.bosses.slice(0, 1) } }),
    // Once play starts, the bid that would make 7 gives away what secret bids add up to.
    ...(run && !(secretBids && room.state === 'tricks') && { barred: barredBids(room, room.players.findIndex((p) => p.playerId === viewerId)) }),
    viewerId,
    serverNow: Date.now()
  };
}

export function sendState(ctx: Ctx, socket: GameSocket, room: GameState): void {
  socket.emit('state_updated', viewFor(ctx, room, socket.data.playerId));
}

/** Sends every device at the table (players and watchers) its own view of the room. */
export function broadcastState(ctx: Ctx, room: GameState): void {
  // Every change is a chance that it's now an offline or computer player's turn, or that the
  // last person has gone.
  scheduleAbsentAutoplay(ctx, room);
  scheduleBotTurn(ctx, room);
  scheduleAbandonCheck(ctx, room);
  const members = ctx.io.sockets.adapter.rooms.get(room.roomId);
  if (!members) return;
  for (const socketId of members) {
    const socket = ctx.io.sockets.sockets.get(socketId) as GameSocket | undefined;
    if (socket) sendState(ctx, socket, room);
  }
}

/** A short message shown to everyone at the table (e.g. "Start cancelled"). */
export function notifyRoom(ctx: Ctx, room: GameState, message: string): void {
  ctx.io.to(room.roomId).emit('notice', { message });
}

export function nameOf(player: Player | undefined): string {
  return player ? displayName(player) : 'A player';
}
