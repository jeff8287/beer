import { TASTING_SCORE_MAX } from '../data/tasting';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function formatScore(score: number): string {
  return score.toFixed(1);
}

// Fills a .stars element (see src/styles/tasting.css) up to the rating, in tenths of a star.
export function setStars(stars: HTMLElement, rating: number): void {
  stars.querySelector<HTMLElement>('.stars-fill')!.style.width = ((rating / TASTING_SCORE_MAX) * 100).toFixed(1) + '%';
  stars.setAttribute('aria-label', 'Rating ' + formatScore(rating) + ' out of ' + TASTING_SCORE_MAX);
}

export function starsElement(rating: number, size: 'large' | 'medium'): HTMLElement {
  const stars = document.createElement('span');
  stars.className = 'stars stars-' + size;
  stars.setAttribute('role', 'img');
  const empty = document.createElement('span');
  empty.className = 'stars-empty';
  const fill = document.createElement('span');
  fill.className = 'stars-fill';
  empty.textContent = fill.textContent = '★★★★★';
  stars.append(empty, fill);
  setStars(stars, rating);
  return stars;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

const WIDTH = 360;
const HEIGHT = 290;
const CENTER_X = WIDTH / 2;
const CENTER_Y = HEIGHT / 2;
const RADIUS = 92;

function angleOf(index: number): number {
  return -Math.PI / 2 + (index * Math.PI) / 3;
}

// Corner i of the hexagon at a score, clockwise from the top.
function corner(index: number, score: number): [number, number] {
  const distance = (RADIUS * score) / TASTING_SCORE_MAX;
  return [CENTER_X + distance * Math.cos(angleOf(index)), CENTER_Y + distance * Math.sin(angleOf(index))];
}

function pointList(points: [number, number][]): string {
  return points.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
}

// Six traits on a hexagon. Rings mark each point from 1 to 5, and the shaded area joins the scores. A trait
// the tasting did not score keeps its corner with a dash, and the area skips it.
export function hexagonElement(
  traits: { key: string; label: string }[],
  scores: Record<string, { score: number }>,
): SVGSVGElement {
  const chart = svg('svg', { viewBox: '0 0 ' + WIDTH + ' ' + HEIGHT, class: 'hexagon', role: 'img' });
  chart.setAttribute('aria-label', traits.map(({ key, label }) => label + ' ' + (scores[key] ? formatScore(scores[key].score) : 'not scored')).join(', '));

  // The outer edge is filled, so it goes first and the inner rings stay visible on top of it.
  for (let ring = TASTING_SCORE_MAX; ring >= 1; ring--) {
    const points = traits.map((_, index) => corner(index, ring));
    chart.append(svg('polygon', { points: pointList(points), class: ring === TASTING_SCORE_MAX ? 'hexagon-edge' : 'hexagon-ring' }));
  }
  traits.forEach((_, index) => {
    const [x, y] = corner(index, TASTING_SCORE_MAX);
    chart.append(svg('line', { x1: CENTER_X, y1: CENTER_Y, x2: x.toFixed(1), y2: y.toFixed(1), class: 'hexagon-axis' }));
  });

  const scored = traits.flatMap(({ key }, index) => (scores[key] ? [corner(index, scores[key].score)] : []));
  chart.append(svg('polygon', { points: pointList(scored), class: 'hexagon-area' }));
  for (const [x, y] of scored) chart.append(svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 3, class: 'hexagon-dot' }));

  // Each corner gets its name with the score below it, pushed up at the top corner and down at the bottom one.
  traits.forEach(({ key, label }, index) => {
    const [x, y] = corner(index, TASTING_SCORE_MAX + 0.9);
    const across = Math.round(Math.cos(angleOf(index)) * 100) / 100;
    const anchor = across > 0 ? 'start' : across < 0 ? 'end' : 'middle';
    const middle = y + Math.sin(angleOf(index)) * 10;
    const name = svg('text', { x: x.toFixed(1), y: (middle - 2).toFixed(1), 'text-anchor': anchor, class: 'hexagon-label' });
    name.textContent = label;
    const value = svg('text', { x: x.toFixed(1), y: (middle + 13).toFixed(1), 'text-anchor': anchor, class: 'hexagon-value' });
    value.textContent = scores[key] ? formatScore(scores[key].score) : '–';
    chart.append(name, value);
  });
  return chart;
}
