// How long everything takes at each pace, for the server's pauses and the app's animations alike.
import type { GameSpeed } from './types.ts';

const PACE: Record<GameSpeed, number> = { slow: 1.35, normal: 1, fast: 0.45 };
export const paceOf = (speed: GameSpeed | undefined): number => PACE[speed ?? 'normal'] ?? 1;
export const scaleMs = (ms: number, speed: GameSpeed | undefined): number => Math.max(120, Math.round(ms * paceOf(speed)));
