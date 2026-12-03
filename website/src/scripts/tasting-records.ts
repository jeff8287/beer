import { TASTING_TOTAL_MAX, tastingCategories } from '../data/tasting';
import { fetchTastings, type TastingSheet } from './tastings-api';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function sheetElement(sheet: TastingSheet): HTMLElement {
  const total = tastingCategories.reduce((sum, { key }) => sum + sheet.scores[key].score, 0);
  const wrapper = element('div', 'tasting');
  const head = element('p', 'tasting-head');
  head.append(element('strong', '', sheet.date));
  if (sheet.taster) head.append(element('span', 'tasting-taster', sheet.taster));
  if (sheet.aging) head.append(element('span', '', sheet.aging));
  head.append(element('span', 'tasting-total', total + ' / ' + TASTING_TOTAL_MAX));

  const table = element('table');
  const columns = element('colgroup');
  columns.append(element('col', 'col-label'), element('col', 'col-score'), element('col'));
  const body = element('tbody');
  for (const category of tastingCategories) {
    const { score, notes } = sheet.scores[category.key];
    const row = element('tr');
    const label = element('th', '', category.label);
    label.scope = 'row';
    const scoreCell = element('td', 'tasting-score');
    const meter = element('span', 'tasting-meter');
    meter.setAttribute('aria-hidden', 'true');
    const fill = element('span');
    fill.style.width = ((score / category.max) * 100).toFixed(1) + '%';
    meter.append(fill);
    scoreCell.append(meter, score + ' / ' + category.max);
    row.append(label, scoreCell, element('td', '', notes));
    body.append(row);
  }
  const foot = element('tfoot');
  const totalRow = element('tr');
  const totalLabel = element('th', '', 'Total');
  totalLabel.scope = 'row';
  totalRow.append(totalLabel, element('td', 'tasting-score', total + ' / ' + TASTING_TOTAL_MAX), element('td'));
  foot.append(totalRow);
  table.append(columns, body, foot);
  wrapper.append(head, table);
  return wrapper;
}

// Shows the brewer's tastings from the recipe together with the ones visitors sent, oldest first.
export async function showTastings(section: HTMLElement): Promise<void> {
  const list = section.querySelector<HTMLElement>('[data-tasting-list]')!;
  const status = section.querySelector<HTMLElement>('[data-tasting-status]')!;
  const brewer: TastingSheet[] = JSON.parse(section.querySelector('[data-brewer-tastings]')!.textContent!);
  let visitors: TastingSheet[] = [];
  try {
    visitors = await fetchTastings(section.dataset.recipe!);
  } catch {
    status.textContent = '방문자 시음 기록을 불러오지 못했어요.';
  }
  const sheets = [...brewer, ...visitors].sort((a, b) => a.date.localeCompare(b.date));
  list.replaceChildren(...sheets.map(sheetElement));
  if (sheets.length === 0 && !status.textContent) status.textContent = '아직 시음 기록이 없어요. 첫 기록을 남겨 주세요.';
}
