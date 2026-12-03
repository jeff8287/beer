// Force layout for the brew map. Kept free of DOM code so it can be tested on its own.

export type LayoutMode = 'similarity' | 'style';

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
  // Style layout: the point this body is pulled towards.
  anchor?: { x: number; y: number };
  // Bounding box of the circle and its label, relative to (x, y).
  box: { halfWidth: number; halfHeight: number; offsetY: number };
}

const VELOCITY_KEEP = 0.6;
const SPRING_STRENGTH = 0.12;
const CENTER_STRENGTH = 0.002;
const ANCHOR_STRENGTH = 0.06;
// Free space kept between the boxes of neighbouring bodies.
const BOX_GAP = 8;
// Grid cell of one style cluster in the style layout.
const CLUSTER_WIDTH = 170;
const CLUSTER_HEIGHT = 180;

// Distance a pair settles at: near-identical batches sit side by side, unrelated ones far apart.
// Squaring spreads the middle range, where most beer pairs fall, so close relatives stand out.
export function targetDistance(similarity: number): number {
  return 70 + 380 * (1 - similarity) ** 2;
}

// Style clusters fill a grid row by row in list order, so neighbouring styles in the list are neighbours on the map.
export function styleAnchors(styles: string[]): Map<string, { x: number; y: number }> {
  // A wide grid suits the landscape map area.
  const columns = Math.ceil(Math.sqrt(styles.length * 1.6));
  const rows = Math.ceil(styles.length / columns);
  return new Map(styles.map((style, index) => [style, {
    x: ((index % columns) - (columns - 1) / 2) * CLUSTER_WIDTH,
    y: (Math.floor(index / columns) - (rows - 1) / 2) * CLUSTER_HEIGHT,
  }]));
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
function separate(bodies: Body[]) {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      const dx = b.x - a.x || 0.01;
      const dy = b.y + b.box.offsetY - (a.y + a.box.offsetY) || 0.01;
      const overlapX = a.box.halfWidth + b.box.halfWidth + BOX_GAP - Math.abs(dx);
      const overlapY = a.box.halfHeight + b.box.halfHeight + BOX_GAP - Math.abs(dy);
      if (overlapX <= 0 || overlapY <= 0) continue;
      const shareA = b.fixed ? 1 : a.fixed ? 0 : 0.5;
      const shareB = 1 - shareA;
      // Move apart along the axis that needs the smaller shift.
      if (overlapX < overlapY) {
        const push = Math.sign(dx) * overlapX;
        a.x -= push * shareA;
        b.x += push * shareB;
      } else {
        const push = Math.sign(dy) * overlapY;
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
  separate(active.map(({ body }) => body));
}
