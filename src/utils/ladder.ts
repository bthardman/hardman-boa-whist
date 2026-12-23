// How far each person on this device has climbed the practice ladder. Kept here so it works with no
// signal; it also goes to the stats with each game, so it follows people to their other devices.
import { get, writable } from 'svelte/store';
import type { GameRecord } from '../../shared/stats';
import { addStars, type LadderStars } from '../../shared/ladder';
import { fetchStats } from './statsApi';

const KEY = 'boa_whist_ladder';
function read(): Record<string, LadderStars> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return Object.fromEntries(Object.entries(saved ?? {}).filter(([, stars]) => Array.isArray(stars))) as Record<string, LadderStars>;
  } catch {
    return {}; // nothing saved, or storage blocked
  }
}

/** Everyone's stars, by their stats key ('brad', 'profile:<id>', 'guest:<name>'). */
export const ladderStars = writable(read());

function add(key: string, stars: LadderStars) {
  const all = get(ladderStars);
  const mine = addStars(all[key] ?? [], stars);
  if (JSON.stringify(mine) === JSON.stringify(all[key] ?? [])) return;
  const next = { ...all, [key]: mine };
  ladderStars.set(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: kept until the page closes, and in the stats */
  }
}

export function recordLadderGame(game: GameRecord): void {
  const me = game.players.find((p) => p.kind !== 'bot');
  if (!me || !game.ladder) return;
  const stars: LadderStars = [];
  stars[game.ladder.level - 1] = game.ladder.stars;
  add(me.key, stars);
}

/** Brings in levels someone has beaten on their other devices, if there's a connection. */
export async function fetchLadder(key: string): Promise<void> {
  try {
    const person = (await fetchStats()).people.find((p) => p.key === key);
    if (person?.ladder) add(key, person.ladder);
  } catch {
    /* no signal: carry on with what this device knows */
  }
}
