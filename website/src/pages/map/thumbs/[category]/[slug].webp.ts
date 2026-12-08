import path from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';

// Batch pictures on the map, cropped to a square around the subject. A small drawing on a plain background
// is zoomed in until it fills the batch circle, while a photo or a full-frame label keeps its centre crop.
const THUMB_SIZE = 192;
// Square side relative to the larger side of the subject, leaving a little background around it.
const SUBJECT_MARGIN = 1.2;
// How far a pixel may differ from the corner colour and still count as plain background.
const BACKGROUND_THRESHOLD = 30;
// Builds run from website/, next to the repository photos/ folder.
const photosDir = path.resolve(process.cwd(), '../photos');

export const getStaticPaths = (async () => {
  const recipes = await getCollection('recipes');
  return recipes.flatMap((recipe) => {
    const photo = recipe.data.thumbnail ?? recipe.data.photos[0];
    const [category, slug] = recipe.id.split('/');
    return photo ? [{ params: { category, slug }, props: { photo } }] : [];
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const file = path.join(photosDir, props.photo);
  const { width, height } = await sharp(file).metadata();
  // Trimming the plain background reports where the subject is: trimOffsetLeft and trimOffsetTop are
  // minus its distance from the left and top edges.
  const { info: subject } = await sharp(file).trim({ threshold: BACKGROUND_THRESHOLD }).toBuffer({ resolveWithObject: true });
  const subjectLeft = -(subject.trimOffsetLeft ?? 0);
  const subjectTop = -(subject.trimOffsetTop ?? 0);
  const side = Math.round(Math.min(Math.max(subject.width, subject.height) * SUBJECT_MARGIN, width, height));
  const centerX = subjectLeft + subject.width / 2;
  const centerY = subjectTop + subject.height / 2;
  const left = Math.round(Math.min(Math.max(centerX - side / 2, 0), width - side));
  const top = Math.round(Math.min(Math.max(centerY - side / 2, 0), height - side));
  const thumb = await sharp(file)
    .extract({ left, top, width: side, height: side })
    .resize(THUMB_SIZE, THUMB_SIZE)
    .webp({ quality: 82 })
    .toBuffer();
  return new Response(new Uint8Array(thumb), { headers: { 'Content-Type': 'image/webp' } });
};
