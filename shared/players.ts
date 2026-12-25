// Player helpers shared by the server and the client.
import type { Player } from './types.ts';
import { AvatarChoice } from './types.ts';

/** The shared family table. */
export const FAMILY_ROOM_ID = 'familyroom';
const PRACTICE_PREFIX = 'practice-';

/** Each device gets its own private practice table, keyed by its player id. */
export function practiceRoomId(playerId: string): string {
  return `${PRACTICE_PREFIX}${playerId}`;
}

export function isPracticeRoomId(roomId: string): boolean {
  return roomId.startsWith(PRACTICE_PREFIX);
}

/** Taking part in the game: a family member (a built-in face or their own profile), a guest, or a computer player. */
export function isSeated(player: Player): boolean {
  return !!player.isBot || !!player.guestName || !!player.profile || player.selectedAvatar !== AvatarChoice.UNDEFINED;
}

/** A family member's name, from their face (e.g. 'afroditi' -> 'Afroditi'). */
export function familyName(avatar: AvatarChoice): string {
  return avatar.charAt(0).toUpperCase() + avatar.slice(1);
}

/** "Player 3" for a computer player, the typed name for a guest, otherwise the family member's name. */
export function displayName(player: Player | undefined): string {
  if (!player) return 'Player';
  if (player.isBot) return player.botName ?? 'Player';
  if (player.guestName) return player.guestName;
  if (player.profile) return player.profile.name;
  if (player.selectedAvatar === AvatarChoice.UNDEFINED) return 'A player';
  return familyName(player.selectedAvatar);
}

/** Gives up whatever seat they had: they're in the room, but not taking part. */
export function clearSeat(player: Player): void {
  player.selectedAvatar = AvatarChoice.UNDEFINED;
  player.guestName = undefined;
  player.profile = undefined;
  player.picture = undefined;
}

/** Ids of profiles and pictures are random (uuids), so they can't be guessed. */
export function isRandomId(id: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(id);
}

export function isFamilyFace(key: unknown): key is AvatarChoice {
  return key !== AvatarChoice.UNDEFINED && (Object.values(AvatarChoice) as unknown[]).includes(key);
}

const PROFILE_PREFIX = 'profile:';
/** How someone with their own profile appears in stats (built-in faces are just 'brad'). */
export function profileKey(id: string): string {
  return `${PROFILE_PREFIX}${id}`;
}
/** The profile id in a stats key, or null if it isn't one. */
export function profileIdOf(key: string): string | null {
  const id = key.startsWith(PROFILE_PREFIX) ? key.slice(PROFILE_PREFIX.length) : null;
  return isRandomId(id) ? id : null;
}

/** Who a player is in the stats. */
export const statsKeyOfPlayer = (p: Player): string =>
  p.isBot ? `bot:${p.botName}` : p.guestName ? `guest:${p.guestName.toLowerCase()}` : p.profile ? profileKey(p.profile.id) : p.selectedAvatar;

export const MAX_GUEST_NAME_LENGTH = 16;

/**
 * Tidies a name someone typed for themselves (a guest, or a new profile): trims and squashes spaces. Returns null unless it's 1–16 letters,
 * numbers, spaces, apostrophes, dots or hyphens, starting with a letter or number, and isn't a
 * family member's name or a computer player's "Player N" (so nobody is mistaken for them).
 */
export function cleanGuestName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name || name.length > MAX_GUEST_NAME_LENGTH) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '’.-]*$/u.test(name)) return null;
  if (/^player ?\d+$/i.test(name)) return null;
  const familyNames = Object.values(AvatarChoice).filter((a) => a !== AvatarChoice.UNDEFINED);
  if (familyNames.some((a) => a === name.toLowerCase())) return null;
  return name;
}

/** The lowest free "Player N" (N >= 2; the human you're playing as is Player 1). */
export function nextBotName(players: Player[]): string {
  const used = new Set(players.filter((p) => p.isBot).map((p) => p.botName));
  let n = 2;
  while (used.has(`Player ${n}`)) n++;
  return `Player ${n}`;
}
