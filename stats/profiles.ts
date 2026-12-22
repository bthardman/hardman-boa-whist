// Profile storage in Cloudflare D1, next to the stats: names, photos and wrong-passcode counting.
import { cleanGuestName, isFamilyFace, isRandomId } from '../shared/players.ts';
import { MAX_PICTURE_BYTES, type Profile, type ProfileChange } from '../shared/profiles.ts';
import type { D1Like } from './db.ts';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, picture TEXT, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pictures (id TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS wrong_passcodes (at INTEGER NOT NULL)`
];
const ready = new WeakSet<object>();
async function ensureSchema(db: D1Like): Promise<void> {
  if (ready.has(db)) return;
  for (const sql of SCHEMA) await db.prepare(sql).run();
  ready.add(db);
}

/** Plenty for one family; only there to stop the database being filled. */
const MAX_PROFILES = 60;

export async function listProfiles(db: D1Like): Promise<Profile[]> {
  await ensureSchema(db);
  const rows = await db.prepare(`SELECT id, name, picture FROM profiles ORDER BY name COLLATE NOCASE`).all<Profile>();
  // The built-in faces could briefly be given a photo of their own; any that were are ignored.
  return rows.results.filter((p) => !isFamilyFace(p.id)).map(({ id, name, picture }) => ({ id, name, picture: picture ?? null }));
}

const SIGNATURES: Record<string, (bytes: string) => boolean> = {
  'image/png': (b) => b.startsWith('\x89PNG'),
  'image/jpeg': (b) => b.startsWith('\xff\xd8\xff'),
  'image/webp': (b) => b.startsWith('RIFF') && b.slice(8, 12) === 'WEBP'
};

/** Reads a picture sent as a data URL, or null if it isn't a real, reasonably small PNG, JPEG or WebP. */
function parsePicture(dataUrl: string): { type: string; data: string } | null {
  const [, type, data] = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl) ?? [];
  if (!type || data.length > (MAX_PICTURE_BYTES * 4) / 3 + 4) return null;
  try {
    return SIGNATURES[type](atob(data.slice(0, 64))) ? { type, data } : null;
  } catch {
    return null;
  }
}

export type SaveResult = { profile: Profile } | { error: 'bad-name' | 'bad-picture' | 'name-taken' | 'unknown' | 'built-in' | 'full' };

/** Makes a profile, or changes one someone made. The built-in family faces are fixed. A new photo gets a new id, so devices never show a stale copy. */
export async function saveProfile(db: D1Like, change: ProfileChange, newId: () => string): Promise<SaveResult> {
  if (isFamilyFace(change.id)) return { error: 'built-in' };
  const everyone = await listProfiles(db);
  const old = everyone.find((p) => p.id === change.id);
  if (change.id !== undefined && !old) return { error: 'unknown' };
  if (!old && everyone.length >= MAX_PROFILES) return { error: 'full' };

  const name = cleanGuestName(change.name ?? old?.name);
  if (!name) return { error: 'bad-name' };
  if (everyone.some((p) => p.id !== change.id && p.name.toLowerCase() === name.toLowerCase())) return { error: 'name-taken' };

  const profile: Profile = { id: change.id ?? newId(), name, picture: old?.picture ?? null };
  const steps = [];
  if (change.picture !== undefined) {
    if (old?.picture) steps.push(db.prepare(`DELETE FROM pictures WHERE id = ?`).bind(old.picture));
    profile.picture = null;
    if (change.picture !== null) {
      const picture = typeof change.picture === 'string' ? parsePicture(change.picture) : null;
      if (!picture) return { error: 'bad-picture' };
      profile.picture = newId();
      steps.push(db.prepare(`INSERT INTO pictures (id, type, data) VALUES (?, ?, ?)`).bind(profile.picture, picture.type, picture.data));
    }
  }
  steps.push(
    db
      .prepare(
        `INSERT INTO profiles (id, name, picture, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name, picture = excluded.picture, updated_at = excluded.updated_at`
      )
      .bind(profile.id, profile.name, profile.picture, Date.now())
  );
  await db.batch(steps);
  return { profile };
}

/** Removes someone's profile and photo. Games they played stay in the stats under the name they had. */
export async function deleteProfile(db: D1Like, id: string): Promise<void> {
  await ensureSchema(db);
  await db.batch([
    db.prepare(`DELETE FROM pictures WHERE id = (SELECT picture FROM profiles WHERE id = ?)`).bind(id),
    db.prepare(`DELETE FROM profiles WHERE id = ?`).bind(id)
  ]);
}

export async function readPicture(db: D1Like, id: string): Promise<{ type: string; bytes: Uint8Array } | null> {
  if (!isRandomId(id)) return null;
  await ensureSchema(db);
  const row = (await db.prepare(`SELECT type, data FROM pictures WHERE id = ?`).bind(id).all<{ type: string; data: string }>()).results[0];
  return row ? { type: row.type, bytes: Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0)) } : null;
}

const WRONG_WINDOW_MS = 15 * 60_000;
const MAX_WRONG = 30;

/** Too many wrong passcodes lately, from anyone: stop checking for a while, so it can't be guessed by trying them all. */
export async function tooManyWrongPasscodes(db: D1Like): Promise<boolean> {
  await ensureSchema(db);
  const rows = await db.prepare(`SELECT COUNT(*) AS n FROM wrong_passcodes WHERE at > ?`).bind(Date.now() - WRONG_WINDOW_MS).all<{ n: number }>();
  return Number(rows.results[0]?.n) >= MAX_WRONG;
}
export async function countWrongPasscode(db: D1Like): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM wrong_passcodes WHERE at <= ?`).bind(Date.now() - WRONG_WINDOW_MS),
    db.prepare(`INSERT INTO wrong_passcodes (at) VALUES (?)`).bind(Date.now())
  ]);
}
