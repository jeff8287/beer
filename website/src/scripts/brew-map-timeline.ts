import { svgElement, svgText, type MapNode, type NodeView, type Placement } from './brew-map-shared';

const DAY_MS = 86_400_000;
// World units per day.
const DAY_PX = 0.32;
const ROW_HEIGHT = 36;
// Room above the first row for the year labels and the today marker.
const AXIS_HEIGHT = 46;
const DISC_RADIUS = 10.5;
const BREWING_HEIGHT = 6;
const DRINKING_HEIGHT = 12;
// Planned batches have no dates yet, so they wait just after today.
const PLANNED_GAP_DAYS = 30;

type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

function bar(className: string, from: number, to: number, y: number, height: number, estimated: boolean): SVGRectElement {
  return svgElement('rect', {
    class: className + (estimated ? ' is-estimated' : ''),
    x: from.toFixed(1),
    y: (y - height / 2).toFixed(1),
    width: Math.max(to - from, 2).toFixed(1),
    height,
    rx: height / 2,
  });
}

function mark(className: string, x: number, y: number, half: number): SVGLineElement {
  return svgElement('line', { class: className, x1: x.toFixed(1), y1: y - half, x2: x.toFixed(1), y2: y + half });
}

// The timeline view: one row per batch, oldest first, with a range from brew day through release to the last bottle.
export function createTimeline(layer: SVGGElement) {
  const placements = new Map<NodeView, Placement>();
  const rows = new Map<NodeView, SVGGElement>();
  const drinkingBars = new Map<NodeView, SVGRectElement>();
  let extent: Bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

  function paint(colorOf: (node: MapNode) => string) {
    for (const [view, element] of drinkingBars) {
      const color = colorOf(view.node);
      element.style.fill = color;
      element.style.stroke = color;
    }
  }

  return {
    build(views: NodeView[], colorOf: (node: MapNode) => string) {
      layer.replaceChildren();
      placements.clear();
      rows.clear();
      drinkingBars.clear();
      const active = views.filter((view) => view.active);
      const dated = active
        .filter((view) => view.node.dates.brew)
        .sort((a, b) => a.node.dates.brew!.localeCompare(b.node.dates.brew!));
      const ordered = [...dated, ...active.filter((view) => !view.node.dates.brew)];
      const today = new Date().toISOString().slice(0, 10);
      const firstYear = Number((dated[0]?.node.dates.brew ?? today).slice(0, 4));
      const origin = Date.UTC(firstYear, 0, 1);
      const xOf = (date: string) => ((Date.parse(date) - origin) / DAY_MS) * DAY_PX;
      const todayX = xOf(today);
      const plannedX = todayX + PLANNED_GAP_DAYS * DAY_PX;
      const lastX = Math.max(plannedX, ...dated.map((view) => xOf(view.node.dates.finished ?? view.node.dates.release ?? view.node.dates.brew!)));
      const lastYear = new Date(origin + (lastX / DAY_PX) * DAY_MS).getUTCFullYear();
      const top = -ROW_HEIGHT / 2 - AXIS_HEIGHT;
      const bottom = Math.max(ordered.length, 1) * ROW_HEIGHT - ROW_HEIGHT / 2;

      const axis = svgElement('g', { class: 'tl-axis' });
      for (let year = firstYear; year <= lastYear; year += 1) {
        const start = xOf(year + '-01-01');
        const end = xOf(year + 1 + '-01-01');
        if ((year - firstYear) % 2 === 0) axis.append(svgElement('rect', { class: 'tl-band', x: start, y: top, width: end - start, height: bottom - top }));
        axis.append(svgElement('line', { class: 'tl-year-line', x1: start, y1: top, x2: start, y2: bottom }));
        axis.append(svgText(String(year), { class: 'tl-year', x: start + 6, y: top + 18 }));
        for (const month of ['04', '07', '10']) {
          const x = xOf(year + '-' + month + '-01');
          axis.append(svgElement('line', { class: 'tl-quarter', x1: x, y1: top, x2: x, y2: top + 8 }));
        }
      }
      axis.append(svgElement('line', { class: 'tl-today', x1: todayX, y1: top + 26, x2: todayX, y2: bottom }));
      axis.append(svgText('Today', { class: 'tl-today-label', x: todayX, y: top + 38 }));
      layer.append(axis);

      let labelEnd = 0;
      ordered.forEach((view, index) => {
        const y = index * ROW_HEIGHT;
        const { brew, release, finished, ongoing, estimated } = view.node.dates;
        const row = svgElement('g', { class: 'tl-row', 'data-node': view.index });
        let start = plannedX;
        let end = plannedX;
        if (brew) {
          start = xOf(brew);
          const releaseX = release ? xOf(release) : null;
          const endX = finished ? xOf(finished) : ongoing ? todayX : null;
          // Brewing runs to release, or to today for a batch that is still in the fermenter.
          const brewingEnd = releaseX ?? endX ?? start;
          row.append(bar('tl-brewing', start, brewingEnd, y, BREWING_HEIGHT, estimated.includes('brew') || estimated.includes('release')));
          end = brewingEnd;
          if (releaseX != null && endX != null) {
            const drinking = bar('tl-drinking', releaseX, endX, y, DRINKING_HEIGHT, estimated.includes('release') || estimated.includes('finished'));
            // A batch still being drunk fades out at today.
            if (ongoing) drinking.setAttribute('mask', 'url(#tl-fade)');
            drinkingBars.set(view, drinking);
            row.append(drinking);
            end = endX;
          }
          if (releaseX != null) row.append(mark('tl-release', releaseX, y, 8));
          if (finished) row.append(mark('tl-finish', end, y, 6));
        }
        const label = svgText(view.node.name + (brew ? '' : ' · planned'), {
          class: 'tl-label' + (brew ? '' : ' is-planned'),
          x: (end + 8).toFixed(1),
          y: y + 4,
        });
        row.append(label);
        layer.append(row);
        rows.set(view, row);
        labelEnd = Math.max(labelEnd, end + 8 + label.getBBox().width);
        placements.set(view, { x: start - DISC_RADIUS - 3, y, scale: DISC_RADIUS / view.radius, depth: 0 });
      });
      extent = {
        minX: -DISC_RADIUS * 2 - 10,
        maxX: Math.max(labelEnd, xOf(lastYear + 1 + '-01-01')) + 10,
        minY: top - 6,
        maxY: bottom + 6,
      };
      paint(colorOf);
    },

    paint,

    placement(view: NodeView): Placement | undefined {
      return placements.get(view);
    },

    rowOf(view: NodeView): SVGGElement | undefined {
      return rows.get(view);
    },

    bounds(): Bounds {
      return extent;
    },
  };
}
