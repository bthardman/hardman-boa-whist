import { describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { onRequestDelete, onRequestGet, onRequestPut } from '../functions/api/profiles.ts';
import { onRequestGet as onPicture } from '../functions/api/pictures/[id].ts';
import { MAX_PICTURE_BYTES, PASSCODE_HEADER, type Profile } from '../shared/profiles.ts';
import { parseDeviceGame } from '../shared/stats.ts';

// Node's built-in SQLite (Node 22+) stands in for Cloudflare D1.
const sqlite = await import('./sqliteD1.ts').catch(() => null);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe.skipIf(!sqlite)('profiles', () => {
  const setUp = (passcode: string | undefined = 'Boa Whist') => {
    const env = { DB: sqlite!.sqliteD1(), FAMILY_PASSCODE: passcode };
    const request = (method: string, code: string, body?: unknown, query = '') =>
      new Request(`https://x.test/api/profiles${query}`, { method, headers: { [PASSCODE_HEADER]: encodeURIComponent(code) }, body: body ? JSON.stringify(body) : undefined });
    return {
      env,
      list: async (code = 'boa whist') => onRequestGet({ request: request('GET', code), env }),
      put: async (body: unknown, code = 'boa whist') => onRequestPut({ request: request('PUT', code, body), env }),
      remove: async (id: string) => onRequestDelete({ request: request('DELETE', 'boa whist', undefined, `?id=${id}`), env }),
      picture: async (id: string) => onPicture({ request: new Request('https://x.test/'), env, params: { id } })
    };
  };

  it('needs the family passcode, and does nothing until one is set up', async () => {
    const api = setUp();
    expect((await api.list('')).status).toBe(401);
    expect((await api.put({ name: 'Eve' }, 'guess')).status).toBe(401);
    expect(await (await api.list(' BOA WHIST ')).json()).toEqual([]);
    const off = setUp('');
    expect((await off.list('')).status).toBe(503);
  });

  it('stops checking after too many wrong guesses', async () => {
    const api = setUp();
    for (let i = 0; i < 30; i++) await api.list(`guess ${i}`);
    expect((await api.list()).status).toBe(429);
  });

  it('makes, changes and removes a profile, with its photo', async () => {
    const api = setUp();
    const sam = (await (await api.put({ name: ' Sam ', picture: PNG })).json()) as Profile;
    expect(sam).toMatchObject({ name: 'Sam', picture: expect.any(String) });
    const shown = await api.picture(sam.picture!);
    expect(shown.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await shown.arrayBuffer()).toString('base64')).toBe(PNG.split(',')[1]);

    // Changing the name keeps the photo; a new photo replaces (and deletes) the old one.
    const renamed = (await (await api.put({ id: sam.id, name: 'Sammy' })).json()) as Profile;
    expect(renamed).toEqual({ ...sam, name: 'Sammy' });
    const again = (await (await api.put({ id: sam.id, picture: PNG })).json()) as Profile;
    expect(again.picture).not.toBe(sam.picture);
    expect((await api.picture(sam.picture!)).status).toBe(404);

    expect((await api.remove(sam.id)).status).toBe(200);
    expect(await (await api.list()).json()).toEqual([]);
    expect((await api.picture(again.picture!)).status).toBe(404);
  });

  it('never changes or removes the built-in family faces, even with the passcode', async () => {
    const api = setUp();
    for (const change of [{ picture: PNG }, { picture: null }, { name: 'Nope' }]) {
      expect((await api.put({ id: 'brad', ...change })).status).toBe(403);
    }
    expect((await api.remove('brad')).status).toBe(403);
    // One saved before they were fixed is ignored.
    await api.list();
    await api.env.DB.prepare(`INSERT INTO profiles (id, name, picture, updated_at) VALUES (?, ?, ?, ?)`).bind('brad', 'Brad', randomUUID(), 1).run();
    expect(await (await api.list()).json()).toEqual([]);
  });

  it('refuses bad names, copies, strangers and things that are not pictures', async () => {
    const api = setUp();
    await api.put({ name: 'Sam' });
    expect((await api.put({ name: 'SAM' })).status).toBe(409);
    expect((await api.put({ name: 'Brad' })).status).toBe(400);
    expect((await api.put({ name: '<b>' })).status).toBe(400);
    expect((await api.put({ id: randomUUID(), name: 'Al' })).status).toBe(404);
    for (const picture of ['hello', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,aGVsbG8gd29ybGQ=', `data:image/png;base64,${'A'.repeat(MAX_PICTURE_BYTES * 2)}`, 7]) {
      expect((await api.put({ name: 'Al', picture })).status).toBe(400);
    }
    expect((await (await api.list()).json()) as Profile[]).toHaveLength(1);
  });
});

describe('scoresheet games', () => {
  it('can include people with their own profile, but not made-up keys', () => {
    const now = Date.now();
    const person = (seat: number, key: string, score: number) => ({
      seat, key, kind: 'family', name: 'Sam', score, place: score ? 1 : 2, roundsMade: score, zeroBids: 0, zeroBidsMade: 0, bidTotal: 1,
      tricksTotal: 0, sliders: 0, earlyRounds: 0, lastHearts: 0, highBids: 0, bidCounts: [0, 1, 0, 0, 0, 0, 0, 0]
    });
    const game = (key: string) => ({
      id: randomUUID(), endedAt: now, kind: 'local', winningScore: 1, rounds: 1, botDifficulty: null, winnerKey: key, players: [person(0, key, 1), person(1, 'brad', 0)]
    });
    expect(parseDeviceGame(game(`profile:${randomUUID()}`), now)).not.toBeNull();
    expect(parseDeviceGame(game('profile:nobody'), now)).toBeNull();
  });
});
