import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: "export * from './src/domain/emotion/outline';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { outlineLayer } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

/** A see-through w×h picture with a figure (a block) and a 2×2 speck left in the see-through. */
function picture(w = 60, h = 80) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 20; y < 60; y++) for (let x = 20; x < 40; x++) px.set([200, 60, 60, 255], (y * w + x) * 4);
  for (const [x, y] of [[5, 5], [6, 5], [5, 6], [6, 6]]) px.set([150, 150, 150, 255], (y * w + x) * 4);
  return { px, w, h };
}
const at = (layer, w, x, y) => Array.from(layer.slice((y * w + x) * 4, (y * w + x) * 4 + 4));

test('테두리: a line round the figure, none round a speck; nothing asked, nothing made', () => {
  const { px, w, h } = picture();
  assert.equal(outlineLayer(px, w, h, ''), null);
  const white = outlineLayer(px, w, h, 'w');
  assert.deepEqual(at(white, w, 19, 40), [255, 255, 255, 255], 'just outside the figure: white');
  assert.equal(at(white, w, 30, 40)[3], 0, 'under the figure: nothing (the picture covers it)');
  assert.equal(at(white, w, 4, 5)[3], 0, 'beside the speck: no line');
  assert.equal(at(white, w, 2, 70)[3], 0, 'far off: nothing');
  assert.deepEqual(at(px, w, 5, 5), [150, 150, 150, 255], 'the speck itself stays in the picture');
});

test('테두리 both: black round white; black alone sits on the figure', () => {
  const { px, w, h } = picture();
  const both = outlineLayer(px, w, h, 'wk');
  assert.equal(at(both, w, 19, 40)[0], 255, 'next to the figure: white');
  assert.deepEqual(at(both, w, 17, 40), [17, 17, 17, 255], 'further out: black');
  assert.equal(at(both, w, 14, 40)[3], 0, 'past both: nothing');
  const black = outlineLayer(px, w, h, 'k');
  assert.equal(at(black, w, 19, 40)[0], 17, 'black alone: right next to the figure');
});

test('테두리 on a picture with no figure (all see-through, or specks only): nothing made', () => {
  const w = 30, h = 30, px = new Uint8ClampedArray(w * h * 4);
  assert.equal(outlineLayer(px, w, h, 'wk'), null);
  px.set([0, 0, 0, 255], (10 * w + 10) * 4);
  assert.equal(outlineLayer(px, w, h, 'wk'), null);
});
