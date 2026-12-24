// Where everyone stands round the game table, at any screen size. You're at the front (by your hand),
// so this places everybody else: along the back of the table, and down its sides when that lets them
// be bigger. The cards (or the bid panel) in the middle are never covered, and nor is anyone's face
// or bid.
export type TableSpot = {
  /** The middle of the person, and the top of their label. */
  x: number;
  y: number;
  /** How wide their label can be without touching anyone else's or the edge of the screen. */
  room: number;
  /** Down the side of the table, so they stand in front of it. */
  side: boolean;
};
export type TableLayout = {
  /** How wide each person is. */
  person: number;
  /** Clockwise from the person after you. */
  spots: TableSpot[];
  table: { left: number; top: number; width: number; height: number };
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
  /** The size of what's in the middle. */
  centre: { width: number; height: number };
};

/** A person is this many times as tall as they are wide (see Figure.svelte). */
export const FIGURE = 1.32;
const GAP = 6;
const LARGEST = 180;
const SMALLEST = 28;

function measure({ width, height, people, label, labelWidth, centre }: TableSpace, person: number, sides: number) {
  const slot = Math.max(person, labelWidth) + GAP;
  const back = people - 2 * sides;
  const head = label + person;
  /** Room for people next to the cards, rather than only above them. */
  const beside = centre.width + 2 * slot <= width;
  /** The back row fits between the people at the sides, so they can't overlap. */
  const between = (back + 2 * Math.min(sides, 1)) * slot <= width;
  /** Far enough down that a label covers the body behind it and not the face. */
  const step = label + person * 1.02;
  const highest = sides ? (between ? 0 : step) + (sides - 1) * step : 0;
  const lowestIn = (h: number) => (beside ? h - label - person * FIGURE : h - centre.height - head);
  const fits = back * slot <= width && head <= height - centre.height && (!sides || highest <= lowestIn(height));
  return { slot, back, head, beside, between, step, highest, lowestIn, fits };
}

export function layoutTable(space: TableSpace): TableLayout {
  const { width, height, people, label, centre } = space;

  // As big as they can be. Standing round the sides looks more like a real table, so it wins if it's close.
  let person = SMALLEST;
  let sides = 0;
  let best = 0;
  for (let s = 0; s <= 2 && people - 2 * s >= 1; s++) {
    let w = Math.min(LARGEST, width * 0.3);
    while (w > SMALLEST && !measure(space, w, s).fits) w -= 1;
    const score = w * (s === 1 ? 1.12 : 1);
    if (measure(space, w, s).fits && score > best) [best, person, sides] = [score, w, s];
  }
  // Too tight for that: names get shortened instead.
  if (person < 40 && space.labelWidth > 40) return layoutTable({ ...space, labelWidth: 40 });
  const { slot, back, head, beside, between, step, highest, lowestIn } = measure(space, person, sides);

  // The table comes up to the chins of the people behind it, and is never too tall for its width.
  const tableTop = Math.min(head + person * 0.06, height - centre.height);
  const below = height - tableTop;
  const tableWidth = beside ? Math.min(width - (sides ? slot : 0), Math.max(centre.width + 80 + person, below * 2.4)) : width;
  const forSides = sides ? highest + (beside ? label + person * FIGURE : centre.height + head) - tableTop : 0;
  const tableHeight = Math.min(below, Math.max(centre.height + 12, tableWidth * 0.55, forSides));
  const bottom = tableTop + tableHeight;
  const shift = (height - bottom) / 2;

  const lowest = Math.max(highest, lowestIn(bottom));
  const centreTop = sides && !beside ? bottom - centre.height : tableTop + (tableHeight - centre.height) / 2;
  const middle = width / 2;
  const sideX = beside
    ? Math.min((width - slot) / 2, Math.max(tableWidth / 2, (centre.width + slot) / 2 + GAP, between ? ((back + 1) * slot) / 2 : 0))
    : (width - slot) / 2;
  const besideY = tableTop + tableHeight / 2 - label - person * 0.6;
  const sideY = beside && sides === 1 ? Math.min(lowest, Math.max(highest, besideY)) : lowest;

  const span = sides && between ? 2 * sideX - slot : width;
  const spacing = Math.min(span / back, Math.max(person * 1.6, 170));
  // The back row curves round the table, as far as there's room to.
  const curve = Math.max(0, Math.min(person * 0.18, centreTop - head, sides && !between ? sideY - (sides - 1) * step - step : Infinity));

  const toEdge = (x: number) => 2 * Math.min(x, width - x);
  const side = (x: number, y: number): TableSpot => ({ x, y: y + shift, room: Math.min(toEdge(x), beside ? 2 * (sideX - centre.width / 2) - GAP : person * 1.9), side: true });
  // Lowest first on the left, then along the back, then down the right.
  const left = Array.from({ length: sides }, (_, i) => side(middle - sideX, sideY - i * step));
  const right = left.map((spot) => ({ ...spot, x: width - spot.x })).reverse();
  const along = Array.from({ length: back }, (_, i): TableSpot => {
    const from = i - (back - 1) / 2;
    const x = middle + from * spacing;
    const y = back > 1 ? curve * (from / ((back - 1) / 2)) ** 2 : 0;
    return { x, y: y + shift, room: Math.min(spacing - 4, toEdge(x)), side: false };
  });

  return {
    person,
    spots: [...left, ...along, ...right],
    table: { left: (width - tableWidth) / 2, top: tableTop + shift, width: tableWidth, height: tableHeight },
    centre: { x: middle, top: centreTop + shift }
  };
}
