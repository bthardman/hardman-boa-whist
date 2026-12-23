import { describe, expect, it } from 'vitest';
import { ALL_STARS, LEVELS, STAR, addStars, countStars, difficultyOf, goalsOf, levelReached, starsFor, type LadderGame } from './ladder';
import { BOT_SKILLS, MAX_PLAYERS } from './types';
import { playRound } from '../server/bot/selfplay';
import { makeRng } from '../server/bot/simulate';
import { naturalBidder, strategyFor } from '../server/bot/strategies';

const game = (extra: Partial<LadderGame> = {}): LadderGame => ({ won: true, rounds: 5, roundsMade: 3, zeroBidsMade: 0, sliders: 0, earlyRounds: 0, lastHearts: 0, bestMade: 1, ...extra });

describe('the practice ladder', () => {
  it('has levels that can all be played, with three goals each', () => {
    expect(LEVELS).toHaveLength(20);
    LEVELS.forEach((level, i) => {
      expect(level.computers.length).toBeGreaterThanOrEqual(2);
      expect(level.computers.length).toBeLessThan(MAX_PLAYERS);
      expect(level.winningScore).toBeLessThanOrEqual(5);
      expect(goalsOf(i + 1).map((g) => g.star)).toEqual([STAR.win, STAR.clean, STAR.challenge]);
    });
    expect([1, 10, 20].map((n) => difficultyOf(LEVELS[n - 1]))).toEqual(['easy', 'medium', 'hard']);
  });

  it('gives stars for winning, missing few bids and the challenge, but only with a win', () => {
    expect(starsFor(1, game())).toBe(STAR.win); // missed 2 (1 allowed), nothing higher than a 1
    expect(starsFor(1, game({ roundsMade: 4 }))).toBe(STAR.win + STAR.clean);
    expect(starsFor(1, game({ bestMade: 2 }))).toBe(STAR.win + STAR.challenge);
    expect(starsFor(1, game({ roundsMade: 5, bestMade: 3 }))).toBe(ALL_STARS);
    expect(starsFor(1, game({ won: false, roundsMade: 5, bestMade: 3 }))).toBe(0);
    expect(starsFor(3, game({ sliders: 1 }))).toBe(STAR.win + STAR.challenge);
    expect(starsFor(8, game({ roundsMade: 4, zeroBidsMade: 1 }))).toBe(STAR.win + STAR.challenge); // level 8 allows no misses
  });

  it('keeps every star once earned, and moves on after a win', () => {
    expect(levelReached([])).toBe(1);
    const stars = addStars([STAR.win], [STAR.win + STAR.challenge, STAR.win]);
    expect(stars).toEqual([STAR.win + STAR.challenge, STAR.win]);
    expect(countStars(stars)).toBe(3);
    expect(levelReached(stars)).toBe(3);
    expect(levelReached(new Array(20).fill(1))).toBe(20);
  });

  it('has computers who make more of their bids with each step up', () => {
    // Two groups apart, so luck in a small sample can't upset the order.
    const made = (skill: (typeof BOT_SKILLS)[number]) => {
      const rng = makeRng(5);
      let hits = 0;
      for (let r = 0; r < 240; r++) hits += Number(playRound([strategyFor(skill, 20), naturalBidder, naturalBidder, naturalBidder], rng, r % 4).hit[0]);
      return hits / 240;
    };
    const [beginner, , steady, , , hard] = BOT_SKILLS.map((s) => (s === 'easy' || s === 'medium' || s === 'sharp' ? 0 : made(s)));
    expect(steady).toBeGreaterThan(beginner);
    expect(hard).toBeGreaterThan(steady);
  }, 30_000);
});
