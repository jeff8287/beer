import { styleSlots, tick, type Body, type LayoutMode } from './brew-map-layout';

interface MapNode {
  id: string;
  name: string;
  style: string;
  status: string;
  date: string;
  liters: number;
  og: number | null;
  abv: number | null;
  ibu: number | null;
  srm: number | null;
  srmColor: string | null;
  url: string;
  thumb: string | null;
  photo: string | null;
  search: string;
}

interface MapData {
  nodes: MapNode[];
  similarity: number[][];
  styles: { name: string; color: string }[];
  statusColors: Record<string, string>;
}

type ColorMode = 'style' | 'srm' | 'status';
type Point = { x: number; y: number };
// Screen position = world position × k + (x, y).
type Camera = { x: number; y: number; k: number };

interface NodeView extends Body {
  node: MapNode;
  index: number;
  // Other nodes, most similar first.
  neighbors: number[];
  group: SVGGElement;
  fill: SVGCircleElement;
  ring: SVGCircleElement;
  matches: boolean;
}

interface Link {
  a: NodeView;
  b: NodeView;
  // Part of the always-on network: one of the two closest batches of either end.
  base: boolean;
  line: SVGLineElement;
}

type Gesture =
  | { kind: 'node'; view: NodeView; pointerId: number; start: Point; moved: boolean }
  | { kind: 'pan'; last: Point; start: Point; moved: boolean }
  | { kind: 'pinch'; startDistance: number; startZoom: number; world: Point };

const SVG_NS = 'http://www.w3.org/2000/svg';
const NO_DATA_COLOR = '#b5aca0';
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;
const FIT_MAX_ZOOM = 1.6;
const ALPHA_MIN = 0.004;
const ALPHA_DECAY = 0.985;
const NEIGHBORS_SHOWN = 3;
const BASE_LINKS_PER_NODE = 2;
const CLICK_TOLERANCE = 5;
const BUTTON_ZOOM = 1.5;
// Largest zoom step from a single wheel event, so coarse mouse wheels do not jump.
const WHEEL_STEP_LIMIT = 1.25;

function svgElement<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number> = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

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

export function startBrewMap(root: HTMLElement): void {
  const data: MapData = JSON.parse(root.querySelector('#brew-map-data')!.textContent!);
  const stage = root.querySelector<HTMLElement>('.map-stage')!;
  const svg = root.querySelector<SVGSVGElement>('.map-svg')!;
  const defs = svg.querySelector('defs')!;
  const cameraLayer = svg.querySelector<SVGGElement>('.map-camera')!;
  const clusterLayer = svg.querySelector<SVGGElement>('.map-clusters')!;
  const linkLayer = svg.querySelector<SVGGElement>('.map-links')!;
  const nodeLayer = svg.querySelector<SVGGElement>('.map-nodes')!;
  const tooltip = root.querySelector<HTMLElement>('.map-tooltip')!;
  const detail = root.querySelector<HTMLElement>('.map-detail')!;
  const search = root.querySelector<HTMLInputElement>('#map-search')!;
  const matchCount = root.querySelector<HTMLElement>('.map-match-count')!;
  const colorSelect = root.querySelector<HTMLSelectElement>('#map-color')!;
  const linksToggle = root.querySelector<HTMLInputElement>('#map-links')!;
  const styleBoxes = [...root.querySelectorAll<HTMLInputElement>('input[data-style]')];
  const defaultDetail = detail.innerHTML;
  const styleColors = new Map(data.styles.map((style) => [style.name, style.color]));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let layout: LayoutMode = 'similarity';
  let colorMode: ColorMode = 'style';
  let alpha = 1;
  let hovered: NodeView | null = null;
  let selected: NodeView | null = null;
  let gesture: Gesture | null = null;
  const pointers = new Map<number, Point>();
  const stageRect = stage.getBoundingClientRect();
  let size = { width: stageRect.width, height: stageRect.height };
  let camera: Camera = { x: size.width / 2, y: size.height / 2, k: 1 };
  let target: Camera = { ...camera };
  // The camera keeps every visible batch in view until the user pans or zooms.
  let autoFit = true;
  // The camera keeps the selected batch centred while the layout settles.
  let followSelected = false;
  let frame = 0;

  const views: NodeView[] = data.nodes.map((node, index) => {
    const radius = 16 + 10 * Math.sqrt(Math.min(node.liters, 40) / 40);
    const angle = (index / data.nodes.length) * Math.PI * 2;
    const group = svgElement('g', { class: 'map-node', tabindex: 0, role: 'button', 'aria-label': node.name + ', ' + node.style });
    const fill = svgElement('circle', { class: 'node-fill', r: radius });
    const ring = svgElement('circle', { class: 'node-ring', r: radius });
    group.append(svgElement('circle', { class: 'node-halo', r: radius + 8 }), fill);
    if (node.thumb) {
      const clip = svgElement('clipPath', { id: 'map-clip-' + index });
      clip.append(svgElement('circle', { r: radius - 2 }));
      defs.append(clip);
      group.append(svgElement('image', {
        href: node.thumb,
        x: -radius,
        y: -radius,
        width: radius * 2,
        height: radius * 2,
        preserveAspectRatio: 'xMidYMid slice',
        'clip-path': 'url(#map-clip-' + index + ')',
      }));
    }
    const label = svgElement('text', { class: 'node-label', y: radius + 15 });
    labelLines(node.name).forEach((line, lineIndex) => {
      const span = svgElement('tspan', lineIndex === 0 ? { x: 0 } : { x: 0, dy: 13, class: 'node-sublabel' });
      span.textContent = line;
      label.append(span);
    });
    group.append(ring, label);
    nodeLayer.append(group);
    // Measure the label once so the layout can keep labels from overlapping.
    const labelBox = label.getBBox();
    const halfWidth = Math.max(radius, labelBox.width / 2);
    const bottom = Math.max(radius, labelBox.y + labelBox.height);
    const box = { halfWidth, halfHeight: (bottom + radius) / 2, offsetY: (bottom - radius) / 2 };

    const neighbors = data.nodes
      .map((_, other) => other)
      .filter((other) => other !== index)
      .sort((a, b) => data.similarity[index][b] - data.similarity[index][a]);
    return {
      node, index, neighbors, group, fill, ring, radius, box,
      x: Math.cos(angle) * 60, y: Math.sin(angle) * 60, vx: 0, vy: 0,
      fixed: false, active: true, matches: true,
    };
  });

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

  let clusters: { style: string; label: SVGTextElement }[] = [];

  // ---- Drawing -------------------------------------------------------------

  function requestFrame() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(step);
  }

  function step() {
    frame = 0;
    if (alpha > ALPHA_MIN) {
      tick(views, data.similarity, layout, alpha);
      alpha *= ALPHA_DECAY;
    }
    if (autoFit) target = fitCamera(views.filter((view) => view.active));
    if (followSelected && selected) target = centeredOn(selected, target.k);
    const cameraMoving = moveCamera();
    render();
    if (alpha > ALPHA_MIN || cameraMoving) requestFrame();
  }

  function reheat(value: number) {
    alpha = Math.max(alpha, value);
    // Without animation, settle the layout at once.
    while (reducedMotion && alpha > ALPHA_MIN) {
      tick(views, data.similarity, layout, alpha);
      alpha *= ALPHA_DECAY;
    }
    requestFrame();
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
    svg.classList.toggle('is-zoomed-out', camera.k < 0.5);
    for (const view of views) {
      view.group.setAttribute('transform', 'translate(' + view.x.toFixed(1) + ' ' + view.y.toFixed(1) + ')');
    }
    for (const link of links) {
      link.line.setAttribute('x1', link.a.x.toFixed(1));
      link.line.setAttribute('y1', link.a.y.toFixed(1));
      link.line.setAttribute('x2', link.b.x.toFixed(1));
      link.line.setAttribute('y2', link.b.y.toFixed(1));
    }
    for (const cluster of clusters) {
      const members = views.filter((view) => view.active && view.node.style === cluster.style);
      const top = Math.min(...members.map((view) => view.y - view.radius));
      const centerX = members.reduce((sum, view) => sum + view.x, 0) / members.length;
      cluster.label.setAttribute('x', centerX.toFixed(1));
      cluster.label.setAttribute('y', (top - 10).toFixed(1));
    }
    positionTooltip();
  }

  function fitCamera(list: NodeView[]): Camera {
    if (list.length === 0 || size.width === 0) return target;
    const padding = 40;
    // Boxes cover each circle and its label. The style layout adds a cluster title above.
    const minX = Math.min(...list.map((view) => view.x - view.box.halfWidth));
    const maxX = Math.max(...list.map((view) => view.x + view.box.halfWidth));
    const minY = Math.min(...list.map((view) => view.y + view.box.offsetY - view.box.halfHeight - (layout === 'style' ? 28 : 0)));
    const maxY = Math.max(...list.map((view) => view.y + view.box.offsetY + view.box.halfHeight));
    const k = clamp(
      Math.min((size.width - padding * 2) / (maxX - minX), (size.height - padding * 2) / (maxY - minY)),
      MIN_ZOOM,
      FIT_MAX_ZOOM,
    );
    return { k, x: size.width / 2 - ((minX + maxX) / 2) * k, y: size.height / 2 - ((minY + maxY) / 2) * k };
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

  function fitAll() {
    followSelected = false;
    autoFit = true;
    requestFrame();
  }

  // ---- State ---------------------------------------------------------------

  function colorOf(node: MapNode): string {
    if (colorMode === 'srm') return node.srmColor ?? NO_DATA_COLOR;
    if (colorMode === 'status') return data.statusColors[node.status] ?? NO_DATA_COLOR;
    return styleColors.get(node.style) ?? NO_DATA_COLOR;
  }

  function paintNodes() {
    for (const view of views) {
      const color = colorOf(view.node);
      view.ring.style.stroke = color;
      view.fill.style.fill = color;
    }
    root.querySelectorAll<HTMLElement>('[data-legend]').forEach((legend) => {
      legend.hidden = legend.dataset.legend !== colorMode;
    });
  }

  function updateClasses() {
    const focus = hovered ?? selected;
    const close = new Set(focus ? focus.neighbors.slice(0, NEIGHBORS_SHOWN) : []);
    const searching = search.value.trim() !== '';
    for (const view of views) {
      view.group.classList.toggle('is-hidden', !view.active);
      view.group.classList.toggle('is-dim', searching && !view.matches);
      view.group.classList.toggle('is-selected', view === selected);
      view.group.classList.toggle('is-hovered', view === hovered);
      view.group.classList.toggle('is-neighbor', close.has(view.index));
      view.group.setAttribute('tabindex', view.active ? '0' : '-1');
    }
    for (const link of links) {
      const visible = link.a.active && link.b.active;
      const touchesFocus = (link.a === focus && close.has(link.b.index)) || (link.b === focus && close.has(link.a.index));
      link.line.classList.toggle('is-hidden', !visible);
      link.line.classList.toggle('is-base', visible && link.base && linksToggle.checked && layout === 'similarity');
      link.line.classList.toggle('is-active', visible && touchesFocus);
    }
  }

  function applyLayout() {
    const activeStyles = data.styles
      .map((style) => style.name)
      .filter((name) => views.some((view) => view.active && view.node.style === name));
    const groups = activeStyles.map((style) => views.filter((view) => view.active && view.node.style === style));
    const slots = styleSlots(groups);
    for (const view of views) view.anchor = undefined;
    if (layout === 'style') {
      groups.forEach((members, groupIndex) => {
        members.forEach((view, memberIndex) => { view.anchor = slots[groupIndex][memberIndex]; });
      });
    }

    clusters = layout === 'style'
      ? activeStyles.map((style) => {
        const label = svgElement('text', { class: 'map-cluster' });
        label.textContent = style;
        return { style, label };
      })
      : [];
    clusterLayer.replaceChildren(...clusters.map((cluster) => cluster.label));
    autoFit = !followSelected;
    reheat(1);
    updateClasses();
  }

  function applySearch() {
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const view of views) view.matches = terms.every((term) => view.node.search.includes(term));
    const count = views.filter((view) => view.active && view.matches).length;
    matchCount.textContent = terms.length > 0 ? count + (count === 1 ? ' match' : ' matches') : '';
    updateClasses();
  }

  function applyFilters() {
    const enabled = new Set(styleBoxes.filter((box) => box.checked).map((box) => box.dataset.style));
    for (const view of views) view.active = enabled.has(view.node.style);
    if (selected && !selected.active) select(null);
    applyLayout();
    applySearch();
  }

  function showTooltip(view: NodeView | null) {
    hovered = view;
    tooltip.hidden = view === null;
    if (view) {
      const node = view.node;
      const numbers = [
        node.abv != null ? 'ABV ' + node.abv + '%' : '',
        node.ibu != null ? 'IBU ' + node.ibu : '',
        node.srm != null ? 'SRM ' + node.srm : '',
      ].filter(Boolean).join(' · ');
      tooltip.innerHTML = '<strong>' + escapeHtml(node.name) + '</strong>'
        + '<span>' + escapeHtml(node.style + ' · ' + (node.date || node.status)) + '</span>'
        + (numbers ? '<span>' + numbers + '</span>' : '');
      positionTooltip();
    }
    updateClasses();
  }

  function positionTooltip() {
    if (!hovered) return;
    const x = clamp(hovered.x * camera.k + camera.x, 110, size.width - 110);
    const y = (hovered.y - hovered.radius) * camera.k + camera.y;
    tooltip.style.transform = 'translate(' + x + 'px, ' + y + 'px) translate(-50%, calc(-100% - 10px))';
  }

  function select(view: NodeView | null, center = false) {
    selected = view;
    followSelected = false;
    if (view && !view.active) {
      const box = styleBoxes.find((candidate) => candidate.dataset.style === view.node.style);
      if (box) box.checked = true;
      applyFilters();
    }
    if (view && center) {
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
      detail.innerHTML = defaultDetail;
      return;
    }
    const node = selected.node;
    const stats = [
      ['OG', node.og],
      ['ABV', node.abv != null ? node.abv + '%' : null],
      ['IBU', node.ibu],
      ['SRM', node.srm],
    ].filter(([, value]) => value != null);
    const similar = selected.neighbors.slice(0, 4).map((index) => ({
      view: views[index],
      score: Math.round(data.similarity[selected!.index][index] * 100),
    }));
    detail.innerHTML = (node.photo ? '<img class="detail-photo" src="' + node.photo + '" alt="" />' : '')
      + '<p class="detail-style"><span class="map-swatch" style="background:' + (styleColors.get(node.style) ?? NO_DATA_COLOR) + '"></span>' + escapeHtml(node.style) + '</p>'
      + '<h2><a href="' + node.url + '">' + escapeHtml(node.name) + '</a></h2>'
      + '<p class="detail-meta">' + escapeHtml([node.status, node.date, node.liters + ' L'].filter(Boolean).join(' · ')) + '</p>'
      + (stats.length > 0
        ? '<dl class="detail-stats">' + stats.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>'
        : '')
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

  function viewOf(element: EventTarget | null): NodeView | undefined {
    const group = element instanceof Element ? element.closest('.map-node') : null;
    return views.find((view) => view.group === group);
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
    const view = viewOf(event.target);
    stopCameraMotion();
    if (view) {
      gesture = { kind: 'node', view, pointerId: event.pointerId, start: point, moved: false };
      view.fixed = true;
    } else {
      gesture = { kind: 'pan', last: point, start: point, moved: false };
      stage.classList.add('is-panning');
    }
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
    } else if (gesture?.kind === 'pan') {
      gesture.moved ||= Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) > CLICK_TOLERANCE;
      setCamera({ k: camera.k, x: camera.x + point.x - gesture.last.x, y: camera.y + point.y - gesture.last.y });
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
    const released = gesture;
    if (released?.kind === 'pinch') {
      // Lifting one finger of a pinch continues as a pan with the other.
      const remaining = [...pointers.values()][0];
      gesture = remaining ? { kind: 'pan', last: remaining, start: remaining, moved: true } : null;
      return;
    }
    if (released?.kind === 'node') {
      if (event.pointerId !== released.pointerId) return;
      released.view.fixed = false;
      if (released.moved) reheat(0.2);
      else if (event.type === 'pointerup') select(released.view);
    } else if (released?.kind === 'pan' && !released.moved && event.type === 'pointerup') {
      select(null);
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
    if (viewOf(event.target)) {
      window.location.href = viewOf(event.target)!.node.url;
      return;
    }
    zoomAt(stagePoint(event), event.shiftKey ? 1 / 1.8 : 1.8, true);
  });

  for (const view of views) {
    view.group.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse' && !gesture) showTooltip(view);
    });
    view.group.addEventListener('pointerleave', () => {
      if (hovered === view) showTooltip(null);
    });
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
    const pan = (dx: number, dy: number) => {
      stopCameraMotion();
      target = { ...target, x: target.x + dx, y: target.y + dy };
      requestFrame();
    };
    const actions: Record<string, () => void> = {
      '+': () => zoomAt(center, BUTTON_ZOOM, true),
      '=': () => zoomAt(center, BUTTON_ZOOM, true),
      '-': () => zoomAt(center, 1 / BUTTON_ZOOM, true),
      '0': fitAll,
      ArrowLeft: () => pan(80, 0),
      ArrowRight: () => pan(-80, 0),
      ArrowUp: () => pan(0, 80),
      ArrowDown: () => pan(0, -80),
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
    target = fitCamera(matches);
    requestFrame();
    if (matches.length === 1) select(matches[0]);
  });

  root.querySelectorAll<HTMLInputElement>('input[name="map-layout"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      layout = radio.value as LayoutMode;
      applyLayout();
    });
  });
  colorSelect.addEventListener('change', () => {
    colorMode = colorSelect.value as ColorMode;
    paintNodes();
  });
  linksToggle.addEventListener('change', updateClasses);
  for (const box of styleBoxes) box.addEventListener('change', applyFilters);
  root.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      for (const box of styleBoxes) box.checked = button.dataset.filter === 'all';
      applyFilters();
    });
  });
  detail.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-index]') : null;
    if (button) select(views[Number(button.dataset.index)], true);
  });

  new ResizeObserver(([entry]) => {
    size = { width: entry.contentRect.width, height: entry.contentRect.height };
    requestFrame();
  }).observe(stage);
  document.addEventListener('visibilitychange', requestFrame);

  paintNodes();
  camera = fitCamera(views);
  target = { ...camera };
  applyLayout();
  applySearch();
}
