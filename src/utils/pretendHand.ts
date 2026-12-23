// The scoresheet can't see the family's real cards, so its characters play a hand of their own while
// everyone's busy. It's only for show, but it follows the rules: suits are followed and hearts are trumps.
import type { Card } from '../../shared/types';
import { createDeck } from '../../server/utils/cardUtils';
import { calculateTrickWinner, TRICKS_PER_ROUND } from './gameUtils';

export type PretendTrick = { plays: { seat: number; card: Card }[]; winner: number };

export function pretendHand(players: number, leader: number): PretendTrick[] {
  const deck = createDeck();
  const hands = Array.from({ length: players }, (_, seat) => deck.slice(seat * TRICKS_PER_ROUND, (seat + 1) * TRICKS_PER_ROUND));
  return Array.from({ length: TRICKS_PER_ROUND }, () => {
    const plays: PretendTrick['plays'] = [];
    for (let i = 0; i < players; i++) {
      const seat = (leader + i) % players;
      const hand = hands[seat];
      const follow = hand.findIndex((c) => c.suit === plays[0]?.card.suit);
      const [card] = hand.splice(Math.max(0, follow), 1);
      plays.push({ seat, card });
    }
    leader = plays[calculateTrickWinner(plays.map(({ card }) => ({ card, playerId: '' })))].seat;
    return { plays, winner: leader };
  });
}
