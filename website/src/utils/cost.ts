import type { CollectionEntry } from 'astro:content';

type RecipeData = CollectionEntry<'recipes'>['data'];

export function formatWon(krw: number): string {
  return '₩' + Math.round(krw).toLocaleString('en-US');
}

export interface BatchCost {
  total: number;
  perLiter: number;
  // Null when the recipe does not record how many bottles it filled.
  perBottle: number | null;
  // Share is the fraction of the total, from 0 to 1. Rest marks the part of the total no item explains.
  items: { item: string; krw: number; share: number; rest: boolean }[];
}

// What a batch cost, from cost.total_krw or, when only items are listed, their sum. When the items add up
// to less than the total, the rest shows as one more item. Null when the recipe records no cost.
export function batchCost(d: RecipeData): BatchCost | null {
  const listed = (d.cost?.breakdown ?? []).filter((entry) => entry.cost_krw > 0);
  const listedSum = listed.reduce((sum, entry) => sum + entry.cost_krw, 0);
  const total = d.cost?.total_krw ?? listedSum;
  if (!(total > 0)) return null;

  const items = listed.map((entry) => ({ item: entry.item, krw: entry.cost_krw, rest: false }));
  if (total > listedSum) {
    items.push({ item: listed.length > 0 ? 'Other' : 'Not itemized', krw: total - listedSum, rest: true });
  }
  return {
    total,
    perLiter: total / d.batch_size_liters,
    perBottle: d.bottles ? total / d.bottles : null,
    items: items.map((entry) => ({ ...entry, share: entry.krw / total })),
  };
}

export function bottleLabel(d: RecipeData): string {
  return d.bottle_size_ml ? 'Per ' + d.bottle_size_ml + ' mL bottle' : 'Per bottle';
}
