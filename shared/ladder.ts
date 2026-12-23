// The practice ladder: 20 levels against computer players who get better and better. Losing never
// drops you down a level, because there's always some luck in the cards.
import { BOT_SKILLS, type BotDifficulty, type BotSkill } from './types.ts';

export type Challenge = 'bid2' | 'bid3' | 'bid4' | 'zero' | 'slider' | 'early' | 'heart';
export type Level = {
  /** Each computer player's skill. */
  computers: BotSkill[];
  winningScore: number;
  /** The second star: win while missing no more bids than this. */
  misses: number;
  /** The third star: win and do this at least once. */
  challenge: Challenge;
};

const level = (computers: BotSkill[], winningScore: number, misses: number, challenge: Challenge): Level => ({ computers, winningScore, misses, challenge });

/**
 * In order, easiest first. The comment is roughly how often a sensible, ordinary player wins, measured over
 * thousands of simulated rounds (someone as good as a Hard computer wins roughly twice as often).
 */
export const LEVELS: Level[] = [
  level(['beginner', 'beginner'], 2, 1, 'bid2'), // 59%
  level(['beginner', 'easy'], 2, 1, 'bid3'), // 57%
  level(['beginner', 'beginner', 'beginner'], 2, 1, 'slider'), // 51%
  level(['easy', 'easy', 'easy'], 2, 1, 'early'), // 42%
  level(['easy', 'steady', 'steady'], 3, 1, 'zero'), // 40%
  level(['steady', 'steady', 'steady'], 3, 1, 'bid3'), // 39%
  level(['easy', 'steady', 'steady', 'steady'], 3, 1, 'slider'), // 34%
  level(['steady', 'steady', 'steady', 'steady'], 3, 0, 'zero'), // 32%
  level(['steady', 'steady', 'medium'], 3, 1, 'bid3'), // 28%
  level(['medium', 'medium', 'medium'], 3, 1, 'zero'), // 24%
  level(['steady', 'steady', 'hard'], 3, 1, 'slider'), // 22%
  level(['steady', 'medium', 'medium', 'hard'], 4, 1, 'early'), // 16%
  level(['medium', 'medium', 'hard'], 4, 1, 'bid3'), // 16%
  level(['sharp', 'sharp', 'hard'], 4, 1, 'slider'), // 12%
  level(['medium', 'medium', 'hard', 'hard'], 4, 1, 'zero'), // 10%
  level(['sharp', 'sharp', 'sharp', 'hard'], 4, 0, 'bid3'), // 10%
  level(['hard', 'hard', 'hard'], 5, 1, 'bid4'), // 8%
  level(['hard', 'hard', 'hard', 'hard'], 5, 1, 'heart'), // 8%
  level(['hard', 'hard', 'hard', 'hard', 'hard'], 5, 0, 'zero'), // 6%
  level(['hard', 'hard', 'hard', 'hard', 'hard', 'hard'], 5, 0, 'bid3') // 5%
];

/** The stars, added together to say which someone has. All three need a win. */
export const STAR = { win: 1, clean: 2, challenge: 4 } as const;
export const ALL_STARS = STAR.win + STAR.clean + STAR.challenge;

export const CHALLENGE_TEXT: Record<Challenge, string> = {
  bid2: 'Make a bid of 2 or more',
  bid3: 'Make a bid of 3 or more',
  bid4: 'Make a bid of 4 or more',
  zero: 'Make a bid of 0',
  slider: 'Get a slider',
  early: 'Win your tricks early: bid 2, win 2 of the first 3',
  heart: 'Make a bid by winning the last trick with a heart'
};

/** What to do for each of a level's stars. */
export function goalsOf(number: number): { star: number; text: string }[] {
  const { misses, challenge } = LEVELS[number - 1];
  return [
    { star: STAR.win, text: 'Win' },
    { star: STAR.clean, text: misses === 0 ? 'Make every bid' : `Miss ${misses} ${misses === 1 ? 'bid' : 'bids'} at most` },
    { star: STAR.challenge, text: CHALLENGE_TEXT[challenge] }
  ];
}

/** How someone did over a whole game. */
export type LadderGame = {
  won: boolean;
  rounds: number;
  roundsMade: number;
  zeroBidsMade: number;
  sliders: number;
  earlyRounds: number;
  lastHearts: number;
  /** The highest bid they made. */
  bestMade: number;
};

const DONE: Record<Challenge, (g: LadderGame) => boolean> = {
  bid2: (g) => g.bestMade >= 2,
  bid3: (g) => g.bestMade >= 3,
  bid4: (g) => g.bestMade >= 4,
  zero: (g) => g.zeroBidsMade > 0,
  slider: (g) => g.sliders > 0,
  early: (g) => g.earlyRounds > 0,
  heart: (g) => g.lastHearts > 0
};

/** The stars a finished game earns. */
export function starsFor(number: number, game: LadderGame): number {
  if (!game.won) return 0;
  const { misses, challenge } = LEVELS[number - 1];
  return STAR.win + (game.rounds - game.roundsMade <= misses ? STAR.clean : 0) + (DONE[challenge](game) ? STAR.challenge : 0);
}

export const isLevel = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= LEVELS.length;

/** Someone's stars on each level, in order (0 or missing: none yet). */
export type LadderStars = number[];
export const hasStar = (stars: number | undefined, star: number): boolean => ((stars ?? 0) & star) !== 0;
export const countStars = (all: LadderStars): number => all.reduce((n, s) => n + [STAR.win, STAR.clean, STAR.challenge].filter((star) => hasStar(s, star)).length, 0);
/** The level they're on: the one after the highest they've beaten (the last one stays the last). */
export function levelReached(all: LadderStars): number {
  let beaten = 0;
  all.forEach((s, i) => hasStar(s, STAR.win) && (beaten = i + 1));
  return Math.min(beaten + 1, LEVELS.length);
}
/** Both lots of stars together: once earned, a star is kept. */
export const addStars = (a: LadderStars, b: LadderStars): LadderStars =>
  Array.from({ length: Math.min(LEVELS.length, Math.max(a.length, b.length)) }, (_, i) => ((a[i] ?? 0) | (b[i] ?? 0)) & ALL_STARS);

/** The nearest of the three ordinary difficulties, for the stats. */
export function difficultyOf({ computers }: Level): BotDifficulty {
  const average = computers.reduce((sum, skill) => sum + BOT_SKILLS.indexOf(skill), 0) / computers.length;
  return average < 2.5 ? 'easy' : average < 3.75 ? 'medium' : 'hard';
}
