import test from 'node:test';
import assert from 'node:assert/strict';
import { COMFY_HELP, comfyHelpBody } from '../.test-build/comfy-help.mjs';
import { buildComfyPlaceholderValues } from '../.test-build/comfy-client.mjs';

test('도움말 names every marker a workflow is given', () => {
  const values = buildComfyPlaceholderValues({ main: 'a', neg: 'b', captions: [{ prompt: 'c', uc: 'd', center_x: 0.5, center_y: 0.5 }], nai: {}, seed: 7, ref: '' });
  // What is filled a character is written once, for char1; char2…char6 are the same names.
  const names = [...new Set(Object.keys(values).map(name => name.replace(/^char[2-6]/, 'char1')))];
  assert.ok(names.length > 20, 'the table is read');
  const missing = names.filter(name => !COMFY_HELP.includes(`[[${name}]]`));
  assert.deepEqual(missing, []);
  // The pictures are uploaded at send time (region-images.ts), outside that table.
  for (const name of ['char1_mask', 'char1_ref', 'char1_ref_strength', 'char1_ref_fidelity', 'char1_ref_vibe', 'char1_ref_weight', 'vibe', 'vibe_strength', 'vibe_fidelity', 'vibe_weight', 'ref', 'ref_strength', 'ref_fidelity']) assert.ok(COMFY_HELP.includes(`[[${name}]]`), name);
});

test('도움말 is drawn a card a heading, and an example keeps its own lines', () => {
  const html = comfyHelpBody();
  const headings = COMFY_HELP.split('\n').filter(line => line.startsWith('## ') && line !== '## Character 2');
  assert.equal(html.split('<div class="card">').length - 1, headings.length);
  assert.ok(headings.length >= 6);
  assert.match(html, /<pre>\[\[#char2\]\]\n## Character 2\n\[\[char2\]\]\n\[\[\/char2\]\]<\/pre>/);
  assert.match(html, /<ol><li>/);
  assert.match(html, /<code>\[\[pos\]\]<\/code>/);
  assert.match(html, /<code>&quot;seed&quot;: &quot;\[\[seed\]\]&quot;<\/code>/);
  assert.ok(!html.includes('`') && !html.includes('**'), 'no Markdown left in what is shown');
});
