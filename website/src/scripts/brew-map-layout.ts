// Force layout for the brew map. Kept free of DOM code so it can be tested on its own.

export type LayoutMode = 'similarity' | 'style';
export type Point = { x: number; y: number };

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
  // Style layout: the slot this body is pulled towards.
  anchor?: Point;
  // Bounding box of the circle and its label, relative to (x, y).
  box: { halfWidth: number; halfHeight: number; offsetY: number };
}

const VELOCITY_KEEP = 0.6;
const SPRING_STRENGTH = 0.12;
const CENTER_STRENGTH = 0.002;
const ANCHOR_STRENGTH = 0.06;
// Free space kept between the boxes of neighbouring bodies.
const BOX_GAP = 8;
// Style layout spacing: between members of a cluster, between clusters, and above each cluster for its title.
const SLOT_GAP = 12;
const CLUSTER_GAP = 36;
const CLUSTER_TITLE = 26;
// Width-to-height ratio the clusters are packed into, matching the landscape map area.
const PACKING_ASPECT = 1.6;

// Distance a pair settles at: near-identical batches sit side by side, unrelated ones far apart.
// Squaring spreads the middle range, where most beer pairs fall, so close relatives stand out.
export function targetDistance(similarity: number): number {
  return 70 + 380 * (1 - similarity) ** 2;
}

// Style layout: one slot per body. Clusters flow left to right in list order and wrap into rows,
// and the members of a cluster sit in a grid of up to two columns sized to their labels.
export function styleSlots(groups: Body[][]): Point[][] {
  const clusters = groups.map((members) => {
    const columns = Math.min(members.length, 2);
    const slotWidth = Math.max(...members.map((member) => member.box.halfWidth * 2)) + SLOT_GAP;
    const slotHeight = Math.max(...members.map((member) => member.box.halfHeight * 2)) + SLOT_GAP;
    const rows = Math.ceil(members.length / columns);
    return { members, columns, slotWidth, slotHeight, width: columns * slotWidth, height: CLUSTER_TITLE + rows * slotHeight, slots: [] as Point[] };
  });
  const area = clusters.reduce((sum, cluster) => sum + (cluster.width + CLUSTER_GAP) * (cluster.height + CLUSTER_GAP), 0);
  const maxRowWidth = Math.max(...clusters.map((cluster) => cluster.width), Math.sqrt(area * PACKING_ASPECT));

  const rows: { clusters: typeof clusters; width: number; height: number }[] = [];
  for (const cluster of clusters) {
    const row = rows[rows.length - 1];
    if (row && row.width + CLUSTER_GAP + cluster.width <= maxRowWidth) {
      row.clusters.push(cluster);
      row.width += CLUSTER_GAP + cluster.width;
      row.height = Math.max(row.height, cluster.height);
    } else {
      rows.push({ clusters: [cluster], width: cluster.width, height: cluster.height });
    }
  }

  // Centre the rows around the origin.
  let top = -(rows.reduce((sum, row) => sum + row.height, 0) + CLUSTER_GAP * (rows.length - 1)) / 2;
  for (const row of rows) {
    let left = -row.width / 2;
    for (const cluster of row.clusters) {
      cluster.slots = cluster.members.map((member, index) => ({
        x: left + ((index % cluster.columns) + 0.5) * cluster.slotWidth,
        // Slots line up the boxes; a body's centre sits above its box centre by offsetY.
        y: top + CLUSTER_TITLE + (Math.floor(index / cluster.columns) + 0.5) * cluster.slotHeight - member.box.offsetY,
      }));
      left += cluster.width + CLUSTER_GAP;
    }
    top += row.height + CLUSTER_GAP;
  }
  return clusters.map((cluster) => cluster.slots);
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

// One simulation step. `alpha` (1 → 0) scales the forces as the layout cools down.
export function tick(bodies: Body[], similarity: number[][], mode: LayoutMode, alpha: number): void {
  const active = bodies.map((body, index) => ({ body, index })).filter(({ body }) => body.active);
  if (mode === 'similarity') applySprings(active, similarity, alpha);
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

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
