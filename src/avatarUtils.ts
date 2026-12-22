import type { Player } from '../shared/types';
import { displayName, isFamilyFace, profileIdOf } from '../shared/players';
import type { Profile } from '../shared/profiles';
import { getAvatarData } from './avatarData';
import { HEAD_PATH } from './utils/headShape';
import type { AvatarFrame } from './utils/avatarFrame';

/** One background colour per computer player (Player 2, 3, …), so they're easy to tell apart. */
const BOT_COLOURS = ['#c2571a', '#2f855a', '#6b46c1', '#b83280', '#2c7a7b', '#9c6b13', '#c53030'];

export function botColour(botName: string | undefined): string {
  const n = Number(botName?.match(/\d+/)?.[0] ?? 2);
  return BOT_COLOURS[(n - 2 + BOT_COLOURS.length) % BOT_COLOURS.length];
}

/** Computer players get a robot picture in their own colour, never a family member's face. */
export function botAvatarUrl(botName: string | undefined): string {
  const bg = botColour(botName);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><g fill="#f4f8fb"><rect x="57" y="18" width="6" height="14" rx="3"/><circle cx="60" cy="17" r="6"/><rect x="28" y="32" width="64" height="50" rx="16"/><rect x="18" y="48" width="8" height="18" rx="4"/><rect x="94" y="48" width="8" height="18" rx="4"/><path d="M30 120c0-20 13-32 30-32s30 12 30 32z"/></g><g fill="${bg}"><circle cx="47" cy="54" r="7"/><circle cx="73" cy="54" r="7"/><rect x="46" y="68" width="28" height="5" rx="2.5"/></g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** One background colour per guest, picked from their name, so the same name looks the same each time. */
const GUEST_COLOURS = ['#3b5bdb', '#0b7285', '#862e9c', '#d6336c', '#2b8a3e', '#e8590c', '#1971c2'];

const escapeXml = (text: string) => text.replace(/[<>&'"]/g, (ch) => `&#${ch.charCodeAt(0)};`);

export function nameColour(name: string): string {
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return GUEST_COLOURS[hash % GUEST_COLOURS.length];
}

const FAMILY_COLOURS: Record<string, string> = {
  angela: '#d6336c',
  afroditi: '#862e9c',
  brad: '#1971c2',
  carol: '#0c8599',
  derek: '#2b8a3e',
  rowan: '#e8590c',
  tony: '#b8860b',
  vanessa: '#5f3dc4'
};
/** The colour of someone's clothes in the lobby. */
export function playerColour(player: Player): string {
  if (player.isBot) return botColour(player.botName);
  return FAMILY_COLOURS[player.selectedAvatar] ?? nameColour(displayName(player));
}

/** The picture for anyone without a photo: their initials (up to two) on a colour picked from their name. */
export function guestAvatarUrl(name: string, background = '<rect width="120" height="120" fill="COLOUR"/>'): string {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0].toUpperCase())
    .join('');
  const size = initials.length > 1 ? 50 : 62;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${background.replace('COLOUR', nameColour(name))}<text x="60" y="61" text-anchor="middle" dominant-baseline="central" font-family="'Arial Narrow', Arial, sans-serif" font-weight="700" font-size="${size}" fill="#f4f8fb">${escapeXml(initials)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Someone's own photo. The name after the # is for the fallback if it can't be loaded (see useInitialsIfMissing). */
const photoUrl = (id: string, name: string) => `/api/pictures/${id}#${encodeURIComponent(name)}`;

/** Photos that can't be loaded (no signal, or since deleted) turn into initials. Call once, for the whole page. */
export function useInitialsIfMissing(): void {
  document.addEventListener(
    'error',
    ({ target }) => {
      if (!(target instanceof HTMLImageElement)) return;
      const [, name] = /\/api\/pictures\/[^#]*#(.*)$/.exec(target.src) ?? [];
      if (name) target.src = guestAvatarUrl(decodeURIComponent(name));
    },
    true
  );
}

/** Someone's picture from their stats key ('brad', 'profile:<id>', 'guest:<name>', 'bot:<name>') and name. */
export function pictureForKey(key: string, name: string, profiles: Profile[]): string {
  if (key.startsWith('bot:')) return botAvatarUrl(name);
  const id = profileIdOf(key) ?? key;
  const photo = profiles.find((p) => p.id === id)?.picture;
  if (photo) return photoUrl(photo, name);
  return isFamilyFace(key) ? getAvatarData(key).avatar1 : guestAvatarUrl(name);
}

/** Just the head, with nothing behind it, for standing on a body in the lobby. */
export function getPlayerHeadUrl(player: Player, frame: AvatarFrame = 1): string {
  if (player.isBot) {
    const c = botColour(player.botName);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><g fill="#dfe8ef" stroke="${c}" stroke-width="4"><path d="M60 26V14" stroke-width="7"/><circle cx="60" cy="13" r="8" fill="${c}"/><rect x="6" y="54" width="14" height="28" rx="6"/><rect x="100" y="54" width="14" height="28" rx="6"/><rect x="16" y="28" width="88" height="82" rx="24"/></g><rect x="27" y="46" width="66" height="34" rx="16" fill="${c}"/><g fill="#fff"><circle cx="46" cy="63" r="8"/><circle cx="74" cy="63" r="8"/></g><rect x="44" y="92" width="32" height="6" rx="3" fill="${c}"/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  if (!player.picture && (player.guestName || player.profile)) {
    return guestAvatarUrl(displayName(player), `<path transform="scale(1.2)" d="${HEAD_PATH}" fill="COLOUR"/>`);
  }
  return getPlayerAvatarUrl(player, frame);
}

/**
 * A player's picture: a robot for computer players, their own photo if they've added one, a built-in
 * family picture, or their initials.
 * `frame` picks between each person's two photos (seats alternate them; see avatarFrame).
 */
export function getPlayerAvatarUrl(player: Player, frame: AvatarFrame = 1): string {
  if (player.isBot) return botAvatarUrl(player.botName);
  if (player.picture) return photoUrl(player.picture, displayName(player));
  if (player.guestName || player.profile) return guestAvatarUrl(displayName(player));
  const data = getAvatarData(player.selectedAvatar);
  return frame === 2 ? data.avatar2 : data.avatar1;
}
