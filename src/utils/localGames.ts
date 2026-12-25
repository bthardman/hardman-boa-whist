// Sends finished scoresheet games and runs to the family's stats. They wait on this device until they get
// through, so a game that ends somewhere with no signal is saved the next time the app is opened.
import { writable } from 'svelte/store';
import type { RunRecord } from '../../shared/run';
import type { GameRecord } from '../../shared/stats';

const KEY = 'boa_whist_local_games';
const MAX_WAITING = 50;

type Outbox = {
  waiting: (GameRecord | RunRecord)[];
  /** The last game handed over, so reopening a finished scoresheet doesn't send it again. */
  last: { id: string; print: string; endedAt: number } | null;
};

export type SaveStatus = 'saving' | 'saved' | 'waiting' | 'refused';
/** How saving the latest game is going. */
export const localGameStatus = writable<SaveStatus>('saved');

function read(): Outbox {
  try {
    const box = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    // Practice games used to be sent too, and aren't kept any more.
    if (Array.isArray(box?.waiting)) return { ...box, waiting: box.waiting.filter((g: { kind?: unknown }) => g?.kind !== 'practice') };
  } catch {
    /* nothing waiting, or storage blocked */
  }
  return { waiting: [], last: null };
}
let box = typeof localStorage === 'undefined' ? { waiting: [], last: null } : read();
function write(next: Outbox) {
  box = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(box));
  } catch {
    /* storage blocked: still sent, as long as the page stays open */
  }
}

const printOf = (game: GameRecord) => JSON.stringify({ ...game, endedAt: 0 });

/** Saves a finished game. Safe to call again: only a new or corrected game is sent. */
export function saveLocalGame(game: GameRecord): void {
  const print = printOf(game);
  if (box.last?.id === game.id && box.last.print === print) return;
  const endedAt = box.last?.id === game.id ? box.last.endedAt : game.endedAt;
  const waiting = [...box.waiting.filter((g) => g.id !== game.id), { ...game, endedAt }].slice(-MAX_WAITING);
  write({ waiting, last: { id: game.id, print, endedAt } });
  void sendWaiting();
}

/** Saves a finished run (unlike a scoresheet, it's never corrected). */
export function saveFinishedRun(run: RunRecord): void {
  write({ ...box, waiting: [...box.waiting, run].slice(-MAX_WAITING) });
  void sendWaiting();
}

/** The win was undone before it was sent: hold it back. (Already sent? The corrected game replaces it.) */
export function holdLocalGame(id: string): void {
  if (box.last?.id !== id || !box.waiting.some((g) => g.id === id)) return;
  write({ waiting: box.waiting.filter((g) => g.id !== id), last: null });
}

/** Retries come quickly at first (a phone says it's online a moment before it really is), then ease off. */
const RETRY_MS = [2_000, 5_000, 15_000, 60_000];
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let sending = false;
export async function sendWaiting(): Promise<void> {
  if (sending || !box.waiting.length) return;
  sending = true;
  clearTimeout(retryTimer);
  localGameStatus.set('saving');
  try {
    while (box.waiting.length) {
      const game = box.waiting[0];
      const res = await fetch('/api/local-games', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(game)
      });
      const refused = res.status === 400 || res.status === 409;
      if (!res.ok && !refused) throw new Error(`HTTP ${res.status}`);
      // If it was corrected while this was on its way, the newer version is still waiting.
      write({ ...box, waiting: box.waiting.filter((g) => g !== game) });
      failures = 0;
      localGameStatus.set(refused ? 'refused' : 'saved');
    }
  } catch {
    localGameStatus.set('waiting');
    retryTimer = setTimeout(() => void sendWaiting(), RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
  } finally {
    sending = false;
  }
}

if (typeof window !== 'undefined') {
  void sendWaiting();
  window.addEventListener('online', () => {
    failures = 0;
    void sendWaiting();
  });
}
