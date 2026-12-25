// Runs the offline game in the background, so a Hard computer player thinking doesn't make the
// screen stutter. Everything interesting is in engine.ts.
import { createOfflineEngine, type OfflineEngine } from './engine.ts';
import type { SavedOffline, SoloSetup } from './saved.ts';
import type { GameRecord } from '../../shared/stats.ts';
import type { RunRecord } from '../../shared/run.ts';

export type ToWorker =
  | { type: 'start'; saved: SavedOffline | null; setup?: SoloSetup }
  | { type: 'event'; event: string; data: unknown }
  | { type: 'pause' }
  | { type: 'resume' };
export type FromWorker =
  | { type: 'event'; event: string; data: unknown }
  | { type: 'save'; saved: string }
  | { type: 'finished'; game: GameRecord | RunRecord };

const post = (message: FromWorker) => (self as unknown as { postMessage(m: FromWorker): void }).postMessage(message);
let engine: OfflineEngine | null = null;

self.addEventListener('message', ({ data: message }: MessageEvent<ToWorker>) => {
  if (message.type === 'start') {
    engine = createOfflineEngine({
      saved: message.saved,
      setup: message.setup,
      send: (event, data) => post({ type: 'event', event, data }),
      save: (saved) => post({ type: 'save', saved }),
      finished: (game) => post({ type: 'finished', game })
    });
  } else if (message.type === 'event') engine?.receive(message.event, message.data);
  else if (message.type === 'pause') engine?.pause();
  else engine?.resume();
});
