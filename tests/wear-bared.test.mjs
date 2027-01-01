import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// A bared half sends none of its own clothes (`white shirt, 2::topless::` asked for a shirt on and off at once, and a
// comic answered it differently in every cut), and a close-up cut is dressed as its person is, in what it shows of them.
const bundle = await build({ stdin: { contents: `
  export { composeCharacterCaptionTags } from './src/domain/character/tags';
  export { WEAR_STATES, parseWearState, wearOf, wearFrom, upgradeWearRule } from './src/domain/character/wear-state';
  export { viewpointMainTags } from './src/domain/character/pov-hands';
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
  assert.ok(has(at('top_half'), 'white shirt', 'partially topless', 'nipples'), at('top_half'));
  assert.ok(has(at('half'), 'white shirt', 'partially topless'), at('half'));
  for (const state of ['topless', 'completely']) {
    assert.ok(hasNone(at(state), 'white shirt', 'black jacket', 'black skirt', 'pussy'), `${state}: ${at(state)}`);
    assert.ok(has(at(state), 'nipples'), `${state}: ${at(state)}`);
  }
  // Below the waist it is the bottoms that count.
  const crotch = '2::close-up::, woman, crotch';
  assert.ok(has(at('topless', crotch), 'black skirt') && hasNone(at('topless', crotch), 'white shirt', 'topless', 'nipples', 'pussy'), at('topless', crotch));
  assert.ok(has(at('bottomless', crotch), 'bottomless', 'pussy') && hasNone(at('bottomless', crotch), 'black skirt', 'white shirt'), at('bottomless', crotch));
  // Nothing written on the cut: the state saved for them.
  assert.ok(has(api.composeComicSlotCaption({ ...woman, wear_state: 'nude' }, slot(''), {}), 'white shirt', 'partially topless'), 'a saved nude: half off');
  // A cross-section cut is a view inside a body: no clothes, and one plain word for the state.
  const inside = state => api.composeComicSlotCaption(woman, { ...slot(state), cut_kind: 'cross_section', action: 'cross-section, womb' }, {});
  assert.ok(has(inside('completely'), 'completely nude') && hasNone(inside('completely'), 'white shirt', 'pale skin', 'nipples', 'pussy'), inside('completely'));
  assert.ok(hasNone(inside('clothed'), 'nude', 'topless', '2::torn bottom::'));
  // (Someone under 18: tests/underage-guard.test.mjs, every path in one place.)
});

test('composition words do not remove stored clothing without a frame', () => {
  const who = { name: 'A', gender: 'girl', appearance: 'girl, pale skin, thick thighs', hair_color: 'silver hair', eye_color: 'red eyes', attire: 'white shirt, boots, black gloves', bottoms: 'black skirt, pantyhose',
    shoes: 'sneakers', lower_body: 'fox tail', upper_body: 'wings', hands: 'red nails' };
  for (const said of ['upper body', '2::upper body::', '{upper body}', 'upper_body', 'upperbody', 'upper-body', 'Upper Body',
    'upper body shot', 'upperbody shot', 'upperbodyshot', 'Upper_Body_Shot', 'portrait', 'face focus']) {
    const text = api.composeCharacterCaptionTags(who, { action: `${said}, smile` });
    assert.ok(has(text, 'white shirt', 'black gloves', 'red nails', 'wings', 'silver hair', 'red eyes', 'pale skin', 'smile', 'black skirt', 'pantyhose', 'fox tail', 'thick thighs', 'boots', 'sneakers'), text);
  }
  // Not that tag: everything goes.
  for (const said of ['smile', 'upper teeth', 'body blush', 'upper body focus on hands']) {
    assert.ok(has(api.composeCharacterCaptionTags(who, { action: said }), 'black skirt', 'sneakers', 'fox tail'), said);
  }
  // Below the waist an undress state says nothing either.
  assert.ok(hasNone(api.composeCharacterCaptionTags(who, { frame: 'only upper', action: 'upper body', wear_state: 'nude' }), 'pussy'));
  assert.ok(has(api.composeCharacterCaptionTags(who, { frame: 'only upper', action: 'upper body', wear_state: 'nude' }), 'nipples'));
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

test('each half can tear independently and every combination survives storage', () => {
  const choices = ['on', 'half', 'off', 'torn'];
  for (const top of choices) for (const bottom of choices) {
    const state = api.wearFrom({top, bottom});
    assert.deepEqual(api.wearOf(api.parseWearState(state)), {top, bottom});
  }
  assert.equal(api.parseWearState('top_torn, bottom_half'), 'top_torn_bottom_half');
  assert.equal(api.parseWearState('bottom_torn, topless'), 'topless_bottom_torn');
  assert.equal(api.parseWearState('top_torn, bottom_torn'), 'torn');
  assert.equal(api.parseWearState(1), 'torn');
  for (const kind of ['tagger', 'comic']) {
    const rule = api.upgradeWearRule('custom', kind);
    assert.match(rule, /Same scene: inherit.*New scene\/time skip:.*"clothed".*first appearance.*even if redressing is unstated.*unless current context indicates otherwise/);
    assert.match(rule, /top_torn/);
    assert.match(rule, /bottom_torn/);
    const previous = rule.replace(/Same scene: .*?Top \/ bottom/, 'Same scene: inherit the previous state. New scene/time skip: infer appropriate attire; set "clothed" when naturally redressed. Write the full state in the FIRST shot or cut showing a change, even in close-up. Otherwise omit wear_state. Top / bottom');
    assert.notEqual(previous, rule);
    assert.equal(api.upgradeWearRule(previous, kind), rule);
    assert.equal(api.upgradeWearRule(rule, kind), rule);
  }
});

test('torn tags follow the garment in illustrations, comic panels and POV', () => {
  for (const compose of [api.composeCharacterCaptionTags, api.composeComicSlotCaption]) {
    const at = (wear_state, frame) => compose(woman, {name:woman.name, wear_state, frame});
    const upper = at('top_torn', 'full'), lower = at('bottom_torn', 'full');
    assert.ok(has(upper, '2::torn top::', 'white shirt', 'black skirt') && hasNone(upper, 'torn bottom', 'pussy', 'torn clothes'), upper);
    assert.ok(has(lower, '2::torn bottom::', 'white shirt', 'black skirt') && hasNone(lower, 'torn top', 'nipples', 'torn clothes'), lower);
    assert.ok(hasNone(at('bottom_torn', 'only upper'), 'torn', 'skirt'));
    assert.ok(hasNone(at('top_torn', 'lower'), 'torn') && has(at('top_torn','lower'), 'white shirt'));
    assert.ok(has(at('top_torn_bottom_half', 'full'), '2::torn top::', 'partially bottomless'));
    assert.ok(has(at('topless_bottom_torn', 'full'), 'topless', '2::torn bottom::'));
    assert.ok(hasNone(at('top_torn_bottomless', 'full'), 'skirt'));
  }
  const pov = api.viewpointMainTags(woman, {name:woman.name,frame:'body, pov',wear_state:'top_torn_bottom_half'});
  assert.ok(tags(pov).includes('2::torn top::'));
  assert.ok(tags(pov).includes('1.5::partially bottomless::'));
  assert.match(pov,/girl's legs in black skirt pantyhose pov/);
});

test('lower keeps worn tops at their original weight without widening detail crops', () => {
  for (const compose of [api.composeCharacterCaptionTags, api.composeComicSlotCaption]) {
    const at = (frame, wear_state) => compose(woman, { name:woman.name, frame, wear_state });
    for (const state of ['clothed','top_half','top_torn']) {
      const lower = at('lower body', state);
      assert.ok(tags(lower).includes('white shirt') && tags(lower).includes('black jacket'), lower);
      assert.ok(hasNone(lower, 'hat', 'gloves', 'topless', 'torn top'), lower);
    }
    for (const state of ['topless','completely']) assert.ok(hasNone(at('lower',state),'shirt','jacket'));
    for (const frame of ['thighs','hands','feet']) assert.ok(hasNone(at(frame,'clothed'),'shirt','jacket'));
  }
});

test('half-worn clothes add a matching partial tag only for the visible garment', () => {
  const top = ['1.5::partially topless::'], bottom = ['1.5::partially bottomless::'];
  for (const compose of [api.composeCharacterCaptionTags, api.composeComicSlotCaption]) {
    for (const [wear_state, frame, expected] of [
      ['top_half','full',top], ['bottom_half','full',bottom], ['half','full',[...top,...bottom]],
      ['half','only upper',top], ['half','lower',bottom], ['half','hands',[]],
      ['top_half_bottom_torn','full',top], ['top_torn_bottom_half','full',bottom],
      ['completely','full',[]], ['torn','full',[]],
    ]) {
      const text = compose(woman, {name:woman.name, wear_state, frame});
      assert.doesNotMatch(text, /open clothes|clothes pull|torn clothes|torn bottoms/);
      assert.deepEqual(tags(text).filter(tag => tag.includes('partially')), expected, text);
    }
  }
  const cut = api.composeComicSlotCaption(woman, {name:woman.name,cut_kind:'cross_section',wear_state:'half'});
  assert.ok([...top,...bottom].every(tag => tags(cut).includes(tag)), cut);
});

test('upper follows the male wear state, inner layer and visible-only setting without changing the next crop', () => {
  const man = {name:'Jun', gender:'male', age:'30', bottoms:'jeans', penis_size:'veiny penis, foreskin'};
  for (const compose of [api.composeCharacterCaptionTags, api.composeComicSlotCaption]) {
    const at = (frame, wear_state) => compose(man, {name:man.name, frame, wear_state});
    for (const state of ['bottom_half','bottomless','top_torn_bottom_half','top_half_bottomless']) {
      const text = at('upper',state);
      assert.ok(has(text, 'penis', 'foreskin', 'bottomless'), text);
      assert.equal(holds(text, 'jeans'), state.endsWith('bottom_half'), text);
      assert.doesNotMatch(text, /3::face focus::/);
      assert.match(at('cowboy',state), /bottomless/);
      assert.match(at('cowboy',state), /foreskin/);
      assert.doesNotMatch(at('only upper',state), /face focus|penis|foreskin|bottomless|jeans/);
    }
    for (const state of ['clothed','top_half','bottom_torn']) assert.doesNotMatch(at('upper',state), /penis|foreskin/);
    assert.match(at('upper','completely'), /foreskin/);
    const slot = {name:man.name,frame:'upper',wear_state:'bottomless'};
    assert.doesNotMatch(compose(man,slot,{genitals_when_visible:true}), /penis|foreskin/);
    assert.match(compose(man,{...slot,action:'penis'},{genitals_when_visible:true}), /foreskin/);
    const covered = compose({...man,underwear_bottom:'blue briefs'},{...slot,underwear:'bottom'},{underwear_enabled:true});
    assert.match(covered, /blue briefs/);
    assert.doesNotMatch(covered, /penis|foreskin|bottomless|jeans/);
  }
});

test('upper accepts an explicit weighted action tag even with a saved inner layer, never adding it itself', () => {
  const person = {...woman, underwear_bottom:'blue briefs'};
  for (const compose of [api.composeCharacterCaptionTags, api.composeComicSlotCaption]) {
    const at = (frame,action) => compose(person,{name:person.name,frame,wear_state:'bottomless',underwear:'bottom',action},{underwear_enabled:true});
    assert.doesNotMatch(at('upper',''), /pussy/);
    const text = at('upper','1.3::pussy::');
    assert.ok(text.includes('1.3::pussy::') && has(text,'blue briefs'),text);
    assert.doesNotMatch(at('only upper','1.3::pussy::'), /pussy/);
    assert.doesNotMatch(at('cowboy','1.3::pussy::'), /pussy/);
  }
});

test('upper keeps the waist state and displaced garments except for the POV viewer', () => {
  for (const compose of [api.composeCharacterCaptionTags, api.composeComicSlotCaption, api.viewpointMainTags]) {
    const at = (frame, wear_state) => compose(woman, {name:woman.name, wear_state,
      frame:compose === api.viewpointMainTags ? frame+', pov' : frame});
    assert.ok(has(at('upper','top_half'), 'black skirt','pantyhose'));
    for (const [state, cue] of [['bottom_half','1.5::partially bottomless::'], ['bottom_torn','2::torn bottom::'],
      ['top_half_bottom_torn','2::torn bottom::'], ['top_torn_bottom_half','1.5::partially bottomless::']]) {
      const upper = at('upper',state);
      assert.ok(has(upper,'white shirt'),upper);
      if (compose === api.viewpointMainTags) assert.doesNotMatch(upper, /bottomless|torn bottom|face focus|waist|skirt|pantyhose/);
      else {
        assert.ok(tags(upper).includes(cue) && has(upper,'skirt','pantyhose'),upper);
        assert.ok(hasNone(upper,'pussy','boots'),upper);
      }
      assert.ok(has(at('cowboy',state),'skirt','pantyhose'));
      assert.ok(!tags(at('only upper',state)).includes(cue));
    }
  }
});
