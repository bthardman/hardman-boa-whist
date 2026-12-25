import { describe, expect, it } from 'vitest';
import { parseDeviceGame } from '../../shared/stats';
import {
  bidOrder,
  dealerOf,
  emptySheet,
  endSheet,
  flipResult,
  forbiddenFor,
  isOver,
  isSheet,
  leadersOf,
  lowestTarget,
  moveSeat,
  nextBidder,
  recordOf,
  resultPossible,
  runningScores,
  saveRound,
  scoresOf,
  setBid,
  setTarget,
  startSheet,
  winnerOf,
  type Sheet
} from './scoresheet';

const names = ['brad', 'rowan', 'carol', 'tony'];
const table = (draw = 0.5, target = 5): Sheet =>
  startSheet({ ...emptySheet(), target, players: names.map((n) => ({ key: n, name: n })) }, draw);

/** Plays one hand: bids by seat, then who got them. */
function hand(sheet: Sheet, bids: number[], made: boolean[]): Sheet {
  for (const seat of bidOrder(sheet)) sheet = setBid(sheet, seat, bids[seat]);
  return saveRound({ ...sheet, marking: made });
}

describe('scoresheet', () => {
  it('moves someone to another seat the short way round, shifting only the people they pass', () => {
    const seats = ['a', 'b', 'c', 'd', 'e'];
    expect(moveSeat(seats, 0, 2).join('')).toBe('bcade');
    expect(moveSeat(seats, 3, 1).join('')).toBe('adbce');
    expect(moveSeat(seats, 0, 4).join('')).toBe('ebcda'); // next-door neighbours, across the end of the list
    expect(moveSeat(seats, 1, 1)).toEqual(seats);
    for (let from = 0; from < 5; from++)
      for (let to = 0; to < 5; to++) {
        const moved = moveSeat(seats, from, to);
        expect(moved[to]).toBe(seats[from]);
        expect([...moved].sort()).toEqual(seats);
      }
  });


  it('draws any seat as the first dealer, then moves the deal clockwise', () => {
    expect([0, 0.3, 0.6, 0.999].map((d) => dealerOf(table(d)))).toEqual([0, 1, 2, 3]);
    let sheet = table(0.6);
    const dealers = [dealerOf(sheet)];
    for (let i = 0; i < 4; i++) {
      sheet = hand(sheet, [1, 1, 1, 1], [true, false, false, false]);
      dealers.push(dealerOf(sheet));
    }
    expect(dealers).toEqual([2, 3, 0, 1, 2]);
  });

  it('takes bids from the dealer’s left, with the dealer last', () => {
    let sheet = table(0.3); // Rowan (seat 1) deals
    expect(bidOrder(sheet)).toEqual([2, 3, 0, 1]);
    expect(nextBidder(sheet)).toBe(2);
    sheet = setBid(sheet, 2, 3);
    expect(nextBidder(sheet)).toBe(3);
  });

  it('stops the dealer making the bids add up to 7', () => {
    let sheet = table(0); // Brad deals
    sheet = setBid(setBid(sheet, 1, 2), 2, 1);
    expect(forbiddenFor(sheet, 0)).toBeNull(); // Tony hasn't bid yet
    sheet = setBid(sheet, 3, 1);
    expect(forbiddenFor(sheet, 0)).toBe(3);
    expect(forbiddenFor(sheet, 1)).toBeNull();
  });

  it('asks the dealer to bid again if a changed bid brings the total to 7', () => {
    let sheet = table(0);
    for (const [seat, bid] of [[1, 2], [2, 1], [3, 1], [0, 2]]) sheet = setBid(sheet, seat, bid);
    expect(nextBidder(sheet)).toBeNull();
    sheet = setBid(sheet, 1, 3);
    expect(sheet.bids).toEqual([null, 3, 1, 1]);
    expect(nextBidder(sheet)).toBe(0);
  });

  it('gives a point for each bid made, and lets an old result be corrected', () => {
    let sheet = hand(table(), [2, 1, 1, 1], [true, true, false, false]);
    sheet = hand(sheet, [2, 1, 1, 1], [true, false, false, true]);
    expect(scoresOf(sheet)).toEqual([2, 1, 0, 1]);
    expect(scoresOf(flipResult(sheet, 0, 1))).toEqual([2, 0, 0, 1]);
    expect(sheet.bids).toEqual([null, null, null, null]);
  });

  it('needs a clear lead at the target to win', () => {
    let sheet = hand(table(0, 2), [1, 1, 1, 1], [true, true, false, false]);
    sheet = hand(sheet, [1, 1, 1, 1], [true, true, false, false]);
    expect(winnerOf(sheet)).toBeNull(); // 2–2: play on
    sheet = hand(sheet, [1, 1, 1, 1], [false, true, false, false]);
    expect(winnerOf(sheet)).toBe(1);
  });

  it('matches a real family game scored on paper', () => {
    // Columns D A C B V T; Tony dealt first. Each hand: the bids, then the running scores written down.
    const paper: [number[], number[]][] = [
      [[2, 1, 3, 0, 2, 0], [1, 0, 1, 0, 0, 1]],
      [[0, 3, 2, 1, 0, 2], [2, 0, 2, 0, 1, 1]],
      [[0, 1, 1, 1, 1, 2], [2, 0, 3, 0, 2, 1]],
      [[1, 2, 3, 1, 1, 0], [3, 1, 4, 1, 2, 2]],
      [[1, 1, 2, 4, 2, 1], [3, 1, 4, 1, 3, 3]],
      [[1, 1, 3, 0, 1, 0], [4, 2, 4, 2, 3, 3]],
      [[1, 1, 3, 1, 1, 1], [4, 3, 5, 3, 3, 3]]
    ];
    const initials = ['D', 'A', 'C', 'B', 'V', 'T'];
    let sheet = startSheet({ ...emptySheet(), players: initials.map((n) => ({ key: n, name: n })) }, 0.99);
    const dealers: string[] = [];
    let before = initials.map(() => 0);
    for (const [bids, after] of paper) {
      expect(winnerOf(sheet)).toBeNull();
      dealers.push(initials[dealerOf(sheet)]);
      const made = after.map((score, seat) => score > before[seat]);
      expect(resultPossible(bids, made)).toBe(true);
      sheet = hand(sheet, bids, made);
      before = after;
    }
    expect(dealers.join('')).toBe('TDACBVT');
    expect(runningScores(sheet)).toEqual(paper.map(([, scores]) => scores));
    expect(initials[winnerOf(sheet)!]).toBe('C');
  });

  it('spots results that can’t have happened', () => {
    expect(resultPossible([2, 1, 1, 1], [true, true, true, true])).toBe(false); // only 5 tricks
    expect(resultPossible([4, 4, 0], [true, true, false])).toBe(false); // 8 tricks
    expect(resultPossible([4, 2, 0, 0], [true, true, false, false])).toBe(false); // 1 trick left, two missed zeros
    expect(resultPossible([2, 1, 1, 1], [true, true, false, false])).toBe(true);
    expect(resultPossible([2, 1, 1, 1], [false, false, false, false])).toBe(true);
  });

  it('turns a finished game into a stats record tagged as played in person', () => {
    let sheet = startSheet({ ...emptySheet(), target: 2, players: [...table().players.slice(0, 3), { key: 'guest:sam', name: 'Sam' }] }, 0, 'game-1');
    expect(recordOf(sheet, 1)).toBeNull();
    for (const seat of bidOrder(sheet)) sheet = setBid(sheet, seat, [4, 0, 1, 1][seat]);
    sheet = saveRound({ ...sheet, marking: [true, false, false, true] });
    sheet = hand(sheet, [2, 1, 1, 1], [true, false, false, false]);
    const now = Date.now();
    const record = recordOf(sheet, now)!;
    expect(record).toMatchObject({ id: 'game-1', kind: 'local', rounds: 2, winningScore: 2, winnerKey: 'brad' });
    expect(record.players[0]).toMatchObject({ key: 'brad', place: 1, score: 2, bidTotal: 6, highBids: 1, bidCounts: [0, 0, 1, 0, 1, 0, 0, 0] });
    expect(record.players[1]).toMatchObject({ place: 3, zeroBids: 1, zeroBidsMade: 0 });
    expect(record.players[3]).toMatchObject({ kind: 'guest', name: 'Sam', place: 2 });
    expect(parseDeviceGame(record, now)).toEqual(record); // the stats API accepts it as it is
  });

  it('can be ended early, with whoever is in front winning', () => {
    const now = Date.now();
    let sheet = hand({ ...table(0), id: 'early-1' }, [1, 1, 1, 1], [true, true, false, false]);
    sheet = hand(sheet, [1, 1, 1, 1], [true, false, false, false]);
    expect(isOver(sheet)).toBe(false);
    expect(recordOf(sheet, now)).toBeNull();
    const ended = endSheet(setBid(sheet, 3, 2)); // part-way through the third hand's bids
    expect(isOver(ended)).toBe(true);
    expect(winnerOf(ended)).toBe(0);
    const record = recordOf(ended, now)!;
    expect(record).toMatchObject({ id: 'early-1', rounds: 2, winningScore: 5, winnerKey: 'brad' });
    expect(record.players.map((p) => [p.score, p.place])).toEqual([[2, 1], [1, 2], [0, 3], [0, 3]]);
    expect(parseDeviceGame(record, now)).toEqual(record);
    expect(isSheet(JSON.parse(JSON.stringify(ended)))).toBe(true);
    // Playing again starts afresh.
    expect(isOver(startSheet(ended, 0))).toBe(false);
  });

  it('shares the win if a game is ended on a tie, and has nothing to save before anyone scores', () => {
    const now = Date.now();
    const tied = endSheet(hand({ ...table(0), id: 'early-2' }, [1, 1, 1, 1], [true, true, false, false]));
    expect(winnerOf(tied)).toBeNull();
    expect(leadersOf(tied)).toEqual([0, 1]);
    const record = recordOf(tied, now)!;
    expect(record.players.map((p) => p.place)).toEqual([1, 1, 3, 3]);
    expect(parseDeviceGame(record, now)).toEqual(record);
    const nothing = hand(table(0), [1, 1, 1, 1], [false, false, false, false]);
    expect(leadersOf(nothing)).toEqual([]);
    expect(recordOf(endSheet(nothing), now)).toBeNull();
  });

  it('only lets the target change to more than the top score, so it never finishes the game', () => {
    let sheet = hand(table(0), [1, 1, 1, 1], [true, true, false, false]);
    sheet = hand(sheet, [1, 1, 1, 1], [true, false, false, false]);
    expect(lowestTarget(sheet)).toBe(3);
    expect(setTarget(sheet, 2)).toBe(sheet);
    expect(setTarget(sheet, 21)).toBe(sheet);
    expect(setTarget(sheet, 3).target).toBe(3);
    expect(isOver(setTarget(sheet, 3))).toBe(false);
    expect(winnerOf(hand(setTarget(sheet, 3), [1, 1, 1, 1], [true, false, false, false]))).toBe(0);
    expect(setTarget(sheet, 8).target).toBe(8);
    const over = endSheet(sheet);
    expect(setTarget(over, 8)).toBe(over);
  });

  it('only accepts a sound sheet back from storage', () => {
    expect(isSheet(emptySheet())).toBe(true);
    expect(isSheet(JSON.parse(JSON.stringify(hand(table(), [2, 1, 1, 1], [true, true, false, false]))))).toBe(true);
    for (const bad of [null, {}, { ...table(), bids: [1] }, { ...table(), firstDealer: 9 }, { ...table(), rounds: [{}] }]) {
      expect(isSheet(bad)).toBe(false);
    }
  });
});
