// Stats storage in Cloudflare D1 (SQLite), used by the Pages Functions in functions/api.
// Kept separate from the functions so it can be tested locally against an in-memory SQLite.
import {
  BID_SLOTS,
  COMPARED_STATS,
  parseTableSettings,
  type ComparedStat,
  type GameKind,
  type GameRecord,
  type HeadToHead,
  type PersonStats,
  type PersonSummary,
  type RecentGame,
  type StatsResponse,
  type TableSettings
} from '../shared/stats.ts';
import { addStars } from '../shared/ladder.ts';
import type { RunRecord } from '../shared/run.ts';

/** The parts of Cloudflare's D1 API this module uses. */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}
export interface D1Like {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown[]>;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    ended_at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    winning_score INTEGER NOT NULL,
    rounds INTEGER NOT NULL,
    bot_difficulty TEXT,
    winner_key TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS game_players (
    game_id TEXT NOT NULL,
    seat INTEGER NOT NULL,
    player_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    score INTEGER NOT NULL,
    place INTEGER NOT NULL,
    rounds_made INTEGER NOT NULL,
    zero_bids INTEGER NOT NULL,
    zero_bids_made INTEGER NOT NULL,
    bid_total INTEGER NOT NULL,
    tricks_total INTEGER NOT NULL,
    PRIMARY KEY (game_id, seat)
  )`,
  `CREATE INDEX IF NOT EXISTS game_players_by_key ON game_players (player_key)`,
  `CREATE INDEX IF NOT EXISTS games_by_end ON games (ended_at)`,
  `CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    ended_at INTEGER NOT NULL,
    player_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    hands INTEGER NOT NULL,
    bosses INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS table_settings (
    id TEXT PRIMARY KEY,
    winning_score INTEGER NOT NULL,
    game_speed TEXT NOT NULL,
    bot_difficulty TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`
];

/** Columns added after the first release: added to an existing database the first time it's used. */
const ADDED_COLUMNS = [
  `ALTER TABLE game_players ADD COLUMN sliders INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE game_players ADD COLUMN early_rounds INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE game_players ADD COLUMN last_hearts INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE game_players ADD COLUMN high_bids INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE game_players ADD COLUMN bid_counts TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE games ADD COLUMN ladder_level INTEGER`,
  `ALTER TABLE games ADD COLUMN ladder_stars INTEGER`
];

/** Creates the tables on first use (once per database connection object). */
const ready = new WeakSet<object>();
export async function ensureSchema(db: D1Like): Promise<void> {
  if (ready.has(db)) return;
  for (const sql of SCHEMA) await db.prepare(sql).run();
  for (const sql of ADDED_COLUMNS) {
    try {
      await db.prepare(sql).run();
    } catch (err) {
      if (!/duplicate column/i.test(String((err as Error)?.message ?? err))) throw err;
    }
  }
  ready.add(db);
}

/** Stores a finished game. Storing the same game twice (a retried report) changes nothing. */
export async function insertGame(db: D1Like, game: GameRecord): Promise<void> {
  await ensureSchema(db);
  await db.batch(insertStatements(db, game));
}

function insertStatements(db: D1Like, game: GameRecord): D1Statement[] {
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO games (id, ended_at, kind, winning_score, rounds, bot_difficulty, winner_key, ladder_level, ladder_stars)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(game.id, game.endedAt, game.kind, game.winningScore, game.rounds, game.botDifficulty, game.winnerKey, game.ladder?.level ?? null, game.ladder?.stars ?? null),
    ...game.players.map((p) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO game_players
             (game_id, seat, player_key, kind, name, score, place, rounds_made, zero_bids, zero_bids_made, bid_total, tricks_total,
              sliders, early_rounds, last_hearts, high_bids, bid_counts)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          game.id, p.seat, p.key, p.kind, p.name, p.score, p.place, p.roundsMade, p.zeroBids, p.zeroBidsMade, p.bidTotal, p.tricksTotal,
          p.sliders, p.earlyRounds, p.lastHearts, p.highBids, p.bidCounts.join(',')
        )
    )
  ];
}

/** Far more than anyone plays in 30 days; only there to stop somebody filling the database. */
const MAX_GAMES_A_MONTH = { local: 300, practice: 1000 };

/**
 * Stores a game sent straight from someone's phone. Sending the same scoresheet game again replaces
 * it, so a correction made after the game was won is kept; nothing else can be changed this way.
 */
export async function saveDeviceGame(db: D1Like, game: GameRecord): Promise<'saved' | 'not-allowed' | 'full'> {
  if (game.kind === 'family') return 'not-allowed';
  await ensureSchema(db);
  const existing = await db.prepare(`SELECT kind FROM games WHERE id = ?`).bind(game.id).all<{ kind: GameKind }>();
  if (existing.results.length) {
    if (existing.results[0].kind !== game.kind) return 'not-allowed';
    if (game.kind === 'practice') return 'saved'; // already have it: the first answer got lost on the way back
  } else {
    const since = Date.now() - 30 * 24 * 3600_000;
    const count = await db.prepare(`SELECT COUNT(*) AS n FROM games WHERE kind = ? AND ended_at > ?`).bind(game.kind, since).all<{ n: number }>();
    if (Number(count.results[0]?.n) >= MAX_GAMES_A_MONTH[game.kind]) return 'full';
  }
  await db.batch([
    db.prepare(`DELETE FROM game_players WHERE game_id = ?`).bind(game.id),
    db.prepare(`DELETE FROM games WHERE id = ?`).bind(game.id),
    ...insertStatements(db, game)
  ]);
  return 'saved';
}

/** Stores a finished run. One it already has is left alone. */
export async function saveRun(db: D1Like, run: RunRecord): Promise<'saved' | 'full'> {
  await ensureSchema(db);
  const since = Date.now() - 30 * 24 * 3600_000;
  const count = await db.prepare(`SELECT COUNT(*) AS n FROM runs WHERE ended_at > ? AND id <> ?`).bind(since, run.id).all<{ n: number }>();
  if (Number(count.results[0]?.n) >= MAX_GAMES_A_MONTH.practice) return 'full';
  await db
    .prepare(`INSERT OR IGNORE INTO runs (id, ended_at, player_key, kind, name, hands, bosses) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(run.id, run.endedAt, run.player.key, run.player.kind, run.player.name, run.hands, run.bosses)
    .run();
  return 'saved';
}

type TotalsRow = {
  player_key: string;
  kind: GameKind;
  games: number;
  wins: number;
  rounds: number;
  rounds_made: number;
  bid_total: number;
  zero_bids: number;
  zero_bids_made: number;
  points: number;
  sliders: number;
  early_rounds: number;
  last_hearts: number;
  high_bids: number;
};

/**
 * Everyone's stats (family members only: guests and computer players appear in the history but
 * don't get stats), split into online family games, in-person games and practice, plus the most recent games.
 */
export async function readStats(db: D1Like, recentLimit = 20): Promise<StatsResponse> {
  await ensureSchema(db);
  const totals = await db
    .prepare(
      `SELECT p.player_key, g.kind,
         COUNT(*) AS games,
         SUM(CASE WHEN p.place = 1 THEN 1 ELSE 0 END) AS wins,
         SUM(g.rounds) AS rounds,
         SUM(p.rounds_made) AS rounds_made,
         SUM(p.bid_total) AS bid_total,
         SUM(p.zero_bids) AS zero_bids,
         SUM(p.zero_bids_made) AS zero_bids_made,
         SUM(p.score) AS points,
         SUM(p.sliders) AS sliders,
         SUM(p.early_rounds) AS early_rounds,
         SUM(p.last_hearts) AS last_hearts,
         SUM(p.high_bids) AS high_bids
       FROM game_players p JOIN games g ON g.id = p.game_id
       WHERE p.kind = 'family'
       GROUP BY p.player_key, g.kind`
    )
    .all<TotalsRow>();

  // Streaks, bid counts, head-to-head and fair shares need everyone's results game by game, in order.
  const results = await db
    .prepare(
      `SELECT p.game_id, p.player_key, p.name, p.kind AS player_kind, g.kind, p.place, p.bid_counts,
         p.sliders, p.early_rounds, p.last_hearts, p.high_bids, p.zero_bids
       FROM game_players p JOIN games g ON g.id = p.game_id
       ORDER BY g.ended_at ASC, p.game_id`
    )
    .all<ResultRow>();

  // Each game's totals of the compared stats, so each person's fair share is that total split by the seats.
  const gameTotals = new Map<string, { seats: number; totals: Record<ComparedStat, number> }>();
  for (const row of results.results) {
    const game = gameTotals.get(row.game_id) ?? { seats: 0, totals: zeroCompared() };
    game.seats++;
    for (const stat of COMPARED_STATS) game.totals[stat] += comparedValue(row, stat);
    gameTotals.set(row.game_id, game);
  }

  const names = new Map<string, string>();
  const streaks = new Map<string, { best: number; current: number }>();
  const bidCounts = new Map<string, number[]>();
  const expected = new Map<string, Record<ComparedStat, number>>();
  const rivalGames = { family: new Map<string, Rival[]>(), local: new Map<string, Rival[]>() };
  for (const row of results.results) {
    if (row.player_kind !== 'family') continue;
    names.set(row.player_key, row.name); // oldest first, so the latest name wins
    const id = `${row.player_key}|${row.kind}`;
    const s = streaks.get(id) ?? { best: 0, current: 0 };
    s.current = row.place === 1 ? s.current + 1 : 0;
    s.best = Math.max(s.best, s.current);
    streaks.set(id, s);

    const counts = bidCounts.get(id) ?? new Array(BID_SLOTS).fill(0);
    (row.bid_counts ?? '').split(',').forEach((n, bid) => {
      if (bid < BID_SLOTS) counts[bid] += Number(n) || 0;
    });
    bidCounts.set(id, counts);

    const game = gameTotals.get(row.game_id)!;
    const share = expected.get(id) ?? zeroCompared();
    for (const stat of COMPARED_STATS) share[stat] += game.totals[stat] / game.seats;
    expected.set(id, share);

    if (row.kind !== 'practice') {
      const seats = rivalGames[row.kind].get(row.game_id) ?? [];
      seats.push({ key: row.player_key, place: Number(row.place) });
      rivalGames[row.kind].set(row.game_id, seats);
    }
  }
  const headToHead = [...tallyHeadToHead('family', rivalGames.family.values()), ...tallyHeadToHead('local', rivalGames.local.values())];

  const people = new Map<string, PersonSummary>();
  for (const row of totals.results) {
    const person = people.get(row.player_key) ?? { key: row.player_key, name: names.get(row.player_key) ?? row.player_key, family: null, practice: null, local: null };
    const streak = streaks.get(`${row.player_key}|${row.kind}`) ?? { best: 0, current: 0 };
    const stats: PersonStats = {
      games: Number(row.games),
      wins: Number(row.wins),
      rounds: Number(row.rounds),
      roundsMade: Number(row.rounds_made),
      bidTotal: Number(row.bid_total),
      zeroBids: Number(row.zero_bids),
      zeroBidsMade: Number(row.zero_bids_made),
      points: Number(row.points),
      bestStreak: streak.best,
      currentStreak: streak.current,
      sliders: Number(row.sliders ?? 0),
      earlyRounds: Number(row.early_rounds ?? 0),
      lastHearts: Number(row.last_hearts ?? 0),
      highBids: Number(row.high_bids ?? 0),
      bidCounts: bidCounts.get(`${row.player_key}|${row.kind}`) ?? new Array(BID_SLOTS).fill(0),
      expected: expected.get(`${row.player_key}|${row.kind}`) ?? zeroCompared()
    };
    person[row.kind] = stats;
    people.set(row.player_key, person);
  }

  // Everyone's stars on the practice ladder: each one is kept once it's been earned.
  const climbs = await db
    .prepare(
      `SELECT DISTINCT p.player_key, g.ladder_level AS level, g.ladder_stars AS stars
       FROM games g JOIN game_players p ON p.game_id = g.id
       WHERE g.ladder_stars > 0 AND p.kind = 'family'`
    )
    .all<{ player_key: string; level: number; stars: number }>();
  for (const { player_key, level, stars } of climbs.results) {
    const person = people.get(player_key);
    if (!person) continue;
    const won: number[] = [];
    won[Number(level) - 1] = Number(stars);
    person.ladder = addStars(person.ladder ?? [], won);
  }

  // The Run: someone may have played nothing else.
  const runs = await db
    .prepare(`SELECT player_key, MAX(name) AS name, MAX(hands) AS best, COUNT(*) AS runs FROM runs WHERE kind = 'family' GROUP BY player_key`)
    .all<{ player_key: string; name: string; best: number; runs: number }>();
  for (const { player_key, name, best, runs: played } of runs.results) {
    const person = people.get(player_key) ?? { key: player_key, name, family: null, practice: null, local: null };
    person.runs = { best: Number(best), runs: Number(played) };
    people.set(player_key, person);
  }

  return {
    people: [...people.values()],
    recent: await readRecent(db, 'family', recentLimit),
    recentPractice: await readRecent(db, 'practice', recentLimit),
    headToHead
  };
}

/** The latest games: with other people (online or in person), or alone against the computer. */
async function readRecent(db: D1Like, which: 'family' | 'practice', limit: number): Promise<RecentGame[]> {
  const games = await db
    .prepare(
      `SELECT id, ended_at, kind, rounds, winning_score, bot_difficulty, winner_key, ladder_level
       FROM games WHERE kind ${which === 'practice' ? '=' : '<>'} 'practice' ORDER BY ended_at DESC LIMIT ?`
    )
    .bind(limit)
    .all<{ id: string; ended_at: number; kind: GameKind; rounds: number; winning_score: number; bot_difficulty: RecentGame['botDifficulty']; winner_key: string; ladder_level: number | null }>();
  const recent: RecentGame[] = games.results.map((g) => ({
    id: g.id,
    endedAt: Number(g.ended_at),
    kind: g.kind,
    rounds: Number(g.rounds),
    winningScore: Number(g.winning_score),
    botDifficulty: g.bot_difficulty ?? null,
    ...(g.ladder_level && { level: Number(g.ladder_level) }),
    winnerKey: g.winner_key,
    players: []
  }));
  if (recent.length) {
    const placeholders = recent.map(() => '?').join(', ');
    const seats = await db
      .prepare(
        `SELECT game_id, player_key, kind, name, score, place FROM game_players
         WHERE game_id IN (${placeholders}) ORDER BY place ASC, seat ASC`
      )
      .bind(...recent.map((g) => g.id))
      .all<{ game_id: string; player_key: string; kind: RecentGame['players'][number]['kind']; name: string; score: number; place: number }>();
    const byId = new Map(recent.map((g) => [g.id, g]));
    for (const s of seats.results) {
      byId.get(s.game_id)?.players.push({ key: s.player_key, kind: s.kind, name: s.name, score: Number(s.score), place: Number(s.place) });
    }
  }

  return recent;
}

type ResultRow = {
  game_id: string;
  name: string;
  player_key: string;
  player_kind: string;
  kind: GameKind;
  place: number;
  bid_counts: string | null;
  sliders: number | null;
  early_rounds: number | null;
  last_hearts: number | null;
  high_bids: number | null;
  zero_bids: number | null;
};

const zeroCompared = (): Record<ComparedStat, number> =>
  Object.fromEntries(COMPARED_STATS.map((s) => [s, 0])) as Record<ComparedStat, number>;

const COLUMN: Record<ComparedStat, keyof ResultRow> = {
  sliders: 'sliders',
  earlyRounds: 'early_rounds',
  lastHearts: 'last_hearts',
  highBids: 'high_bids',
  zeroBids: 'zero_bids'
};
const comparedValue = (row: ResultRow, stat: ComparedStat) => Number(row[COLUMN[stat]] ?? 0);

type Rival = { key: string; place: number };

/** Each pair of family members' record in the games they both played: the higher place wins. */
function tallyHeadToHead(kind: HeadToHead['kind'], games: Iterable<Rival[]>): HeadToHead[] {
  const pairs = new Map<string, HeadToHead>();
  for (const seats of games) {
    for (const x of seats) {
      for (const y of seats) {
        if (x.key >= y.key) continue; // each pair once, in name order
        const id = `${x.key}|${y.key}`;
        const pair = pairs.get(id) ?? { kind, a: x.key, b: y.key, aWins: 0, bWins: 0, ties: 0 };
        if (x.place < y.place) pair.aWins++;
        else if (y.place < x.place) pair.bWins++;
        else pair.ties++;
        pairs.set(id, pair);
      }
    }
  }
  return [...pairs.values()];
}

/** The family table's saved settings, if any have been saved. */
export async function readTableSettings(db: D1Like): Promise<TableSettings | null> {
  await ensureSchema(db);
  const rows = await db
    .prepare(`SELECT winning_score, game_speed, bot_difficulty FROM table_settings WHERE id = 'family'`)
    .all<{ winning_score: number; game_speed: string; bot_difficulty: string }>();
  const row = rows.results[0];
  if (!row) return null;
  return parseTableSettings({ winningScore: Number(row.winning_score), gameSpeed: row.game_speed, botDifficulty: row.bot_difficulty });
}

export async function saveTableSettings(db: D1Like, settings: TableSettings): Promise<void> {
  await ensureSchema(db);
  await db
    .prepare(
      `INSERT INTO table_settings (id, winning_score, game_speed, bot_difficulty, updated_at) VALUES ('family', ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET winning_score = excluded.winning_score, game_speed = excluded.game_speed,
         bot_difficulty = excluded.bot_difficulty, updated_at = excluded.updated_at`
    )
    .bind(settings.winningScore, settings.gameSpeed, settings.botDifficulty, Date.now())
    .run();
}
