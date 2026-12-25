// Test helper: a legal move for whoever is looking at this table (when it's their turn).
import type { GameState, OwnedCard } from '../../shared/types';

export function legalFor(s: GameState): { bid: number } | { card: OwnedCard } | null {
  const me = s.players[s.currentPlayer];
  if (s.state === 'bidding') {
    if (s.run) return { bid: [2, 1, 3, 4].find((b) => !s.barred?.some((x) => x.bid === b))! };
    const total = s.players.reduce((sum, p) => sum + (p.bid ?? 0), 0);
    const last = s.players.filter((p) => p.bid === undefined).length === 1;
    return { bid: last && total + 2 === 7 ? 1 : 2 };
  }
  if (s.state !== 'tricks' || s.currentTrick.length >= s.players.length) return null;
  const led = s.currentTrick[0]?.card.suit;
  const card = me.hand.find((c) => c.card.suit === led) ?? me.hand[0];
  return card ? { card } : null;
}
