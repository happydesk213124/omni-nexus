import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// A bared half sends none of its own clothes (`white shirt, 2::topless::` asked for a shirt on and off at once, and a
// comic answered it differently in every cut), and a close-up cut says the undress state its person is in.
const bundle = await build({ stdin: { contents: `
  export { composeCharacterCaptionTags } from './src/domain/character/tags';
  export { wornLess } from './src/domain/character/frame';
  export { composeComicSlotCaption } from './src/domain/comic/caption';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const woman = { name: '하린', gender: 'girl', age: '24', appearance: 'girl, pale skin', attire: 'white shirt, black jacket, necklace, hat, black gloves', bottoms: 'black skirt, pantyhose, brown boots' };
const tags = caption => caption.split(',').map(tag => tag.trim()).filter(Boolean);
const holds = (text, word) => tags(text).some(tag => (` ${tag.toLowerCase().replace(/[^a-z0-9#]+/g, ' ')} `).includes(` ${word.toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim()} `));
const has = (text, ...words) => words.every(word => holds(text, word));
const hasNone = (text, ...words) => words.every(word => !holds(text, word));
const caption = wear_state => api.composeCharacterCaptionTags(woman, { wear_state });

test('topless sends no top, bottomless no bottoms; what sits elsewhere stays', () => {
  const topless = caption('topless');
  assert.ok(has(topless, 'topless', 'nipples', 'black skirt', 'pantyhose', 'brown boots', 'hat', 'black gloves'), topless);
  assert.ok(hasNone(topless, 'white shirt', 'black jacket', 'necklace'), topless);
  const bottomless = caption('bottomless');
  assert.ok(has(bottomless, 'bottomless', 'pussy', 'white shirt', 'black jacket', 'necklace', 'brown boots', 'hat'), bottomless);
  assert.ok(hasNone(bottomless, 'black skirt', 'pantyhose'), bottomless);
  // A skirt kept in the 상의 slot (an old character) goes with the bottoms all the same.
  const old = api.composeCharacterCaptionTags({ ...woman, attire: 'white shirt, black skirt, boots', bottoms: '' }, { wear_state: 'bottomless' });
  assert.ok(has(old, 'white shirt', 'boots')); assert.ok(hasNone(old, 'black skirt'));
  assert.equal(api.wornLess('white shirt, 2::black skirt, hat::, boots', 'upper', 'lower'), 'white shirt, 2::hat::, boots');
});

test('the other states are as they were: dressed and torn keep everything, nude keeps its clothes, completely has none', () => {
  for (const state of ['clothed', 'torn', 'nude']) assert.ok(has(caption(state), 'white shirt', 'black jacket', 'black skirt', 'pantyhose', 'brown boots'), state);
  assert.ok(hasNone(caption('completely'), 'white shirt', 'black skirt', 'brown boots'));
  assert.ok(has(caption('completely'), 'completely nude'));
});

test('a close-up cut says the state its person is in, one plain word; dressed says nothing', () => {
  const slot = wear_state => ({ name: '하린', action: 'close-up, hand on cheek', cut_kind: 'closeup', bubble: 'speech', text: '', ...(wear_state ? { wear_state } : {}) });
  const word = { torn: 'torn clothes', topless: 'topless', bottomless: 'bottomless', nude: 'nude', completely: 'completely nude' };
  for (const [state, said] of Object.entries(word)) {
    const text = api.composeComicSlotCaption(woman, slot(state), {});
    assert.ok(has(text, said, 'close-up', 'hand on cheek'), `${state}: ${text}`);
    assert.ok(hasNone(text, 'white shirt', 'black skirt', 'pale skin', 'nipples', 'pussy', 'nsfw'), `${state}: no clothes, looks or anatomy`);
  }
  assert.equal(api.composeComicSlotCaption(woman, slot('clothed'), {}), api.composeComicSlotCaption(woman, slot(''), {}));
  assert.ok(hasNone(api.composeComicSlotCaption(woman, slot('clothed'), {}), 'nude', 'topless', 'torn clothes'));
  // Nothing written on the cut: the state saved for them.
  assert.ok(has(api.composeComicSlotCaption({ ...woman, wear_state: 'nude' }, slot(''), {}), 'nude'));
  // A cross-section cut is the same kind of cut.
  assert.ok(has(api.composeComicSlotCaption(woman, { ...slot('completely'), cut_kind: 'cross_section' }, {}), 'completely nude'));
  // Someone written as under 18: never.
  for (const state of Object.keys(word)) {
    assert.doesNotMatch(api.composeComicSlotCaption({ ...woman, age: '15' }, slot(state), {}), /nude|topless|bottomless/, state);
  }
});
