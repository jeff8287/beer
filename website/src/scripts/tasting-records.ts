import { traitFor } from '../data/tasting';
import { formatScore, hexagonElement, starsElement } from './tasting-charts';
import { fetchTastings, type TastingScore, type TastingSheet } from './tastings-api';

interface HexagonTrait {
  key: string;
  label: string;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// The average rating and the average of each corner over every review that scored it.
function summaryElement(sheets: TastingSheet[], traits: HexagonTrait[]): HTMLElement {
  const rating = average(sheets.map((sheet) => sheet.rating.score));
  const scores: Record<string, TastingScore> = {};
  for (const { key } of traits) {
    const scored = sheets.flatMap((sheet) => (sheet.traits[key] ? [sheet.traits[key].score] : []));
    if (scored.length > 0) scores[key] = { score: average(scored), notes: '' };
  }
  const summary = element('div', 'tasting-summary');
  const score = element('div', 'tasting-summary-score');
  score.append(
    element('strong', 'tasting-rating', formatScore(rating)),
    starsElement(rating, 'large'),
    element('span', 'tasting-count', sheets.length + ' reviews'),
  );
  summary.append(score, hexagonElement(traits, scores));
  return summary;
}

function sheetElement(sheet: TastingSheet, traits: HexagonTrait[]): HTMLElement {
  const review = element('article', 'tasting');
  const text = element('div');
  const head = element('p', 'tasting-head');
  if (sheet.taster) head.append(element('span', 'tasting-taster', sheet.taster));
  head.append(element('span', '', sheet.date));
  if (sheet.aging) head.append(element('span', '', sheet.aging));
  const score = element('p', 'tasting-score');
  score.append(element('strong', 'tasting-rating', formatScore(sheet.rating.score)), starsElement(sheet.rating.score, 'medium'));
  text.append(head, score);
  if (sheet.rating.notes) text.append(element('p', 'tasting-comment', sheet.rating.notes));

  const traitNotes = Object.entries(sheet.traits).filter(([, item]) => item.notes);
  if (traitNotes.length > 0) {
    const notes = element('dl', 'tasting-notes');
    for (const [key, item] of traitNotes) notes.append(element('dt', '', traitFor(key).label), element('dd', '', item.notes));
    text.append(notes);
  }
  review.append(text, hexagonElement(traits, sheet.traits));
  return review;
}

// Shows the brewer's tastings from the recipe together with the ones visitors sent, oldest first. Two or
// more reviews get an average on top.
export async function showTastings(section: HTMLElement): Promise<void> {
  const list = section.querySelector<HTMLElement>('[data-tasting-list]')!;
  const status = section.querySelector<HTMLElement>('[data-tasting-status]')!;
  const data: { traits: HexagonTrait[]; tastings: TastingSheet[] } = JSON.parse(section.querySelector('[data-review-data]')!.textContent!);
  let visitors: TastingSheet[] = [];
  try {
    visitors = await fetchTastings(section.dataset.recipe!);
  } catch {
    status.textContent = '방문자 시음 기록을 불러오지 못했어요.';
  }
  const sheets = [...data.tastings, ...visitors].sort((a, b) => a.date.localeCompare(b.date));
  const reviews = sheets.map((sheet) => sheetElement(sheet, data.traits));
  list.replaceChildren(...(sheets.length > 1 ? [summaryElement(sheets, data.traits)] : []), ...reviews);
  if (sheets.length === 0 && !status.textContent) status.textContent = '아직 시음 기록이 없어요. 첫 기록을 남겨 주세요.';
}
