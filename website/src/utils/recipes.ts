import type { CollectionEntry } from 'astro:content';
import { calcABV, calcIBU, calcSRM } from './calc';

type Recipe = CollectionEntry<'recipes'>;

export const statusColors: Record<string, string> = {
  planned: '#6c757d',
  fermenting: '#e67e22',
  conditioning: '#f39c12',
  ready: '#27ae60',
  archived: '#95a5a6',
};

// Planned batches first, then the newest brew date first; an empty date sorts last.
export function compareRecipes(a: Recipe, b: Recipe): number {
  const aPlanned = a.data.status === 'planned';
  const bPlanned = b.data.status === 'planned';
  if (aPlanned !== bPlanned) return aPlanned ? -1 : 1;
  return b.data.brew_date.localeCompare(a.data.brew_date);
}

// Recorded values win; otherwise ABV, IBU and SRM are calculated from the recipe.
export function recipeStats(d: Recipe['data']) {
  return {
    abv: d.abv ?? calcABV(d.og, d.fg),
    ibu: d.ibu ?? calcIBU(d.ingredients.hops, d.og, d.batch_size_liters),
    srm: d.srm ?? calcSRM(d.ingredients.malts, d.batch_size_liters),
  };
}

// Recipe files are named <year>-<style>-<NN>[-<name>]. Batches that share <style> form one family.
export function batchFamily(id: string): { style: string; number: number } | undefined {
  const match = id.split('/').pop()?.match(/^\d{4}-(.+?)-(\d{2})(?:-|$)/);
  return match ? { style: match[1], number: Number(match[2]) } : undefined;
}

// Styles brewed at least twice, each with its batches in batch-number order.
export function batchFamilies(recipes: Recipe[]): Map<string, Recipe[]> {
  const families = new Map<string, Recipe[]>();
  for (const recipe of recipes) {
    const family = batchFamily(recipe.id);
    if (family) families.set(family.style, [...(families.get(family.style) ?? []), recipe]);
  }
  for (const [style, batches] of families) {
    if (batches.length < 2) families.delete(style);
    batches.sort((a, b) => batchFamily(a.id)!.number - batchFamily(b.id)!.number);
  }
  return families;
}
