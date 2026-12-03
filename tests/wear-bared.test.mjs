import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// A bared half sends none of its own clothes (`white shirt, 2::topless::` asked for a shirt on and off at once, and a
// comic answered it differently in every cut), and a close-up cut is dressed as its person is, in what it shows of them.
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

test('a close-up cut is dressed as its person is, in what it shows of them; a cross-section cut says the state in one word', () => {
  // A chest close-up (the older format: the cut's line says of what). It used to send no clothes at all, and a
  // dressed chest was drawn bare.
  const slot = (wear_state, cut_base = '2::close-up::, woman, chest') => ({ name: '하린', action: 'close-up', cut_kind: 'closeup', cut_base, bubble: 'speech', text: '', ...(wear_state ? { wear_state } : {}) });
  const at = (state, base) => api.composeComicSlotCaption(woman, slot(state, base), {});
  for (const state of ['clothed', '', 'bottom_half', 'bottomless']) {
    assert.ok(has(at(state), 'white shirt', 'black jacket'), `${state}: the top is on: ${at(state)}`);
    assert.ok(hasNone(at(state), 'black skirt', 'nude', 'topless', 'bottomless', 'clothes pull', 'nipples', 'pussy', 'nsfw'), `${state}: ${at(state)}`);
  }
  assert.ok(has(at('top_half'), 'white shirt', 'open clothes', 'nipples'), at('top_half'));
  assert.ok(has(at('half'), 'white shirt', 'open clothes'), at('half'));
  for (const state of ['topless', 'completely']) {
    assert.ok(hasNone(at(state), 'white shirt', 'black jacket', 'black skirt', 'pussy'), `${state}: ${at(state)}`);
    assert.ok(has(at(state), 'nipples'), `${state}: ${at(state)}`);
  }
  // Below the waist it is the bottoms that count.
  const crotch = '2::close-up::, woman, crotch';
  assert.ok(has(at('topless', crotch), 'black skirt') && hasNone(at('topless', crotch), 'white shirt', 'topless', 'nipples', 'pussy'), at('topless', crotch));
  assert.ok(has(at('bottomless', crotch), 'bottomless', 'pussy') && hasNone(at('bottomless', crotch), 'black skirt', 'white shirt'), at('bottomless', crotch));
  // Nothing written on the cut: the state saved for them.
  assert.ok(has(api.composeComicSlotCaption({ ...woman, wear_state: 'nude' }, slot(''), {}), 'white shirt', 'open clothes'), 'a saved nude: half off');
  // A cross-section cut is a view inside a body: no clothes, and one plain word for the state.
  const inside = state => api.composeComicSlotCaption(woman, { ...slot(state), cut_kind: 'cross_section', action: 'cross-section, womb' }, {});
  assert.ok(has(inside('completely'), 'completely nude') && hasNone(inside('completely'), 'white shirt', 'pale skin', 'nipples', 'pussy'), inside('completely'));
  assert.ok(hasNone(inside('clothed'), 'nude', 'topless', 'torn clothes'));
  // (Someone under 18: tests/underage-guard.test.mjs, every path in one place.)
});

test('upper body among their tags is the upper framing: every spelling, and nothing below the waist; upper body shot holds back only the feet', () => {
  const who = { name: 'A', gender: 'girl', appearance: 'girl, pale skin, thick thighs', hair_color: 'silver hair', eye_color: 'red eyes', attire: 'white shirt, boots, black gloves', bottoms: 'black skirt, pantyhose',
    shoes: 'sneakers', lower_body: 'fox tail', upper_body: 'wings', hands: 'red nails' };
  for (const said of ['upper body', '2::upper body::', '{upper body}', 'upper_body', 'upperbody', 'upper-body', 'Upper Body']) {
    const text = api.composeCharacterCaptionTags(who, { action: `${said}, smile` });
    assert.ok(has(text, 'white shirt', 'black gloves', 'red nails', 'wings', 'silver hair', 'red eyes', 'pale skin', 'smile'), `${said}: ${text}`);
    assert.ok(hasNone(text, 'black skirt', 'pantyhose', 'boots', 'sneakers', 'fox tail', 'thick thighs'), `${said}: ${text}`);
  }
  // upper body shot: the thighs are often in it (sitting, a hand in the lap), so the skirt and the pantyhose go, as in a cowboy shot.
  for (const said of ['upper body shot', 'upperbody shot', 'Upper_Body_Shot']) {
    const text = api.composeCharacterCaptionTags(who, { action: `${said}, smile` });
    assert.ok(has(text, 'white shirt', 'black gloves', 'red nails', 'wings', 'silver hair', 'red eyes', 'pale skin', 'smile', 'black skirt', 'pantyhose', 'fox tail', 'thick thighs'), `${said}: ${text}`);
    assert.ok(hasNone(text, 'boots', 'sneakers'), `${said}: ${text}`);
  }
  // Not that tag: everything goes.
  for (const said of ['smile', 'upper teeth', 'body blush', 'upper body focus on hands']) {
    assert.ok(has(api.composeCharacterCaptionTags(who, { action: said }), 'black skirt', 'sneakers', 'fox tail'), said);
  }
  // Below the waist an undress state says nothing either.
  assert.ok(hasNone(api.composeCharacterCaptionTags(who, { action: 'upper body', wear_state: 'nude' }), 'pussy'));
  assert.ok(has(api.composeCharacterCaptionTags(who, { action: 'upper body', wear_state: 'nude' }), 'nipples'));
  // A frame the tagger wrote is the one that counts.
  assert.ok(has(api.composeCharacterCaptionTags(who, { action: 'upper body', frame: 'lower' }), 'black skirt', 'fox tail'));
});

test('a comic cut of the kind upperbody shows nobody below the waist, whatever their action says', () => {
  const who = { name: 'A', gender: 'girl', appearance: 'girl, pale skin, thick thighs', attire: 'white shirt, boots', bottoms: 'black skirt', shoes: 'sneakers', lower_body: 'fox tail' };
  const slot = (cut_kind, action) => ({ name: 'A', cut_kind, action, bubble: 'speech', text: '' });
  for (const action of ['upperbody, smile', 'upper body, smile', 'smile']) {
    const text = api.composeComicSlotCaption(who, slot('upperbody', action), {});
    assert.ok(has(text, 'white shirt', 'pale skin', 'smile'), `${action}: ${text}`);
    assert.ok(hasNone(text, 'black skirt', 'boots', 'sneakers', 'fox tail', 'thick thighs'), `${action}: ${text}`);
  }
  assert.ok(has(api.composeComicSlotCaption(who, slot('normal', 'smile'), {}), 'black skirt', 'sneakers', 'fox tail'), 'a normal cut is whole');
});
