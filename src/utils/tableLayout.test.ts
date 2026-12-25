import { describe, expect, it } from 'vitest';
import { edgeDrop, layoutTable, RIM, type TableSpace } from './tableLayout';

const zones = [
  ['small phone', 375, 400],
  ['small phone, largest text', 360, 500],
  ['phone', 390, 580],
  ['phone on its side', 310, 300],
  ['tablet', 1280, 460],
  ['tablet, upright', 800, 900]
] as const;
const middles = [
  ['cards', 0.8, 130],
  ['a few cards', 0.4, 150]
] as const;

type Box = { left: number; right: number; top: number; bottom: number };
const overlap = (a: Box, b: Box) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

describe('the game table', () => {
  for (const [zone, width, height] of zones)
    for (const [middle, share, tall] of middles)
      for (let people = 1; people <= 7; people++)
        it(`fits ${people} round ${middle} on a ${zone}`, () => {
          const size = { width: Math.min(720, width * share), height: Math.min(tall, height - 100) };
          const space: TableSpace = { width, height, people, label: 50, labelWidth: 62, centre: { ...size, cards: size.height * 0.7 } };
          const { person, spots, table, centre } = layoutTable(space);
          expect(spots).toHaveLength(people);
          expect(person).toBeGreaterThanOrEqual(28);
          const block: Box = { left: centre.x - space.centre.width / 2, right: centre.x + space.centre.width / 2, top: centre.top, bottom: centre.top + space.centre.height };
          expect(block.top).toBeGreaterThanOrEqual(0);
          expect(block.bottom).toBeLessThanOrEqual(height + 0.5);
          expect(table.top + table.height).toBeLessThanOrEqual(height + 0.5);
          // Every corner of the cards is on the table, inside its wooden edge.
          for (const x of [block.left, block.right]) {
            const drop = edgeDrop(table, x - table.left);
            expect(x).toBeGreaterThanOrEqual(table.left + RIM - 0.5);
            expect(x).toBeLessThanOrEqual(table.left + table.width - RIM + 0.5);
            expect(block.top).toBeGreaterThanOrEqual(table.top + drop);
            expect(block.top + space.centre.cards).toBeLessThanOrEqual(table.top + table.height - drop + 0.5);
          }
          const faces = spots.map(({ x, y }): Box => ({ left: x - person / 2, right: x + person / 2, top: y, bottom: y + space.label + person * 0.98 }));
          faces.forEach((face, i) => {
            expect(face.left).toBeGreaterThanOrEqual(0);
            expect(face.right).toBeLessThanOrEqual(width);
            expect(face.top).toBeGreaterThanOrEqual(0);
            expect(overlap(face, block), `person ${i} is behind the middle`).toBe(false);
            faces.slice(i + 1).forEach((other, j) => expect(overlap(face, other), `${i} and ${i + 1 + j} overlap`).toBe(false));
          });
          // Everyone's right up against the table, which covers their legs but not their face.
          for (const { x, y, room } of spots) {
            const edgeAt = (at: number) => (at < table.left || at > table.left + table.width ? Infinity : table.top + edgeDrop(table, at - table.left));
            const chin = y + space.label + person * 0.96;
            expect(edgeAt(x)).toBeGreaterThanOrEqual(chin);
            expect(edgeAt(x) - chin).toBeLessThan(person * 0.75);
            expect(Math.min(edgeAt(x - room / 2), edgeAt(x + room / 2))).toBeGreaterThanOrEqual(y + space.label - 0.5);
          }
        });

  it('goes clockwise: up the left, along the back and down the right, gathered round', () => {
    const { spots } = layoutTable({ width: 1280, height: 460, people: 5, label: 50, labelWidth: 62, centre: { width: 400, height: 150, cards: 110 } });
    const ys = spots.map((s) => Math.round(s.y));
    expect(ys[0]).toBeGreaterThan(ys[1]);
    expect(ys[4]).toBeGreaterThan(ys[3]);
    expect(ys[2]).toBeLessThanOrEqual(ys[1]);
    expect(spots.map((s) => s.x)).toEqual([...spots.map((s) => s.x)].sort((a, b) => a - b));
  });
});
