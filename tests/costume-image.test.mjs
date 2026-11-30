import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// A costume's own picture (image_hash) and which picture it is drawn after (ref_use), and a character's own
// reference switch and Strength: kept through every save that does not send them.
const bundle = await build({ stdin: { contents: `
  export { prepareCharacterUpsert } from './src/domain/character/save-record';
  export { ensureCostumes, normalizeCostume } from './src/domain/character/costume';
  export { REFERENCE_SHOT_TAIL, joinReferenceShotPrompt } from './src/domain/style-presets/look-prompt';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const HASH = 'a'.repeat(64), OTHER = 'b'.repeat(64);
const save = (raw, stored = []) => api.prepareCharacterUpsert('sess', raw, stored, 1).saved;
const base = { id: 'c1', name: 'Mina', appearance: '1girl', attire: 'coat', bottoms: '', accessories: '' };

test('a costume keeps its picture and its reference choice; an unreadable hash is dropped', () => {
  const row = api.normalizeCostume({ name: 'swim', attire: 'bikini', image_hash: HASH, ref_use: 'OWN' }, 1);
  assert.equal(row.image_hash, HASH);
  assert.equal(row.ref_use, 'own');
  assert.equal(api.normalizeCostume({ name: 'swim', attire: 'bikini', image_hash: '../x', ref_use: 'whatever' }, 1).image_hash, '');
  assert.equal(api.normalizeCostume({ name: 'swim', attire: 'bikini', ref_use: 'whatever' }, 1).ref_use, '');
  assert.equal('image_hash' in api.normalizeCostume({ name: 'swim', attire: 'bikini' }, 1), false, 'not given: not there, so a save can tell');
});

test('a save that never sends them keeps a costume picture, a reference choice, and the character\'s own reference rows', () => {
  const first = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'swim', attire: 'bikini', image_hash: HASH, ref_use: 'own' }], ref_use: 'off', ref_strength: 2.5 });
  assert.equal(first.costumes[1].image_hash, HASH);
  assert.equal(first.ref_use, 'off');
  assert.equal(first.ref_strength, 2.5);
  // the 1.x form: the same costumes, none of the new keys
  const again = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'swim', attire: 'bikini, sarong' }] }, [first]);
  assert.equal(again.costumes[1].image_hash, HASH);
  assert.equal(again.costumes[1].ref_use, 'own');
  assert.equal(again.ref_use, 'off');
  assert.equal(again.ref_strength, 2.5);
  // a looks-only save (the tagger): no costumes at all
  const looks = save({ id: 'c1', name: 'Mina', hair_color: 'black hair' }, [again]);
  assert.equal(looks.costumes[1].image_hash, HASH);
});

test('sent empty they clear; sent new they replace; a Strength is held to 0.01-5', () => {
  const first = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'swim', attire: 'bikini', image_hash: HASH, ref_use: 'off' }], ref_use: 'off', ref_strength: 9 });
  assert.equal(first.ref_strength, 5);
  const cleared = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'swim', attire: 'bikini', image_hash: '', ref_use: '' }], ref_use: '', ref_strength: '' }, [first]);
  assert.equal(cleared.costumes[1].image_hash, '');
  assert.equal(cleared.costumes[1].ref_use, '');
  assert.equal('ref_use' in cleared, false);
  assert.equal('ref_strength' in cleared, false);
  const swapped = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'swim', attire: 'bikini', image_hash: OTHER }] }, [first]);
  assert.equal(swapped.costumes[1].image_hash, OTHER);
});

test('a reference shot is framed as NovelAI asks: full body, standing, plain background', () => {
  const prompt = api.joinReferenceShotPrompt('masterpiece, 1girl, coat');
  assert.ok(prompt.startsWith('masterpiece, 1girl, coat, '));
  for (const word of ['solo', 'full body', 'standing', 'white background']) assert.ok(prompt.includes(word), word);
  assert.equal(api.joinReferenceShotPrompt(prompt), prompt, 'added once');
  assert.equal(api.joinReferenceShotPrompt(''), api.REFERENCE_SHOT_TAIL);
});
