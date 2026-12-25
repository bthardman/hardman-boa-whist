// Everyone's best run on this device (see shared/run.ts). Kept here so it works with no signal; runs also go
// to the stats, so someone's best follows them to their other devices.
import { get, writable } from 'svelte/store';
import type { RunRecord, RunTotals } from '../../shared/run';
import { fetchStats } from './statsApi';

const KEY = 'boa_whist_runs';
/** `beat`: the best before the latest run, so its last screen can say if it's a new one. */
type Kept = RunTotals & { beat: number };

function read(): Record<string, Kept> {
  try {
    const saved = Object.entries((JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Record<string, Kept>);
    return Object.fromEntries(saved.filter(([, r]) => Number.isInteger(r?.best) && Number.isInteger(r?.runs)));
  } catch {
    return {}; // nothing saved, or storage blocked
  }
}

/** By stats key ('brad', 'profile:<id>', 'guest:<name>'). */
export const bestRuns = writable(read());

function keep(key: string, runs: Kept) {
  const next = { ...get(bestRuns), [key]: runs };
  bestRuns.set(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: kept until the page closes, and in the stats */
  }
}

export function recordRun({ player, hands }: RunRecord): void {
  const was = get(bestRuns)[player.key] ?? { best: 0, runs: 0 };
  keep(player.key, { best: Math.max(was.best, hands), runs: was.runs + 1, beat: was.best });
}

/** Brings in runs from someone's other devices, if there's a connection. */
export async function fetchRuns(key: string): Promise<void> {
  try {
    const theirs = (await fetchStats()).people.find((p) => p.key === key)?.runs;
    const mine = get(bestRuns)[key] ?? { best: 0, runs: 0, beat: 0 };
    if (theirs && (theirs.best > mine.best || theirs.runs > mine.runs)) keep(key, { best: Math.max(theirs.best, mine.best), runs: Math.max(theirs.runs, mine.runs), beat: mine.beat });
  } catch {
    /* no signal: carry on with what this device knows */
  }
}
