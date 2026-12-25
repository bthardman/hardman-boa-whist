// The Run at a table: who plays each hand, using charms, and what happens when a hand is over.
// The rules themselves are in shared/run.ts. Only practice tables ever have a run.
import { v4 as uuidv4 } from 'uuid';
import { nextBotName } from '../shared/players.ts';
import { HALF_BLIND_SEES, computersFor, finishHand, pickCharm, readyCharm, runRecord, slide, startHand, type CharmId } from '../shared/run.ts';
import { AvatarChoice, type GameState, type OwnedCard } from '../shared/types.ts';
import type { Ctx } from './context.ts';
import { isValidBid } from './utils/biddingRules.ts';
import { cardValue, createDeck } from './utils/cardUtils.ts';

/** The one person playing. */
export const personSeat = (room: GameState): number => room.players.findIndex((p) => !p.isBot);
const hasBid = (p: { bid?: number }) => typeof p.bid === 'number';

/** Before the cards are dealt: this hand's boss, and the computers for it. */
export function prepareHand(room: GameState): void {
  const { run } = room;
  if (!run) return;
  dropExtra(room);
  startHand(run, room.roundNumber);
  const skills = computersFor(room.roundNumber);
  room.players.filter((p) => p.isBot).forEach((p, i) => (p.botSkill = skills[i % skills.length]));
  if (run.boss === 'fullhouse') {
    // Last in the list, so nobody else's seat number changes.
    run.extra = `bot-extra-${uuidv4()}`;
    room.players.push({
      playerId: run.extra,
      selectedAvatar: AvatarChoice.UNDEFINED,
      isBot: true,
      botName: nextBotName(room.players),
      botSkill: skills[skills.length - 1],
      hand: [],
      tricksWon: 0
    });
  }
}

/** The extra computer at a Full House only stays for that hand. */
export function dropExtra(room: GameState): void {
  if (!room.run?.extra) return;
  room.players = room.players.filter((p) => p.playerId !== room.run?.extra);
  room.run.extra = undefined;
  room.firstPlayer = Math.min(room.firstPlayer, room.players.length - 1);
}

/** Someone who's using Last Word is passed over until everyone else has bid. */
export function isWaitingToBid(room: GameState, seat: number): boolean {
  return !!room.run?.waiting && seat === personSeat(room) && room.players.some((p, i) => i !== seat && !hasBid(p));
}

/** Slider: they've just won a trick, perhaps with a 7 or lower. */
export function runTrickWon(room: GameState, trick: OwnedCard[], winnerSeat: number): void {
  if (!room.run || winnerSeat !== personSeat(room)) return;
  const card = trick.find((c) => c.playerId === room.players[winnerSeat].playerId)?.card;
  if (card && cardValue(card.value) <= cardValue('7')) slide(room.run);
}

/** Scores the hand. Returns false once the last life has gone. */
export function finishRunHand(room: GameState): boolean {
  const { run } = room;
  const me = room.players[personSeat(room)];
  if (!run || !me) return false;
  const othersMade = room.players.some((p) => p !== me && p.bid === p.tricksWon);
  finishHand(run, room.roundNumber, me.bid ?? 0, me.tricksWon, othersMade);
  return run.lives > 0;
}

export type CharmChoice = { cardId?: unknown; bid?: unknown };

/** Uses a charm that has to be tapped. Returns what's wrong, or null once it's done. */
export function useCharm(room: GameState, seat: number, id: CharmId, { cardId, bid }: CharmChoice = {}): string | null {
  const { run } = room;
  const me = room.players[seat];
  if (!run || !me || seat !== personSeat(room)) return "You can't do that now.";
  const charm = readyCharm(run, id);
  if (!charm) return "That charm isn't ready.";
  const beforeBid = room.state === 'bidding' && !hasBid(me);

  if (id === 'wind') {
    if (!beforeBid) return 'Use Second Wind before you bid.';
    const at = me.hand.findIndex((c) => c.card.id === cardId);
    if (at === -1 || (run.boss === 'halfblind' && at >= HALF_BLIND_SEES)) return 'Pick one of the cards you can see.';
    const dealt = new Set(room.players.flatMap((p) => p.hand.map((c) => c.card.id)));
    const fresh = createDeck().find((c) => !dealt.has(c.id));
    if (!fresh) return 'There are no cards left to swap with.';
    me.hand[at] = { card: fresh, playerId: me.playerId };
  } else if (id === 'peek') {
    if (!beforeBid) return 'Use Peek before you bid.';
    run.peeked = room.players.filter((p) => p !== me && p.hand.length).map((p) => p.hand[Math.floor(Math.random() * p.hand.length)]);
  } else if (id === 'last') {
    if (!beforeBid) return 'Use Last Word before you bid.';
    if (room.players.every((p) => p === me || hasBid(p))) return "Everyone else has bid, so you're last already.";
    run.waiting = true;
    if (room.currentPlayer === seat) room.currentPlayer = nextToBid(room, seat);
  } else if (id === 'thoughts') {
    if (room.state !== 'tricks' || room.completedTricks?.length !== 1 || !hasBid(me)) return 'Use Second Thoughts just after the first trick.';
    if (typeof bid !== 'number' || Math.abs(bid - me.bid!) !== 1) return 'You can change your bid by one.';
    const check = isValidBid(room, seat, bid);
    if (!check.valid) return check.message ?? "You can't bid that.";
    me.bid = bid;
  } else return 'That charm works by itself.';

  charm.used = true;
  return null;
}

/** The next person round the table who still has to bid, or -1. */
export function nextToBid(room: GameState, from: number): number {
  const n = room.players.length;
  for (let i = 1; i <= n; i++) {
    const seat = (from + i) % n;
    if (!hasBid(room.players[seat]) && !isWaitingToBid(room, seat)) return seat;
  }
  return -1;
}

export function chooseCharm(room: GameState, id: CharmId | null, drop?: unknown): string | null {
  if (!room.run || room.state !== 'round_end') return "There's nothing to pick.";
  return pickCharm(room.run, id, drop);
}

/** Sends a run to the stats once it's over (or given up part-way). */
export function reportRun(ctx: Ctx, room: GameState): void {
  const record = runRecord(room, uuidv4());
  if (record) ctx.reportRun?.(record);
}
