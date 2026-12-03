// Force layout for the brew map. Kept free of DOM code so it can be tested on its own.

export type ForceMode = 'springs' | 'anchors';
export type Point = { x: number; y: number };
// The map area regions are packed into: a shape to fill on wide screens, or a width not to exceed on phones.
export type PackingFrame = { aspect: number } | { maxWidth: number };

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  // Held by the pointer: other bodies move around it.
  fixed: boolean;
  // Filtered-out bodies take no part in the layout.
  active: boolean;
  // Anchor layouts: the point this body is pulled towards.
  anchor?: Point;
  // Bounding box of the circle and its label, relative to (x, y).
  box: { halfWidth: number; halfHeight: number; offsetY: number };
}

// A group in the style hierarchy: either sub-groups or, at a leaf style, the batches themselves.
export interface RegionTree {
  key: string;
  label: { width: number; height: number };
  children: RegionTree[];
  members: Body[];
}

const VELOCITY_KEEP = 0.6;
const SPRING_STRENGTH = 0.12;
const CENTER_STRENGTH = 0.002;
const ANCHOR_STRENGTH = 0.06;
// Free space kept between the boxes of neighbouring bodies.
const BOX_GAP = 8;
// Space between batches inside a style.
const SLOT_GAP = 12;
// Space between a region outline and its contents, between sibling regions, and under a region title.
export const REGION_MARGIN = 12;
const REGION_GAP = 18;
export const LABEL_GAP = 6;

// Distance a pair settles at: near-identical batches sit side by side, unrelated ones far apart.
// Squaring spreads the middle range, where most beer pairs fall, so close relatives stand out.
export function targetDistance(similarity: number): number {
  return 70 + 380 * (1 - similarity) ** 2;
}

interface Packed {
  width: number;
  height: number;
  place(left: number, top: number): void;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

// Batches of one style in a grid of up to two columns. Each column is as wide as its widest batch and
// each row as tall as its tallest, so the outermost batches touch the edges of the grid.
function memberGrid(members: Body[]): Packed {
  const columns = Math.min(members.length, 2);
  const rows = Math.ceil(members.length / columns);
  const columnWidths = Array.from({ length: columns }, (_, column) =>
    Math.max(...members.filter((_, index) => index % columns === column).map((member) => member.box.halfWidth * 2)));
  const rowHeights = Array.from({ length: rows }, (_, row) =>
    Math.max(...members.slice(row * columns, (row + 1) * columns).map((member) => member.box.halfHeight * 2)));
  return {
    width: sum(columnWidths) + SLOT_GAP * (columns - 1),
    height: sum(rowHeights) + SLOT_GAP * (rows - 1),
    place(left, top) {
      members.forEach((member, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        member.anchor = {
          x: left + sum(columnWidths.slice(0, column)) + SLOT_GAP * column + columnWidths[column] / 2,
          // Slots line up the boxes; a body's centre sits above its box centre by offsetY.
          y: top + sum(rowHeights.slice(0, row)) + SLOT_GAP * row + rowHeights[row] / 2 - member.box.offsetY,
        };
      });
    },
  };
}

interface Column {
  items: Packed[];
  width: number;
  height: number;
}

interface Row {
  columns: Column[];
  width: number;
  height: number;
}

// Items go left to right in list order and wrap into centred rows no wider than maxRowWidth.
// Short items stack in a column while they fit within the row height, so they fill the space beside tall ones.
function flowRows(items: Packed[], gap: number, maxRowWidth: number): Packed {
  const rows: Row[] = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    const column = row?.columns[row.columns.length - 1];
    const widening = column ? Math.max(0, item.width - column.width) : 0;
    if (row && column && column.height + gap + item.height <= row.height && row.width + widening <= maxRowWidth) {
      column.items.push(item);
      column.height += gap + item.height;
      column.width += widening;
      row.width += widening;
    } else if (row && row.width + gap + item.width <= maxRowWidth) {
      row.columns.push({ items: [item], width: item.width, height: item.height });
      row.width += gap + item.width;
      row.height = Math.max(row.height, item.height);
    } else {
      rows.push({ columns: [{ items: [item], width: item.width, height: item.height }], width: item.width, height: item.height });
    }
  }
  const width = Math.max(...rows.map((row) => row.width));
  return {
    width,
    height: rows.reduce((sum, row) => sum + row.height, 0) + gap * (rows.length - 1),
    place(left, top) {
      let y = top;
      for (const row of rows) {
        let x = left + (width - row.width) / 2;
        for (const column of row.columns) {
          let columnY = y;
          for (const item of column.items) {
            item.place(x + (column.width - item.width) / 2, columnY);
            columnY += item.height + gap;
          }
          x += column.width + gap;
        }
        y += row.height + gap;
      }
    },
  };
}

function smallest(candidates: Packed[], cost: (candidate: Packed) => number): Packed {
  return candidates.reduce((best, candidate) => (cost(candidate) < cost(best) ? candidate : best));
}

// Tries every row width that ends a row after one more item. In a shape frame it keeps the arrangement
// that would appear largest when fitted into the frame; under a width limit, the shortest one that fits.
function flow(items: Packed[], gap: number, frame: PackingFrame): Packed {
  let rowWidth = -gap;
  const candidates = items.map((item) => {
    rowWidth += gap + item.width;
    return flowRows(items, gap, Math.max(rowWidth, ...items.map((other) => other.width)));
  });
  if ('aspect' in frame) return smallest(candidates, (candidate) => Math.max(candidate.width / frame.aspect, candidate.height));
  const fitting = candidates.filter((candidate) => candidate.width <= frame.maxWidth);
  return fitting.length > 0 ? smallest(fitting, (candidate) => candidate.height) : smallest(candidates, (candidate) => candidate.width);
}

// A region's block: its title on top, then its contents, all inside REGION_MARGIN.
function packRegion(region: RegionTree, frame: PackingFrame): Packed {
  // Under a width limit the contents must leave room for this region's margins.
  const inside = 'maxWidth' in frame ? { maxWidth: frame.maxWidth - REGION_MARGIN * 2 } : frame;
  const inner = region.children.length > 0
    ? flow(region.children.map((child) => packRegion(child, inside)), REGION_GAP, inside)
    : memberGrid(region.members);
  const header = region.label.height + LABEL_GAP;
  return {
    width: Math.max(inner.width, region.label.width) + REGION_MARGIN * 2,
    height: header + inner.height + REGION_MARGIN * 2,
    place(left, top) {
      inner.place(left + REGION_MARGIN, top + REGION_MARGIN + header);
    },
  };
}

// Gives every batch an anchor so each region gets its own block, nested in its parent and clear of its siblings.
export function packRegions(roots: RegionTree[], frame: PackingFrame): void {
  const packed = flow(roots.map((root) => packRegion(root, frame)), REGION_GAP * 2, frame);
  packed.place(-packed.width / 2, -packed.height / 2);
}

function applySprings(active: { body: Body; index: number }[], similarity: number[][], alpha: number) {
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i].body;
      const b = active[j].body;
      const dx = b.x - a.x || 0.01;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const rest = targetDistance(similarity[active[i].index][active[j].index]);
      // Close pairs pull harder than distant ones, so local neighbourhoods stay accurate.
      const pull = ((distance - rest) / distance) * SPRING_STRENGTH * (120 / rest) ** 2 * alpha;
      a.vx += dx * pull;
      a.vy += dy * pull;
      b.vx -= dx * pull;
      b.vy -= dy * pull;
    }
  }
  for (const { body } of active) {
    body.vx -= body.x * CENTER_STRENGTH * alpha;
    body.vy -= body.y * CENTER_STRENGTH * alpha;
  }
}

function applyAnchors(active: { body: Body }[], alpha: number) {
  for (const { body } of active) {
    if (!body.anchor) continue;
    body.vx += (body.anchor.x - body.x) * ANCHOR_STRENGTH * alpha;
    body.vy += (body.anchor.y - body.y) * ANCHOR_STRENGTH * alpha;
  }
}

// Pushes bodies apart wherever their boxes overlap, so circles and labels never stack.
// `strength` below 1 lets bodies slide through each other on their way to a new place.
function separate(bodies: Body[], strength: number) {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      const dx = b.x - a.x || 0.01;
      const dy = b.y + b.box.offsetY - (a.y + a.box.offsetY) || 0.01;
      const overlapX = a.box.halfWidth + b.box.halfWidth + BOX_GAP - Math.abs(dx);
      const overlapY = a.box.halfHeight + b.box.halfHeight + BOX_GAP - Math.abs(dy);
      if (overlapX <= 0 || overlapY <= 0) continue;
      // A body held by the pointer stays put; the other one moves the whole way.
      const shareA = b.fixed ? 1 : a.fixed ? 0 : 0.5;
      const shareB = 1 - shareA;
      // Move apart along the axis that needs the smaller shift.
      if (overlapX < overlapY) {
        const push = Math.sign(dx) * overlapX * strength;
        a.x -= push * shareA;
        b.x += push * shareB;
      } else {
        const push = Math.sign(dy) * overlapY * strength;
        a.y -= push * shareA;
        b.y += push * shareB;
      }
    }
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

// One simulation step. `alpha` (1 → 0) scales the forces as the layout cools down.
export function tick(bodies: Body[], similarity: number[][], mode: ForceMode, alpha: number): void {
  const active = bodies.map((body, index) => ({ body, index })).filter(({ body }) => body.active);
  if (mode === 'springs') applySprings(active, similarity, alpha);
  else applyAnchors(active, alpha);

  for (const { body } of active) {
    if (body.fixed) {
      body.vx = 0;
      body.vy = 0;
      continue;
    }
    body.vx *= VELOCITY_KEEP;
    body.vy *= VELOCITY_KEEP;
    body.x += body.vx;
    body.y += body.vy;
  }
  // Bodies first travel freely to their places, then overlaps are resolved as the layout cools
  // (no pushing above alpha 0.5, full pushing below 0.25).
  separate(active.map(({ body }) => body), clamp01((0.5 - alpha) * 4));
}
