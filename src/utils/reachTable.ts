// Getting through to the online table. On the free plan the game server naps when nobody's playing and
// takes up to a minute to wake, so "no answer yet" and "no way to get there" need telling apart.
import { writable } from 'svelte/store';
import { serverUrl, socket } from '../socket';

export type Problem = 'internet' | 'server';
/** Why the online table can't be reached, or null while there's nothing wrong (it may still be waking up). */
export const unreachable = writable<Problem | null>(null);

/** Well past a normal wake-up: the server is down. */
const GIVE_UP_MS = 75_000;
/** The page and the game come from the same place, so asking for one can't tell us about the other. */
const sameSite = () => new URL(serverUrl, window.location.href).origin === window.location.origin;

/** Waits, but not once the signal comes or goes. */
const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener('online', done);
      window.removeEventListener('offline', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    window.addEventListener('online', done);
    window.addEventListener('offline', done);
  });

async function ask(url: string, method: string, ms: number): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    return await fetch(url, { method, cache: 'no-store', signal: stop.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Asks for a small file that's never in the saved copy of the app, so any answer means there's internet. */
async function findProblem(): Promise<Problem | null> {
  if (!navigator.onLine) return 'internet';
  try {
    await ask('/sw.js', 'HEAD', 4000);
    return null;
  } catch (error) {
    if (!sameSite()) return 'internet';
    return (error as Error)?.name === 'AbortError' ? null : 'server'; // slow to answer: it may be waking up
  }
}

/** Pokes a sleeping server so it starts waking straight away, until it answers. */
async function wake(over: () => boolean) {
  while (!over()) {
    try {
      const res = await ask(`${serverUrl}/awake`, 'GET', 20_000);
      if (res.ok && (await res.json())?.ok) {
        // Awake: connect now rather than waiting for the next automatic retry (up to 5s away).
        if (!over() && !socket.connected) socket.connect();
        return;
      }
    } catch {
      /* still asleep, or no signal: try again shortly */
    }
    await pause(3000);
  }
}

async function watchForProblems(over: () => boolean, latest: () => boolean) {
  let since = Date.now();
  while (!over()) {
    const asked = Date.now();
    let problem = await findProblem();
    // Phones often fail the first request straight away after waking up, so make sure.
    if (problem && navigator.onLine && Date.now() - asked < 1000 && !over()) {
      await pause(800);
      problem = await findProblem();
    }
    if (over()) break;
    if (problem === 'internet') since = Date.now();
    unreachable.set(problem ?? (Date.now() - since > GIVE_UP_MS ? 'server' : null));
    await pause(problem ? 3000 : 5000);
  }
  if (latest()) unreachable.set(null);
}

let tries = 0;
/** Keeps trying to get to the table until `arrived`, saying in `unreachable` if something's stopping it. */
export function reachTable(arrived: () => boolean): void {
  const mine = ++tries;
  const latest = () => mine === tries;
  const over = () => !latest() || arrived();
  unreachable.set(navigator.onLine ? null : 'internet');
  void wake(over);
  void watchForProblems(over, latest);
}
