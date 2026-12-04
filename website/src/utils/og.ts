import { getImage } from 'astro:assets';
import type { CollectionEntry } from 'astro:content';
import { loadPhoto } from './photos';
import { recipeStats } from './recipes';

type RecipeData = CollectionEntry<'recipes'>['data'];

// The recipe's card image, cropped to the 1200 × 630 size that chat apps and social sites show for a link.
// Undefined when the recipe has no image, so the page falls back to the site's default card.
export async function previewImage(d: RecipeData): Promise<{ src: string; width: number; height: number } | undefined> {
  const imagePath = d.thumbnail ?? d.photos[0];
  const photo = imagePath ? await loadPhoto(imagePath) : undefined;
  if (!photo) return undefined;
  const image = await getImage({ src: photo, width: 1200, height: 630, fit: 'cover', format: 'jpg', quality: 80 });
  return { src: image.src, width: Number(image.attributes.width), height: Number(image.attributes.height) };
}

// One line about a batch for link previews, with its style, strength, bitterness and brew date.
export function previewSummary(d: RecipeData): string {
  const { abv, ibu } = recipeStats(d);
  const parts = [d.style.trim()];
  if (abv != null) parts.push(abv + '% ABV');
  if (ibu != null) parts.push(Math.round(ibu) + ' IBU');
  if (d.status === 'planned') parts.push('Planned batch');
  else if (d.brew_date) parts.push('Brewed ' + d.brew_date);
  return parts.join(' · ');
}
