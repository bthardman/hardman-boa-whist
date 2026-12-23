import { describe, expect, it } from 'vitest';
import { pretendHand } from './pretendHand';

describe('the hand the scoresheet characters play', () => {
  it('uses real cards once each, and whoever wins a trick leads the next', () => {
    for (let players = 2; players <= 7; players++) {
      const tricks = pretendHand(players, players - 1);
      expect(tricks).toHaveLength(7);
      const cards = tricks.flatMap((t) => t.plays.map((p) => p.card.id));
      expect(new Set(cards).size).toBe(players * 7);
      expect(tricks[0].plays[0].seat).toBe(players - 1);
      tricks.slice(1).forEach((t, i) => expect(t.plays[0].seat).toBe(tricks[i].winner));
    }
  });

  it('follows suit, and only a trump or the suit led can win', () => {
    for (let n = 0; n < 50; n++) {
      const tricks = pretendHand(4, 0);
      tricks.forEach(({ plays, winner }, i) => {
        const led = plays[0].card.suit;
        for (const { seat, card } of plays) {
          const later = tricks.slice(i + 1).map((t) => t.plays.find((p) => p.seat === seat)!.card);
          if (card.suit !== led) expect(later.some((c) => c.suit === led)).toBe(false);
        }
        const won = plays.find((p) => p.seat === winner)!.card;
        expect(won.suit).toBe(plays.some((p) => p.card.suit === 'hearts') ? 'hearts' : led);
      });
    }
  });
});
