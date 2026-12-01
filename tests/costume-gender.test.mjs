import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 성별 per costume (a transformation): kept through saves that do not send it, counted and captioned as the costume
// worn, and never folding two costumes that differ only in it. Plus which picture a costume is drawn after.
const bundle = await build({ stdin: { contents: `
  export { prepareCharacterUpsert } from './src/domain/character/save-record';
  export { normalizeCostume, resolveCostumeWear, costumeRefUse } from './src/domain/character/costume';
  export { personCountTagsForShot } from './src/domain/character/tags';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const save = (raw, stored = []) => api.prepareCharacterUpsert('sess', raw, stored, 1).saved;
const base = { id: 'c1', name: 'Mina', gender: 'girl', appearance: 'long hair', attire: 'coat', bottoms: '', accessories: '' };
const costumes = [{ name: 'default', attire: 'coat' }, { name: 'changed', attire: 'armor', gender: 'boy' }];

test('a costume keeps a gender of its own; empty is the character\'s; given only when sent', () => {
  assert.equal(api.normalizeCostume({ name: 'changed', attire: 'armor', gender: 'male' }, 1).gender, 'boy');
  assert.equal(api.normalizeCostume({ name: 'changed', attire: 'armor', gender: '' }, 1).gender, '');
  assert.equal('gender' in api.normalizeCostume({ name: 'changed', attire: 'armor' }, 1), false);
});

test('a save that never sends it keeps a costume\'s gender; an empty one clears it', () => {
  const first = save({ ...base, costumes });
  assert.equal(first.costumes[1].gender, 'boy');
  const again = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'changed', attire: 'armor, cape' }] }, [first]);
  assert.equal(again.costumes[1].gender, 'boy');
  const cleared = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'changed', attire: 'armor', gender: '' }] }, [again]);
  assert.equal(cleared.costumes[1].gender || '', '');
});

test('two costumes alike in every tag but gender stay two', () => {
  const twins = save({ ...base, costumes: [{ name: 'default', attire: 'coat' }, { name: 'before', attire: 'armor' }, { name: 'after', attire: 'armor', gender: 'boy' }] });
  assert.equal(twins.costumes.length, 3);
});

test('the costume worn decides who is counted a girl or a boy', () => {
  const roster = [{ ...base, costumes, active_costume: 0 }];
  assert.equal(api.resolveCostumeWear(roster[0], 'changed').gender, 'boy');
  assert.equal(api.resolveCostumeWear(roster[0], 'default').gender, undefined, 'the default costume is the character');
  assert.match(api.personCountTagsForShot([{ name: 'Mina', costume: 'changed' }], roster), /1boy/);
  assert.match(api.personCountTagsForShot([{ name: 'Mina', costume: 'default' }], roster), /1girl/);
});

test('a costume\'s picture is drawn after unless it says the character\'s (char) or none (off)', () => {
  assert.equal(api.costumeRefUse('CHAR'), 'char');
  assert.equal(api.costumeRefUse('own'), 'own');
  assert.equal(api.costumeRefUse('?'), '');
});
