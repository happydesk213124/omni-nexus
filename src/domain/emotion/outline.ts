/**
 * 옴니 뷰어's 테두리: a white line, a black one, or black round white, round a standing picture with its background
 * taken. Drawn once, into the picture sent to the stage (viewer/shrink.ts), so the stage shows a plain picture and
 * draws nothing every frame: a CSS drop-shadow ring had to go over every pixel each time the figure moved or dimmed.
 *
 * A speck (a bit of the picture standing alone, noise a background fill left) gets no line: it stays in the picture
 * as it is, but a ring round each one made dots all over the see-through.
 */

// A speck: a bit smaller than this share of the picture (at least SPECK_MIN pixels), its eight neighbours joined.
const SPECK_SHARE = 1 / 5000;
const SPECK_MIN = 24;
// What counts as the figure: a pixel at least this opaque (its faint fringe gets no line of its own).
const SOLID = 128;
// The lines' widths, a share of the picture's height (it is seen at about the stage's height), never thinner than these.
const WHITE_SHARE = 0.003, WHITE_MIN = 2;
const BLACK_SHARE = 0.0025, BLACK_MIN = 1.5;
const BLACK_RGB = 17;

/** The figure's pixels (1), its specks left out (0). */
function figureOf(px: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const n = w * h, solid = new Uint8Array(n);
  for (let p = 0; p < n; p++) if (px[p * 4 + 3]! >= SOLID) solid[p] = 1;
  const limit = Math.max(SPECK_MIN, Math.round(n * SPECK_SHARE)), seen = new Uint8Array(n), queue = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s] || !solid[s]) continue;
    // One bit at a time, each from the queue's start: bits never share a pixel, so queue[0..tail) is this one.
    let head = 0, tail = 0;
    seen[s] = 1; queue[tail++] = s;
    while (head < tail) {
      const p = queue[head++]!, x = p % w, y = (p - x) / w;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
        const q = yy * w + xx;
        if (!seen[q] && solid[q]) { seen[q] = 1; queue[tail++] = q; }
      }
    }
    if (tail < limit) for (let k = 0; k < tail; k++) solid[queue[k]!] = 0;
  }
  return solid;
}

/** How far each pixel is from the figure, in pixels (a two-pass chamfer: near enough round, one read of each pixel a pass). */
function distanceFrom(solid: Uint8Array, w: number, h: number, cap: number): Float32Array {
  const d = new Float32Array(w * h), D = Math.SQRT2;
  for (let p = 0; p < d.length; p++) d[p] = solid[p] ? 0 : cap;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    let v = d[p]!;
    if (!v) continue;
    if (x > 0) v = Math.min(v, d[p - 1]! + 1);
    if (y > 0) {
      v = Math.min(v, d[p - w]! + 1);
      if (x > 0) v = Math.min(v, d[p - w - 1]! + D);
      if (x < w - 1) v = Math.min(v, d[p - w + 1]! + D);
    }
    d[p] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const p = y * w + x;
    let v = d[p]!;
    if (!v) continue;
    if (x < w - 1) v = Math.min(v, d[p + 1]! + 1);
    if (y < h - 1) {
      v = Math.min(v, d[p + w]! + 1);
      if (x < w - 1) v = Math.min(v, d[p + w + 1]! + D);
      if (x > 0) v = Math.min(v, d[p + w - 1]! + D);
    }
    d[p] = v;
  }
  return d;
}

/** The line layer and the picture's place on it: `pad` in from the left and the top (and the right), none at the bottom. */
export interface Outlined { layer: Uint8ClampedArray<ArrayBuffer>; width: number; height: number; pad: number }

/**
 * The line layer for a picture's pixels (RGBA, w×h), to go under it: `mode` holds 'w' (white), 'k' (black), or both
 * (black round white). Null when there is no line to draw: none asked for, or no figure (all see-through or all specks).
 *
 * The layer is larger than the picture by a margin the lines' width at the left, the right and the top, so a figure
 * near the frame keeps its line whole (inside the frame it was cut off straight). None at the bottom: a figure stands
 * cut off there, and the stage sets them on their feet by the picture's bottom. A figure the frame cuts (an arm going
 * out of it) runs on into the margin, as far as the line would: its line goes along it to the frame's edge and stops,
 * never across the cut and never on into the margin beside it.
 */
export function outlineLayer(px: Uint8ClampedArray, w: number, h: number, mode: string): Outlined | null {
  const white = mode.includes('w'), black = mode.includes('k');
  if (!(white || black) || !(w > 0 && h > 0) || px.length < w * h * 4) return null;
  const figure = figureOf(px, w, h);
  if (!figure.includes(1)) return null;
  const inner = white ? Math.max(WHITE_MIN, h * WHITE_SHARE) : 0, outer = inner + (black ? Math.max(BLACK_MIN, h * BLACK_SHARE) : 0);
  const pad = Math.ceil(outer) + 1, W = w + pad * 2, H = h + pad, solid = new Uint8Array(W * H);
  for (let y = 0; y < h; y++) solid.set(figure.subarray(y * w, y * w + w), (y + pad) * W + pad);
  // The cut carried out: each frame-edge pixel of the figure fills the margin straight out from it (corners too).
  for (let y = 0; y < h; y++) {
    const row = (y + pad) * W;
    if (figure[y * w]) solid.fill(1, row, row + pad);
    if (figure[y * w + w - 1]) solid.fill(1, row + pad + w, row + W);
  }
  for (let k = 0; k < pad; k++) {
    const row = k * W;
    for (let x = 0; x < w; x++) if (figure[x]) solid[row + pad + x] = 1;
    if (figure[0]) solid.fill(1, row, row + pad);
    if (figure[w - 1]) solid.fill(1, row + pad + w, row + W);
  }
  // What was carried out past the frame. Its line is not drawn in the margin: round a thin touch (a fingertip, a
  // sleeve's corner at the edge) it stood out as a little open tube, two lines with nothing between them. The line
  // runs along the figure to the frame's edge and stops there.
  const carried = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (solid[p] && (x < pad || x >= pad + w || y < pad)) carried[p] = 1;
  }
  const nearCut = carried.includes(1) ? distanceFrom(carried, W, H, outer + 2) : null;
  const d = distanceFrom(solid, W, H, outer + 2), out = new Uint8ClampedArray(W * H * 4);
  for (let p = 0; p < d.length; p++) {
    const dist = d[p]!;
    if (!dist || dist > outer + 0.5) continue;
    if (nearCut && nearCut[p]! <= outer + 0.5) { const x = p % W, y = (p - x) / W; if (x < pad || x >= pad + w || y < pad) continue; }
    // Edges eased over half a pixel each way, so the lines are not jagged.
    const a = Math.min(1, outer + 0.5 - dist), w8 = white && black ? Math.max(0, Math.min(1, inner + 0.5 - dist)) : white ? 1 : 0;
    const c = Math.round(255 * w8 + BLACK_RGB * (1 - w8)), i = p * 4;
    out[i] = c; out[i + 1] = c; out[i + 2] = c; out[i + 3] = Math.round(255 * a);
  }
  return { layer: out, width: W, height: H, pad };
}
