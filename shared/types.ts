// shared/types.ts
import type { BarredBid, Run } from './run.ts';

export const AvatarChoice = {
  ANGELA: 'angela',
  AFRODITI: 'afroditi',
  BRAD: 'brad',
  CAROL: 'carol',
  DEREK: 'derek',
  ROWAN: 'rowan',
  TONY: 'tony',
  VANESSA: 'vanessa',
  UNDEFINED: 'undefined'
} as const;

export type AvatarChoice = typeof AvatarChoice[keyof typeof AvatarChoice];

/** 7 cards each from a 52-card deck: more than 7 players would run out of cards. */
export const MAX_PLAYERS = 7;

export type Card = {
  suit: string;
  value: string;
  id: string;
};

export type OwnedCard = { card: Card; playerId: string };

export type Player = {
  selectedAvatar: AvatarChoice; // required, initially UNDEFINED
  hand: OwnedCard[];
  /** Public id, safe to share with every device (derived from the device's secret token on the server). */
  playerId: string;
  /** Server only: never sent to devices. */
  socketId?: string;
  tricksWon: number;
  bid?: number;
  /** Sent to devices instead of the bid, while it's secret (see The Run's bosses). */
  bidHidden?: boolean;
  disconnected?: boolean;
  /** Server only: when this player lost connection (epoch ms). */
  disconnectedAt?: number;
  /** A computer player: played by the server, never has a socket or a family avatar. */
  isBot?: boolean;
  /** "Player 2", "Player 3"… shown instead of an avatar name for bots. */
  botName?: string;
  /** Computer players on the ladder each have their own skill. */
  botSkill?: BotSkill;
  /** A visitor playing under the name they typed (no family face). */
  guestName?: string;
  /** Someone with a profile they made themselves (instead of one of the built-in family faces). */
  profile?: { id: string; name: string };
  /** The photo on the profile they made, if they added one: an id for /api/pictures/<id>. */
  picture?: string;
};

export type State = 'lobby' | 'bidding' | 'tricks' | 'round_end' | 'winner';
export type GameSpeed = 'slow' | 'normal' | 'fast';
export type BotDifficulty = 'easy' | 'medium' | 'hard';
/** How well one computer player plays on the ladder, which needs finer steps, from worst to best. */
export const BOT_SKILLS = ['beginner', 'easy', 'steady', 'medium', 'sharp', 'hard'] as const;
export type BotSkill = (typeof BOT_SKILLS)[number];

/** Quick reactions a player can show at the table (relayed by the server, never free text). */
export const EMOTES = {
  wow: { emoji: '😮', text: 'What a play' },
  slider: { emoji: '😏', text: 'Slider' },
  ouch: { emoji: '😬', text: 'Ouch' },
  haha: { emoji: '😂', text: 'Haha' },
  gotem: { emoji: '😎', text: "Got 'em" },
  incoming: { emoji: '🚀', text: 'Incoming' }
} as const;
export type EmoteId = keyof typeof EMOTES;

export type GameState = {
  roomId: string;
  /** A private solo table (one human plus computer players). */
  isPractice?: boolean;
  players: Player[];
  currentPlayer: number; // player index
  firstPlayer: number; // player index
  currentTrick: OwnedCard[];
  state: State;
  winner?: Player;
  scoreboard: Record<number, number>; // player index -> score
  roundNumber: number; // current round number
  winningScore?: number; // optional: score threshold to win
  gameSpeed?: GameSpeed; // optional: timing speed preference for round flow
  /** How well the computer players play (default medium). */
  botDifficulty?: BotDifficulty;
  /** A practice game on the ladder: which level, and once it's over, the stars it earned (see shared/ladder.ts). */
  ladder?: { level: number; stars?: number };
  /** A practice game that goes on until your lives run out (see shared/run.ts). */
  run?: Run;
  /** Sent to the player in a run: the bids they can't make, and why. */
  barred?: BarredBid[];
  /** Tricks completed this round, in order (public: everyone saw them played). */
  completedTricks?: { winnerId: string; cards: OwnedCard[] }[];
  gameId?: number; // bumped on every new game/reset so stale server timers can be ignored
  roundEndsAt?: number; // epoch ms when the round summary auto-advances
  /** Set while the lobby is counting down to the first deal. */
  startCountdown?: { id: number; durationMs: number; playerIds: string[] };
  /** Epoch ms when an offline player's turn will be played for them. */
  absentTurnDeadline?: number;
  /** Sent to each device: the public id of the player viewing (not in `players` while watching). */
  viewerId?: string;
  /** Sent to each device: the server's clock when the state was sent, so countdowns ignore wrong device clocks. */
  serverNow?: number;
};
