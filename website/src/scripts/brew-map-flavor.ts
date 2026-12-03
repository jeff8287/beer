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
const DEFAULT_ANGLES = { yaw: -0.62, pitch: 0.38 };
const PITCH_LIMIT = 1.3;
const TURN_EASE = 0.1;
// Steps of the force layout that nudge overlapping batches apart in the 2D plot.
const SETTLE_STEPS = 160;
// Batches with the same three values are spread around a circle this wide.
const TIE_SPREAD = 14;

type Point3 = { x: number; y: number; z: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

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
  let drawnAngles = '';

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
    cubeParts.push(() => {
      const a = toScreen(from);
      const b = toScreen(to);
      element.setAttribute('x1', a.x.toFixed(1));
      element.setAttribute('y1', a.y.toFixed(1));
      element.setAttribute('x2', b.x.toFixed(1));
      element.setAttribute('y2', b.y.toFixed(1));
    });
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
    // A stem from each batch down to the floor shows its height.
    for (const point of points.values()) {
      cubeLine(point, { x: point.x, y: -R, z: point.z }, 'fl-stem');
      const foot = svgElement('circle', { class: 'fl-foot', r: 2.5 });
      layer.append(foot);
      cubeParts.push(() => {
        const base = toScreen({ x: point.x, y: -R, z: point.z });
        foot.setAttribute('cx', base.x.toFixed(1));
        foot.setAttribute('cy', base.y.toFixed(1));
      });
    }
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
      drawnAngles = '';
      // Entering 3D starts face-on, like the 2D plot, and swings round to an angled view.
      if (enteringCube) {
        angles = { yaw: 0, pitch: 0 };
        goal = { ...DEFAULT_ANGLES };
      }
      if (active.length === 0) return;
      if (axes.length === 1) buildStrip(active);
      else if (axes.length === 2) buildPlot(active);
      else buildCube(active);
    },

    placement(view: NodeView): Placement | undefined {
      const point = points.get(view);
      if (!point) return placements.get(view);
      const screen = toScreen(point);
      return { x: screen.x, y: screen.y, scale: FLAVOR_SCALE * screen.scale, depth: screen.depth };
    },

    // Eases the cube towards its target angles. Returns true while it is still turning.
    turn(): boolean {
      if (axes.length !== 3) return false;
      const yawLeft = goal.yaw - angles.yaw;
      const pitchLeft = goal.pitch - angles.pitch;
      if (Math.abs(yawLeft) < 0.001 && Math.abs(pitchLeft) < 0.001) {
        angles = { ...goal };
        return false;
      }
      const ease = reducedMotion ? 1 : TURN_EASE;
      angles = { yaw: angles.yaw + yawLeft * ease, pitch: angles.pitch + pitchLeft * ease };
      return true;
    },

    rotate(yaw: number, pitch: number) {
      goal = { yaw: goal.yaw + yaw, pitch: Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, goal.pitch + pitch)) };
      angles = { ...goal };
    },

    render() {
      const key = angles.yaw.toFixed(4) + ',' + angles.pitch.toFixed(4);
      if (key === drawnAngles) return;
      drawnAngles = key;
      for (const update of cubeParts) update();
    },

    bounds(): Bounds {
      return extent;
    },
  };
}
