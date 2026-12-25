// POST /api/local-games — games scored on the scoresheet or played offline against the computer, sent
// straight from someone's phone (Cloudflare Pages Function). A phone can't keep a secret, so unlike
// /api/games anyone could call this. It can therefore only add in-person and practice games (and runs), which
// never touch the online family records, and it stops accepting new ones past a sensible number a month.
import { parseDeviceGame, parseRunRecord } from '../../shared/stats.ts';
import { saveDeviceGame, saveRun } from '../../stats/db.ts';
import { json, type StatsContext } from '../../stats/http.ts';

export async function onRequestPost({ request, env }: StatsContext): Promise<Response> {
  if (!env.DB) return json({ error: 'Stats are not set up' }, 503);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const run = parseRunRecord(body, Date.now());
  const game = run ? null : parseDeviceGame(body, Date.now());
  if (!run && !game) return json({ error: 'Bad game record' }, 400);
  const result = run ? await saveRun(env.DB, run) : await saveDeviceGame(env.DB, game!);
  if (result === 'not-allowed') return json({ error: 'Not allowed' }, 409);
  if (result === 'full') return json({ error: 'Too many games this month' }, 429);
  return json({ ok: true }, 201);
}
