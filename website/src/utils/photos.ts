import type { ImageMetadata } from 'astro';

// Recipe frontmatter lists photos relative to the repository photos/ folder.
const photoModules = import.meta.glob<{ default: ImageMetadata }>(
  '../../../photos/**/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}',
);

export async function loadPhoto(photo: string): Promise<ImageMetadata | undefined> {
  const load = photoModules[`../../../photos/${photo}`];
  return load ? (await load()).default : undefined;
}
