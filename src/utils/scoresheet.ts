// The scoresheet for playing with real cards: who sits where, who deals, the bids and the points.
// Everything is worked out from the saved rounds, so correcting an old result just works.
import { BID_SLOTS, highBidFrom, type GameRecord } from '../../shared/stats';
import { TRICKS_PER_ROUND } from './gameUtils';

/** `key` is the family face (e.g. 'brad') or 'guest:<name>'. Seats are in clockwise order. */
export type SheetPlayer = { key: string; name: string };
export type SheetRound = { bids: number[]; made: boolean[] };

export type Sheet = {
  /** Unique per game, so a corrected game replaces the one already saved. */
  id: string;
  players: SheetPlayer[];
  /** First to this many points. */
  target: number;
  /** Seat that dealt the first hand, drawn at random. Null while the table is being set up. */
  firstDealer: number | null;
  /** Finished hands. */
  rounds: SheetRound[];
  /** This hand's bids so far (null = not bid yet). */
  bids: (number | null)[];
  /** Who got their bid, while the hand's results are being entered. */
  marking: boolean[] | null;
};

export const emptySheet = (): Sheet => ({ id: '', players: [], target: 5, firstDealer: null, rounds: [], bids: [], marking: null });

/** Starts a game with these seats; `draw` picks the first dealer (a number from 0 up to 1). */
export function startSheet(sheet: Sheet, draw: number, id = ''): Sheet {
  const n = sheet.players.length;
  const firstDealer = Math.min(n - 1, Math.floor(draw * n));
  return { ...sheet, id, firstDealer, rounds: [], bids: sheet.players.map(() => null), marking: null };
}

/** This hand's dealer: one seat further clockwise after every hand. */
export function dealerOf(sheet: Sheet, round = sheet.rounds.length): number {
  return ((sheet.firstDealer ?? 0) + round) % Math.max(1, sheet.players.length);
}

/** Seats in bidding order: left of the dealer first, the dealer last. */
export function bidOrder(sheet: Sheet): number[] {
  const n = sheet.players.length;
  const dealer = dealerOf(sheet);
  return Array.from({ length: n }, (_, i) => (dealer + 1 + i) % n);
}

/** The next seat to bid, or null once everyone has. */
export function nextBidder(sheet: Sheet): number | null {
  return bidOrder(sheet).find((seat) => sheet.bids[seat] === null) ?? null;
}

export const totalOf = (bids: (number | null)[]): number => bids.reduce<number>((sum, b) => sum + (b ?? 0), 0);

/** The one bid the dealer can't make once everyone else has bid (it would make the total exactly 7). */
export function forbiddenFor(sheet: Sheet, seat: number): number | null {
  if (seat !== dealerOf(sheet)) return null;
  const others = sheet.bids.filter((_, i) => i !== seat);
  if (others.some((b) => b === null)) return null;
  const forbidden = TRICKS_PER_ROUND - totalOf(others);
  return forbidden >= 0 ? forbidden : null;
}

/**
 * Sets a seat's bid. Changing an earlier bid can bring the total to exactly 7, which isn't allowed:
 * the dealer then has to bid again.
 */
export function setBid(sheet: Sheet, seat: number, bid: number): Sheet {
  const bids = sheet.bids.map((b, i) => (i === seat ? bid : b));
  const clash = !bids.includes(null) && totalOf(bids) === TRICKS_PER_ROUND;
  return { ...sheet, bids: clash ? bids.map((b, i) => (i === dealerOf(sheet) ? null : b)) : bids };
}

/** Records who got their bid and sets up the next hand (the dealer moves on by itself). */
export function saveRound(sheet: Sheet): Sheet {
  if (!sheet.marking || sheet.bids.some((b) => b === null)) return sheet;
  return {
    ...sheet,
    rounds: [...sheet.rounds, { bids: sheet.bids as number[], made: sheet.marking }],
    bids: sheet.players.map(() => null),
    marking: null
  };
}

/** Corrects one person's result in a finished hand. */
export function flipResult(sheet: Sheet, round: number, seat: number): Sheet {
  return {
    ...sheet,
    rounds: sheet.rounds.map((r, i) => (i === round ? { ...r, made: r.made.map((m, s) => (s === seat ? !m : m)) } : r))
  };
}

/** One point for every bid made. */
export function scoresOf(sheet: Sheet): number[] {
  return sheet.players.map((_, seat) => sheet.rounds.filter((r) => r.made[seat]).length);
}

/** Everyone's score after each hand, as it's written on paper. */
export function runningScores(sheet: Sheet): number[][] {
  const scores = sheet.players.map(() => 0);
  return sheet.rounds.map((r) => {
    r.made.forEach((made, seat) => (scores[seat] += made ? 1 : 0));
    return [...scores];
  });
}

/** The winning seat: at the target or beyond with a clear lead. A tie at the top plays on. */
export function winnerOf(sheet: Sheet): number | null {
  const scores = scoresOf(sheet);
  const best = Math.max(0, ...scores);
  if (best < sheet.target || scores.filter((s) => s === best).length > 1) return null;
  return scores.indexOf(best);
}

/** Could 7 tricks have been shared out so that exactly these people got their bids? Catches slips. */
export function resultPossible(bids: number[], made: boolean[]): boolean {
  let reachable = new Set([0]);
  bids.forEach((bid, seat) => {
    const next = new Set<number>();
    for (const total of reachable) {
      for (let won = 0; total + won <= TRICKS_PER_ROUND; won++) if ((won === bid) === made[seat]) next.add(total + won);
    }
    reachable = next;
  });
  return reachable.has(TRICKS_PER_ROUND);
}

/** The finished game as a stats record, tagged as played in person. Null until somebody has won. */
export function recordOf(sheet: Sheet, endedAt: number): GameRecord | null {
  const winner = winnerOf(sheet);
  if (winner === null) return null;
  const scores = scoresOf(sheet);
  return {
    id: sheet.id,
    endedAt,
    kind: 'local',
    winningScore: sheet.target,
    rounds: sheet.rounds.length,
    botDifficulty: null,
    winnerKey: sheet.players[winner].key,
    players: sheet.players.map((p, seat) => {
      const bids = sheet.rounds.map((r) => r.bids[seat]);
      const count = (test: (round: SheetRound) => boolean) => sheet.rounds.filter(test).length;
      return {
        seat,
        key: p.key,
        kind: p.key.startsWith('guest:') ? 'guest' : 'family',
        name: p.name,
        score: scores[seat],
        place: 1 + scores.filter((s) => s > scores[seat]).length,
        roundsMade: scores[seat],
        zeroBids: count((r) => r.bids[seat] === 0),
        zeroBidsMade: count((r) => r.bids[seat] === 0 && r.made[seat]),
        bidTotal: totalOf(bids),
        tricksTotal: 0, // the scoresheet only knows who got their bid, not how many tricks anyone won
        // These depend on the cards, which the scoresheet never sees.
        sliders: 0,
        earlyRounds: 0,
        lastHearts: 0,
        highBids: count((r) => r.bids[seat] >= highBidFrom(sheet.players.length)),
        bidCounts: Array.from({ length: BID_SLOTS }, (_, bid) => count((r) => r.bids[seat] === bid))
      };
    })
  };
}

/** Checks a sheet read back from storage, so a damaged one starts afresh instead of breaking the page. */
export function isSheet(value: unknown): value is Sheet {
  if (!value || typeof value !== 'object') return false;
  const s = value as Sheet;
  const n = Array.isArray(s.players) ? s.players.length : -1;
  if (n < 0 || !s.players.every((p) => p && typeof p.key === 'string' && typeof p.name === 'string')) return false;
  if (typeof s.id !== 'string' || !Number.isInteger(s.target) || !Array.isArray(s.rounds) || !Array.isArray(s.bids)) return false;
  if (s.firstDealer === null) return true;
  return (
    n >= 2 &&
    Number.isInteger(s.firstDealer) &&
    s.firstDealer >= 0 &&
    s.firstDealer < n &&
    s.bids.length === n &&
    (s.marking === null || (Array.isArray(s.marking) && s.marking.length === n)) &&
    s.rounds.every((r) => r?.bids?.length === n && r?.made?.length === n)
  );
}
