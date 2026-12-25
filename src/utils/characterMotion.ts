// How the characters move: shared by the lobby, the scoresheet and the game table.

/** A distance across and down, in pixels. */
export type Point = [number, number];

/** Someone who's asked their device for less movement gets a still table. */
export const isCalm = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** How far through reaching out the hand gets there; the rest is bringing it back. */
export const REACHED = 0.45;
export const REACH_EASING = 'cubic-bezier(0.3, 0, 0.3, 1)';

export function jump(character: HTMLElement | null | undefined, size = 1): void {
  if (isCalm()) return;
  const up = `translateY(${-34 * size}%) scale(0.97, 1.04)`;
  const flat = `scale(${1 + 0.1 * size}, ${1 - 0.12 * size})`;
  character?.animate?.(
    [
      { transform: 'none' },
      { transform: flat, offset: 0.15, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
      { transform: up, offset: 0.48, easing: 'cubic-bezier(0.6, 0, 0.8, 0.4)' },
      { transform: flat, offset: 0.82 },
      { transform: 'none' }
    ],
    { duration: 380 + 180 * size }
  );
}

/** A face-down card in the air. */
export type Flight = { id: number; from: Point; to: Point; delay: number; ms: number; spin: number };
let nextId = 0;
export const newId = (): number => nextId++;

/** Something said in a speech bubble. A new `id` pops up a new bubble; anything else leaves it be. */
export type Saying = { id: number; emoji?: string; text: string };

/** Every card in the hand, dealt one at a time round the table, starting with the person after the dealer. */
export function dealFlights(shoulders: Point[], dealer: number, each: number): Flight[] {
  const n = shoulders.length;
  const gap = Math.min(75, 1600 / (n * each));
  return Array.from({ length: n * each }, (_, i) => ({
    id: newId(),
    from: shoulders[dealer],
    to: shoulders[(dealer + 1 + i) % n],
    delay: i * gap,
    ms: 300,
    spin: 200
  }));
}
