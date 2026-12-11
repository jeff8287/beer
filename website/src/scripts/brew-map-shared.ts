import type { Body } from './brew-map-layout';

export interface MapNode {
  id: string;
  name: string;
  style: string;
  // Style hierarchy, broadest group first.
  path: string[];
  status: string;
  liters: number;
  url: string;
  thumb: string | null;
  photo: string | null;
  search: string;
  srmColor: string | null;
  stats: { og: number | null; fg: number | null; abv: number | null; ibu: number | null; srm: number | null };
  // Fields filled in from estimates rather than recorded values.
  estimated: string[];
  features: Record<string, number | null>;
  dates: { brew: string | null; release: string | null; finished: string | null; ongoing: boolean; estimated: string[] };
  // Ratings from the brewer's tastings in the recipe, joined by visitor ratings once they load.
  ratings: number[];
}

export interface FeatureDef {
  id: string;
  label: string;
  unit: string;
  // One line on what the feature measures, shown as the checkbox tooltip.
  hint: string;
  digits: number;
  // Estimated fields (see MapNode.estimated) the feature is calculated from.
  estimatedBy: string[];
}

export interface MapData {
  nodes: MapNode[];
  similarity: number[][];
  // Every style name in hierarchy order.
  styles: string[];
  statusColors: Record<string, string>;
  features: FeatureDef[];
  defaultFeatures: string[];
}

// Where the flavor or timeline view puts one batch.
export interface Placement {
  x: number;
  y: number;
  // Size of the batch circle relative to the force layouts.
  scale: number;
  // Distance towards the viewer in the 3D flavor view, 0 elsewhere.
  depth: number;
}

export interface NodeView extends Body {
  node: MapNode;
  index: number;
  // Other nodes, most similar first.
  neighbors: number[];
  // Moved to the batch position.
  group: SVGGElement;
  // Circle, photo and rings, drawn at the batch's scale.
  disc: SVGGElement;
  fill: SVGCircleElement;
  ring: SVGCircleElement;
  label: SVGTextElement;
  // Label bounds relative to the batch centre at scale 1.
  labelBox: { x: number; y: number; width: number; height: number };
  // Circle and label together, kept clear of each other by the force layouts.
  fullBox: Body['box'];
  matches: boolean;
  scale: number;
  depth: number;
}

export const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgElement<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number> = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

export function svgText(content: string, attributes: Record<string, string | number> = {}): SVGTextElement {
  const text = svgElement('text', attributes);
  text.textContent = content;
  return text;
}

export function formatFeature(feature: FeatureDef, value: number): string {
  return value.toFixed(feature.digits);
}
