import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvatarChoice, type GameState } from '../../shared/types';
import { parseDeviceGame, type GameRecord } from '../../shared/stats';
import { legalFor } from './testPlayer';
import { createOfflineEngine, type OfflineEngine } from './engine';
import { hasGameInProgress, offlineRoomId, parseSaved, setupForLevel, setupForRun, type SoloSetup } from './saved';
import { CHARMS, type CharmId, type RunRecord } from '../../shared/run';
import { LEVELS } from '../../shared/ladder';

const FAST = { startCountdownMs: 5, botThinkMs: 0, bossIntroMs: 0, trickPauseMs: 0, roundSummaryMs: 0 };

/** A device playing offline: keeps the latest table it was shown, and plays its own turns. */
class Device {
  state?: GameState;
  saved: string | null = null;
  finished: GameRecord[] = [];
  runs: RunRecord[] = [];
  errors: string[] = [];
  roomId = '';
  engine!: OfflineEngine;
  private life = 0;

  constructor(private timings: Parameters<typeof createOfflineEngine>[0]['timings'] = FAST, private setup?: SoloSetup) {
    this.open();
  }

  /** Opens the app: a brand new engine with nothing but what was saved. */
  open() {
    const life = ++this.life;
    const saved = parseSaved(this.saved);
    this.roomId = offlineRoomId(saved);
    this.engine = createOfflineEngine({
      saved,
      setup: this.setup,
      timings: this.timings,
      send: (event, data) => {
        if (life !== this.life) return; // the app has been closed since
        if (event === 'state_updated') this.state = data as GameState;
        else if (event === 'room_changed') {
          this.roomId = (data as { roomId: string }).roomId;
          this.join();
        } else if (event.endsWith('_error')) this.errors.push((data as { message: string }).message);
      },
      save: (json) => {
        if (life !== this.life) return;
        this.saved = json;
      },
      finished: (game) => life === this.life && (game.kind === 'run' ? this.runs.push(game) : this.finished.push(game))
    });
    this.join();
  }
  /** The phone closes the app without warning. */
  kill() {
    this.life++;
    this.engine.pause();
  }
  join() {
    this.engine.receive('join_lobby', { roomId: this.roomId, token: 'whatever-token' });
  }
  send(event: string, data: object = {}) {
    this.engine.receive(event, { roomId: this.roomId, ...data });
  }
  get me() {
    return this.state?.players.find((p) => p.playerId === this.state?.viewerId);
  }
  /** Takes our turn if it's ours. */
  play() {
    const s = this.state;
    if (!s || s.players[s.currentPlayer]?.playerId !== s.viewerId) return;
    const move = legalFor(s);
    if (move && 'bid' in move) this.send('submit_bid', move);
    else if (move) this.send('playCard', move);
  }
  /** Plays on (on the pretend clock) until `done`, allowing up to an hour of game time. */
  async until(what: string, done: () => boolean, ms = 3_600_000) {
    const end = Date.now() + ms;
    while (!done()) {
      if (Date.now() > end) throw new Error(`Timed out waiting for ${what} (${this.state?.state})`);
      this.play();
      await vi.advanceTimersByTimeAsync(20);
    }
  }
  async start(points = 1) {
    this.send('select_avatar', { avatarChoice: AvatarChoice.BRAD });
    this.send('set_winning_score', { winningScore: points });
    this.send('set_bot_difficulty', { difficulty: 'easy' });
    this.send('start_game');
    await this.until('the first deal', () => this.state?.state === 'bidding');
  }
}

describe('offline play', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('opens with opponents waiting, and never shows their cards', async () => {
    const d = new Device();
    expect(d.state?.players.filter((p) => p.isBot)).toHaveLength(3);
    await d.start();
    expect(d.me?.hand).toHaveLength(7);
    expect(d.me?.hand.every((c) => c.card.suit !== 'hidden')).toBe(true);
    const others = d.state!.players.filter((p) => p.playerId !== d.state!.viewerId);
    expect(others.flatMap((p) => p.hand).every((c) => c.card.suit === 'hidden')).toBe(true);
    d.kill();
  });

  it('plays a whole game, which counts as practice in the stats', async () => {
    const d = new Device();
    await d.start(2);
    await d.until('a winner', () => d.state?.state === 'winner');
    expect(d.errors).toEqual([]);
    expect(d.finished).toHaveLength(1);
    expect(d.finished[0]).toMatchObject({ kind: 'practice', winningScore: 2, botDifficulty: 'easy' });
    expect(d.finished[0].players.find((p) => p.key === 'brad')?.bidCounts.reduce((a, b) => a + b)).toBe(d.finished[0].rounds);
    expect(parseDeviceGame(JSON.parse(JSON.stringify(d.finished[0])), Date.now())).toEqual(d.finished[0]); // the stats API takes it as it is

    // Straight into another one, then back to the lobby with the same table.
    d.send('rematch_game');
    await d.until('a rematch', () => d.state?.state === 'bidding');
    d.send('cancel_game');
    await d.until('the lobby', () => d.state?.state === 'lobby');
    expect(d.me?.selectedAvatar).toBe(AvatarChoice.BRAD);
    expect(d.state?.players.filter((p) => p.isBot)).toHaveLength(3);
    d.kill();
  });

  it('carries on from the same place however often the app is closed', async () => {
    const d = new Device();
    await d.start(4);
    const stages = new Set<string>();
    let restarts = 0;
    let seen = '';
    const table = (s: GameState) => ({
      state: s.state, round: s.roundNumber, turn: s.currentPlayer, scores: s.scoreboard, trick: s.currentTrick,
      hands: s.players.map((p) => p.hand), bids: s.players.map((p) => p.bid), won: s.players.map((p) => p.tricksWon)
    });
    await d.until(
      'a winner',
      () => {
        if (d.state?.state === 'winner') return true;
        const before = d.state!;
        const now = JSON.stringify(table(before));
        if (now !== seen) {
          // Something changed: close the app right there and open it again.
          seen = now;
          const full = before.state === 'tricks' && before.currentTrick.length === before.players.length;
          stages.add(full ? 'trick on the table' : before.state);
          d.kill();
          expect(hasGameInProgress(parseSaved(d.saved))).toBe(true);
          d.open();
          restarts++;
          expect(table(d.state!)).toEqual(table(before));
        }
        return false;
      }
    );
    expect(restarts).toBeGreaterThan(100);
    expect([...stages].sort()).toEqual(['bidding', 'round_end', 'trick on the table', 'tricks']);
    // Nothing was lost from the stats either.
    const [game] = d.finished;
    expect(d.finished).toHaveLength(1);
    expect(game.players.map((p) => p.bidCounts.reduce((a, b) => a + b))).toEqual(game.players.map(() => game.rounds));
    expect(game.players.reduce((sum, p) => sum + p.tricksTotal, 0)).toBe(game.rounds * 7);
    // Closed on the result screen: it's still there, and isn't counted twice.
    d.kill();
    d.open();
    expect(d.state?.state).toBe('winner');
    expect(hasGameInProgress(parseSaved(d.saved))).toBe(false);
    expect(d.finished).toHaveLength(1);
    d.kill();
  });

  it('stands still while the app is put away', async () => {
    const d = new Device({ ...FAST, roundSummaryMs: 200 });
    await d.start(5);
    await d.until('the round scores', () => d.state?.state === 'round_end' || d.state?.state === 'winner');
    d.engine.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(d.state?.state).toBe('round_end');
    d.engine.resume();
    await d.until('the next round', () => d.state?.roundNumber === 2);
    d.kill();
  });

  it('plays a ladder level: its own computer players, and stars that survive closing the app', async () => {
    const d = new Device(FAST, setupForLevel(5, 'normal'));
    d.send('select_avatar', { avatarChoice: AvatarChoice.BRAD });
    d.send('start_game');
    await d.until('the first deal', () => d.state?.state === 'bidding');
    d.kill();
    d.open();
    expect(d.state).toMatchObject({ winningScore: LEVELS[4].winningScore, ladder: { level: 5 } });
    expect(d.state!.players.filter((p) => p.isBot).map((p) => p.botSkill)).toEqual(LEVELS[4].computers);
    await d.until('a winner', () => d.state?.state === 'winner');
    const [game] = d.finished;
    const won = game.winnerKey === 'brad';
    expect(game).toMatchObject({ kind: 'practice', botDifficulty: 'easy', ladder: { level: 5 } });
    expect(game.ladder!.stars > 0).toBe(won);
    expect(parseDeviceGame(JSON.parse(JSON.stringify(game)), Date.now())).toEqual(game);
    d.kill();
    d.open();
    expect(d.state?.ladder).toEqual(game.ladder);
    d.send('rematch_game');
    await d.until('another go', () => d.state?.state === 'bidding');
    expect(d.state?.ladder).toEqual({ level: 5 });
    d.kill();
  });

  it('plays a run to the end, however often the app is closed, picking and using charms on the way', async () => {
    const stages = new Set<string>();
    const used = new Set<string>();
    let restarts = 0;
    for (let go = 0; go < 6; go++) {
      const d = new Device(FAST, setupForRun('normal'));
      d.send('select_avatar', { avatarChoice: AvatarChoice.BRAD });
      d.send('start_game');
      await d.until('the first deal', () => d.state?.state === 'bidding');
      let seen = '';
      const table = ({ serverNow: _now, roundEndsAt: _ends, ...s }: GameState) => ({ ...s, players: s.players.map(({ disconnected: _d, ...p }) => p) });
      await d.until('the end of the run', () => {
        const s = d.state!;
        if (s.state === 'winner') return true;
        if (s.run!.offer) {
          const full = s.run!.charms.length === 2;
          d.send('next_round'); // not until something's been picked
          expect(d.state!.state).toBe('round_end');
          stages.add(full ? 'swapping a charm' : 'picking a charm');
        }
        const now = JSON.stringify(table(s));
        if (now !== seen) {
          seen = now;
          stages.add(s.run!.boss ? `boss ${s.state}` : s.state);
          d.kill();
          expect(hasGameInProgress(parseSaved(d.saved))).toBe(true);
          d.open();
          restarts++;
          expect(table(d.state!)).toEqual(table(s));
        }
        if (s.run!.offer) d.send('pick_charm', { charm: s.run!.offer[0], drop: s.run!.charms[0]?.id });
        // Use whatever can be used.
        for (const c of d.state!.run!.charms) {
          if (c.used || !('play' in CHARMS[c.id])) continue;
          const id: CharmId = c.id;
          const mine = d.me!;
          d.send('use_charm', { charm: id, cardId: mine.hand.find((x) => x.card.suit !== 'hidden')?.card.id, bid: (mine.bid ?? 0) + (d.state!.barred?.some((b) => b.bid === (mine.bid ?? 0) + 1) ? -1 : 1) });
          if (d.state!.run!.charms.find((x) => x.id === id)?.used) used.add(id);
        }
        return false;
      });
      expect(d.errors).toEqual([]);
      expect(d.finished).toEqual([]); // not an ordinary practice game
      expect(d.runs).toHaveLength(1);
      expect(d.runs[0]).toMatchObject({ kind: 'run', hands: d.state!.roundNumber, player: { key: 'brad', kind: 'family', name: 'Brad' } });
      expect(d.state!.run!.lives).toBe(0);
      expect(hasGameInProgress(parseSaved(d.saved))).toBe(false);
      d.send('rematch_game');
      expect(d.state).toMatchObject({ state: 'bidding', roundNumber: 1, run: { lives: 3, charms: [] } });
      expect(d.state!.players).toHaveLength(4);
      d.kill();
    }
    expect(restarts).toBeGreaterThan(100);
    expect([...stages]).toEqual(expect.arrayContaining(['bidding', 'tricks', 'round_end', 'picking a charm']));
    expect(used.size).toBeGreaterThan(0);
  }, 60_000);

  it('counts a run given up part-way, by the hands finished', async () => {
    const d = new Device(FAST, setupForRun('normal'));
    d.send('select_avatar', { avatarChoice: AvatarChoice.BRAD });
    d.send('start_game');
    await d.until('hand 2', () => d.state?.state === 'bidding' && d.state.roundNumber === 2);
    d.send('cancel_game');
    expect(d.runs.map((r) => r.hands)).toEqual([1]);
    d.kill();
  });

  it('ignores a damaged or foreign save and starts afresh', () => {
    for (const bad of [null, '', '{oops', '{"version":2}', '{"version":1,"rooms":[{"roomId":"elsewhere","players":[]}],"roundLogs":[],"tallies":[]}']) {
      expect(parseSaved(bad)).toBeNull();
    }
  });
});
