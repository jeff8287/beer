// Batch pictures wrapped round the beads of the 3D flavor cube, twice round like a label on a ball and lit from the
// upper left. Each bead is drawn into a small JPEG that its SVG image shows, and drawn again when the labels turn.

export type Matrix = number[][];

// Side of a bead picture in pixels, sharp at about twice the size beads have on screen.
const BEAD_PIXELS = 72;
// Side the batch pictures are scaled to before they are wrapped.
const TEXTURE_PIXELS = 96;
const JPEG_QUALITY = 0.88;

function unit(vector: number[]): number[] {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  return vector.map((value) => value / length);
}

const LIGHT = unit([-0.5, 0.65, 0.6]);
// Half-way between the light and the viewer, where the glint is brightest.
const GLINT = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);

// For one turn of the labels: where each bead pixel reads its picture, and how much light it gets.
interface Lookup {
  u: Float32Array;
  v: Float32Array;
  shade: Float32Array;
  glint: Float32Array;
}

interface Bead {
  image: SVGImageElement;
  source: string;
  texture: Uint8ClampedArray | null;
}

// A bead drawn with its own turn instead of the one all the others share.
export interface FocusBead {
  image: SVGImageElement;
  turn: Matrix;
}

function keyOf(turn: Matrix): string {
  return turn.flat().map((value) => value.toFixed(3)).join(',');
}

// turn maps a direction on screen (x right, y up, z towards the viewer) to the same direction on the label.
function lookup(turn: Matrix): Lookup {
  const count = BEAD_PIXELS * BEAD_PIXELS;
  const table = { u: new Float32Array(count), v: new Float32Array(count), shade: new Float32Array(count), glint: new Float32Array(count) };
  const half = BEAD_PIXELS / 2;
  for (let row = 0; row < BEAD_PIXELS; row += 1) {
    for (let column = 0; column < BEAD_PIXELS; column += 1) {
      const index = row * BEAD_PIXELS + column;
      let x = (column + 0.5 - half) / half;
      let y = (half - row - 0.5) / half;
      // The bead's clip path hides the corners, which repeat the edge of the ball.
      const distance = Math.hypot(x, y);
      if (distance > 1) {
        x /= distance;
        y /= distance;
      }
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const labelX = turn[0][0] * x + turn[0][1] * y + turn[0][2] * z;
      const labelY = turn[1][0] * x + turn[1][1] * y + turn[1][2] * z;
      const labelZ = turn[2][0] * x + turn[2][1] * y + turn[2][2] * z;
      // Longitude and latitude on the ball, with the picture once on each half.
      const across = Math.atan2(labelX, labelZ) / Math.PI + 0.5;
      const latitude = Math.asin(Math.min(1, Math.max(-1, labelY)));
      table.u[index] = (across - Math.floor(across)) * TEXTURE_PIXELS;
      table.v[index] = (0.5 - latitude / Math.PI) * TEXTURE_PIXELS;
      const light = Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);
      table.shade[index] = (0.62 + 0.38 * light) * (1 - 0.3 * (1 - z) ** 3);
      table.glint[index] = 180 * Math.max(0, x * GLINT[0] + y * GLINT[1] + z * GLINT[2]) ** 48;
    }
  }
  return table;
}

// Fills pixels with the picture in texture wrapped and lit as the table says. The picture repeats across and
// stops at its top and bottom edges.
function paint(pixels: Uint8ClampedArray, texture: Uint8ClampedArray, table: Lookup) {
  const size = TEXTURE_PIXELS;
  for (let index = 0; index < table.u.length; index += 1) {
    const x = table.u[index] - 0.5;
    const y = Math.min(size - 1, Math.max(0, table.v[index] - 0.5));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const left = (x0 + size) % size;
    const right = (x0 + 1) % size;
    const bottom = Math.min(size - 1, y0 + 1);
    const corners = [(y0 * size + left) * 4, (y0 * size + right) * 4, (bottom * size + left) * 4, (bottom * size + right) * 4];
    for (let channel = 0; channel < 3; channel += 1) {
      const upper = texture[corners[0] + channel] * (1 - fx) + texture[corners[1] + channel] * fx;
      const lower = texture[corners[2] + channel] * (1 - fx) + texture[corners[3] + channel] * fx;
      pixels[index * 4 + channel] = (upper * (1 - fy) + lower * fy) * table.shade[index] + table.glint[index];
    }
    pixels[index * 4 + 3] = 255;
  }
}

async function loadTexture(source: string): Promise<Uint8ClampedArray> {
  const picture = new Image();
  picture.src = source;
  await picture.decode();
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_PIXELS;
  canvas.height = TEXTURE_PIXELS;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(picture, 0, 0, TEXTURE_PIXELS, TEXTURE_PIXELS);
  return context.getImageData(0, 0, TEXTURE_PIXELS, TEXTURE_PIXELS).data;
}

// Draws the given images as beads wearing the pictures at their sources. The pictures load the first time the
// beads are drawn, and each bead appears as soon as its picture arrives.
export function createBeads(entries: { image: SVGImageElement; source: string }[]) {
  const beads: Bead[] = entries.map((entry) => ({ ...entry, texture: null }));
  const canvas = document.createElement('canvas');
  canvas.width = BEAD_PIXELS;
  canvas.height = BEAD_PIXELS;
  const context = canvas.getContext('2d')!;
  const output = context.createImageData(BEAD_PIXELS, BEAD_PIXELS);
  let table: Lookup | null = null;
  let drawnKey = '';
  let focusImage: SVGImageElement | null = null;
  let focusTable: Lookup | null = null;
  let focusKey = '';
  let loading = false;

  function tableFor(bead: Bead): Lookup | null {
    return bead.image === focusImage ? focusTable : table;
  }

  function drawBead(bead: Bead) {
    const beadTable = tableFor(bead);
    if (!bead.texture || !beadTable) return;
    paint(output.data, bead.texture, beadTable);
    context.putImageData(output, 0, 0);
    bead.image.setAttribute('href', canvas.toDataURL('image/jpeg', JPEG_QUALITY));
  }

  function load() {
    loading = true;
    for (const bead of beads) {
      loadTexture(bead.source).then((texture) => {
        bead.texture = texture;
        drawBead(bead);
      }, () => {});
    }
  }

  return {
    // Draws every bead with its label turned by turn, except the focus bead, which has its own turn. A bead is
    // drawn again only when its turn changes.
    draw(turn: Matrix, focus: FocusBead | null) {
      if (!loading) load();
      const key = keyOf(turn);
      const sharedChanged = key !== drawnKey;
      if (sharedChanged) {
        drawnKey = key;
        table = lookup(turn);
      }
      const previousFocus = focusImage;
      const nextKey = focus ? keyOf(focus.turn) : '';
      const focusChanged = (focus?.image ?? null) !== previousFocus || nextKey !== focusKey;
      if (focusChanged) {
        focusImage = focus?.image ?? null;
        focusKey = nextKey;
        focusTable = focus ? lookup(focus.turn) : null;
      }
      for (const bead of beads) {
        const isFocus = bead.image === focusImage;
        const leftFocus = focusChanged && bead.image === previousFocus;
        if ((isFocus && focusChanged) || (!isFocus && (sharedChanged || leftFocus))) drawBead(bead);
      }
    },
  };
}
