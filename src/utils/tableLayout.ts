// Where everyone stands round the game table, at any screen size. You're at the front (by your hand), so
// this places everybody else behind it, close in against its curved back edge, which hides them from
// about the hands down. The cards (or the bid panel) in the middle always come first: they're never
// covered, and nor is anyone's face, name or bid.
export type TableSpot = {
  /** The middle of the person, and the top of their label. */
  x: number;
  y: number;
  /** How wide their label can be without touching anyone else, the table or the edge of the screen. */
  room: number;
};
export type TableLayout = {
  /** How wide each person is. */
  person: number;
  /** Clockwise from the person after you. */
  spots: TableSpot[];
  /** Straight along the back and front, with rounded ends. */
  table: { left: number; top: number; width: number; height: number; radius: number };
  /** The top and middle of whatever's in the centre of the table. */
  centre: { x: number; top: number };
};
export type TableSpace = {
  width: number;
  height: number;
  people: number;
  /** The height of someone's name and bid. */
  label: number;
  /** Enough width to read a name. */
  labelWidth: number;
  /** The size of what's in the middle. The top `cards` of it have to be on the table, clear of its rim. */
  centre: { width: number; height: number; cards: number };
};

/** A person is this many times as tall as they are wide (see Figure.svelte). */
export const FIGURE = 1.32;
/** How far down someone the table's edge comes: just where their hands are. */
const EDGE = 1.04;
/** How far down someone their chin is. */
const CHIN = 0.98;
/** The widest the table's wooden edge gets (see GameTable.svelte), and a little more. */
export const RIM = 13;
const GAP = 4;
const LARGEST = 150;
const SMALLEST = 28;

/** How far below its highest point the table's back edge is, at some distance from its left end. */
export function edgeDrop({ width, radius: r }: { width: number; radius: number }, x: number): number {
  const fromEnd = Math.min(x, width - x);
  if (fromEnd >= r) return 0;
  return r - Math.sqrt(Math.max(0, r * r - (r - fromEnd) ** 2));
}

type Choice = {
  /** 0: the table is only as wide as it needs to be. 1: as wide as it can be. */
  wide: number;
  /** 0: the people at the ends are as far round as they can go. 1: everyone's close together at the back. */
  close: number;
  /** 1: the table's ends are as round as they can be. Less when space is tight. */
  round: number;
};
const CHOICES: Choice[] = [1, 0.6, 0.3].flatMap((round) => [0, 0.35, 0.7, 1].flatMap((wide) => [0, 0.12, 0.25, 0.4, 0.6, 0.8, 1].map((close) => ({ round, wide, close }))));

/** Everyone in place at this size, or null if something would be covered or off the screen. */
function place({ width, height, people, label, labelWidth, centre }: TableSpace, person: number, { wide, close, round }: Choice, force = false): TableLayout | null {
  const top = label + person * EDGE;
  const below = height - top;
  if (below < centre.height - person * (EDGE - CHIN) && !force) return null;

  const narrowest = Math.min(width, centre.width + 2 * RIM + 30);
  const widest = Math.min(width, Math.max(narrowest, below * 2.6, people * (person + 30)));
  const tableWidth = narrowest + (widest - narrowest) * wide;
  const tableHeight = Math.min(below, Math.max(centre.height + 16, tableWidth * 0.5));
  const table = { left: (width - tableWidth) / 2, top, width: tableWidth, height: tableHeight, radius: (Math.min(tableWidth, tableHeight) / 2) * round };
  const edge = (x: number) => (x < table.left || x > table.left + tableWidth ? Infinity : top + edgeDrop(table, x - table.left));

  // Round the back edge, evenly: between the two people at the ends.
  const half = person / 2;
  const outside = Math.max(half + 1, table.left + Math.min(tableWidth, tableHeight) * 0.05);
  const inside = Math.max(outside, (width - (people - 1) * (Math.max(person, labelWidth) + GAP + 1)) / 2);
  const from = people === 1 ? width / 2 : outside + (inside - outside) * close;
  const xs = alongEdge(edge, from, width - from, people);

  const spots = xs.map((x): TableSpot => {
    // Down behind the edge, but never so far that it covers the side of their face where it's sloping.
    let y = edge(x) - person * EDGE;
    for (let d = -0.4; d <= 0.41; d += 0.1) y = Math.min(y, edge(x + d * person) - person * (CHIN - 0.48 + 0.48 * Math.sqrt(Math.max(0, 1 - (d / 0.42) ** 2))));
    return { x, y: y - label, room: 0 };
  });
  const highest = Math.min(...spots.map((s) => s.y));
  const lowestFace = Math.max(...spots.filter((s) => Math.abs(s.x - width / 2) < centre.width / 2 + half).map((s) => s.y + label + person * CHIN), -Infinity);

  // In the middle of the table, or lower if that's what it takes to be clear of everyone.
  const lowest = top + tableHeight - centre.height;
  const centreTop = Math.min(lowest, Math.max(top + (tableHeight - centre.height) / 2, lowestFace + 2));
  if (!force && !onTable(table, centreTop, centre)) return null;
  const block = { left: (width - centre.width) / 2, right: (width + centre.width) / 2, top: centreTop, bottom: centreTop + centre.height };

  for (const s of spots) {
    const labelBottom = s.y + label;
    const faceBottom = labelBottom + person * CHIN;
    const besideBlock = Math.max(block.left - s.x, s.x - block.right);
    if (!force && faceBottom > block.top + 0.5 && besideBlock < half) return null;
    let room = 2 * Math.min(s.x, width - s.x);
    if (labelBottom > block.top) room = Math.min(room, 2 * besideBlock);
    for (const o of spots) {
      if (o === s) continue;
      const apart = Math.abs(o.x - s.x);
      const down = Math.abs(o.y - s.y);
      if (!force && apart < person && down < label + person * CHIN) return null;
      if (down < label) room = Math.min(room, apart - GAP);
      if (labelBottom > o.y + label && s.y < o.y + label + person * CHIN) room = Math.min(room, 2 * apart - person - GAP);
    }
    while (room > 0 && Math.min(edge(s.x - room / 2), edge(s.x + room / 2)) < labelBottom) room -= 4;
    if (!force && room < labelWidth) return null;
    s.room = room;
  }
  if (!force && highest < -0.5) return null;
  const shift = Math.max(0, height - (top + tableHeight)) / 2;
  return {
    person,
    spots: spots.map((s) => ({ ...s, y: Math.max(0, s.y) + shift })),
    table: { ...table, top: top + shift },
    centre: { x: width / 2, top: centreTop + shift }
  };
}

/** Are the cards, laid in the middle of the table from `top` down, clear of its rim even at the corners? */
function onTable(table: TableLayout['table'], top: number, { width, cards }: TableSpace['centre']): boolean {
  const radius = Math.max(0, table.radius - RIM);
  const inner = { left: table.left + RIM, top: table.top + RIM, width: table.width - 2 * RIM, height: table.height - 2 * RIM };
  const fromSide = (inner.width - width) / 2;
  if (fromSide < 0) return false;
  const drop = edgeDrop({ width: inner.width, radius }, fromSide);
  return top >= inner.top + drop - 0.5 && top + cards <= inner.top + inner.height - drop + 0.5;
}

/** Evenly spaced along the table's edge, rather than across the screen, so the ends aren't crowded. */
function alongEdge(edge: (x: number) => number, from: number, to: number, count: number): number[] {
  if (count === 1) return [(from + to) / 2];
  const steps = 60;
  const lengths = [0];
  const xAt = (i: number) => from + ((to - from) * i) / steps;
  for (let i = 1; i <= steps; i++) lengths.push(lengths[i - 1] + Math.hypot(xAt(i) - xAt(i - 1), edge(xAt(i)) - edge(xAt(i - 1))));
  const whole = lengths[steps];
  return Array.from({ length: count }, (_, k) => {
    const want = (whole * k) / (count - 1);
    const i = Math.min(steps, Math.max(1, lengths.findIndex((l) => l >= want - 1e-6)));
    const part = (want - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    return xAt(i - 1 + Math.max(0, part));
  });
}

export function layoutTable(space: TableSpace): TableLayout {
  let best: TableLayout | null = null;
  let bestScore = 0;
  for (const choice of CHOICES) {
    let small = SMALLEST;
    let fits = place(space, small, choice);
    if (!fits) continue;
    let large = Math.max(small, Math.min(LARGEST, space.width * 0.3));
    while (large - small > 1) {
      const size = (small + large) / 2;
      const next = place(space, size, choice);
      if (next) [small, fits] = [size, next];
      else large = size;
    }
    // Being gathered round the table looks better than standing in a row, so that wins if it's close.
    const ys = fits.spots.map((s) => s.y);
    const score = fits.person * (1 + 0.6 * Math.min(1, (Math.max(...ys) - Math.min(...ys)) / fits.person));
    if (score > bestScore) [best, bestScore] = [fits, score];
  }
  if (best && (best.person >= 40 || space.labelWidth <= 40)) return best;
  // Too tight for that: names get shortened instead.
  if (space.labelWidth > 40) return layoutTable({ ...space, labelWidth: 40 });
  return best ?? place(space, SMALLEST, { wide: 1, close: 0.4, round: 0.3 }, true)!;
}
