// Bidding rules and validation
import type { GameState, Player } from '../../shared/types.ts';
import type { BarredBid } from '../../shared/run.ts';

export function calculateBidTotal(players: Player[]): number {
  return players.reduce((sum, player) => {
    const bid = typeof player.bid === 'number' ? player.bid : 0;
    return sum + bid;
  }, 0);
}

export function getForbiddenBid(players: Player[]): number | null {
  const currentTotal = calculateBidTotal(players);
  const forbiddenBid = 7 - currentTotal;
  
  // Only forbid if it's a valid bid (0-7)
  if (forbiddenBid >= 0 && forbiddenBid <= 7) {
    return forbiddenBid;
  }
  
  return null;
}

/** The bids this player can't make: one that brings the total to 7 if everyone else has bid, and any a boss hand rules out. */
export function barredBids(room: GameState, playerIndex: number): BarredBid[] {
  const barred: BarredBid[] = [];
  const others = room.players.filter((_, i) => i !== playerIndex);
  const total = others.every((p) => typeof p.bid === 'number') ? getForbiddenBid(others) : null;
  if (total !== null) barred.push({ bid: total, why: 'total' });
  if (room.run?.boss === 'nozeros') barred.push({ bid: 0, why: 'zero' });
  if (room.run?.boss === 'norepeats' && !room.players[playerIndex]?.isBot && typeof room.run.lastBid === 'number') {
    barred.push({ bid: room.run.lastBid, why: 'repeat' });
  }
  return barred;
}

const WHY: Record<BarredBid['why'], string> = {
  total: 'the bids would add up to 7.',
  zero: 'nobody can bid 0 this hand.',
  repeat: "it's what you bid last hand."
};

export function isValidBid(room: GameState, playerIndex: number, bid: number): { valid: boolean; message?: string } {
  if (!room.players[playerIndex]) return { valid: false, message: 'Player not found' };
  if (bid < 0 || bid > 7) return { valid: false, message: 'Bid must be between 0 and 7' };
  const barred = barredBids(room, playerIndex).find((b) => b.bid === bid);
  return barred ? { valid: false, message: `You can't bid ${bid}: ${WHY[barred.why]}` } : { valid: true };
}
