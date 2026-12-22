// /api/profiles — the family's profiles: GET lists them, PUT makes or changes one, DELETE ?id= removes
// one (Cloudflare Pages Function). All need the family passcode, so strangers can't look through
// people's photos or add their own. The built-in family faces can't be changed or removed by anyone.
import { isFamilyFace, isRandomId } from '../../shared/players.ts';
import { PASSCODE_HEADER, type ProfileChange } from '../../shared/profiles.ts';
import { json, sameSecret, type StatsContext } from '../../stats/http.ts';
import { countWrongPasscode, deleteProfile, listProfiles, saveProfile, tooManyWrongPasscodes } from '../../stats/profiles.ts';

const STATUS: Record<string, number> = { 'name-taken': 409, unknown: 404, 'built-in': 403 };
const tidy = (passcode: string) => passcode.trim().toLowerCase();

async function refuse({ request, env }: StatsContext): Promise<Response | null> {
  if (!env.DB || !env.FAMILY_PASSCODE?.trim()) return json({ error: 'Profiles are not set up' }, 503);
  if (await tooManyWrongPasscodes(env.DB)) return json({ error: 'Too many tries' }, 429);
  let given = '';
  try {
    given = decodeURIComponent(request.headers.get(PASSCODE_HEADER) ?? '');
  } catch {
    /* badly encoded: treated as wrong */
  }
  if (sameSecret(tidy(given), tidy(env.FAMILY_PASSCODE))) return null;
  if (given) await countWrongPasscode(env.DB);
  return json({ error: 'Wrong passcode' }, 401);
}

export async function onRequestGet(context: StatsContext): Promise<Response> {
  return (await refuse(context)) ?? json(await listProfiles(context.env.DB!), 200, { 'cache-control': 'no-store' });
}

export async function onRequestPut(context: StatsContext): Promise<Response> {
  const refusal = await refuse(context);
  if (refusal) return refusal;
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  if (!body || typeof body !== 'object') return json({ error: 'Bad profile' }, 400);
  const result = await saveProfile(context.env.DB!, body as ProfileChange, () => crypto.randomUUID());
  if ('profile' in result) return json(result.profile);
  return json({ error: result.error }, STATUS[result.error] ?? 400);
}

export async function onRequestDelete(context: StatsContext): Promise<Response> {
  const refusal = await refuse(context);
  if (refusal) return refusal;
  const id = new URL(context.request.url).searchParams.get('id');
  if (isFamilyFace(id)) return json({ error: 'built-in' }, 403);
  if (!isRandomId(id)) return json({ error: 'Bad id' }, 400);
  await deleteProfile(context.env.DB!, id);
  return json({ ok: true });
}
