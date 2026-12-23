// Who uses this device. Remembered, so opening the game takes you straight to the table.
import { writable, get } from 'svelte/store';
import { AvatarChoice, type GameState, type Player } from '../../shared/types';
import { familyName, isFamilyFace, profileKey } from '../../shared/players';
import { socket } from '../socket';
import { profiles, profilesFresh } from './profiles';

export type Me =
  | { kind: 'family'; avatar: AvatarChoice }
  | { kind: 'profile'; id: string; name: string; picture?: string }
  | { kind: 'guest'; name: string };

const KEY = 'boa_whist_me';
/** Guests are visiting: a refresh keeps them, but the device goes back to its owner next time it's opened. */
const GUEST_KEY = 'boa_whist_guest';
/** Where the last face you picked was kept before there were profiles. */
const OLD_COOKIE = 'preferredAvatarChoice';

function load(): Me | null {
  try {
    const guest = sessionStorage.getItem(GUEST_KEY);
    if (guest) return { kind: 'guest', name: guest };
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Me | null;
    if (saved?.kind === 'family' && isFamilyFace(saved.avatar)) return { kind: 'family', avatar: saved.avatar };
    if (saved?.kind === 'profile' && saved.id && saved.name) return saved;
  } catch {
    /* nothing saved, or storage blocked */
  }
  const old = document.cookie.split('; ').find((c) => c.startsWith(`${OLD_COOKIE}=`))?.slice(OLD_COOKIE.length + 1);
  return isFamilyFace(old) ? { kind: 'family', avatar: old } : null;
}

export const me = writable<Me | null>(typeof document === 'undefined' ? null : load());
me.subscribe((who) => {
  try {
    if (who?.kind === 'guest') return sessionStorage.setItem(GUEST_KEY, who.name);
    sessionStorage.removeItem(GUEST_KEY);
    if (who) localStorage.setItem(KEY, JSON.stringify(who));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: remembered until the page closes */
  }
});

/** Chose to sit out: don't sit down automatically until they ask to (or the app is opened again). */
export const sittingOut = writable(false);

export const nameOfMe = (who: Me): string => (who.kind === 'family' ? familyName(who.avatar) : who.name);

/** Who they are in the stats. */
export const statsKeyOf = (who: Me): string => (who.kind === 'family' ? who.avatar : who.kind === 'profile' ? profileKey(who.id) : `guest:${who.name.toLowerCase()}`);

/** Who someone at the table is, in the same form. */
export function asMe(player: Player): Me | null {
  if (player.isBot) return null;
  if (player.guestName) return { kind: 'guest', name: player.guestName };
  if (player.profile) return { kind: 'profile', ...player.profile, picture: player.picture };
  return isFamilyFace(player.selectedAvatar) ? { kind: 'family', avatar: player.selectedAvatar } : null;
}

/** The other way round: this person sitting at a table (with no `who`, someone who hasn't sat down). */
export const asPlayer = (who: Me | null, playerId: string): Player => ({
  playerId,
  hand: [],
  tricksWon: 0,
  selectedAvatar: who?.kind === 'family' ? who.avatar : AvatarChoice.UNDEFINED,
  guestName: who?.kind === 'guest' ? who.name : undefined,
  profile: who?.kind === 'profile' ? { id: who.id, name: who.name } : undefined,
  picture: who?.kind === 'profile' ? who.picture : undefined
});

/** The same person, whatever their name and photo are now. */
export function samePerson(a: Me | null, b: Me | null): boolean {
  if (a?.kind === 'family' && b?.kind === 'family') return a.avatar === b.avatar;
  if (a?.kind === 'profile' && b?.kind === 'profile') return a.id === b.id;
  return a?.kind === 'guest' && b?.kind === 'guest' && a.name === b.name;
}
const nameAndPhoto = (who: Me) => `${nameOfMe(who)}|${'picture' in who ? (who.picture ?? '') : ''}`;
/** The same person, looking the same. */
export const looksSame = (a: Me | null, b: Me | null) => !!a && !!b && samePerson(a, b) && nameAndPhoto(a) === nameAndPhoto(b);

/** Is this person already at the table on another device? */
export function isElsewhere(who: Me, state: GameState | undefined): boolean {
  return !!state?.players.some((p) => p.playerId !== state.viewerId && samePerson(asMe(p), who));
}

export function sitDown(roomId: string, who: Me): void {
  if (who.kind === 'family') socket.emit('select_avatar', { roomId, avatarChoice: who.avatar });
  else if (who.kind === 'profile') socket.emit('join_as_profile', { roomId, id: who.id, name: who.name, picture: who.picture });
  else socket.emit('join_as_guest', { roomId, name: who.name });
}
export function standUp(roomId: string): void {
  socket.emit('select_avatar', { roomId, avatarChoice: AvatarChoice.UNDEFINED });
}

// Changed on another device? Use the new name and photo here too.
profiles.subscribe((list) => {
  const who = get(me);
  if (who?.kind !== 'profile' || !get(profilesFresh)) return;
  const profile = list.find((p) => p.id === who.id);
  if (!profile) return me.set(null); // deleted
  const now: Me = { ...who, name: profile.name, picture: profile.picture ?? undefined };
  if (!looksSame(who, now)) me.set(now);
});
