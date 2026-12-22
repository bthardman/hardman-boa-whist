// The family's profiles (names and photos), as known to this device. Kept in local storage so they
// also show with no signal, and refreshed whenever the app opens. Needs the family passcode, which
// is typed once per device.
import { get, writable } from 'svelte/store';
import { PASSCODE_HEADER, type Profile, type ProfileChange } from '../../shared/profiles';

const LIST_KEY = 'boa_whist_profiles';
const PASSCODE_KEY = 'boa_whist_passcode';

function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: it lasts until the page closes */
  }
}

export const profiles = writable<Profile[]>(read<Profile[]>(LIST_KEY, []));
/** The list has just come from the server, so anyone missing from it really has been deleted. */
export const profilesFresh = writable(false);
export const passcode = writable<string>(read(PASSCODE_KEY, ''));
passcode.subscribe((code) => write(PASSCODE_KEY, code));
profiles.subscribe((list) => write(LIST_KEY, list));

export type Problem = 'wrong-passcode' | 'too-many-tries' | 'not-set-up' | 'no-connection' | 'name-taken' | 'bad-name' | 'bad-picture' | 'unknown' | 'full';
export const PROBLEM_TEXT: Record<Problem, string> = {
  'wrong-passcode': "That's not the family passcode.",
  'too-many-tries': 'Too many wrong tries. Wait 15 minutes, then try again.',
  'not-set-up': "Profiles aren't switched on yet: the family passcode needs adding in Cloudflare (see the README).",
  'no-connection': "Couldn't reach the internet. Try again when you have signal.",
  'name-taken': 'Someone already has that name. Add an initial, or pick them from the list.',
  'bad-name': 'Use up to 16 letters or numbers for your name.',
  'bad-picture': "That picture couldn't be used. Try another one.",
  unknown: 'That profile has been deleted. Make a new one.',
  full: 'There are too many profiles. Delete one that nobody uses.'
};

async function call<T>(method: string, path = '', body?: unknown, code = get(passcode)): Promise<T | Problem> {
  try {
    const res = await fetch(`/api/profiles${path}`, {
      method,
      headers: { [PASSCODE_HEADER]: encodeURIComponent(code), ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    const data = await res.json();
    if (res.ok) return data as T;
    if (res.status === 401) return 'wrong-passcode';
    if (res.status === 429) return 'too-many-tries';
    if (res.status === 503) return 'not-set-up';
    return data?.error in PROBLEM_TEXT ? (data.error as Problem) : 'no-connection';
  } catch {
    return 'no-connection';
  }
}

/** Fetches everyone's profiles. Returns what went wrong, or null. */
export async function refreshProfiles(code = get(passcode)): Promise<Problem | null> {
  const result = await call<Profile[]>('GET', '', undefined, code);
  if (typeof result === 'string') {
    if (result === 'wrong-passcode' && code === get(passcode)) passcode.set(''); // it's been changed: ask again next time
    return result;
  }
  passcode.set(code);
  profilesFresh.set(true);
  profiles.set(result);
  return null;
}

export async function saveProfile(change: ProfileChange): Promise<Profile | Problem> {
  const result = await call<Profile>('PUT', '', change);
  if (typeof result !== 'string') {
    profiles.update((list) => [...list.filter((p) => p.id !== result.id), result].sort((a, b) => a.name.localeCompare(b.name)));
  }
  return result;
}

export async function deleteProfile(id: string): Promise<Problem | null> {
  const result = await call<{ ok: true }>('DELETE', `?id=${encodeURIComponent(id)}`);
  if (typeof result === 'string') return result;
  profiles.update((list) => list.filter((p) => p.id !== id));
  return null;
}

if (typeof window !== 'undefined') {
  const refresh = () => void (get(passcode) && refreshProfiles());
  refresh();
  window.addEventListener('online', refresh);
}
