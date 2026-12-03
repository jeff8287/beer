import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../data/supabase';
import { tastingCategories } from '../data/tasting';

type CategoryKey = (typeof tastingCategories)[number]['key'];

// One tasting as the recipe page shows it, whether the brewer wrote it in the recipe or a visitor sent it.
export interface TastingSheet {
  date: string;
  taster: string;
  aging: string;
  scores: Record<CategoryKey, { score: number; notes: string }>;
}

const endpoint = SUPABASE_URL + '/rest/v1/beer_tastings';
const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' };
// New tastings go through this Edge Function, which checks the Cloudflare Turnstile token before saving
// (supabase/functions/beer-tasting). Browsers cannot insert into the table directly.
const submitEndpoint = SUPABASE_URL + '/functions/v1/beer-tasting';

// A row of beer_tastings has one score column and one notes column per category.
type TastingRow = { recipe: string; tasted_on: string; taster: string; aging: string } & Record<string, string | number>;

function toRow(recipe: string, sheet: TastingSheet): TastingRow {
  const row: TastingRow = { recipe, tasted_on: sheet.date, taster: sheet.taster, aging: sheet.aging };
  for (const { key } of tastingCategories) {
    row[key] = sheet.scores[key].score;
    row[key + '_notes'] = sheet.scores[key].notes;
  }
  return row;
}

function fromRow(row: TastingRow): TastingSheet {
  const scores = Object.fromEntries(tastingCategories.map(({ key }) => [
    key,
    { score: Number(row[key]), notes: String(row[key + '_notes'] ?? '') },
  ])) as TastingSheet['scores'];
  return { date: row.tasted_on, taster: row.taster, aging: row.aging, scores };
}

// Tastings visitors left for one recipe, oldest first.
export async function fetchTastings(recipe: string): Promise<TastingSheet[]> {
  const query = '?recipe=eq.' + encodeURIComponent(recipe) + '&order=tasted_on.asc,created_at.asc';
  const response = await fetch(endpoint + query, { headers });
  if (!response.ok) throw new Error('Loading tastings failed: ' + response.status);
  return ((await response.json()) as TastingRow[]).map(fromRow);
}

// Saves a visitor's tasting. Throws with the function's message when the human check or the database
// rejects it.
export async function addTasting(recipe: string, sheet: TastingSheet, turnstileToken: string): Promise<void> {
  const response = await fetch(submitEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...toRow(recipe, sheet), turnstileToken }),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error ?? 'Saving the tasting failed: ' + response.status);
  }
}
