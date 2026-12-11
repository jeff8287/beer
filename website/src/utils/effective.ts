import type { CollectionEntry } from 'astro:content';
import { inferredRecipes } from '../data/inferred';
import { stylePath } from '../data/style-taxonomy';
import { recipeStats } from './recipes';

type Recipe = CollectionEntry<'recipes'>;
type RecipeData = Recipe['data'];

// Recorded recipe values with estimates filling the gaps, for the site's own calculations.
export interface EffectiveRecipe {
  data: RecipeData;
  stats: { og: number | null; fg: number | null; abv: number | null; ibu: number | null; srm: number | null };
  // Fields whose value comes from an estimate: og, fg, abv, ibu, srm, malts, hops, yeast.
  estimated: string[];
  // Style hierarchy, broadest group first.
  path: string[];
  dates: {
    brew: string | null;
    release: string | null;
    finished: string | null;
    // Still being made or drunk, so there is no finish date yet.
    ongoing: boolean;
    estimated: string[];
  };
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = 86_400_000;

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
}

// Final gravity a batch is expected to reach when none was recorded yet: the OG brought down by the
// apparent attenuation the brew-day targets planned for.
function expectedFg(og: number | null, targets: { og: number; fg: number } | undefined): number | undefined {
  if (og == null || !targets) return undefined;
  const attenuation = (targets.og - targets.fg) / (targets.og - 1);
  return Number((og - (og - 1) * attenuation).toFixed(3));
}

// Rough drinking window after packaging, used when no finish date was recorded.
function drinkingWeeks(path: string[], abv: number | null): number {
  if (path[0] === 'Rice Wine') return 4;
  if (path[0] === 'Mead') return 8;
  if ((abv ?? 0) >= 8) return 26;
  if (path.includes('IPA') || path.includes('Pale Ale')) return 6;
  return 10;
}

export function effectiveRecipe(recipe: Recipe): EffectiveRecipe {
  const recorded = recipe.data;
  const guess = inferredRecipes[recipe.id];
  const estimated: string[] = [];

  function fill<T>(field: string, value: T | null | undefined, guessed: T | undefined): T | null {
    if (value != null && value !== '') return value;
    if (guessed == null) return null;
    estimated.push(field);
    return guessed;
  }

  let malts = recorded.ingredients.malts;
  if (guess?.malts && !malts.some((malt) => malt.weight_kg > 0)) {
    malts = guess.malts;
    estimated.push('malts');
  }
  let hops = recorded.ingredients.hops;
  if (guess?.hops && !hops.some((hop) => hop.weight_g > 0)) {
    hops = guess.hops;
    estimated.push('hops');
  }
  const yeastName = fill('yeast', recorded.ingredients.yeast.name.trim(), guess?.yeast) ?? '';

  const og = fill('og', recorded.og, guess?.og);
  const data: RecipeData = {
    ...recorded,
    og,
    fg: fill('fg', recorded.fg, guess?.fg ?? expectedFg(og, recorded.brew_day?.targets)),
    ibu: fill('ibu', recorded.ibu, guess?.ibu),
    srm: fill('srm', recorded.srm, guess?.srm),
    ingredients: { ...recorded.ingredients, malts, hops, yeast: { ...recorded.ingredients.yeast, name: yeastName } },
  };
  const stats = { og: data.og, fg: data.fg, ...recipeStats(data) };
  // Values calculated from estimated inputs are estimates too.
  if (recorded.abv == null && stats.abv != null && (estimated.includes('og') || estimated.includes('fg'))) estimated.push('abv');
  if (recorded.ibu == null && guess?.ibu == null && stats.ibu != null && (estimated.includes('hops') || estimated.includes('og'))) estimated.push('ibu');
  if (recorded.srm == null && guess?.srm == null && stats.srm != null && estimated.includes('malts')) estimated.push('srm');

  const path = stylePath(recorded.style.trim(), recipe.id.split('/')[0]);
  const dateEstimates: string[] = [];
  function pickDate(field: string, value: string | undefined, guessed: string | undefined): string | null {
    if (value && isoDate.test(value)) return value;
    if (!guessed) return null;
    dateEstimates.push(field);
    return guessed;
  }
  const brew = pickDate('brew', recorded.brew_date, guess?.brew_date);
  const release = pickDate('release', recorded.bottle_date, guess?.bottle_date);
  let finished = pickDate('finished', recorded.finished_date, undefined);
  if (!finished && recorded.status === 'archived' && release) {
    finished = addDays(release, drinkingWeeks(path, stats.abv) * 7);
    dateEstimates.push('finished');
  }
  const ongoing = ['fermenting', 'conditioning', 'ready'].includes(recorded.status) && !finished;

  return { data, stats, estimated, path, dates: { brew, release, finished, ongoing, estimated: dateEstimates } };
}
