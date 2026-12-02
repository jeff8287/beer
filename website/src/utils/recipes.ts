import type { CollectionEntry } from 'astro:content';

// Planned batches first, then the newest brew date first; an empty date sorts last.
export function compareRecipes(a: CollectionEntry<'recipes'>, b: CollectionEntry<'recipes'>): number {
  const aPlanned = a.data.status === 'planned';
  const bPlanned = b.data.status === 'planned';
  if (aPlanned !== bPlanned) return aPlanned ? -1 : 1;
  return b.data.brew_date.localeCompare(a.data.brew_date);
}
