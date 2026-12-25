// The Run: a practice game that goes on until your lives run out. Miss your bid and you lose one.
// Charms bend the rules a little, and every fifth hand is a boss hand with a twist. The rules are
// all here; server/run.ts applies them to a table.
import { displayName, statsKeyOfPlayer } from './players.ts';
import type { BotSkill, GameState, OwnedCard } from './types.ts';

export const MAX_LIVES = 3;
export const MAX_CHARMS = 2;
/** Every this many hands is a boss hand, and the computers get better after each one. */
export const BOSS_EVERY = 5;
const FIRST_CHARM_AFTER = 2;

const STAGES: BotSkill[][] = [
  ['steady', 'medium', 'medium'],
  ['medium', 'medium', 'sharp'],
  ['sharp', 'sharp', 'sharp'],
  ['sharp', 'hard', 'hard'],
  ['hard', 'hard', 'hard']
];
/** How good the three computers are for a hand. */
export const computersFor = (hand: number): BotSkill[] => STAGES[Math.min(STAGES.length - 1, Math.floor((hand - 1) / BOSS_EVERY))];
/** Do the computers get better straight after this hand? */
export const getsHarderAfter = (hand: number): boolean => computersFor(hand) !== computersFor(hand + 1);

/** `play`: when to tap it. Without one it works by itself. */
type Charm = { name: string; icon: string; does: string; play?: 'bid' | 'trick' };
export const CHARMS = {
  wind: { name: 'Second Wind', icon: '🌬️', does: 'Swap one card for a new one before you bid.', play: 'bid' },
  wiggle: { name: 'Wiggle Room', icon: '🤏', does: 'Being one trick out still counts.' },
  slider: { name: 'Slider', icon: '🛷', does: 'Win a trick with a 7 or lower and your other charm is ready again.' },
  peek: { name: 'Peek', icon: '👀', does: "See one card from each computer's hand before you bid.", play: 'bid' },
  last: { name: 'Last Word', icon: '🎤', does: 'Let everyone else bid first, then you bid last.', play: 'bid' },
  thoughts: { name: 'Second Thoughts', icon: '💭', does: 'Change your bid by one after the first trick.', play: 'trick' },
  shield: { name: 'Boss Shield', icon: '🛡️', does: "Missing a boss hand doesn't cost a life." }
} as const satisfies Record<string, Charm>;
export type CharmId = keyof typeof CHARMS;
export const CHARM_IDS = Object.keys(CHARMS) as CharmId[];
export const isCharm = (id: unknown): id is CharmId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(CHARMS, id);

export const BOSSES = {
  nozeros: { name: 'No Zeros', icon: '🚫', twist: 'Nobody can bid 0.' },
  halfblind: { name: 'Half Blind', icon: '🙈', twist: 'You only see four of your seven cards until you bid.' },
  firstword: { name: 'First Word', icon: '☝️', twist: 'You have to bid first.' },
  secret: { name: 'Secret Bids', icon: '🤫', twist: "The computers' bids stay hidden until the hand is over." },
  norepeats: { name: 'No Repeats', icon: '🔁', twist: "You can't bid the same as you did last hand." },
  fullhouse: { name: 'Full House', icon: '🏠', twist: 'One more computer joins for this hand.' }
} as const;
export type BossId = keyof typeof BOSSES;
export const BOSS_IDS = Object.keys(BOSSES) as BossId[];
/** How many cards you see before bidding against Half Blind. */
export const HALF_BLIND_SEES = 4;

/** A bid you can't make: the total would be 7, a boss rules out 0, or you bid it last hand. */
export type BarredBid = { bid: number; why: 'total' | 'zero' | 'repeat' };

export type HeldCharm = { id: CharmId; used: boolean };
/** How a hand went, for the screen after it. */
export type HandResult = {
  hand: number;
  bid: number;
  won: number;
  made: boolean;
  /** What rescued it: a charm, or nobody else making their bid either. */
  savedBy?: 'wiggle' | 'shield' | 'nobody';
  boss?: BossId;
  /** Lives before and after. */
  before: number;
  after: number;
};

export type Run = {
  lives: number;
  charms: HeldCharm[];
  /** Bosses still to come, next first. */
  bosses: BossId[];
  beaten: BossId[];
  /** This hand's twist, on a boss hand. */
  boss?: BossId;
  /** Charms to choose one of, before the next hand. */
  offer?: CharmId[];
  /** What you bid last hand (for No Repeats). */
  lastBid?: number;
  result?: HandResult;
  /** This hand: cards seen with Peek, one from each computer. */
  peeked?: OwnedCard[];
  /** This hand: everyone else is bidding before you. */
  waiting?: boolean;
  /** This hand: the extra computer at a Full House. */
  extra?: string;
};

export type Rand = () => number;
function shuffled<T>(items: readonly T[], rand: Rand): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const isBossHand = (hand: number): boolean => hand % BOSS_EVERY === 0;
/** Hands until the next boss: 0 on a boss hand. */
export const handsToBoss = (hand: number): number => (BOSS_EVERY - (hand % BOSS_EVERY)) % BOSS_EVERY;

export const newRun = (rand: Rand = Math.random): Run => ({ lives: MAX_LIVES, charms: [], bosses: shuffled(BOSS_IDS, rand), beaten: [] });

/** Clears away the last hand and brings on the boss, if it's time for one. */
export function startHand(run: Run, hand: number, rand: Rand = Math.random): void {
  run.result = run.offer = run.peeked = run.waiting = run.boss = undefined;
  if (!isBossHand(hand)) return;
  run.boss = run.bosses.shift();
  // All six have been seen: round again, but never the same one twice running.
  if (!run.bosses.length) {
    run.bosses = shuffled(BOSS_IDS, rand);
    if (run.bosses[0] === run.boss) run.bosses.push(run.bosses.shift()!);
  }
}

export const readyCharm = (run: Run, id: CharmId): HeldCharm | undefined => run.charms.find((c) => c.id === id && !c.used);

/**
 * The hand is over: lives, charms that work by themselves, and what's on offer next. `othersMade`: did
 * any of the computers make their bid? If nobody did, it doesn't cost a life (or use up a charm).
 */
export function finishHand(run: Run, hand: number, bid: number, won: number, othersMade: boolean, rand: Rand = Math.random): HandResult {
  const out = Math.abs(bid - won);
  const before = run.lives;
  let made = out === 0;
  let savedBy: HandResult['savedBy'];
  const nobody = out > 0 && !othersMade;
  // On a boss hand Wiggle Room still helps: it's the difference between beating the boss or not.
  const wiggle = out === 1 && (!nobody || run.boss) ? readyCharm(run, 'wiggle') : undefined;
  const shield = out > 0 && !nobody && !wiggle && run.boss ? readyCharm(run, 'shield') : undefined;
  if (wiggle) {
    wiggle.used = true;
    savedBy = 'wiggle';
    made = true;
  } else if (nobody) savedBy = 'nobody';
  else if (shield) {
    shield.used = true;
    savedBy = 'shield';
  } else if (!made) run.lives--;

  if (run.boss && run.lives > 0) {
    if (made) {
      run.lives = Math.min(MAX_LIVES, run.lives + 1);
      run.beaten.push(run.boss);
    }
    run.charms.forEach((c) => (c.used = false));
  }
  run.lastBid = bid;
  if (run.lives > 0 && (hand === FIRST_CHARM_AFTER || run.boss)) run.offer = offerFor(run, rand);
  run.result = { hand, bid, won, made, savedBy, boss: run.boss, before, after: run.lives };
  return run.result;
}

/** Three charms you don't have. Slider needs another charm to work on. */
export function offerFor(run: Run, rand: Rand = Math.random): CharmId[] {
  const held = run.charms.map((c) => c.id);
  return shuffled(CHARM_IDS.filter((id) => !held.includes(id) && (id !== 'slider' || held.length > 0)), rand).slice(0, 3);
}

/**
 * Takes a charm from the offer (or none). With both places full, `drop` says which one it replaces.
 * Returns what's wrong, or null once it's done.
 */
export function pickCharm(run: Run, id: CharmId | null, drop?: unknown): string | null {
  if (!run.offer) return "There's nothing to pick.";
  if (id !== null) {
    if (!run.offer.includes(id)) return "That charm isn't on offer.";
    if (run.charms.length >= MAX_CHARMS) {
      const at = run.charms.findIndex((c) => c.id === drop);
      if (at === -1) return 'Choose which charm to swap.';
      run.charms[at] = { id, used: false };
    } else run.charms.push({ id, used: false });
  }
  run.offer = undefined;
  return null;
}

/** Won a trick with a 7 or lower: Slider gets the other charm ready again, if it had been used. */
export function slide(run: Run): boolean {
  const slider = readyCharm(run, 'slider');
  const other = run.charms.find((c) => c.id !== 'slider');
  if (!slider || !other?.used) return false;
  slider.used = true;
  other.used = false;
  return true;
}

/** A finished run, for the stats. */
export type RunRecord = {
  kind: 'run';
  id: string;
  endedAt: number;
  player: { key: string; kind: 'family' | 'guest'; name: string };
  hands: number;
  bosses: number;
};
/** Someone's runs so far. */
export type RunTotals = { best: number; runs: number };

/** Hands played to the end, which is the score. */
export const handsLasted = (room: GameState): number => (room.state === 'round_end' || room.state === 'winner' ? room.roundNumber : Math.max(0, room.roundNumber - 1));

/** A run at a table that's over, or being given up. Null if not even one hand was finished. */
export function runRecord(room: GameState, id: string): RunRecord | null {
  const person = room.players.find((p) => !p.isBot);
  const hands = handsLasted(room);
  if (!room.run || !person || hands < 1) return null;
  return {
    kind: 'run',
    id,
    endedAt: Date.now(),
    player: { key: statsKeyOfPlayer(person), kind: person.guestName ? 'guest' : 'family', name: displayName(person) },
    hands,
    bosses: room.run.beaten.length
  };
}
