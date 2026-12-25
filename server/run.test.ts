import { afterEach, describe, expect, it } from 'vitest';
import type { Server } from 'socket.io';
import { BOSS_IDS, CHARM_IDS, computersFor, finishHand, getsHarderAfter, handsToBoss, newRun, offerFor, pickCharm, startHand, type BossId, type CharmId, type Run } from '../shared/run.ts';
import { AvatarChoice, type Card, type GameState } from '../shared/types.ts';
import { chooseMove } from './bot/index.ts';
import { buildBotView } from './bot/botView.ts';
import { makeRng } from './bot/simulate.ts';
import { createContext, type Ctx } from './context.ts';
import { applyBid, applyPlay, startNextRound } from './flow.ts';
import { chooseCharm, useCharm } from './run.ts';
import { barredBids, isValidBid } from './utils/biddingRules.ts';
import { viewFor } from './view.ts';

const ME = 1;
const contexts: Ctx[] = [];
afterEach(() => contexts.splice(0).forEach((c) => c.clearAllTimers()));

/** A run's table with the cards just dealt for `hand`: you're in seat 1, with three computers. */
function table(hand: number, { boss, charms = [], ...more }: Partial<Omit<Run, 'charms'>> & { charms?: CharmId[] } = {}) {
  const ctx = createContext({ sockets: { sockets: new Map(), adapter: { rooms: new Map() } } } as unknown as Server, (t) => t, { trickPauseMs: 1e6, roundSummaryMs: 1e6 });
  contexts.push(ctx);
  const run: Run = { ...newRun(makeRng(1)), ...more, charms: charms.map((id) => ({ id, used: false })) };
  if (boss) run.bosses = [boss, ...run.bosses.filter((b) => b !== boss)];
  const room: GameState = {
    roomId: 'practice-x', isPractice: true, gameId: 1, state: 'lobby', currentPlayer: 0, firstPlayer: 2, roundNumber: hand - 1, currentTrick: [], scoreboard: {}, run,
    players: ['a', 'me', 'b', 'c'].map((id) => ({ playerId: id, selectedAvatar: id === 'me' ? AvatarChoice.BRAD : AvatarChoice.UNDEFINED, isBot: id === 'me' ? undefined : true, botName: `Player ${id}`, hand: [], tricksWon: 0 }))
  };
  startNextRound(ctx, room, true);
  return { ctx, room, run: room.run!, me: room.players[ME], view: () => viewFor(ctx, room, 'me') };
}
const card = (suit: string, value: string): Card => ({ suit, value, id: `${value}${suit}` });
/** Everyone bids, in turn. */
function bidAll({ ctx, room }: ReturnType<typeof table>, bids: number[]) {
  while (room.state === 'bidding') expect(applyBid(ctx, room, room.currentPlayer, bids[room.currentPlayer])).toBeNull();
}

describe('lives', () => {
  const run = (over: Partial<Run> = {}): Run => ({ ...newRun(makeRng(2)), ...over });
  it('takes one for a miss and none for making it', () => {
    const r = run();
    expect(finishHand(r, 1, 2, 2, true)).toMatchObject({ made: true, before: 3, after: 3 });
    expect(finishHand(r, 2, 2, 4, true)).toMatchObject({ made: false, before: 3, after: 2 });
    expect(r.lives).toBe(2);
  });
  it('gives one back for beating a boss, up to three', () => {
    const hurt = run({ lives: 1, boss: 'secret' });
    finishHand(hurt, 5, 1, 1, true);
    expect(hurt).toMatchObject({ lives: 2, beaten: ['secret'] });
    const full = run({ boss: 'secret' });
    finishHand(full, 5, 1, 1, true);
    expect(full.lives).toBe(3);
  });
  it('takes nothing when nobody at the table made their bid', () => {
    const r = run({ lives: 1 });
    expect(finishHand(r, 1, 2, 4, false)).toMatchObject({ made: false, savedBy: 'nobody', before: 1, after: 1 });
    expect(finishHand(r, 3, 2, 2, false)).toMatchObject({ made: true, savedBy: undefined, after: 1 });
    // Charms aren't wasted on it, unless Wiggle Room would beat a boss.
    r.boss = 'secret';
    r.charms = [{ id: 'shield', used: false }];
    expect(finishHand(r, 5, 2, 4, false)).toMatchObject({ savedBy: 'nobody', after: 1 });
    expect(r.beaten).toEqual([]);
    r.charms = [{ id: 'wiggle', used: false }];
    expect(finishHand(r, 6, 2, 3, false).savedBy).toBe('wiggle');
    expect(r).toMatchObject({ lives: 2, beaten: ['secret'] });
  });
  it('ends with the last life, with nothing left to pick', () => {
    const r = run({ lives: 1, boss: 'secret' });
    expect(finishHand(r, 5, 1, 3, true).after).toBe(0);
    expect(r.offer).toBeUndefined();
  });
});

describe('the pattern of a run', () => {
  it('offers a charm after hand 2 and after every boss', () => {
    const r = newRun(makeRng(3));
    const offered: number[] = [];
    for (let hand = 1; hand <= 15; hand++) {
      startHand(r, hand);
      expect(!!r.boss).toBe(hand % 5 === 0);
      finishHand(r, hand, 1, 1, true);
      if (r.offer) offered.push(hand);
    }
    expect(offered).toEqual([2, 5, 10, 15]);
    expect([1, 4, 5, 6].map(handsToBoss)).toEqual([4, 1, 0, 4]);
  });
  it('shows all six bosses before any comes round again, and never the same one twice running', () => {
    const r = newRun(makeRng(4));
    const seen: BossId[] = [];
    for (let hand = 5; hand <= 5 * 60; hand += 5) {
      startHand(r, hand);
      seen.push(r.boss!);
      expect(r.bosses.length).toBeGreaterThan(0); // there's always a next one to name
    }
    for (let i = 0; i < seen.length; i += 6) expect([...seen.slice(i, i + 6)].sort()).toEqual([...BOSS_IDS].sort());
    seen.slice(1).forEach((b, i) => expect(b).not.toBe(seen[i]));
  });
  it('makes the computers better every five hands, up to Hard', () => {
    expect([1, 5, 6, 11, 16, 21, 99].map((h) => computersFor(h)[2])).toEqual(['medium', 'medium', 'sharp', 'sharp', 'hard', 'hard', 'hard']);
    expect([4, 5, 20, 25].map(getsHarderAfter)).toEqual([false, true, true, false]);
    const t = table(16);
    expect(t.room.players.filter((p) => p.isBot).map((p) => p.botSkill)).toEqual(['sharp', 'hard', 'hard']);
  });
  it('waits for a charm to be picked, and picking deals the next hand', () => {
    const t = table(2);
    finishHand(t.run, 2, 1, 1, true);
    t.room.state = 'round_end';
    const [id] = t.run.offer!;
    expect(chooseCharm(t.room, CHARM_IDS.find((c) => !t.run.offer!.includes(c))!)).toMatch(/offer/);
    expect(chooseCharm(t.room, id)).toBeNull();
    expect(t.run.charms).toEqual([{ id, used: false }]);
  });
});

describe('choosing charms', () => {
  it('offers three you do not have, and Slider only with another to work on', () => {
    for (let i = 0; i < 200; i++) {
      const r = newRun(makeRng(i));
      const first = offerFor(r);
      expect(new Set(first).size).toBe(3);
      expect(first).not.toContain('slider');
      r.charms = [{ id: 'peek', used: false }];
      expect(offerFor(r)).not.toContain('peek');
    }
  });
  it('swaps one when you already hold two, or keeps both', () => {
    const r: Run = { ...newRun(), charms: [{ id: 'peek', used: true }, { id: 'wind', used: true }], offer: ['wiggle', 'last', 'shield'] };
    expect(pickCharm(r, 'wiggle')).toMatch(/swap/);
    expect(pickCharm(r, 'wiggle', 'peek')).toBeNull();
    expect(r.charms).toEqual([{ id: 'wiggle', used: false }, { id: 'wind', used: true }]);
    r.offer = ['last'];
    expect(pickCharm(r, null)).toBeNull();
    expect(r.charms).toHaveLength(2);
  });
});

describe('charms', () => {
  it('Second Wind swaps one card for one nobody has', () => {
    const t = table(1, { charms: ['wind'] });
    const old = t.me.hand[3].card.id;
    const rest = t.me.hand.filter((_, i) => i !== 3).map((c) => c.card.id);
    expect(useCharm(t.room, ME, 'wind', { cardId: 'nope' })).toMatch(/see/);
    expect(useCharm(t.room, ME, 'wind', { cardId: old })).toBeNull();
    expect(t.me.hand).toHaveLength(7);
    expect(t.me.hand.filter((_, i) => i !== 3).map((c) => c.card.id)).toEqual(rest);
    expect(t.me.hand[3].card.id).not.toBe(old);
    expect(new Set(t.room.players.flatMap((p) => p.hand.map((c) => c.card.id))).size).toBe(28);
    expect(useCharm(t.room, ME, 'wind', { cardId: rest[0] })).toMatch(/ready/); // once only
  });
  it('Peek shows one real card from each computer, and only those', () => {
    const t = table(1, { charms: ['peek'] });
    expect(useCharm(t.room, ME, 'peek')).toBeNull();
    const seen = t.view().run!.peeked!;
    expect(seen.map((c) => c.playerId).sort()).toEqual(['a', 'b', 'c']);
    for (const c of seen) expect(t.room.players.find((p) => p.playerId === c.playerId)!.hand).toContainEqual(c);
    expect(t.view().players.filter((p) => p.isBot).flatMap((p) => p.hand).every((c) => c.card.suit === 'hidden')).toBe(true);
  });
  it('Last Word lets everyone else bid first, and the usual rule still applies', () => {
    const t = table(1, { charms: ['last'] });
    t.room.firstPlayer = t.room.currentPlayer = ME;
    expect(useCharm(t.room, ME, 'last')).toBeNull();
    const order: number[] = [];
    while (order.length < 3) {
      order.push(t.room.currentPlayer);
      applyBid(t.ctx, t.room, t.room.currentPlayer, 1);
    }
    expect(order).toEqual([2, 3, 0]);
    expect(t.room.currentPlayer).toBe(ME);
    expect(applyBid(t.ctx, t.room, ME, 4)).toMatch(/7/);
    expect(applyBid(t.ctx, t.room, ME, 3)).toBeNull();
    expect(t.room).toMatchObject({ state: 'tricks', currentPlayer: ME }); // whoever was first still leads
  });
  it('Last Word used while a computer is choosing passes you over when your turn comes', () => {
    const t = table(1, { charms: ['last'] }); // seat 2 is first, so the order is 2, 3, 0, you... make it 0, you, 2, 3
    t.room.firstPlayer = t.room.currentPlayer = 0;
    expect(useCharm(t.room, ME, 'last')).toBeNull();
    applyBid(t.ctx, t.room, 0, 1);
    expect(t.room.currentPlayer).toBe(2);
  });
  it('Last Word is no use once everyone else has bid', () => {
    const t = table(1, { charms: ['last'] });
    for (const seat of [2, 3, 0]) applyBid(t.ctx, t.room, seat, 1);
    expect(useCharm(t.room, ME, 'last')).toMatch(/last already/);
    expect(t.run.charms[0].used).toBe(false);
  });
  it('Second Thoughts changes a bid by one, just after the first trick', () => {
    const t = table(1, { charms: ['thoughts'] });
    bidAll(t, [1, 2, 1, 1]);
    expect(useCharm(t.room, ME, 'thoughts', { bid: 3 })).toMatch(/first trick/);
    t.room.completedTricks = [{ winnerId: 'a', cards: [] }];
    expect(useCharm(t.room, ME, 'thoughts', { bid: 4 })).toMatch(/by one/);
    expect(useCharm(t.room, ME, 'thoughts', { bid: 3 })).toBeNull();
    expect(t.me.bid).toBe(3);
    const u = table(1, { charms: ['thoughts'] });
    bidAll(u, [1, 3, 1, 1]); // 3 of their own: 4 would make 7
    u.room.completedTricks = [{ winnerId: 'a', cards: [] }];
    expect(useCharm(u.room, ME, 'thoughts', { bid: 4 })).toMatch(/7/);
    expect(u.run.charms[0].used).toBe(false);
    u.room.completedTricks.push({ winnerId: 'a', cards: [] });
    expect(useCharm(u.room, ME, 'thoughts', { bid: 2 })).toMatch(/first trick/);
  });
  it('Wiggle Room saves a bid one out, once, and only one out', () => {
    const r: Run = { ...newRun(), charms: [{ id: 'wiggle', used: false }] };
    expect(finishHand(r, 1, 2, 4, true)).toMatchObject({ made: false, after: 2 });
    expect(finishHand(r, 3, 2, 3, true)).toMatchObject({ made: true, savedBy: 'wiggle', after: 2 });
    expect(finishHand(r, 4, 2, 3, true)).toMatchObject({ made: false, after: 1 });
  });
  it('Boss Shield saves a life on a boss hand only, and the boss is not beaten', () => {
    const r: Run = { ...newRun(), charms: [{ id: 'shield', used: false }] };
    expect(finishHand(r, 4, 0, 3, true)).toMatchObject({ after: 2 });
    r.boss = 'secret';
    expect(finishHand(r, 5, 0, 3, true)).toMatchObject({ made: false, savedBy: 'shield', after: 2 });
    expect(r.beaten).toEqual([]);
  });
  it('Wiggle Room goes before Boss Shield, because it beats the boss', () => {
    const r: Run = { ...newRun(), lives: 1, boss: 'secret', charms: [{ id: 'shield', used: false }, { id: 'wiggle', used: false }] };
    expect(finishHand(r, 5, 1, 2, true)).toMatchObject({ made: true, savedBy: 'wiggle', after: 2 });
  });
  it('gets every charm ready again after a boss hand, made or missed', () => {
    const r: Run = { ...newRun(), boss: 'secret', charms: [{ id: 'peek', used: true }, { id: 'wind', used: true }] };
    finishHand(r, 5, 1, 3, true);
    expect(r.charms.every((c) => !c.used)).toBe(true);
  });
  it('Slider gets the other charm ready again, for winning with a 7 or lower', () => {
    const play = (value: string, otherUsed: boolean) => {
      const t = table(1, { charms: ['peek', 'slider'] });
      t.run.charms[0].used = otherUsed;
      bidAll(t, [1, 2, 1, 1]);
      const cards = [card('clubs', '2'), card('clubs', value), card('clubs', '3'), card('clubs', '4')];
      t.room.players.forEach((p, i) => (p.hand = [{ card: cards[i], playerId: p.playerId }, { card: card('spades', String(i + 2)), playerId: p.playerId }]));
      t.room.currentPlayer = ME;
      for (const seat of [1, 2, 3, 0]) expect(applyPlay(t.ctx, t.room, seat, cards[seat].id)).toBeNull();
      expect(t.me.tricksWon).toBe(1);
      return t.run.charms.map((c) => c.used);
    };
    expect(play('7', true)).toEqual([false, true]);
    expect(play('8', true)).toEqual([true, false]);
    expect(play('7', false)).toEqual([false, false]); // nothing to bring back: kept for later
  });
  it('can only be used by the person playing', () => {
    const t = table(1, { charms: ['peek'] });
    expect(useCharm(t.room, 0, 'peek')).not.toBeNull();
  });
});

describe('boss hands', () => {
  it('No Zeros: nobody can bid 0', () => {
    const t = table(5, { boss: 'nozeros' });
    for (const seat of [0, ME, 2, 3]) expect(isValidBid(t.room, seat, 0).valid).toBe(false);
    expect(t.view().barred).toContainEqual({ bid: 0, why: 'zero' });
  });
  it('Half Blind: four cards until you bid, then all of them', () => {
    const t = table(5, { boss: 'halfblind', charms: ['wind'] });
    const shown = () => t.view().players[ME].hand.filter((c) => c.card.suit !== 'hidden').length;
    expect(shown()).toBe(4);
    expect(useCharm(t.room, ME, 'wind', { cardId: t.me.hand[5].card.id })).toMatch(/see/);
    expect(useCharm(t.room, ME, 'wind', { cardId: t.me.hand[2].card.id })).toBeNull();
    expect(shown()).toBe(4);
    bidAll(t, [1, 2, 1, 1]);
    expect(shown()).toBe(7);
  });
  it('First Word: you bid first, unless you have Last Word', () => {
    const t = table(5, { boss: 'firstword', charms: ['last'] });
    expect(t.room).toMatchObject({ firstPlayer: ME, currentPlayer: ME });
    expect(useCharm(t.room, ME, 'last')).toBeNull();
    expect(t.room.currentPlayer).toBe(2);
  });
  it("Secret Bids: computers' bids are hidden from you, and from each other, until it's over", () => {
    const t = table(5, { boss: 'secret' });
    bidAll(t, [1, 2, 3, 0]);
    const seen = t.view();
    expect(seen.players.map((p) => p.bid)).toEqual([undefined, 2, undefined, undefined]);
    expect(seen.players.map((p) => !!p.bidHidden)).toEqual([true, false, true, true]);
    expect(JSON.stringify(seen)).not.toMatch(/"bid":3/);
    expect(buildBotView(t.room, 2, []).bids).toEqual([undefined, 2, 3, undefined]);
    t.room.state = 'round_end';
    expect(t.view().players.map((p) => p.bid)).toEqual([1, 2, 3, 0]);
  });
  it('No Repeats: not the same as last hand, for you only', () => {
    const t = table(5, { boss: 'norepeats', lastBid: 2 });
    expect(barredBids(t.room, ME)).toEqual([{ bid: 2, why: 'repeat' }]);
    expect(barredBids(t.room, 0)).toEqual([]);
  });
  it('Full House: one more computer, for one hand', () => {
    const t = table(5, { boss: 'fullhouse' });
    expect(t.room.players).toHaveLength(5);
    expect(new Set(t.room.players.flatMap((p) => p.hand.map((c) => c.card.id))).size).toBe(35);
    t.room.firstPlayer = 4;
    t.room.state = 'round_end';
    startNextRound(t.ctx, t.room);
    expect(t.room.players.map((p) => p.playerId)).toEqual(['a', 'me', 'b', 'c']);
    expect(t.room).toMatchObject({ firstPlayer: 0, state: 'bidding' });
  });
  it('only names the next boss', () => {
    expect(table(1).view().run!.bosses).toHaveLength(1);
  });

  it.each(BOSS_IDS)('computers always bid and play legally: %s', (boss) => {
    for (const first of [0, 1, 2, 3]) {
      const t = table(5, { boss, charms: ['last'], lastBid: 1 });
      const log = t.ctx.roundLogs.get(t.room.roomId)!;
      if (boss !== 'firstword') t.room.firstPlayer = t.room.currentPlayer = first;
      if (first % 2) useCharm(t.room, ME, 'last');
      for (let moves = 0; t.room.state === 'bidding' || t.room.players.some((p) => p.hand.length); moves++) {
        expect(moves).toBeLessThan(60);
        const seat = t.room.currentPlayer;
        const move = chooseMove(t.room, seat, log, (['easy', 'steady', 'medium', 'sharp'] as const)[seat % 4])!;
        expect(move.kind === 'bid' ? applyBid(t.ctx, t.room, seat, move.bid) : applyPlay(t.ctx, t.room, seat, move.cardId)).toBeNull();
        if (t.room.currentTrick.length === t.room.players.length) t.room.currentTrick = [];
      }
      expect(t.room.players.reduce((n, p) => n + p.tricksWon, 0)).toBe(7);
    }
  });
});
