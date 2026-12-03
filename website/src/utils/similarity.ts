import { canonicalIngredient } from './ingredients';
import type { EffectiveRecipe } from './effective';

// Share of each ingredient within its group (malts or hops), summing to 1.
type Shares = Map<string, number>;

const numberKeys = ['og', 'abv', 'ibu', 'srm'] as const;
type NumberKey = (typeof numberKeys)[number];

// How much each part counts towards the overall score.
const weights = { malts: 0.3, hops: 0.2, yeast: 0.1, numbers: 0.2, style: 0.2 };
// Beer, rice wine and mead sit apart even when their numbers overlap.
const otherCategoryFactor = 0.5;

interface Profile {
  path: string[];
  malts: Shares;
  hops: Shares;
  yeast: string;
  numbers: Record<NumberKey, number | null>;
}

// When no amount was recorded, every listed ingredient gets an equal share.
export function ingredientShares(items: { name: string; amount: number }[]): Shares {
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const result: Shares = new Map();
  for (const item of items) {
    const name = canonicalIngredient(item.name);
    const share = total > 0 ? item.amount / total : 1 / items.length;
    result.set(name, (result.get(name) ?? 0) + share);
  }
  return result;
}

function profile(recipe: EffectiveRecipe): Profile {
  const { ingredients } = recipe.data;
  return {
    path: recipe.path,
    malts: ingredientShares(ingredients.malts.map((malt) => ({ name: malt.name, amount: malt.weight_kg }))),
    hops: ingredientShares(ingredients.hops.map((hop) => ({ name: hop.name, amount: hop.weight_g }))),
    yeast: canonicalIngredient(ingredients.yeast.name),
    numbers: { og: recipe.stats.og, abv: recipe.stats.abv, ibu: recipe.stats.ibu, srm: recipe.stats.srm },
  };
}

// Weighted Jaccard index: 1 for the same composition, 0 for nothing in common.
// undefined when either recipe lists none (not recorded, or a rice wine without hops), so it is left out of the score.
function compositionSimilarity(a: Shares, b: Shares): number | undefined {
  if (a.size === 0 || b.size === 0) return undefined;
  let overlap = 0;
  let union = 0;
  for (const name of new Set([...a.keys(), ...b.keys()])) {
    overlap += Math.min(a.get(name) ?? 0, b.get(name) ?? 0);
    union += Math.max(a.get(name) ?? 0, b.get(name) ?? 0);
  }
  return union > 0 ? overlap / union : undefined;
}

// Average closeness of OG, ABV, IBU and SRM, each scaled by its range across all recipes.
function numbersSimilarity(a: Profile, b: Profile, ranges: Record<NumberKey, number>): number | undefined {
  const scores = numberKeys
    .filter((key) => a.numbers[key] != null && b.numbers[key] != null && ranges[key] > 0)
    .map((key) => 1 - Math.abs(a.numbers[key]! - b.numbers[key]!) / ranges[key]);
  return scores.length > 0 ? scores.reduce((sum, score) => sum + score, 0) / scores.length : undefined;
}

// 1 for the same style, partial credit for sharing part of the style hierarchy
// (New England IPA and American IPA share Beer › Ale › IPA), 0 across categories.
function pathSimilarity(a: string[], b: string[]): number {
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared += 1;
  return Math.max(0, shared - 1) / (Math.max(a.length, b.length) - 1);
}

// Pairwise similarity from 0 (unrelated) to 1 (same recipe), in the order of `recipes`.
export function similarityMatrix(recipes: EffectiveRecipe[]): number[][] {
  const profiles = recipes.map(profile);
  const ranges = {} as Record<NumberKey, number>;
  for (const key of numberKeys) {
    const values = profiles.map((p) => p.numbers[key]).filter((value): value is number => value != null);
    ranges[key] = values.length > 0 ? Math.max(...values) - Math.min(...values) : 0;
  }

  return profiles.map((a) => profiles.map((b) => {
    const parts = [
      { weight: weights.malts, score: compositionSimilarity(a.malts, b.malts) },
      { weight: weights.hops, score: compositionSimilarity(a.hops, b.hops) },
      { weight: weights.yeast, score: a.yeast && b.yeast ? Number(a.yeast === b.yeast) : undefined },
      { weight: weights.numbers, score: numbersSimilarity(a, b, ranges) },
      { weight: weights.style, score: pathSimilarity(a.path, b.path) },
    ].filter((part): part is { weight: number; score: number } => part.score !== undefined);
    const totalWeight = parts.reduce((sum, part) => sum + part.weight, 0);
    const score = parts.reduce((sum, part) => sum + part.weight * part.score, 0) / totalWeight;
    return a.path[0] === b.path[0] ? score : score * otherCategoryFactor;
  }));
}
