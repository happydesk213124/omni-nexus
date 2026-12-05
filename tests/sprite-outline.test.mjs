import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: "export * from './src/domain/emotion/outline';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { outlineLayer } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

/** A see-through w×h picture with a figure (a block at x0..x1, y0..y1) and a 2×2 speck left in the see-through. */
function picture({ w = 60, h = 80, x0 = 20, x1 = 40, y0 = 20, y1 = 60 } = {}) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.set([200, 60, 60, 255], (y * w + x) * 4);
  for (const [x, y] of [[5, 5], [6, 5], [5, 6], [6, 6]]) px.set([150, 150, 150, 255], (y * w + x) * 4);
  return { px, w, h };
}
/** A layer pixel, at the picture's own (x, y): the margin taken into account. */
const at = (lined, x, y) => { const i = ((y + lined.pad) * lined.width + x + lined.pad) * 4; return Array.from(lined.layer.slice(i, i + 4)); };

test('테두리: a line round the figure, none round a speck; nothing asked, nothing made', () => {
  const { px, w, h } = picture();
  assert.equal(outlineLayer(px, w, h, ''), null);
  const white = outlineLayer(px, w, h, 'w');
  assert.deepEqual(at(white, 19, 40), [255, 255, 255, 255], 'just outside the figure: white');
  assert.equal(at(white, 30, 40)[3], 0, 'under the figure: nothing (the picture covers it)');
  assert.equal(at(white, 4, 5)[3], 0, 'beside the speck: no line');
  assert.equal(at(white, 2, 70)[3], 0, 'far off: nothing');
  assert.deepEqual(Array.from(px.slice((5 * w + 5) * 4, (5 * w + 5) * 4 + 4)), [150, 150, 150, 255], 'the speck itself stays in the picture');
});

test('테두리 both: black round white; black alone sits on the figure', () => {
  const { px, w, h } = picture();
  const both = outlineLayer(px, w, h, 'wk');
  assert.equal(at(both, 19, 40)[0], 255, 'next to the figure: white');
  assert.deepEqual(at(both, 17, 40), [17, 17, 17, 255], 'further out: black');
  assert.equal(at(both, 14, 40)[3], 0, 'past both: nothing');
  const black = outlineLayer(px, w, h, 'k');
  assert.equal(at(black, 19, 40)[0], 17, 'black alone: right next to the figure');
});

test('테두리 near the frame: a margin at the left, the right and the top keeps the line whole; none at the bottom', () => {
  const { px, w, h } = picture({ x0: 1, x1: 59, y0: 1, y1: 80 });
  const lined = outlineLayer(px, w, h, 'wk');
  assert.ok(lined.pad >= 4, `a margin as wide as the lines: ${lined.pad}`);
  assert.equal(lined.width, w + lined.pad * 2);
  assert.equal(lined.height, h + lined.pad, 'nothing added under their feet');
  assert.equal(at(lined, 0, 40)[0], 255, 'inside the frame, the white');
  assert.deepEqual(at(lined, -2, 40), [17, 17, 17, 255], 'out in the margin, the black: not cut off');
  assert.deepEqual(at(lined, 30, -2), [17, 17, 17, 255], 'over their head too');
});

test('a figure the frame cuts: its line goes along it to the frame\'s edge and stops, never across the cut nor into the margin', () => {
  // An arm out of the left of the frame: rows 30..39 reach x = 0.
  const { px, w, h } = picture();
  for (let y = 30; y < 40; y++) for (let x = 0; x < 20; x++) px.set([200, 60, 60, 255], (y * w + x) * 4);
  const lined = outlineLayer(px, w, h, 'wk');
  assert.equal(at(lined, -1, 35)[3], 0, 'no line across the cut');
  assert.equal(at(lined, -lined.pad, 35)[3], 0, 'nor at the margin\'s end');
  assert.equal(at(lined, 0, 29)[0], 255, 'the line over the arm runs to the frame\'s edge');
  assert.equal(at(lined, 0, 40)[0], 255, 'and the line under it');
  assert.equal(at(lined, -2, 29)[3], 0, 'and stops there: none out in the margin over the arm');
  assert.equal(at(lined, -2, 40)[3], 0, 'nor under it');
});

test('a thin touch at the frame (a fingertip, two rows at the right edge) leaves no open tube in the margin', () => {
  const { px, w, h } = picture();
  for (let y = 44; y < 46; y++) for (let x = 40; x < w; x++) px.set([200, 60, 60, 255], (y * w + x) * 4);
  const lined = outlineLayer(px, w, h, 'wk');
  for (let x = w; x < w + lined.pad; x++) for (let y = 38; y < 52; y++) assert.equal(at(lined, x, y)[3], 0, `nothing in the right margin at ${x},${y}`);
  assert.equal(at(lined, 50, 43)[0], 255, 'the line still runs along the touch inside the frame');
});

test('테두리 on a picture with no figure (all see-through, or specks only): nothing made', () => {
  const w = 30, h = 30, px = new Uint8ClampedArray(w * h * 4);
  assert.equal(outlineLayer(px, w, h, 'wk'), null);
  px.set([0, 0, 0, 255], (10 * w + 10) * 4);
  assert.equal(outlineLayer(px, w, h, 'wk'), null);
});
