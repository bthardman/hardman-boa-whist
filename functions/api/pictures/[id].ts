// GET /api/pictures/<id> — someone's profile photo (Cloudflare Pages Function). No passcode, because
// everyone at the table needs to see it, but the ids are random and only given out at the table or
// to people with the passcode. A photo never changes (a new one gets a new id).
import { json, type StatsContext } from '../../../stats/http.ts';
import { readPicture } from '../../../stats/profiles.ts';

export async function onRequestGet({ env, params }: StatsContext): Promise<Response> {
  const picture = env.DB ? await readPicture(env.DB, String(params?.id ?? '')) : null;
  if (!picture) return json({ error: 'No such picture' }, 404, { 'cache-control': 'no-store' });
  return new Response(picture.bytes as BodyInit, {
    headers: { 'content-type': picture.type, 'cache-control': 'private, max-age=2592000, immutable', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' }
  });
}
