// Copy only the photos that recipe files mention into public/photos. MP4 videos are never published.
import { copyFile, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoDir = fileURLToPath(new URL('../../', import.meta.url));
const recipesDir = path.join(repoDir, 'recipes');
const photosDir = path.join(repoDir, 'photos');
const targetDir = fileURLToPath(new URL('../public/photos/', import.meta.url));

const recipeFiles = (await readdir(recipesDir, { recursive: true })).filter((file) => file.endsWith('.md'));
const recipeText = (await Promise.all(
  recipeFiles.map((file) => readFile(path.join(recipesDir, file), 'utf8')),
)).join('\n');

// Frontmatter lists paths relative to photos/, and body images use ../../photos/<path>.
const photoFiles = (await readdir(photosDir, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(photosDir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
const usedPhotos = photoFiles.filter((file) =>
  !/\.mp4$/i.test(file)
  && (recipeText.includes(file) || recipeText.includes(encodeURI(file))),
);

await rm(targetDir, { recursive: true, force: true });
for (const file of usedPhotos) {
  const target = path.join(targetDir, file);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(photosDir, file), target);
}
console.log(`Copied ${usedPhotos.length} recipe photos to public/photos`);
