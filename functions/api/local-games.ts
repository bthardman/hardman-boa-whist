// POST /api/local-games — games scored on the scoresheet, sent straight from someone's phone
// (Cloudflare Pages Function). A phone can't keep a secret, so unlike /api/games anyone could call
// this. It can therefore only store "local" games, which never touch the online records, and it
// stops accepting new ones past a sensible number a month.
import { parseLocalGame } from '../../shared/stats.ts';
import { saveLocalGame } from '../../stats/db.ts';
import { json, type StatsContext } from '../../stats/http.ts';

export async function onRequestPost({ request, env }: StatsContext): Promise<Response> {
  if (!env.DB) return json({ error: 'Stats are not set up' }, 503);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const game = parseLocalGame(body, Date.now());
  if (!game) return json({ error: 'Bad game record' }, 400);
  const result = await saveLocalGame(env.DB, game);
  if (result === 'not-local') return json({ error: 'Not allowed' }, 409);
  if (result === 'full') return json({ error: 'Too many games this month' }, 429);
  return json({ ok: true }, 201);
}
