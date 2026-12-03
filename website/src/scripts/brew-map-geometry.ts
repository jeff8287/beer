// Pure geometry helpers for the brew map: region outlines, axis scales, strip packing and 3D projection.

export type Point = { x: number; y: number };
export type Rect = { minX: number; minY: number; maxX: number; maxY: number };

export function expandRect(rect: Rect, margin: number): Rect {
  return { minX: rect.minX - margin, minY: rect.minY - margin, maxX: rect.maxX + margin, maxY: rect.maxY + margin };
}

export function rectBounds(rects: Rect[]): Rect {
  return {
    minX: Math.min(...rects.map((rect) => rect.minX)),
    minY: Math.min(...rects.map((rect) => rect.minY)),
    maxX: Math.max(...rects.map((rect) => rect.maxX)),
    maxY: Math.max(...rects.map((rect) => rect.maxY)),
  };
}

// Twice the signed area of a loop: positive when it runs clockwise on screen (y down).
function loopArea(corners: Point[]): number {
  return corners.reduce((sum, corner, index) => {
    const next = corners[(index + 1) % corners.length];
    return sum + corner.x * next.y - next.x * corner.y;
  }, 0);
}

// Outline of the union of rectangles as closed loops of corner points, running clockwise on screen.
// Holes inside the union are filled.
export function rectUnionOutline(rects: Rect[]): Point[][] {
  const xs = [...new Set(rects.flatMap((rect) => [rect.minX, rect.maxX]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((rect) => [rect.minY, rect.maxY]))].sort((a, b) => a - b);
  // Cell (i, j) spans xs[i]..xs[i + 1] and ys[j]..ys[j + 1]. A difference grid counts the rectangles over each cell.
  const counts = xs.map(() => ys.map(() => 0));
  for (const rect of rects) {
    const [i0, i1, j0, j1] = [xs.indexOf(rect.minX), xs.indexOf(rect.maxX), ys.indexOf(rect.minY), ys.indexOf(rect.maxY)];
    counts[i0][j0] += 1;
    counts[i1][j0] -= 1;
    counts[i0][j1] -= 1;
    counts[i1][j1] += 1;
  }
  for (let i = 0; i < xs.length; i += 1) {
    for (let j = 0; j < ys.length; j += 1) {
      counts[i][j] += (i > 0 ? counts[i - 1][j] : 0) + (j > 0 ? counts[i][j - 1] : 0) - (i > 0 && j > 0 ? counts[i - 1][j - 1] : 0);
    }
  }
  const covered = (i: number, j: number) => i >= 0 && j >= 0 && i < xs.length - 1 && j < ys.length - 1 && counts[i][j] > 0;

  // Boundary edges between covered and uncovered cells, keyed by their start corner.
  const edges = new Map<string, [number, number][]>();
  const addEdge = (fromI: number, fromJ: number, toI: number, toJ: number) => {
    const key = fromI + ',' + fromJ;
    edges.set(key, [...(edges.get(key) ?? []), [toI, toJ]]);
  };
  for (let i = 0; i < xs.length - 1; i += 1) {
    for (let j = 0; j < ys.length - 1; j += 1) {
      if (!covered(i, j)) continue;
      if (!covered(i, j - 1)) addEdge(i, j, i + 1, j);
      if (!covered(i + 1, j)) addEdge(i + 1, j, i + 1, j + 1);
      if (!covered(i, j + 1)) addEdge(i + 1, j + 1, i, j + 1);
      if (!covered(i - 1, j)) addEdge(i, j + 1, i, j);
    }
  }

  const loops: Point[][] = [];
  for (const startKey of edges.keys()) {
    while ((edges.get(startKey) ?? []).length > 0) {
      const corners: Point[] = [];
      let [i, j] = startKey.split(',').map(Number);
      let direction = '';
      for (let key = startKey; (edges.get(key) ?? []).length > 0; key = i + ',' + j) {
        const [nextI, nextJ] = edges.get(key)!.shift()!;
        const nextDirection = Math.sign(nextI - i) + ',' + Math.sign(nextJ - j);
        // Keep only the corners where the outline turns.
        if (nextDirection !== direction) corners.push({ x: xs[i], y: ys[j] });
        direction = nextDirection;
        [i, j] = [nextI, nextJ];
      }
      // The first corner is not a turn when the loop ends going the way it started.
      const [first, second] = corners;
      const last = corners[corners.length - 1];
      const straight = (first.x === last.x && first.x === second.x) || (first.y === last.y && first.y === second.y);
      if (corners.length > 2 && straight) corners.shift();
      loops.push(corners);
    }
  }
  // Holes are traced the other way round.
  return loops.filter((corners) => loopArea(corners) > 0);
}

// SVG path through closed loops of corner points, with each corner rounded by up to radius.
export function roundedLoopsPath(loops: Point[][], radius: number): string {
  return loops.map((corners) => corners.map((corner, index) => {
    const previous = corners[(index - 1 + corners.length) % corners.length];
    const next = corners[(index + 1) % corners.length];
    const before = Math.hypot(corner.x - previous.x, corner.y - previous.y);
    const after = Math.hypot(next.x - corner.x, next.y - corner.y);
    const round = Math.min(radius, before / 2, after / 2);
    const start = { x: corner.x + ((previous.x - corner.x) / before) * round, y: corner.y + ((previous.y - corner.y) / before) * round };
    const end = { x: corner.x + ((next.x - corner.x) / after) * round, y: corner.y + ((next.y - corner.y) / after) * round };
    return (index === 0 ? 'M' : 'L') + start.x.toFixed(1) + ' ' + start.y.toFixed(1)
      + 'Q' + corner.x.toFixed(1) + ' ' + corner.y.toFixed(1) + ' ' + end.x.toFixed(1) + ' ' + end.y.toFixed(1);
  }).join('') + 'Z').join('');
}


// An axis domain widened to round tick values, with about `count` ticks across [min, max].
export function niceScale(min: number, max: number, count = 4): { lo: number; hi: number; ticks: number[] } {
  const span = max - min || Math.abs(max) || 1;
  const rough = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough) ?? rough;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.max(Math.ceil(max / step - 1e-9) * step, lo + step);
  const ticks: number[] = [];
  for (let value = lo; value <= hi + step * 1e-6; value += step) ticks.push(Number(value.toFixed(6)));
  return { lo: ticks[0], hi: ticks[ticks.length - 1], ticks };
}

// Vertical offsets for circles of one diameter at fixed x positions on a line, so none overlap:
// each circle takes the free spot closest to the line, alternating above and below.
export function beeswarm(xs: number[], diameter: number): number[] {
  const placed: Point[] = [];
  const offsets = xs.map(() => 0);
  const order = xs.map((x, index) => ({ x, index })).sort((a, b) => a.x - b.x);
  for (const { x, index } of order) {
    let y = 0;
    for (let attempt = 1; placed.some((point) => Math.hypot(point.x - x, point.y - y) < diameter); attempt += 1) {
      y = (attempt % 2 === 1 ? 1 : -1) * Math.ceil(attempt / 2) * (diameter / 2);
    }
    placed.push({ x, y });
    offsets[index] = y;
  }
  return offsets;
}

// Rotates a point by yaw (around the vertical axis) then pitch, and applies perspective.
// Returns screen x/y and `scale`, which is larger for points closer to the viewer.
export function project(point: { x: number; y: number; z: number }, yaw: number, pitch: number, distance: number) {
  const x1 = point.x * Math.cos(yaw) + point.z * Math.sin(yaw);
  const z1 = -point.x * Math.sin(yaw) + point.z * Math.cos(yaw);
  const y2 = point.y * Math.cos(pitch) - z1 * Math.sin(pitch);
  const z2 = point.y * Math.sin(pitch) + z1 * Math.cos(pitch);
  const scale = distance / (distance - z2);
  return { x: x1 * scale, y: -y2 * scale, depth: z2, scale };
}
