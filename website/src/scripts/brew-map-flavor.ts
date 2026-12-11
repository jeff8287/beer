import type { Matrix } from './brew-map-beads';
import { beeswarm, niceScale, project } from './brew-map-geometry';
import { tick, type Body } from './brew-map-layout';
import { formatFeature, svgElement, svgText, type FeatureDef, type NodeView, type Placement } from './brew-map-shared';

// Plot sizes in world units.
const STRIP_LENGTH = 760;
const PLOT_WIDTH = 700;
const PLOT_HEIGHT = 460;
const CUBE_HALF = 200;
const VIEW_DISTANCE = 1400;
// Room around the cube's corners for tick labels and axis titles.
const CUBE_PADDING = 90;
// Batch circles are drawn smaller here so close values stay apart.
export const FLAVOR_SCALE = 0.6;
// The cube draws its beads at least this many pixels across for a batch of REFERENCE_RADIUS at the zoom that fits
// the cube, so their pictures stay recognisable on a phone. Bead sizes stay between the two cube scales below.
const CUBE_BEAD_PIXELS = 34;
const REFERENCE_RADIUS = 28;
const MIN_CUBE_SCALE = 0.75;
const MAX_CUBE_SCALE = 1.6;
// Beads that would overlap on screen are nudged apart, each by at most SPREAD_LIMIT of its radius, so the batches
// behind stay visible. A bead counts as SPREAD_MARGIN wider than its circle, the background band around it. Ready
// and fermenting batches are stiffer, so their neighbours make way for them.
const SPREAD_LIMIT = 1.3;
const SPREAD_MARGIN = 4;
const SPREAD_ROUNDS = 14;
const SPREAD_STIFFNESS: Record<string, number> = { ready: 4, fermenting: 2 };
const DEFAULT_ANGLES = { yaw: -0.62, pitch: 0.38 };
const PITCH_LIMIT = 1.3;
const TURN_EASE = 0.1;
// The first time the cube opens it makes one full turn on its way to the starting angle, taking this long.
const SPIN_MS = 3600;
// Distance from the cube's centre to a corner, the farthest any batch can be from the middle of the view.
const CUBE_DEPTH = CUBE_HALF * Math.sqrt(3);
// How much of a batch's bead shows at the far corner of the cube. Nearer beads show more, all of it at the near corner.
const FAR_FADE = 0.5;
// Once the cube stops, the bead labels swing back to face the viewer, most of the way in three times this.
const LABEL_SETTLE_SECONDS = 0.2;
// Steps of the force layout that nudge overlapping batches apart in the 2D plot.
const SETTLE_STEPS = 160;
// Batches with the same three values are spread around a circle this wide.
const TIE_SPREAD = 14;

type Point3 = { x: number; y: number; z: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };
// Stem, guide lines and axis value labels of the batch under the pointer or selected.
type FocusParts = { group: SVGGElement; stem: SVGLineElement; guides: SVGLineElement[]; values: SVGGElement[] };

interface Axis {
  feature: FeatureDef;
  lo: number;
  hi: number;
  ticks: number[];
}

function axisTitle(feature: FeatureDef): string {
  return feature.label + ' (' + feature.unit + ')';
}

// Tick values without trailing zeros, so a 10 g/L tick reads 10 rather than 10.0.
function tickText(feature: FeatureDef, value: number): string {
  return String(Number(formatFeature(feature, value)));
}

function setLine(element: SVGLineElement, a: { x: number; y: number }, b: { x: number; y: number }) {
  element.setAttribute('x1', a.x.toFixed(1));
  element.setAttribute('y1', a.y.toFixed(1));
  element.setAttribute('x2', b.x.toFixed(1));
  element.setAttribute('y2', b.y.toFixed(1));
}

// The rotation project() applies, as rows giving screen x, screen y (up) and depth.
function rotationMatrix(yaw: number, pitch: number): Matrix {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return [[cy, 0, sy], [sp * sy, cp, -sp * cy], [-cp * sy, sp, cp * cy]];
}

// A label turned by offset from facing the viewer, as a matrix from directions on screen to directions on the label.
function turnMatrix(offset: { yaw: number; pitch: number }): Matrix {
  const facing = rotationMatrix(DEFAULT_ANGLES.yaw, DEFAULT_ANGLES.pitch);
  const turned = rotationMatrix(DEFAULT_ANGLES.yaw + offset.yaw, DEFAULT_ANGLES.pitch + offset.pitch);
  return facing.map((row) => turned.map((other) => row[0] * other[0] + row[1] * other[1] + row[2] * other[2]));
}

// The flavor view: batches placed by one, two or three flavor features as a strip, a scatter plot or a rotatable cube.
export function createFlavor(layer: SVGGElement, reducedMotion: boolean) {
  let axes: Axis[] = [];
  let extent: Bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  const placements = new Map<NodeView, Placement>();
  const points = new Map<NodeView, Point3>();
  // Elements of the cube, redrawn whenever the angles change.
  let cubeParts: (() => void)[] = [];
  let angles = { ...DEFAULT_ANGLES };
  let goal = { ...DEFAULT_ANGLES };
  // Start time of the first opening turn while it runs.
  let spinStart: number | null = null;
  let hasSpun = false;
  // How much the map shrinks batch circles at the current zoom, so shadows match the circles above them.
  let symbolScale = 1;
  // Size of the cube's beads relative to the batch circles of the force layouts.
  let cubeScale = MIN_CUBE_SCALE;
  let drawnKey = '';
  // Where each batch shows in the cube: its projected point nudged clear of overlapping beads, worked out again
  // whenever the angles or the bead sizes change.
  let spots = new Map<NodeView, Placement>();
  let spotsKey = '';
  let focused: NodeView | null = null;
  let focusParts: FocusParts | null = null;
  // The bead labels turn with the cube while it moves, by labelOffset from facing the viewer. labelAngles are the
  // cube angles they last followed. While the user holds the cube they keep their turn.
  let labelOffset = { yaw: 0, pitch: 0 };
  let labelAngles = { ...angles };
  let labelTime = 0;
  let held = false;

  function fraction(axis: Axis, view: NodeView): number {
    return (view.node.features[axis.feature.id]! - axis.lo) / (axis.hi - axis.lo);
  }

  function line(attributes: Record<string, string | number>, className: string) {
    layer.append(svgElement('line', { ...attributes, class: className }));
  }

  function label(content: string, x: number, y: number, className: string, anchor: string) {
    layer.append(svgText(content, { x, y, class: className, 'text-anchor': anchor }));
  }

  function buildStrip(active: NodeView[]) {
    const [axis] = axes;
    const xs = active.map((view) => (fraction(axis, view) - 0.5) * STRIP_LENGTH);
    const diameter = Math.max(...active.map((view) => view.radius)) * FLAVOR_SCALE * 2 + 4;
    const offsets = beeswarm(xs, diameter);
    active.forEach((view, index) => placements.set(view, { x: xs[index], y: offsets[index], scale: FLAVOR_SCALE, depth: 0 }));
    const top = Math.min(0, ...offsets) - diameter / 2 - 10;
    const bottom = Math.max(0, ...offsets) + diameter / 2 + 28;
    for (const value of axis.ticks) {
      const x = ((value - axis.lo) / (axis.hi - axis.lo) - 0.5) * STRIP_LENGTH;
      line({ x1: x, y1: top, x2: x, y2: bottom }, 'fl-grid');
      label(tickText(axis.feature, value), x, bottom + 18, 'fl-tick', 'middle');
    }
    line({ x1: -STRIP_LENGTH / 2, y1: bottom, x2: STRIP_LENGTH / 2, y2: bottom }, 'fl-axis');
    label(axisTitle(axis.feature), 0, bottom + 44, 'fl-title', 'middle');
    extent = { minX: -STRIP_LENGTH / 2 - 40, maxX: STRIP_LENGTH / 2 + 40, minY: top - 10, maxY: bottom + 56 };
  }

  function buildPlot(active: NodeView[]) {
    const [xAxis, yAxis] = axes;
    const bodies: Body[] = active.map((view) => {
      const x = (fraction(xAxis, view) - 0.5) * PLOT_WIDTH;
      const y = (0.5 - fraction(yAxis, view)) * PLOT_HEIGHT;
      const half = view.radius * FLAVOR_SCALE + 1;
      return { x, y, vx: 0, vy: 0, radius: half, fixed: false, active: true, anchor: { x, y }, box: { halfWidth: half, halfHeight: half, offsetY: 0 } };
    });
    for (let step = 0; step < SETTLE_STEPS; step += 1) tick(bodies, [], 'anchors', 0.2);
    active.forEach((view, index) => placements.set(view, { x: bodies[index].x, y: bodies[index].y, scale: FLAVOR_SCALE, depth: 0 }));

    const left = -PLOT_WIDTH / 2 - 24;
    const right = PLOT_WIDTH / 2 + 24;
    const top = -PLOT_HEIGHT / 2 - 24;
    const bottom = PLOT_HEIGHT / 2 + 24;
    for (const value of xAxis.ticks) {
      const x = ((value - xAxis.lo) / (xAxis.hi - xAxis.lo) - 0.5) * PLOT_WIDTH;
      line({ x1: x, y1: top, x2: x, y2: bottom }, 'fl-grid');
      label(tickText(xAxis.feature, value), x, bottom + 18, 'fl-tick', 'middle');
    }
    for (const value of yAxis.ticks) {
      const y = (0.5 - (value - yAxis.lo) / (yAxis.hi - yAxis.lo)) * PLOT_HEIGHT;
      line({ x1: left, y1: y, x2: right, y2: y }, 'fl-grid');
      label(tickText(yAxis.feature, value), left - 8, y + 4, 'fl-tick', 'end');
    }
    line({ x1: left, y1: bottom, x2: right, y2: bottom }, 'fl-axis');
    line({ x1: left, y1: top, x2: left, y2: bottom }, 'fl-axis');
    label(axisTitle(xAxis.feature), 0, bottom + 44, 'fl-title', 'middle');
    const yTitle = svgText(axisTitle(yAxis.feature), { class: 'fl-title', 'text-anchor': 'middle', transform: 'translate(' + (left - 58) + ' 0) rotate(-90)' });
    layer.append(yTitle);
    extent = { minX: left - 78, maxX: right + 16, minY: top - 16, maxY: bottom + 56 };
  }

  function toScreen(point: Point3) {
    return project(point, angles.yaw, angles.pitch, VIEW_DISTANCE);
  }

  function cubeLine(from: Point3, to: Point3, className: string) {
    const element = svgElement('line', { class: className });
    layer.append(element);
    cubeParts.push(() => setLine(element, toScreen(from), toScreen(to)));
  }

  function cubeText(content: string, at: Point3, className: string, anchor: string) {
    const element = svgText(content, { class: className, 'text-anchor': anchor });
    layer.append(element);
    cubeParts.push(() => {
      const point = toScreen(at);
      element.setAttribute('x', point.x.toFixed(1));
      element.setAttribute('y', (point.y + 4).toFixed(1));
    });
  }

  // Shows the focused batch's three values on the axes, each on a dark label sized to its text.
  function labelFocus() {
    if (!focusParts) return;
    focusParts.group.classList.toggle('is-hidden', !focused);
    if (!focused) return;
    const node = focused.node;
    axes.forEach((axis, index) => {
      const background = focusParts!.values[index].querySelector('rect')!;
      const text = focusParts!.values[index].querySelector('text')!;
      const approx = axis.feature.estimatedBy.some((field) => node.estimated.includes(field)) ? '≈' : '';
      text.textContent = approx + formatFeature(axis.feature, node.features[axis.feature.id]!);
      const box = text.getBBox();
      background.setAttribute('x', (box.x - 5).toFixed(1));
      background.setAttribute('y', (box.y - 2).toFixed(1));
      background.setAttribute('width', (box.width + 10).toFixed(1));
      background.setAttribute('height', (box.height + 4).toFixed(1));
      background.setAttribute('rx', ((box.height + 4) / 2).toFixed(1));
    });
  }

  // Stops the cube where it is, as when the user takes hold of it.
  function stopTurning() {
    spinStart = null;
    goal = { ...angles };
  }

  function spotsNow(): Map<NodeView, Placement> {
    const key = [angles.yaw, angles.pitch, cubeScale, symbolScale].map((value) => value.toFixed(4)).join(',');
    if (key === spotsKey) return spots;
    spotsKey = key;
    const beads = [...points].map(([view, point]) => {
      const screen = toScreen(point);
      const scale = cubeScale * screen.scale;
      const radius = view.radius * scale * symbolScale;
      return {
        view, x: screen.x, y: screen.y, homeX: screen.x, homeY: screen.y, scale, depth: screen.depth,
        reach: radius + SPREAD_MARGIN * scale * symbolScale,
        limit: radius * SPREAD_LIMIT,
        stiffness: SPREAD_STIFFNESS[view.node.status] ?? 1,
      };
    });
    for (let round = 0; round < SPREAD_ROUNDS; round += 1) {
      beads.forEach((a, i) => {
        for (const b of beads.slice(i + 1)) {
          const distance = Math.hypot(b.x - a.x, b.y - a.y);
          const overlap = a.reach + b.reach - distance;
          if (overlap <= 0) continue;
          // Beads on the same spot part along a fixed direction, so the layout does not flicker.
          const [dx, dy] = distance > 0.01 ? [(b.x - a.x) / distance, (b.y - a.y) / distance] : [1, 0];
          // Each round closes half the overlap, the less stiff bead moving more.
          const step = overlap / 2 / (a.stiffness + b.stiffness);
          a.x -= dx * step * b.stiffness;
          a.y -= dy * step * b.stiffness;
          b.x += dx * step * a.stiffness;
          b.y += dy * step * a.stiffness;
        }
      });
      for (const bead of beads) {
        const shift = Math.hypot(bead.x - bead.homeX, bead.y - bead.homeY);
        if (shift <= bead.limit) continue;
        bead.x = bead.homeX + ((bead.x - bead.homeX) / shift) * bead.limit;
        bead.y = bead.homeY + ((bead.y - bead.homeY) / shift) * bead.limit;
      }
    }
    spots = new Map(beads.map((bead) => [bead.view, { x: bead.x, y: bead.y, scale: bead.scale, depth: bead.depth }]));
    return spots;
  }

  // Moves the cube one frame on towards its target angles. Returns true while it is still turning.
  function turnCube(now: number): boolean {
    if (spinStart !== null) {
      const progress = Math.min(1, (now - spinStart) / SPIN_MS);
      const eased = (1 - Math.cos(Math.PI * progress)) / 2;
      angles = { yaw: goal.yaw * eased, pitch: goal.pitch * eased };
      if (progress < 1) return true;
      spinStart = null;
    }
    const yawLeft = goal.yaw - angles.yaw;
    const pitchLeft = goal.pitch - angles.pitch;
    if (Math.abs(yawLeft) < 0.001 && Math.abs(pitchLeft) < 0.001) {
      angles = { ...goal };
      return false;
    }
    const ease = reducedMotion ? 1 : TURN_EASE;
    angles = { yaw: angles.yaw + yawLeft * ease, pitch: angles.pitch + pitchLeft * ease };
    return true;
  }

  // Turns the bead labels with the cube's last move. Once the cube stops and nobody holds it they swing back to
  // face the viewer. Returns true while they are still swinging back.
  function followLabels(now: number, cubeTurning: boolean): boolean {
    const seconds = labelTime ? Math.min(0.1, (now - labelTime) / 1000) : 0;
    labelTime = now;
    labelOffset = { yaw: labelOffset.yaw + angles.yaw - labelAngles.yaw, pitch: labelOffset.pitch + angles.pitch - labelAngles.pitch };
    labelAngles = { ...angles };
    if (held || cubeTurning) return false;
    // The picture repeats every half turn round a bead, so the labels take the short way back.
    const yaw = labelOffset.yaw - Math.PI * Math.round(labelOffset.yaw / Math.PI);
    const keep = reducedMotion ? 0 : Math.exp(-seconds / LABEL_SETTLE_SECONDS);
    labelOffset = { yaw: yaw * keep, pitch: labelOffset.pitch * keep };
    if (Math.abs(labelOffset.yaw) + Math.abs(labelOffset.pitch) > 0.002) return true;
    labelOffset = { yaw: 0, pitch: 0 };
    return false;
  }

  function buildCube(active: NodeView[]) {
    const R = CUBE_HALF;
    const position = (axis: Axis, view: NodeView) => (fraction(axis, view) - 0.5) * 2 * R;
    const ties = new Map<string, NodeView[]>();
    for (const view of active) {
      const point = { x: position(axes[0], view), y: position(axes[1], view), z: position(axes[2], view) };
      points.set(view, point);
      const key = [point.x, point.y, point.z].map((value) => value.toFixed(0)).join(',');
      ties.set(key, [...(ties.get(key) ?? []), view]);
    }
    for (const group of ties.values()) {
      if (group.length < 2) continue;
      group.forEach((view, index) => {
        const angle = (index / group.length) * Math.PI * 2;
        const point = points.get(view)!;
        point.x += Math.cos(angle) * TIE_SPREAD;
        point.z += Math.sin(angle) * TIE_SPREAD;
      });
    }

    const tickPosition = (axis: Axis, value: number) => ((value - axis.lo) / (axis.hi - axis.lo) - 0.5) * 2 * R;
    // Floor grid and the twelve cube edges.
    for (const value of axes[0].ticks) cubeLine({ x: tickPosition(axes[0], value), y: -R, z: -R }, { x: tickPosition(axes[0], value), y: -R, z: R }, 'fl-grid');
    for (const value of axes[2].ticks) cubeLine({ x: -R, y: -R, z: tickPosition(axes[2], value) }, { x: R, y: -R, z: tickPosition(axes[2], value) }, 'fl-grid');
    // A soft shadow under each batch on the floor. Higher batches cast wider, fainter shadows.
    for (const [view, point] of points) {
      const height = (point.y + R) / (2 * R);
      const shadow = svgElement('ellipse', { class: 'fl-shadow', opacity: (1 - 0.65 * height).toFixed(2) });
      layer.append(shadow);
      cubeParts.push(() => {
        const foot = toScreen({ x: point.x, y: -R, z: point.z });
        const radius = view.radius * cubeScale * symbolScale * (0.8 + 0.9 * height) * foot.scale;
        shadow.setAttribute('cx', foot.x.toFixed(1));
        shadow.setAttribute('cy', foot.y.toFixed(1));
        shadow.setAttribute('rx', radius.toFixed(1));
        // A circle on the floor looks flattened by the sine of the angle the floor is seen at.
        shadow.setAttribute('ry', (radius * Math.abs(Math.sin(angles.pitch))).toFixed(1));
      });
    }
    for (const a of [-R, R]) {
      for (const b of [-R, R]) {
        cubeLine({ x: -R, y: a, z: b }, { x: R, y: a, z: b }, 'fl-edge');
        cubeLine({ x: a, y: -R, z: b }, { x: a, y: R, z: b }, 'fl-edge');
        cubeLine({ x: a, y: b, z: -R }, { x: a, y: b, z: R }, 'fl-edge');
      }
    }
    // Ticks along the three edges that face the viewer at the starting angle.
    for (const value of axes[0].ticks) cubeText(tickText(axes[0].feature, value), { x: tickPosition(axes[0], value), y: -R, z: R * 1.14 }, 'fl-tick', 'middle');
    for (const value of axes[1].ticks) cubeText(tickText(axes[1].feature, value), { x: -R * 1.1, y: tickPosition(axes[1], value), z: R }, 'fl-tick', 'end');
    for (const value of axes[2].ticks) cubeText(tickText(axes[2].feature, value), { x: R * 1.12, y: -R, z: tickPosition(axes[2], value) }, 'fl-tick', 'start');
    cubeText(axisTitle(axes[0].feature), { x: 0, y: -R, z: R * 1.4 }, 'fl-title', 'middle');
    cubeText(axisTitle(axes[1].feature), { x: -R, y: R * 1.16, z: R }, 'fl-title', 'middle');
    cubeText(axisTitle(axes[2].feature), { x: R * 1.45, y: -R, z: 0 }, 'fl-title', 'start');
    // A faint stem from each bead down to its shadow shows its height. It starts where the bead shows, which may be
    // nudged off its point, and ends at the batch's true place on the floor. Farther batches fade.
    for (const [view, point] of points) {
      const stem = svgElement('line', { class: 'fl-stem' });
      layer.append(stem);
      cubeParts.push(() => {
        const spot = spotsNow().get(view)!;
        setLine(stem, spot, toScreen({ x: point.x, y: -R, z: point.z }));
        const nearness = Math.min(1, Math.max(0, (spot.depth + CUBE_DEPTH) / (2 * CUBE_DEPTH)));
        view.group.style.setProperty('--fade', (FAR_FADE + (1 - FAR_FADE) * nearness).toFixed(2));
      });
    }

    // The focused batch gets a solid stem and dashed guides to its value on each axis, placed where that
    // axis has its ticks.
    const group = svgElement('g', { class: 'fl-focus is-hidden' });
    const parts: FocusParts = {
      group,
      stem: svgElement('line', { class: 'fl-stem-focus' }),
      guides: [0, 1, 2, 3].map(() => svgElement('line', { class: 'fl-guide' })),
      values: ['middle', 'end', 'start'].map((anchor) => {
        const value = svgElement('g', { class: 'fl-value' });
        value.append(svgElement('rect'), svgText('', { y: 4, 'text-anchor': anchor }));
        return value;
      }),
    };
    group.append(...parts.guides, parts.stem, ...parts.values);
    layer.append(group);
    focusParts = parts;
    cubeParts.push(() => {
      const point = focused ? points.get(focused) : undefined;
      if (!point) return;
      const foot = { x: point.x, y: -R, z: point.z };
      const wall = { x: -R, y: point.y, z: point.z };
      setLine(parts.stem, spotsNow().get(focused!)!, toScreen(foot));
      const guides: [Point3, Point3][] = [
        [foot, { x: point.x, y: -R, z: R }],
        [foot, { x: R, y: -R, z: point.z }],
        [point, wall],
        [wall, { x: -R, y: point.y, z: R }],
      ];
      guides.forEach(([from, to], index) => setLine(parts.guides[index], toScreen(from), toScreen(to)));
      const valuePlaces = [
        { x: point.x, y: -R, z: R * 1.14 },
        { x: -R * 1.1, y: point.y, z: R },
        { x: R * 1.12, y: -R, z: point.z },
      ];
      valuePlaces.forEach((place, index) => {
        const screen = toScreen(place);
        parts.values[index].setAttribute('transform', 'translate(' + screen.x.toFixed(1) + ' ' + screen.y.toFixed(1) + ')');
      });
    });
    // Fit the cube as seen from the starting angle. The fit stays put while the user turns the cube.
    const corners = [-R, R].flatMap((x) => [-R, R].flatMap((y) => [-R, R].map((z) => project({ x, y, z }, DEFAULT_ANGLES.yaw, DEFAULT_ANGLES.pitch, VIEW_DISTANCE))));
    extent = {
      minX: Math.min(...corners.map((corner) => corner.x)) - CUBE_PADDING,
      maxX: Math.max(...corners.map((corner) => corner.x)) + CUBE_PADDING * 1.6,
      minY: Math.min(...corners.map((corner) => corner.y)) - CUBE_PADDING * 0.6,
      maxY: Math.max(...corners.map((corner) => corner.y)) + CUBE_PADDING,
    };
  }

  return {
    get dimensions() {
      return axes.length;
    },

    // Places the active batches by the chosen features. Every active batch must have a value for each.
    build(views: NodeView[], chosen: FeatureDef[]) {
      const active = views.filter((view) => view.active);
      const enteringCube = chosen.length === 3 && axes.length !== 3;
      axes = chosen.map((feature) => {
        const values = active.length > 0 ? active.map((view) => view.node.features[feature.id]!) : [0, 1];
        return { feature, ...niceScale(Math.min(...values), Math.max(...values)) };
      });
      layer.replaceChildren();
      placements.clear();
      points.clear();
      cubeParts = [];
      drawnKey = '';
      spotsKey = '';
      focused = null;
      focusParts = null;
      // Entering 3D starts face-on, like the 2D plot, and swings round to an angled view.
      // The first time, it makes a full turn on the way, unless the user prefers less motion.
      if (enteringCube) {
        angles = { yaw: 0, pitch: 0 };
        goal = { ...DEFAULT_ANGLES };
        if (!hasSpun && !reducedMotion) {
          hasSpun = true;
          spinStart = performance.now();
          goal = { yaw: DEFAULT_ANGLES.yaw - Math.PI * 2, pitch: DEFAULT_ANGLES.pitch };
        }
      }
      labelOffset = { yaw: 0, pitch: 0 };
      labelAngles = { ...angles };
      if (active.length === 0) return;
      if (axes.length === 1) buildStrip(active);
      else if (axes.length === 2) buildPlot(active);
      else buildCube(active);
    },

    placement(view: NodeView): Placement | undefined {
      return points.has(view) ? spotsNow().get(view) : placements.get(view);
    },

    // Sizes the cube's beads for the zoom that fits the whole view. Returns true when their size changes.
    fitBeads(fitZoom: number): boolean {
      const scale = Math.min(MAX_CUBE_SCALE, Math.max(MIN_CUBE_SCALE, CUBE_BEAD_PIXELS / (2 * REFERENCE_RADIUS * fitZoom)));
      if (Math.abs(scale - cubeScale) < 0.005) return false;
      cubeScale = scale;
      return axes.length === 3;
    },

    // Shows the stem and axis values of a batch in the cube, or of none. Returns true when that changes.
    focus(view: NodeView | null): boolean {
      const next = view && points.has(view) ? view : null;
      if (next === focused) return false;
      focused = next;
      drawnKey = '';
      labelFocus();
      return true;
    },

    // Eases the cube towards its target angles and the bead labels after it. Returns true while either moves.
    turn(now: number): boolean {
      if (axes.length !== 3) return false;
      const turning = turnCube(now);
      return followLabels(now, turning) || turning;
    },

    // The user takes hold of the cube: it stops turning, and the bead labels keep their turn until let go.
    grab() {
      stopTurning();
      held = true;
    },

    release() {
      held = false;
    },

    // How the bead labels are turned, as a matrix from directions on screen to directions on a label.
    labelTurn(): Matrix {
      return turnMatrix(labelOffset);
    },

    // A label turned round by yaw from facing the viewer, as the focused bead turns to face front.
    facingTurn(yaw: number): Matrix {
      return turnMatrix({ yaw, pitch: 0 });
    },

    rotate(yaw: number, pitch: number) {
      stopTurning();
      goal = { yaw: goal.yaw + yaw, pitch: Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, goal.pitch + pitch)) };
      angles = { ...goal };
    },

    render(scale: number) {
      const key = [angles.yaw, angles.pitch, scale, cubeScale].map((value) => value.toFixed(4)).join(',');
      if (key === drawnKey) return;
      drawnKey = key;
      symbolScale = scale;
      for (const update of cubeParts) update();
    },

    bounds(): Bounds {
      return extent;
    },
  };
}

