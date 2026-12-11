import { ratingSummary } from '../data/tasting';
import { createBeads } from './brew-map-beads';
import { createFlavor } from './brew-map-flavor';
import { tick } from './brew-map-layout';
import { createRegions } from './brew-map-regions';
import { formatFeature, svgElement, type FeatureDef, type MapData, type MapNode, type NodeView, type Placement } from './brew-map-shared';
import { createTimeline } from './brew-map-timeline';
import { fetchRatings } from './tastings-api';

type MapView = 'style' | 'similarity' | 'flavor' | 'timeline';
const MAP_VIEWS: MapView[] = ['style', 'similarity', 'flavor', 'timeline'];
type Point = { x: number; y: number };
// Screen position = world position × k + (x, y).
type Camera = { x: number; y: number; k: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

interface Link {
  a: NodeView;
  b: NodeView;
  // Part of the always-on network: one of the two closest batches of either end.
  base: boolean;
  line: SVGLineElement;
}

type Gesture =
  | { kind: 'node'; view: NodeView; pointerId: number; start: Point; moved: boolean }
  // Dragging pans the map, or turns the cube in the 3D flavor view. A press that does not move is a click
  // on the batch or region title under the pointer.
  | { kind: 'pan' | 'rotate'; last: Point; start: Point; moved: boolean; pressed: NodeView | null; region: string | null }
  | { kind: 'pinch'; startDistance: number; startZoom: number; world: Point };

const NO_DATA_COLOR = '#b5aca0';
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;
const FIT_MAX_ZOOM = 1.6;
const FIT_PADDING = 32;
const REGION_MAX_ZOOM = 3;
// Below this zoom batch names are too small to read and are hidden.
const LABEL_ZOOM = 0.5;
// On a stage narrower than this (a phone) the style regions are packed no wider than the stage at
// READABLE_ZOOM and the camera fits their width, so batch names are readable from the start and
// the user pans down to the rest.
const NARROW_STAGE = 600;
const READABLE_ZOOM = 0.65;
const ALPHA_MIN = 0.004;
const ALPHA_DECAY = 0.985;
const NEIGHBORS_SHOWN = 3;
const BASE_LINKS_PER_NODE = 2;
const CLICK_TOLERANCE = 5;
const BUTTON_ZOOM = 1.5;
// Largest zoom step from a single wheel event, so coarse mouse wheels do not jump.
const WHEEL_STEP_LIMIT = 1.25;
// Time batches take to move to their places in the flavor and timeline views.
const MORPH_MS = 700;
const SCALE_EASE = 0.2;
// Cube rotation in radians per pixel dragged and per arrow key press.
const DRAG_TURN = 0.006;
const KEY_TURN = 0.2;
// The batch the 3D flavor cube brings forward grows by this much while its bead turns half round to face the viewer.
const FOCUS_ZOOM = 1.7;
const FOCUS_TURN_MS = 650;
const ZOOM_EASE = 0.22;
const MAX_FEATURES = 3;
const AXIS_NAMES = ['x', 'y', 'z'];
const DATE_FIELDS = [['Brewed', 'brew'], ['Released', 'release'], ['Finished', 'finished']] as const;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => '&#' + character.charCodeAt(0) + ';');
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// "Pumpkin Ale #02 — Hollow Night" becomes two label lines.
function labelLines(name: string): string[] {
  const match = name.match(/^(.*?)\s+[—-]\s+(.*)$/);
  return match ? [match[1], match[2]] : [name];
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}

// The open map comes from the address hash, such as /map/#flavor. Without one it is the Style map.
function viewFromHash(): MapView {
  const name = window.location.hash.slice(1) as MapView;
  return MAP_VIEWS.includes(name) ? name : 'style';
}

export function startBrewMap(root: HTMLElement): void {
  const data: MapData = JSON.parse(root.querySelector('#brew-map-data')!.textContent!);
  const stage = root.querySelector<HTMLElement>('.map-stage')!;
  const svg = root.querySelector<SVGSVGElement>('.map-svg')!;
  const defs = svg.querySelector('defs')!;
  const cameraLayer = svg.querySelector<SVGGElement>('.map-camera')!;
  const linkLayer = svg.querySelector<SVGGElement>('.map-links')!;
  const nodeLayer = svg.querySelector<SVGGElement>('.map-nodes')!;
  const tooltip = root.querySelector<HTMLElement>('.map-tooltip')!;
  const detail = root.querySelector<HTMLElement>('.map-detail')!;
  const search = root.querySelector<HTMLInputElement>('#map-search')!;
  const matchCount = root.querySelector<HTMLElement>('.map-match-count')!;
  const linksToggle = root.querySelector<HTMLInputElement>('#map-links')!;
  const leafBoxes = [...root.querySelectorAll<HTMLInputElement>('input[data-style]')];
  const groupBoxes = [...root.querySelectorAll<HTMLInputElement>('input[data-group]')];
  const treeItems = [...root.querySelectorAll<HTMLElement>('.style-tree li')];
  const treeToggles = [...root.querySelectorAll<HTMLButtonElement>('[data-toggle]')];
  const featureBoxes = [...root.querySelectorAll<HTMLInputElement>('input[data-feature]')];
  const dimensionLabel = root.querySelector<HTMLElement>('.map-dims')!;
  const featureNote = root.querySelector<HTMLElement>('.map-feature-note')!;
  const featureById = new Map(data.features.map((feature) => [feature.id, feature]));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const regions = createRegions(svg.querySelector<SVGGElement>('.map-regions')!);
  const flavorLayer = svg.querySelector<SVGGElement>('.map-flavor')!;
  const flavor = createFlavor(flavorLayer, reducedMotion);
  const timeline = createTimeline(svg.querySelector<SVGGElement>('.map-timeline')!);

  let mode: MapView = viewFromHash();
  // Flavor features on the axes, in x, y, z order.
  let chosen: FeatureDef[] = data.defaultFeatures.map((id) => featureById.get(id)!);
  let alpha = 1;
  let hovered: NodeView | null = null;
  let selected: NodeView | null = null;
  let gesture: Gesture | null = null;
  const pointers = new Map<number, Point>();
  const stageRect = stage.getBoundingClientRect();
  let size = { width: stageRect.width, height: stageRect.height };
  let camera: Camera = { x: size.width / 2, y: size.height / 2, k: 1 };
  let target: Camera = { ...camera };
  // Zoom that fits the whole current view. Style groups open up relative to it.
  let fitZoom = 1;
  // In the flavor view circles and labels keep their on-screen size when zooming in, so close batches separate.
  let symbolScale = 1;
  // The camera keeps the whole view in sight until the user pans or zooms.
  let autoFit = true;
  // The camera keeps the selected batch centred while the layout settles.
  let followSelected = false;
  let frame = 0;
  // Where batches start from when the flavor or timeline view moves them to new places.
  const morphFrom = new Map<NodeView, Placement>();
  let morphStart = 0;
  // Bead images of the 3D flavor view, with the pictures they wear.
  const beadEntries: { image: SVGImageElement; source: string; index: number }[] = [];

  const views: NodeView[] = data.nodes.map((node, index) => {
    const radius = 22 + 12 * Math.sqrt(Math.min(node.liters, 40) / 40);
    const angle = (index / data.nodes.length) * Math.PI * 2;
    const group = svgElement('g', {
      class: 'map-node status-' + node.status,
      tabindex: 0,
      role: 'button',
      'aria-label': node.name + ', ' + node.style + ', ' + node.status,
    });
    const disc = svgElement('g', { class: 'node-disc' });
    const fill = svgElement('circle', { class: 'node-fill', r: radius });
    const ring = svgElement('circle', { class: 'node-ring', r: radius });
    // Ready and fermenting batches get a second ring outside the first, styled per status in the page CSS.
    // In the 3D flavor view a band of background colour under the rings keeps each batch apart from the ones behind it.
    disc.append(
      svgElement('circle', { class: 'node-gap', r: radius }),
      svgElement('circle', { class: 'node-halo', r: radius + 9 }),
      svgElement('circle', { class: 'node-status-ring', r: radius + 5 }),
      fill,
    );
    if (node.thumb) {
      const clip = svgElement('clipPath', { id: 'map-clip-' + index });
      clip.append(svgElement('circle', { r: radius - 2 }));
      defs.append(clip);
      const frame = { x: -radius, y: -radius, width: radius * 2, height: radius * 2, 'clip-path': 'url(#map-clip-' + index + ')' };
      disc.append(svgElement('image', { ...frame, href: node.thumb, preserveAspectRatio: 'xMidYMid slice' }));
      // In the 3D flavor view the picture is wrapped round a bead, which gives way to the flat picture on hover.
      const bead = svgElement('image', { ...frame, class: 'node-bead', preserveAspectRatio: 'none' });
      disc.append(bead);
      beadEntries.push({ image: bead, source: node.thumb, index });
    }
    // A veil of background colour fades farther beads in the 3D flavor view without fading their status rings.
    disc.append(svgElement('circle', { class: 'node-veil', r: radius }), ring);
    if (node.status === 'ready') {
      const badge = svgElement('g', { class: 'node-badge', transform: 'translate(' + (radius * 0.72).toFixed(1) + ' ' + (-radius * 0.72).toFixed(1) + ')' });
      badge.append(svgElement('circle', { r: 9 }), svgElement('path', { d: 'M-4.2 0.2 L-1.2 3.2 L4.4 -2.8' }));
      disc.append(badge);
    }
    const label = svgElement('text', { class: 'node-label', y: radius + 19 });
    labelLines(node.name).forEach((line, lineIndex) => {
      const span = svgElement('tspan', lineIndex === 0 ? { x: 0 } : { x: 0, dy: 13, class: 'node-sublabel' });
      span.textContent = line;
      label.append(span);
    });
    group.append(disc, label);
    nodeLayer.append(group);
    // Measure the label once so the layouts can keep labels from overlapping.
    const measured = label.getBBox();
    const halfWidth = Math.max(radius, measured.width / 2);
    const bottom = Math.max(radius, measured.y + measured.height);
    const fullBox = { halfWidth, halfHeight: (bottom + radius) / 2, offsetY: (bottom - radius) / 2 };

    const neighbors = data.nodes
      .map((_, other) => other)
      .filter((other) => other !== index)
      .sort((a, b) => data.similarity[index][b] - data.similarity[index][a]);
    return {
      node, index, neighbors, group, disc, fill, ring, label, radius, fullBox,
      box: fullBox,
      labelBox: { x: measured.x, y: measured.y, width: measured.width, height: measured.height },
      x: Math.cos(angle) * 60, y: Math.sin(angle) * 60, vx: 0, vy: 0,
      fixed: false, active: true, matches: true, scale: 1, depth: 0,
    };
  });
  let drawOrder = [...views];
  const beads = createBeads(beadEntries);
  const beadImages = new Map(beadEntries.map((entry) => [views[entry.index], entry.image]));
  // The batch the cube brings forward and when it started to, how much each batch has grown by coming forward,
  // and how far round the forward bead still has to turn to face the viewer.
  let beadFocus: { view: NodeView; start: number } | null = null;
  const zooms = new Map<NodeView, number>();
  let focusYaw = 0;

  const linksByPair = new Map<string, Link>();
  for (const view of views) {
    view.neighbors.slice(0, NEIGHBORS_SHOWN).forEach((other, rank) => {
      const pair = Math.min(view.index, other) + '-' + Math.max(view.index, other);
      const link = linksByPair.get(pair) ?? { a: view, b: views[other], base: false, line: svgElement('line', { class: 'map-link' }) };
      link.base ||= rank < BASE_LINKS_PER_NODE;
      linksByPair.set(pair, link);
    });
  }
  const links = [...linksByPair.values()];
  for (const link of links) {
    link.line.style.setProperty('--strength', String(data.similarity[link.a.index][link.b.index]));
    linkLayer.append(link.line);
  }

  // ---- Layout and drawing -------------------------------------------------

  function usesForces(): boolean {
    return mode === 'style' || mode === 'similarity';
  }

  function requestFrame() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(step);
  }

  function step(now: number) {
    frame = 0;
    let moving = false;
    if (usesForces()) {
      if (alpha > ALPHA_MIN) {
        tick(views, data.similarity, mode === 'style' ? 'anchors' : 'springs', alpha);
        alpha *= ALPHA_DECAY;
        moving = true;
      }
      moving = restoreScale() || moving;
    } else {
      const turning = mode === 'flavor' && flavor.turn(now);
      moving = place(now) || turning;
    }
    moving = animateBeadFocus(now) || moving;
    const fit = fitView();
    fitZoom = fit.k;
    if (mode === 'flavor' && flavor.fitBeads(fitZoom)) moving = true;
    if (autoFit) target = fit;
    if (followSelected && selected) target = centeredOn(selected, target.k);
    const cameraMoving = moveCamera();
    render();
    if (moving || cameraMoving) requestFrame();
  }

  function reheat(value: number) {
    alpha = Math.max(alpha, value);
    // Without animation, settle the layout at once.
    while (reducedMotion && alpha > ALPHA_MIN) {
      tick(views, data.similarity, mode === 'style' ? 'anchors' : 'springs', alpha);
      alpha *= ALPHA_DECAY;
    }
    requestFrame();
  }

  // The force layouts draw every batch at full size; batches coming from another view grow back.
  function restoreScale(): boolean {
    let growing = false;
    for (const view of views) {
      view.depth = 0;
      if (Math.abs(1 - view.scale) < 0.002) {
        view.scale = 1;
      } else {
        view.scale += (1 - view.scale) * (reducedMotion ? 1 : SCALE_EASE);
        growing = true;
      }
    }
    return growing;
  }

  function beginMorph() {
    morphStart = performance.now();
    for (const view of views) morphFrom.set(view, { x: view.x, y: view.y, scale: view.scale, depth: view.depth });
  }

  // A batch's circle size as drawn: its layout scale, grown while the cube brings it forward.
  function shownScale(view: NodeView): number {
    return view.scale * (zooms.get(view) ?? 1);
  }

  // In the 3D flavor view the batch under the pointer, or else the selected one, comes forward: its bead grows and
  // turns half round to face the viewer. The others shrink back. Returns true while any of them still moves.
  function animateBeadFocus(now: number): boolean {
    const candidate = mode === 'flavor' && flavor.dimensions === 3 ? hovered ?? selected : null;
    const focus = candidate?.active ? candidate : null;
    if (focus !== (beadFocus?.view ?? null)) beadFocus = focus ? { view: focus, start: now } : null;
    let moving = false;
    for (const view of views) {
      const goal = view === focus ? FOCUS_ZOOM : 1;
      const zoom = zooms.get(view) ?? 1;
      const next = reducedMotion || Math.abs(goal - zoom) < 0.005 ? goal : zoom + (goal - zoom) * ZOOM_EASE;
      zooms.set(view, next);
      moving ||= next !== goal;
    }
    const progress = beadFocus && !reducedMotion ? Math.min(1, (now - beadFocus.start) / FOCUS_TURN_MS) : 1;
    focusYaw = -Math.PI * (1 - progress) ** 3;
    return moving || progress < 1;
  }

  // Moves batches to the places the flavor or timeline view gives them, easing in after a change.
  function place(now: number): boolean {
    const progress = reducedMotion ? 1 : clamp((now - morphStart) / MORPH_MS, 0, 1);
    const eased = easeInOut(progress);
    for (const view of views) {
      const goal = mode === 'flavor' ? flavor.placement(view) : timeline.placement(view);
      if (!goal) continue;
      const from = morphFrom.get(view) ?? goal;
      view.x = from.x + (goal.x - from.x) * eased;
      view.y = from.y + (goal.y - from.y) * eased;
      view.scale = from.scale + (goal.scale - from.scale) * eased;
      view.depth = goal.depth;
      view.vx = 0;
      view.vy = 0;
    }
    return progress < 1;
  }

  function moveCamera(): boolean {
    const ease = reducedMotion ? 1 : 0.18;
    camera = {
      x: camera.x + (target.x - camera.x) * ease,
      y: camera.y + (target.y - camera.y) * ease,
      k: camera.k + (target.k - camera.k) * ease,
    };
    const settled = Math.abs(target.k - camera.k) < 0.0005
      && Math.abs(target.x - camera.x) < 0.3
      && Math.abs(target.y - camera.y) < 0.3;
    if (settled) camera = { ...target };
    return !settled;
  }

  function render() {
    cameraLayer.setAttribute('transform', 'translate(' + camera.x + ' ' + camera.y + ') scale(' + camera.k + ')');
    svg.classList.toggle('is-zoomed-out', camera.k < LABEL_ZOOM);
    symbolScale = mode === 'flavor' ? 1 / Math.max(1, camera.k / fitZoom) : 1;
    for (const view of views) {
      const scale = shownScale(view);
      view.group.setAttribute('transform', 'translate(' + view.x.toFixed(1) + ' ' + view.y.toFixed(1) + ') scale(' + symbolScale.toFixed(4) + ')');
      view.disc.setAttribute('transform', 'scale(' + scale.toFixed(3) + ')');
      // The label keeps its size and follows the bottom of the circle.
      view.label.setAttribute('transform', 'translate(0 ' + (view.radius * (scale - 1)).toFixed(1) + ')');
    }
    if (mode === 'similarity') {
      for (const link of links) {
        link.line.setAttribute('x1', link.a.x.toFixed(1));
        link.line.setAttribute('y1', link.a.y.toFixed(1));
        link.line.setAttribute('x2', link.b.x.toFixed(1));
        link.line.setAttribute('y2', link.b.y.toFixed(1));
      }
    }
    if (mode === 'style') regions.render(camera.k / fitZoom);
    if (mode === 'flavor') {
      flavor.render(symbolScale);
      if (flavor.dimensions === 3) {
        drawNearestLast();
        const focusImage = beadFocus ? beadImages.get(beadFocus.view) : undefined;
        beads.draw(flavor.labelTurn(), focusImage ? { image: focusImage, turn: flavor.facingTurn(focusYaw) } : null);
      }
      cullLabels();
    }
    positionTooltip();
  }

  // Nearer batches are drawn over farther ones in the 3D view, and the batch brought forward over all of them.
  function drawNearestLast() {
    const order = [...views].sort((a, b) => a.depth - b.depth);
    if (beadFocus) order.push(...order.splice(order.indexOf(beadFocus.view), 1));
    if (order.every((view, index) => view === drawOrder[index])) return;
    drawOrder = order;
    nodeLayer.append(...order.map((view) => view.group));
  }

  function discBounds(view: NodeView): Bounds {
    const radius = view.radius * shownScale(view) * symbolScale;
    return { minX: view.x - radius, maxX: view.x + radius, minY: view.y - radius, maxY: view.y + radius };
  }

  function labelBounds(view: NodeView): Bounds {
    const { x, y, width, height } = view.labelBox;
    const top = y + view.radius * (shownScale(view) - 1);
    return {
      minX: view.x + x * symbolScale,
      maxX: view.x + (x + width) * symbolScale,
      minY: view.y + top * symbolScale,
      maxY: view.y + (top + height) * symbolScale,
    };
  }

  // Flavor axis text matching selector, with its bounds in world units.
  function axisTexts(selector: string): { text: SVGGraphicsElement; bounds: Bounds }[] {
    const origin = svg.getBoundingClientRect();
    return [...flavorLayer.querySelectorAll<SVGGraphicsElement>(selector)].map((text) => {
      const rect = text.getBoundingClientRect();
      const bounds = {
        minX: (rect.left - origin.left - camera.x) / camera.k,
        maxX: (rect.right - origin.left - camera.x) / camera.k,
        minY: (rect.top - origin.top - camera.y) / camera.k,
        maxY: (rect.bottom - origin.top - camera.y) / camera.k,
      };
      return { text, bounds };
    });
  }

  // Flavor values decide where batches sit, so text can collide. Axis titles and the focused batch's axis values
  // always show. Batch labels follow in priority order, left out where they would cover a title, a label already
  // shown or another batch. Axis ticks come last and give way to all of these and to each other.
  function cullLabels() {
    const searching = search.value.trim() !== '';
    const active = views.filter((view) => view.active);
    const rank = (view: NodeView) => (view === selected ? 4 : 0) + (searching && view.matches ? 2 : 0) + view.scale;
    const discs = active.map((view) => ({ view, bounds: discBounds(view) }));
    const shown = axisTexts('.fl-title, .fl-focus:not(.is-hidden) .fl-value').map(({ bounds }) => bounds);
    for (const view of [...active].sort((a, b) => rank(b) - rank(a))) {
      const bounds = labelBounds(view);
      const covered = shown.some((other) => overlaps(bounds, other))
        || discs.some((disc) => disc.view !== view && overlaps(bounds, disc.bounds));
      view.label.classList.toggle('is-culled', covered);
      if (!covered) shown.push(bounds);
    }
    for (const { text, bounds } of axisTexts('.fl-tick')) {
      const covered = shown.some((other) => overlaps(bounds, other)) || discs.some((disc) => overlaps(bounds, disc.bounds));
      text.classList.toggle('is-culled', covered);
      if (!covered) shown.push(bounds);
    }
  }

  function boxBounds(list: NodeView[]): Bounds | null {
    if (list.length === 0) return null;
    return {
      minX: Math.min(...list.map((view) => view.x - view.box.halfWidth)),
      maxX: Math.max(...list.map((view) => view.x + view.box.halfWidth)),
      minY: Math.min(...list.map((view) => view.y + view.box.offsetY - view.box.halfHeight)),
      maxY: Math.max(...list.map((view) => view.y + view.box.offsetY + view.box.halfHeight)),
    };
  }

  function contentBounds(): Bounds | null {
    if (mode === 'flavor') return flavor.bounds();
    if (mode === 'timeline') return timeline.bounds();
    const nodes = boxBounds(views.filter((view) => view.active));
    const outlines = mode === 'style' ? regions.bounds() : null;
    if (!nodes || !outlines) return nodes;
    return {
      minX: Math.min(nodes.minX, outlines.minX),
      maxX: Math.max(nodes.maxX, outlines.maxX),
      minY: Math.min(nodes.minY, outlines.minY),
      maxY: Math.max(nodes.maxY, outlines.maxY),
    };
  }

  function fitCamera(bounds: Bounds | null, maxZoom = FIT_MAX_ZOOM): Camera {
    if (!bounds || size.width === 0) return target;
    const k = clamp(
      Math.min((size.width - FIT_PADDING * 2) / (bounds.maxX - bounds.minX), (size.height - FIT_PADDING * 2) / (bounds.maxY - bounds.minY)),
      MIN_ZOOM,
      maxZoom,
    );
    return { k, x: size.width / 2 - ((bounds.minX + bounds.maxX) / 2) * k, y: size.height / 2 - ((bounds.minY + bounds.maxY) / 2) * k };
  }

  function isNarrow(): boolean {
    return size.width < NARROW_STAGE;
  }

  // Fits the whole current view. On a narrow stage the style view fits its width instead and starts at the top.
  function fitView(): Camera {
    const bounds = contentBounds();
    if (!bounds || mode !== 'style' || !isNarrow()) return fitCamera(bounds);
    const k = clamp((size.width - FIT_PADDING * 2) / (bounds.maxX - bounds.minX), MIN_ZOOM, FIT_MAX_ZOOM);
    if ((bounds.maxY - bounds.minY) * k <= size.height - FIT_PADDING * 2) return fitCamera(bounds);
    return { k, x: size.width / 2 - ((bounds.minX + bounds.maxX) / 2) * k, y: FIT_PADDING - bounds.minY * k };
  }

  function centeredOn(view: NodeView, k: number): Camera {
    return { k, x: size.width / 2 - view.x * k, y: size.height / 2 - view.y * k };
  }

  function stopCameraMotion() {
    autoFit = false;
    followSelected = false;
    target = { ...camera };
  }

  function setCamera(next: Camera) {
    camera = next;
    target = { ...next };
    requestFrame();
  }

  function zoomAt(point: Point, factor: number, animate: boolean) {
    autoFit = false;
    followSelected = false;
    const from = animate ? target : camera;
    const k = clamp(from.k * factor, MIN_ZOOM, MAX_ZOOM);
    const worldX = (point.x - from.x) / from.k;
    const worldY = (point.y - from.y) / from.k;
    const next = { k, x: point.x - worldX * k, y: point.y - worldY * k };
    if (animate) {
      target = next;
      requestFrame();
    } else {
      setCamera(next);
    }
  }

  function zoomToRegion(key: string) {
    const bounds = regions.bounds(key);
    if (!bounds) return;
    autoFit = false;
    followSelected = false;
    target = fitCamera(bounds, REGION_MAX_ZOOM);
    requestFrame();
  }

  function fitAll() {
    followSelected = false;
    autoFit = true;
    requestFrame();
  }

  // ---- State ---------------------------------------------------------------

  function colorOf(node: MapNode): string {
    return data.statusColors[node.status] ?? NO_DATA_COLOR;
  }

  function paintNodes() {
    // The page CSS draws the rings, the fill and the ready badge in this colour.
    for (const view of views) view.group.style.setProperty('--status', colorOf(view.node));
    timeline.paint(colorOf);
  }

  // Whether a batch's place in the flavor view rests on an estimated value.
  function placedByEstimate(view: NodeView): boolean {
    return chosen.some((feature) => feature.estimatedBy.some((field) => view.node.estimated.includes(field)));
  }

  function updateClasses() {
    const focus = hovered ?? selected;
    const close = new Set(focus ? focus.neighbors.slice(0, NEIGHBORS_SHOWN) : []);
    const searching = search.value.trim() !== '';
    for (const view of views) {
      const classes = view.group.classList;
      classes.toggle('is-hidden', !view.active);
      classes.toggle('is-dim', searching && !view.matches);
      classes.toggle('is-selected', view === selected);
      classes.toggle('is-hovered', view === hovered);
      classes.toggle('is-neighbor', close.has(view.index));
      classes.toggle('is-estimated', mode === 'flavor' && placedByEstimate(view));
      view.group.setAttribute('tabindex', view.active ? '0' : '-1');
      const row = mode === 'timeline' ? timeline.rowOf(view) : undefined;
      row?.classList.toggle('is-dim', searching && !view.matches);
      row?.classList.toggle('is-selected', view === selected);
      row?.classList.toggle('is-hovered', view === hovered);
    }
    for (const link of links) {
      const visible = link.a.active && link.b.active;
      const touchesFocus = (link.a === focus && close.has(link.b.index)) || (link.b === focus && close.has(link.a.index));
      link.line.classList.toggle('is-hidden', !visible);
      link.line.classList.toggle('is-base', visible && link.base && linksToggle.checked);
      link.line.classList.toggle('is-active', visible && touchesFocus);
    }
    // The cube shows the stem and axis values of the batch under the pointer, or else of the selected one.
    if (flavor.focus(mode === 'flavor' ? focus : null)) requestFrame();
  }

  // Rebuilds the current view for the enabled styles.
  function applyLayout() {
    const enabled = new Set(leafBoxes.filter((box) => box.checked).map((box) => box.dataset.style));
    const unplaced: NodeView[] = [];
    for (const view of views) {
      view.active = enabled.has(view.node.style);
      // The flavor view can only place batches that have a value on every chosen axis.
      if (mode === 'flavor' && view.active && chosen.some((feature) => view.node.features[feature.id] == null)) {
        view.active = false;
        unplaced.push(view);
      }
      view.anchor = undefined;
      view.label.classList.remove('is-culled');
    }
    if (selected && !enabled.has(selected.node.style)) select(null);
    svg.dataset.view = mode;
    regions.clear();
    if (mode === 'style') {
      const frame = isNarrow()
        ? { maxWidth: (size.width - FIT_PADDING * 2) / READABLE_ZOOM }
        : { aspect: size.width / size.height || 1.6 };
      regions.build(views, data.styles, frame);
    }
    if (mode === 'flavor') flavor.build(views, chosen);
    root.classList.toggle('is-cube', mode === 'flavor' && flavor.dimensions === 3);
    if (mode === 'timeline') timeline.build(views, colorOf);
    const missing = chosen.filter((feature) => unplaced.some((view) => view.node.features[feature.id] == null));
    featureNote.textContent = unplaced.length > 0
      ? 'Not shown, no ' + missing.map((feature) => feature.label.toLowerCase()).join(' or ') + ' value: '
        + unplaced.map((view) => view.node.name).join(', ')
      : '';
    autoFit = true;
    followSelected = false;
    if (usesForces()) {
      reheat(1);
    } else {
      beginMorph();
      requestFrame();
    }
    updateClasses();
  }

  function applyView() {
    root.querySelectorAll<HTMLElement>('[data-for-view]').forEach((element) => {
      element.hidden = !element.dataset.forView!.split(' ').includes(mode);
    });
    applyLayout();
  }

  function applySearch() {
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const view of views) view.matches = terms.every((term) => view.node.search.includes(term));
    const count = views.filter((view) => view.active && view.matches).length;
    matchCount.textContent = terms.length > 0 ? count + (count === 1 ? ' match' : ' matches') : '';
    updateClasses();
    requestFrame();
  }

  // A group box is checked when all its styles are, and shows a dash when only some are.
  function syncGroupBoxes() {
    for (const box of groupBoxes) {
      const leaves = leafBoxes.filter((leaf) => leaf.dataset.path!.startsWith(box.dataset.group + ' › '));
      const checked = leaves.filter((leaf) => leaf.checked).length;
      box.checked = checked === leaves.length;
      box.indeterminate = checked > 0 && checked < leaves.length;
    }
  }

  function applyFilters() {
    syncGroupBoxes();
    applyLayout();
    applySearch();
  }

  function syncFeatureBoxes() {
    for (const box of featureBoxes) {
      const position = chosen.findIndex((feature) => feature.id === box.dataset.feature);
      box.checked = position >= 0;
      // At most three axes, and never none.
      box.disabled = position < 0 ? chosen.length >= MAX_FEATURES : chosen.length === 1;
      box.parentElement!.querySelector('.axis-tag')!.textContent = position >= 0 ? AXIS_NAMES[position] : '';
    }
    dimensionLabel.textContent = chosen.length + 'D';
  }

  function tooltipNumbers(node: MapNode): string {
    if (mode === 'flavor') {
      return chosen.map((feature) => {
        const value = node.features[feature.id];
        if (value == null) return feature.label + ' unknown';
        const approx = feature.estimatedBy.some((field) => node.estimated.includes(field)) ? '≈' : '';
        return feature.label + ' ' + approx + formatFeature(feature, value) + ' ' + feature.unit;
      }).join(' · ');
    }
    if (mode === 'timeline') {
      return DATE_FIELDS
        .filter(([, field]) => node.dates[field])
        .map(([label, field]) => label + ' ' + (node.dates.estimated.includes(field) ? '≈' : '') + node.dates[field])
        .join(' · ');
    }
    const approx = (field: string) => (node.estimated.includes(field) ? '≈' : '');
    return [
      node.stats.abv != null ? 'ABV ' + approx('abv') + node.stats.abv.toFixed(1) + '%' : '',
      node.stats.ibu != null ? 'IBU ' + approx('ibu') + node.stats.ibu.toFixed(0) : '',
      node.stats.srm != null ? 'SRM ' + approx('srm') + node.stats.srm.toFixed(0) : '',
    ].filter(Boolean).join(' · ');
  }

  function showTooltip(view: NodeView | null) {
    hovered = view;
    tooltip.hidden = view === null;
    if (view) {
      const node = view.node;
      const numbers = tooltipNumbers(node);
      const rating = ratingSummary(node.ratings);
      tooltip.innerHTML = '<strong>' + escapeHtml(node.name) + '</strong>'
        + '<span>' + escapeHtml(node.style + ' · ' + (node.dates.brew ?? node.status)) + '</span>'
        + (numbers ? '<span>' + escapeHtml(numbers) + '</span>' : '')
        + (rating ? '<span>' + escapeHtml(rating) + '</span>' : '');
      positionTooltip();
    }
    updateClasses();
  }

  function positionTooltip() {
    if (!hovered) return;
    const x = clamp(hovered.x * camera.k + camera.x, 110, size.width - 110);
    const y = (hovered.y - hovered.radius * shownScale(hovered) * symbolScale) * camera.k + camera.y;
    tooltip.style.transform = 'translate(' + x + 'px, ' + y + 'px) translate(-50%, calc(-100% - 10px))';
  }

  function select(view: NodeView | null, center = false) {
    selected = view;
    followSelected = false;
    if (view && !view.active) {
      const box = leafBoxes.find((candidate) => candidate.dataset.style === view.node.style);
      if (box && !box.checked) {
        box.checked = true;
        applyFilters();
      }
    }
    if (view && view.active && center) {
      autoFit = false;
      followSelected = true;
      target = centeredOn(view, Math.max(target.k, 1.1));
      requestFrame();
    }
    renderDetail();
    updateClasses();
  }

  function renderDetail() {
    if (!selected) {
      detail.innerHTML = '';
      return;
    }
    const node = selected.node;
    const approx = (field: string) => (node.estimated.includes(field) ? '≈' : '');
    const stats: [string, string][] = [];
    if (node.stats.og != null) stats.push(['OG', approx('og') + node.stats.og.toFixed(3)]);
    if (node.stats.fg != null) stats.push(['FG', approx('fg') + node.stats.fg.toFixed(3)]);
    if (node.stats.abv != null) stats.push(['ABV', approx('abv') + node.stats.abv.toFixed(1) + '%']);
    if (node.stats.ibu != null) stats.push(['IBU', approx('ibu') + node.stats.ibu.toFixed(0)]);
    if (node.stats.srm != null) stats.push(['SRM', approx('srm') + node.stats.srm.toFixed(0)]);
    if (node.ratings.length > 0) stats.push(['Rating', ratingSummary(node.ratings)]);
    const dates: [string, string][] = DATE_FIELDS
      .filter(([, field]) => node.dates[field])
      .map(([label, field]) => [label, (node.dates.estimated.includes(field) ? '≈' : '') + node.dates[field]]);
    if (!node.dates.finished && node.dates.ongoing) dates.push(['Finished', 'not yet']);
    const estimated = node.estimated.length > 0 || node.dates.estimated.length > 0;
    const list = (items: [string, string][], className: string) => (items.length > 0
      ? '<dl class="' + className + '">' + items.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + escapeHtml(value) + '</dd></div>').join('') + '</dl>'
      : '');
    const similar = selected.neighbors.slice(0, 4).map((index) => ({
      view: views[index],
      score: Math.round(data.similarity[selected!.index][index] * 100),
    }));
    detail.innerHTML = (node.photo ? '<img class="detail-photo" src="' + node.photo + '" alt="" />' : '')
      + '<p class="detail-style">' + escapeHtml(node.path.join(' › ')) + '</p>'
      + '<h2><a href="' + node.url + '">' + escapeHtml(node.name) + '</a></h2>'
      + '<p class="detail-meta"><span class="map-swatch" style="background:' + colorOf(node) + '"></span>' + escapeHtml(node.status + ' · ' + node.liters + ' L') + '</p>'
      + list(stats, 'detail-stats')
      + list(dates, 'detail-stats detail-dates')
      + (estimated ? '<p class="detail-note">≈ estimated where the recipe left a value blank. Estimates are used only on this map.</p>' : '')
      + '<h3>Most similar</h3><ol class="detail-similar">'
      + similar.map(({ view, score }) => '<li><button type="button" data-index="' + view.index + '"><span>' + escapeHtml(view.node.name) + '</span><span class="similar-score">' + score + '%</span></button></li>').join('')
      + '</ol><a class="detail-open" href="' + node.url + '">Open recipe →</a>';
  }

  // ---- Input ---------------------------------------------------------------

  function stagePoint(event: MouseEvent): Point {
    const rect = stage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function toWorld(point: Point): Point {
    return { x: (point.x - camera.x) / camera.k, y: (point.y - camera.y) / camera.k };
  }

  // The batch under an element: its circle, or its row in the timeline.
  function viewOf(element: EventTarget | null): NodeView | undefined {
    if (!(element instanceof Element)) return undefined;
    const group = element.closest('.map-node');
    if (group) return views.find((view) => view.group === group);
    const row = element.closest<SVGElement>('[data-node]');
    return row ? views[Number(row.dataset.node)] : undefined;
  }

  function regionOf(element: EventTarget | null): string | null {
    if (!(element instanceof Element) || !element.closest('.region-label')) return null;
    return element.closest<SVGGElement>('.map-region')?.dataset.region ?? null;
  }

  function startPinch() {
    const [a, b] = [...pointers.values()];
    stopCameraMotion();
    gesture = {
      kind: 'pinch',
      startDistance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      startZoom: camera.k,
      world: toWorld({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
    };
  }

  svg.addEventListener('pointerdown', (event) => {
    const point = stagePoint(event);
    pointers.set(event.pointerId, point);
    svg.setPointerCapture(event.pointerId);
    if (pointers.size === 2 && gesture?.kind !== 'node') {
      startPinch();
      return;
    }
    if (pointers.size > 1) return;
    const pressed = viewOf(event.target) ?? null;
    if (pressed && usesForces()) {
      stopCameraMotion();
      gesture = { kind: 'node', view: pressed, pointerId: event.pointerId, start: point, moved: false };
      pressed.fixed = true;
      return;
    }
    const rotating = mode === 'flavor' && flavor.dimensions === 3;
    // Taking hold of the cube stops its turning.
    if (rotating) flavor.grab();
    else stopCameraMotion();
    gesture = { kind: rotating ? 'rotate' : 'pan', last: point, start: point, moved: false, pressed, region: regionOf(event.target) };
    stage.classList.add('is-panning');
  });

  svg.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const point = stagePoint(event);
    pointers.set(event.pointerId, point);
    if (gesture?.kind === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const k = clamp(gesture.startZoom * Math.hypot(a.x - b.x, a.y - b.y) / gesture.startDistance, MIN_ZOOM, MAX_ZOOM);
      setCamera({ k, x: middle.x - gesture.world.x * k, y: middle.y - gesture.world.y * k });
    } else if (gesture?.kind === 'pan' || gesture?.kind === 'rotate') {
      gesture.moved ||= Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) > CLICK_TOLERANCE;
      if (gesture.kind === 'pan') {
        setCamera({ k: camera.k, x: camera.x + point.x - gesture.last.x, y: camera.y + point.y - gesture.last.y });
      } else {
        flavor.rotate((point.x - gesture.last.x) * DRAG_TURN, (point.y - gesture.last.y) * DRAG_TURN);
        requestFrame();
      }
      gesture.last = point;
    } else if (gesture?.kind === 'node' && event.pointerId === gesture.pointerId) {
      gesture.moved ||= Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) > CLICK_TOLERANCE;
      if (gesture.moved) {
        const world = toWorld(point);
        gesture.view.x = world.x;
        gesture.view.y = world.y;
        stage.classList.add('is-dragging');
        reheat(0.3);
      }
    }
  });

  function endPointer(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    // Letting go of the cube lets the bead labels swing back to face the viewer.
    if (pointers.size === 0) {
      flavor.release();
      requestFrame();
    }
    const released = gesture;
    if (released?.kind === 'pinch') {
      // Lifting one finger of a pinch continues as a pan with the other.
      const remaining = [...pointers.values()][0];
      gesture = remaining ? { kind: 'pan', last: remaining, start: remaining, moved: true, pressed: null, region: null } : null;
      return;
    }
    if (released?.kind === 'node') {
      if (event.pointerId !== released.pointerId) return;
      released.view.fixed = false;
      if (released.moved) reheat(0.2);
      else if (event.type === 'pointerup') select(released.view);
    } else if (released && !released.moved && event.type === 'pointerup') {
      if (released.region) zoomToRegion(released.region);
      else select(released.pressed);
    }
    gesture = null;
    stage.classList.remove('is-panning', 'is-dragging');
  }
  svg.addEventListener('pointerup', endPointer);
  svg.addEventListener('pointercancel', endPointer);

  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
    // Trackpad pinches arrive as wheel events with ctrlKey and small deltas.
    const factor = clamp(Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.0015)), 1 / WHEEL_STEP_LIMIT, WHEEL_STEP_LIMIT);
    zoomAt(stagePoint(event), factor, false);
  }, { passive: false });

  svg.addEventListener('dblclick', (event) => {
    const view = viewOf(event.target);
    if (view) {
      window.location.href = view.node.url;
      return;
    }
    zoomAt(stagePoint(event), event.shiftKey ? 1 / 1.8 : 1.8, true);
  });

  svg.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse' || gesture) return;
    const view = viewOf(event.target);
    if (view && view !== hovered && view.active) showTooltip(view);
  });
  svg.addEventListener('pointerout', (event) => {
    if (hovered && viewOf(event.relatedTarget) !== hovered) showTooltip(null);
  });
  for (const view of views) {
    view.group.addEventListener('focus', () => {
      if (view.group.matches(':focus-visible')) showTooltip(view);
    });
    view.group.addEventListener('blur', () => {
      if (hovered === view) showTooltip(null);
    });
  }

  stage.addEventListener('keydown', (event) => {
    const view = viewOf(event.target);
    if (view && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      select(view, true);
      return;
    }
    const center = { x: size.width / 2, y: size.height / 2 };
    // Arrows pan the map, or turn the cube in the 3D flavor view.
    const arrow = (dx: number, dy: number) => {
      if (mode === 'flavor' && flavor.dimensions === 3) {
        flavor.rotate(dx * KEY_TURN, dy * KEY_TURN);
        requestFrame();
        return;
      }
      stopCameraMotion();
      target = { ...target, x: target.x - dx * 80, y: target.y - dy * 80 };
      requestFrame();
    };
    const actions: Record<string, () => void> = {
      '+': () => zoomAt(center, BUTTON_ZOOM, true),
      '=': () => zoomAt(center, BUTTON_ZOOM, true),
      '-': () => zoomAt(center, 1 / BUTTON_ZOOM, true),
      '0': fitAll,
      ArrowLeft: () => arrow(-1, 0),
      ArrowRight: () => arrow(1, 0),
      ArrowUp: () => arrow(0, -1),
      ArrowDown: () => arrow(0, 1),
      Escape: () => select(null),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  });

  document.addEventListener('keydown', (event) => {
    const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement;
    if (event.key === '/' && !typing) {
      event.preventDefault();
      search.focus();
    }
  });

  root.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((button) => {
    button.addEventListener('click', () => {
      const center = { x: size.width / 2, y: size.height / 2 };
      if (button.dataset.zoom === 'fit') fitAll();
      else zoomAt(center, button.dataset.zoom === 'in' ? BUTTON_ZOOM : 1 / BUTTON_ZOOM, true);
    });
  });

  search.addEventListener('input', applySearch);
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      search.value = '';
      applySearch();
    }
    if (event.key !== 'Enter') return;
    const matches = views.filter((view) => view.active && view.matches);
    if (matches.length === 0) return;
    autoFit = false;
    followSelected = false;
    target = fitCamera(boxBounds(matches));
    requestFrame();
    if (matches.length === 1) select(matches[0]);
  });

  window.addEventListener('hashchange', () => {
    const next = viewFromHash();
    if (next === mode) return;
    mode = next;
    applyView();
  });
  for (const box of featureBoxes) {
    box.addEventListener('change', () => {
      const feature = featureById.get(box.dataset.feature!)!;
      chosen = box.checked ? [...chosen, feature] : chosen.filter((item) => item !== feature);
      syncFeatureBoxes();
      applyLayout();
    });
  }
  linksToggle.addEventListener('change', updateClasses);
  for (const box of leafBoxes) box.addEventListener('change', applyFilters);
  for (const box of groupBoxes) {
    box.addEventListener('change', () => {
      for (const leaf of leafBoxes) {
        if (leaf.dataset.path!.startsWith(box.dataset.group + ' › ')) leaf.checked = box.checked;
      }
      applyFilters();
    });
  }
  root.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      for (const box of leafBoxes) box.checked = button.dataset.filter === 'all';
      applyFilters();
    });
  });
  // Collapsing a style group hides every row below it.
  for (const toggle of treeToggles) {
    toggle.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
      const collapsed = treeToggles
        .filter((other) => other.getAttribute('aria-expanded') === 'false')
        .map((other) => other.dataset.toggle + ' › ');
      for (const item of treeItems) item.hidden = collapsed.some((prefix) => item.dataset.key!.startsWith(prefix));
    });
  }
  detail.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-index]') : null;
    if (button) select(views[Number(button.dataset.index)], true);
  });

  new ResizeObserver(([entry]) => {
    const wasNarrow = isNarrow();
    size = { width: entry.contentRect.width, height: entry.contentRect.height };
    // Turning a phone, or resizing the window across the narrow width, repacks the style regions.
    if (mode === 'style' && isNarrow() !== wasNarrow) applyLayout();
    requestFrame();
  }).observe(stage);
  document.addEventListener('visibilitychange', requestFrame);

  syncFeatureBoxes();
  syncGroupBoxes();
  paintNodes();
  camera = fitCamera(boxBounds(views));
  target = { ...camera };
  applyView();
  applySearch();

  // Visitor ratings join the brewer's in the tooltip and the detail panel. Without them the map keeps the
  // brewer's ratings.
  fetchRatings().then((visitors) => {
    for (const view of views) view.node.ratings.push(...(visitors.get(view.node.id) ?? []));
    renderDetail();
    if (hovered) showTooltip(hovered);
  }, () => {});
}
