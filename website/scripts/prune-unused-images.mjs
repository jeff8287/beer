// Astro copies every image matched by import.meta.glob into dist/_astro, even when
// pages only use the resized WebP versions. Remove original images that no built file references.
import { readdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const distDir = fileURLToPath(new URL('../dist/', import.meta.url));
const assetsDir = path.join(distDir, '_astro');
const textExtensions = new Set(['.html', '.css', '.js', '.json', '.xml', '.txt', '.webmanifest']);
const originalImagePattern = /\.(png|jpe?g|webp)$/i;

const distFiles = await readdir(distDir, { recursive: true });
const textFiles = distFiles.filter((file) => textExtensions.has(path.extname(file).toLowerCase()));
const builtText = (await Promise.all(
  textFiles.map((file) => readFile(path.join(distDir, file), 'utf8')),
)).join('\n');

const assetFiles = await readdir(assetsDir);
const unusedImages = assetFiles.filter((file) =>
  originalImagePattern.test(file)
  && !builtText.includes(file)
  && !builtText.includes(encodeURI(file)),
);
await Promise.all(unusedImages.map((file) => unlink(path.join(assetsDir, file))));
console.log(`Removed ${unusedImages.length} unreferenced original images from dist/_astro`);
