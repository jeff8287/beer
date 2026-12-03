import { expandRect, rectBounds, rectUnionOutline, roundedLoopsPath, type Rect } from './brew-map-geometry';
import { LABEL_GAP, REGION_MARGIN, packRegions, type RegionTree } from './brew-map-layout';
import { svgElement, svgText, type NodeView } from './brew-map-shared';

// Title size per depth: category, family, group, style.
const LABEL_SIZES = [28, 19, 14, 11];
// Relative zoom (current zoom over the zoom that fits everything) where depth 1, 2 and 3 fade in.
// Categories are always shown.
const REVEAL_ZOOM = [0, 1.25, 1.75, 2.4];
const REVEAL_FADE = 0.12;
const CORNER_RADIUS = 14;
// Rice wine and mead have no beer colour, so their regions use the colour of the drink.
const ROOT_COLORS: Record<string, string> = { 'Rice Wine': '#b8ad97', Mead: '#d49a2a' };
// Texture of each category, defined as SVG patterns on the map page.
const ROOT_TEXTURES: Record<string, string> = { Beer: 'bubbles', 'Rice Wine': 'grains', Mead: 'honeycomb' };
const NO_COLOR = '#c8a165';

interface Region {
  key: string;
  depth: number;
  children: Region[];
  members: NodeView[];
  element: SVGGElement;
  shape: SVGPathElement;
  texture: SVGPathElement | null;
  label: SVGTextElement;
  labelBox: { width: number; height: number; ascent: number };
  // The rectangles whose union is the region's shape.
  rects: Rect[];
}

function mixColors(colors: string[]): string {
  const channels = [0, 1, 2].map((channel) => {
    const values = colors.map((color) => parseInt(color.slice(1 + channel * 2, 3 + channel * 2), 16));
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  });
  return '#' + channels.map((value) => value.toString(16).padStart(2, '0')).join('');
}

// Darkens a colour towards black by amount (0 to 1).
function shade(color: string, amount: number): string {
  const channels = [0, 1, 2].map((channel) => Math.round(parseInt(color.slice(1 + channel * 2, 3 + channel * 2), 16) * (1 - amount)));
  return '#' + channels.map((value) => value.toString(16).padStart(2, '0')).join('');
}

function memberRect(view: NodeView): Rect {
  const { halfWidth, halfHeight, offsetY } = view.box;
  return { minX: view.x - halfWidth, maxX: view.x + halfWidth, minY: view.y + offsetY - halfHeight, maxY: view.y + offsetY + halfHeight };
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function collectMembers(region: Region): NodeView[] {
  return [...region.members, ...region.children.flatMap(collectMembers)];
}

function toTree(region: Region): RegionTree {
  return { key: region.key, label: region.labelBox, children: region.children.map(toTree), members: region.members };
}

// Shapes a region around its batches, or the bounding boxes of its sub-regions, and its title at the top left,
// grown by REGION_MARGIN. The shape steps along the blocks it contains, so it leaves out empty corners.
function reshape(region: Region): Rect[] {
  const inner = region.children.length > 0
    ? region.children.map((child) => rectBounds(reshape(child)))
    : region.members.map(memberRect);
  const left = Math.min(...inner.map((rect) => rect.minX));
  const contentTop = Math.min(...inner.map((rect) => rect.minY));
  const labelTop = contentTop - LABEL_GAP - region.labelBox.height;
  const title = { minX: left, maxX: left + region.labelBox.width, minY: labelTop, maxY: contentTop };
  region.rects = [...inner, title].map((rect) => expandRect(rect, REGION_MARGIN));
  const path = roundedLoopsPath(rectUnionOutline(region.rects), CORNER_RADIUS);
  region.shape.setAttribute('d', path);
  region.texture?.setAttribute('d', path);
  region.label.setAttribute('x', left.toFixed(1));
  region.label.setAttribute('y', (labelTop + region.labelBox.ascent).toFixed(1));
  return region.rects;
}

// Nested style regions for the style view: categories first, narrower groups revealed as the user zooms in.
export function createRegions(layer: SVGGElement) {
  let roots: Region[] = [];
  let all: Region[] = [];

  function makeRegion(key: string, name: string, depth: number): Region {
    const element = svgElement('g', { class: 'map-region depth-' + depth, 'data-region': key });
    const shape = svgElement('path', { class: 'region-shape' });
    const textureName = depth === 0 ? ROOT_TEXTURES[name] : undefined;
    const texture = textureName ? svgElement('path', { class: 'region-texture', fill: 'url(#region-texture-' + textureName + ')' }) : null;
    // Category and family names read like country and province names on a map.
    const title = depth <= 1 ? name.toUpperCase() : name;
    const label = svgText(title, { class: 'region-label', 'font-size': LABEL_SIZES[Math.min(depth, LABEL_SIZES.length - 1)] });
    element.append(shape, ...(texture ? [texture] : []), label);
    return { key, depth, children: [], members: [], element, shape, texture, label, labelBox: { width: 0, height: 0, ascent: 0 }, rects: [] };
  }

  return {
    // Builds the hierarchy for the active batches in style order and gives each batch its anchor,
    // packing the regions to fill a map area with the given width-to-height ratio.
    build(views: NodeView[], styleOrder: string[], aspect: number) {
      roots = [];
      all = [];
      layer.replaceChildren();
      const byKey = new Map<string, Region>();
      for (const style of styleOrder) {
        const members = views.filter((view) => view.active && view.node.style === style);
        if (members.length === 0) continue;
        const path = members[0].node.path;
        let siblings = roots;
        path.forEach((name, depth) => {
          const key = path.slice(0, depth + 1).join(' › ');
          let region = byKey.get(key);
          if (!region) {
            region = makeRegion(key, name, depth);
            byKey.set(key, region);
            siblings.push(region);
            all.push(region);
            layer.append(region.element);
          }
          if (depth === path.length - 1) region.members.push(...members);
          siblings = region.children;
        });
      }
      for (const region of all) {
        const box = region.label.getBBox();
        region.labelBox = { width: box.width, height: box.height, ascent: -box.y };
        const root = region.key.split(' › ')[0];
        const color = ROOT_COLORS[root] ?? mixColors(collectMembers(region).map((view) => view.node.srmColor ?? NO_COLOR));
        region.shape.style.fill = color;
        region.shape.style.stroke = shade(color, 0.3);
        region.label.style.fill = shade(color, 0.62);
      }
      packRegions(roots.map(toTree), aspect);
    },

    clear() {
      roots = [];
      all = [];
      layer.replaceChildren();
    },

    // Redraws the outlines around the current positions. Deeper levels fade in as relativeZoom grows.
    render(relativeZoom: number) {
      roots.forEach(reshape);
      for (const region of all) {
        const reveal = REVEAL_ZOOM[Math.min(region.depth, REVEAL_ZOOM.length - 1)];
        const opacity = region.depth === 0 ? 1 : smoothstep(reveal - REVEAL_FADE, reveal + REVEAL_FADE, relativeZoom);
        region.element.style.opacity = opacity.toFixed(3);
        region.element.classList.toggle('is-revealed', opacity > 0.5);
      }
    },

    // Extent of one region, or of all of them, for fitting the camera.
    bounds(key?: string) {
      const rects = (key ? all.filter((region) => region.key === key) : roots).flatMap((region) => region.rects);
      return rects.length > 0 ? rectBounds(rects) : null;
    },
  };
}
