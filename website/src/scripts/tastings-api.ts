import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../data/supabase';
import { baseTraits } from '../data/tasting';

export interface TastingScore {
  score: number;
  notes: string;
}

// One tasting as the recipe page shows it, whether the brewer wrote it in the recipe or a visitor sent it.
// traits holds the hexagon's scores by trait key, the four every drink gets and the style's two.
export interface TastingSheet {
  date: string;
  taster: string;
  aging: string;
  rating: TastingScore;
  traits: Record<string, TastingScore>;
}

const endpoint = SUPABASE_URL + '/rest/v1/beer_tastings';
const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' };
// New tastings go through this Edge Function, which checks the Cloudflare Turnstile token before saving
// (supabase/functions/beer-tasting). Browsers cannot insert into the table directly.
const submitEndpoint = SUPABASE_URL + '/functions/v1/beer-tasting';

// A row of beer_tastings has a score column and a notes column for the rating and each shared trait. The
// style traits sit together in style_traits.
type TastingRow = {
  recipe: string;
  tasted_on: string;
  taster: string;
  aging: string;
  style_traits: Record<string, TastingScore>;
} & Record<string, unknown>;

function toRow(recipe: string, sheet: TastingSheet): TastingRow {
  const row: TastingRow = {
    recipe,
    tasted_on: sheet.date,
    taster: sheet.taster,
    aging: sheet.aging,
    rating: sheet.rating.score,
    rating_notes: sheet.rating.notes,
    style_traits: {},
  };
  const sharedKeys = baseTraits.map(({ key }) => key);
  for (const [key, item] of Object.entries(sheet.traits)) {
    if (sharedKeys.includes(key)) {
      row[key] = item.score;
      row[key + '_notes'] = item.notes;
    } else {
      row.style_traits[key] = item;
    }
  }
  return row;
}

function fromRow(row: TastingRow): TastingSheet {
  const traits: Record<string, TastingScore> = {};
  for (const { key } of baseTraits) {
    traits[key] = { score: Number(row[key]), notes: String(row[key + '_notes'] ?? '') };
  }
  for (const [key, item] of Object.entries(row.style_traits ?? {})) {
    traits[key] = { score: Number(item.score), notes: item.notes ?? '' };
  }
  return {
    date: row.tasted_on,
    taster: row.taster,
    aging: row.aging,
    rating: { score: Number(row.rating), notes: String(row.rating_notes ?? '') },
    traits,
  };
}

// Tastings visitors left for one recipe, oldest first.
export async function fetchTastings(recipe: string): Promise<TastingSheet[]> {
  const query = '?recipe=eq.' + encodeURIComponent(recipe) + '&order=tasted_on.asc,created_at.asc';
  const response = await fetch(endpoint + query, { headers });
  if (!response.ok) throw new Error('Loading tastings failed: ' + response.status);
  return ((await response.json()) as TastingRow[]).map(fromRow);
}

// The ratings visitors gave, by recipe id, for the batch cards and the brew map. Tastings the brewer hid on
// the admin page are left out by the table's row level security.
export async function fetchRatings(): Promise<Map<string, number[]>> {
  const response = await fetch(endpoint + '?select=recipe,rating', { headers });
  if (!response.ok) throw new Error('Loading ratings failed: ' + response.status);
  const ratings = new Map<string, number[]>();
  for (const row of (await response.json()) as { recipe: string; rating: number }[]) {
    ratings.set(row.recipe, [...(ratings.get(row.recipe) ?? []), Number(row.rating)]);
  }
  return ratings;
}

// Saves a visitor's tasting. Throws with the function's message when the human check or the database
// rejects it.
export async function addTasting(recipe: string, sheet: TastingSheet, turnstileToken: string): Promise<void> {
  const response = await fetch(submitEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'tasting', ...toRow(recipe, sheet), turnstileToken }),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error ?? 'Saving the tasting failed: ' + response.status);
  }
}
