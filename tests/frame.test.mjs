import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

// 구도에 맞는 태그만 (`characters[].frame`): the tagger names how much of a person a shot shows, and only the saved looks
// of what is in frame are sent. POV 손만: the viewpoint person is no character of the picture.
const built = await build({ stdin: { contents: `
  export * from './src/domain/character/frame.ts';
  export * from './src/domain/character/frame-rules.ts';
  export * from './src/domain/character/pov-hands.ts';
  export { composeCharacterCaptionTags } from './src/domain/character/tags.ts';
  export { composeComicSlotCaption } from './src/domain/comic/caption.ts';
  export { parseComicPages } from './src/domain/comic/page.ts';
  export { migrateSettings } from './src/config/schema.ts';
  export { buildGenerationForShot } from './src/services/generation.ts';
  export { getConfig, setConfig } from './src/services/context.ts';
  export { taggerRules } from './src/services/tagger.ts';
`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', globalName: 'Subject', logLevel: 'error' });
const ctx = { console, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, structuredClone,
  risuai: { pluginStorage: { getItem: async () => null, setItem: async () => {} } } };
runInNewContext(built.outputFiles[0].text, ctx);
const api = ctx.Subject;

const woman = { name: '하린', gender: 'girl', age: '24', height: '165cm', hair_color: 'silver hair', hair_style: 'long hair, ponytail', eye_color: 'red eyes',
  appearance: 'girl, pale skin, slender, large breasts, freckles, thick thighs, fox tail', attire: 'white shirt, black jacket, necklace, black gloves, glasses, hat',
  bottoms: 'black skirt, pantyhose, brown boots', accessories: 'katana' };
const man = { name: '준', gender: 'boy', age: '30', hair_color: 'black hair', hair_style: 'short hair', eye_color: 'blue eyes', appearance: 'boy, tan skin, muscular',
  attire: 'blue shirt, wristwatch', bottoms: 'jeans, sneakers', penis_size: 'huge penis' };
const tags = caption => caption.split(',').map(tag => tag.trim()).filter(Boolean);
const caption = (who, shot, options) => api.composeCharacterCaptionTags(who, shot, options);
// A word as a whole word of some tag: `tail` is not in `ponytail`.
const holds = (text, word) => tags(text).some(tag => (` ${tag.toLowerCase().replace(/[^a-z0-9#]+/g, ' ')} `).includes(` ${word.toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim()} `));
const has = (text, ...words) => words.every(word => holds(text, word));
const hasNone = (text, ...words) => words.every(word => !holds(text, word));

test('a frame is read: its name, what it shows, back and pov; what says nothing is no frame', () => {
  for (const value of [undefined, null, '', '   ', 'full', 'Full Body', 'whatever', 'cinematic, moody', 3, {}]) assert.equal(api.frameOf(value), null, JSON.stringify(value));
  const parts = value => [...api.frameOf(value).parts].sort().join(' ');
  assert.equal(parts('upper'), 'face hair hands upper');
  assert.equal(parts('chest'), 'upper');
  assert.equal(parts('face'), 'face hair');
  assert.equal(parts('lower'), 'feet lower');
  assert.equal(parts('feet'), 'feet');
  assert.equal(parts('hands'), 'hands');
  // The words a model writes in place of ours, in any case, with underscores.
  for (const [said, name] of [['Upper Body', 'upper'], ['upper_body', 'upper'], ['bust', 'upper'], ['waist up', 'upper'], ['breasts', 'chest'], ['torso', 'chest'],
    ['head', 'face'], ['lower body', 'lower'], ['hips', 'lower'], ['foot', 'feet'], ['hand', 'hands']]) assert.equal(api.frameOf(said).names.join(), name, said);
  // Joined, and with the two words that are added to a framing.
  assert.equal(parts('upper, hands'), 'face hair hands upper');
  assert.equal(parts('chest + hands'), 'hands upper');
  assert.equal(parts('upper, back'), 'hair hands upper');
  assert.equal(api.frameOf('upper, back').back, true);
  assert.equal(parts('full, back'), 'feet hair hands lower upper', 'from behind: all of them but the face');
  assert.equal(parts('from behind'), 'feet hair hands lower upper');
  assert.equal(parts('hands, pov'), 'hands');
  assert.equal(parts('upper, pov'), 'hands upper', 'the viewpoint person has no head in the picture');
  assert.equal(parts('pov'), 'hands', 'pov alone: their hands');
  assert.equal(api.frameOf('lower, pov').pov, true);
  // Height and age are of a whole person.
  assert.equal(api.frameShowsBuild(null), true);
  assert.equal(api.frameShowsBuild(api.frameOf('chest')), true);
  for (const value of ['hands', 'feet', 'hands, pov', 'lower, pov']) assert.equal(api.frameShowsBuild(api.frameOf(value)), false, value);
});

test('a worn thing is placed by what it is, a look by where it sits', () => {
  for (const [tag, part] of [['white shirt', 'upper'], ['necklace', 'upper'], ['black gloves', 'hands'], ['2::red nails::', 'hands'], ['ring', 'hands'], ['o-ring bikini', 'upper'],
    ['glasses', 'face'], ['earrings', 'face'], ['hat', 'hair'], ['hair ribbon', 'hair'], ['fox ears', 'hair'], ['brown boots', 'feet'], ['white socks', 'feet'],
    ['black skirt', 'lower'], ['pantyhose', 'lower'], ['{thighhighs}', 'lower']]) assert.equal(api.wornPart(tag, 'upper'), part, tag);
  assert.equal(api.wornPart('cape', 'lower'), 'lower', 'unknown: where its slot says');
  for (const [tag, part] of [['silver hair', 'hair'], ['ponytail', 'hair'], ['red eyes', 'face'], ['freckles', 'face'], ['mole under eye', 'face'], ['large breasts', 'upper'],
    ['flat chest', 'upper'], ['abs', 'upper'], ['wings', 'upper'], ['thick thighs', 'lower'], ['fox tail', 'lower'], ['claws', 'hands'], ['pale skin', 'always'], ['dark-skinned female', 'always'],
    ['slender', 'always'], ['girl', 'always'], ['tan', 'always'], ['white fur', 'always'], ['petite', 'always'], ['something new', 'always']]) assert.equal(api.lookPart(tag), part, tag);
  assert.equal(api.lookInFrame('pale skin, 2::silver hair, large breasts::, red eyes', api.frameOf('chest')), 'pale skin, 2::large breasts::', 'a weighted group is opened and closed again');
  assert.equal(api.lookInFrame('silver hair, red eyes', null), 'silver hair, red eyes');
});

test('no frame, or full: the caption is what it always was', () => {
  for (const who of [woman, man]) for (const wear_state of ['clothed', 'torn', 'topless', 'bottomless', 'nude', 'completely']) {
    const plain = caption(who, { action: 'smile, standing', wear_state });
    for (const frame of ['', 'full', 'full body', 'nonsense']) assert.equal(caption(who, { action: 'smile, standing', wear_state, frame }), plain, `${who.name} ${wear_state} ${JSON.stringify(frame)}`);
  }
});

test('a framing sends the saved looks of what it shows, and nothing of the rest', () => {
  const shot = frame => caption(woman, { action: 'arms crossed', expression: 'smile', frame });
  const chest = shot('chest');
  assert.ok(has(chest, 'girl', 'pale skin', 'slender', 'large breasts', 'white shirt', 'black jacket', 'necklace', 'arms crossed'), chest);
  assert.ok(hasNone(chest, 'silver hair', 'ponytail', 'red eyes', 'freckles', 'smile', 'thighs', 'tail', 'skirt', 'pantyhose', 'boots', 'gloves', 'glasses', 'hat'), chest);
  assert.ok(has(chest, '24 years old', '165cm'), 'height and age go with a body');
  const face = shot('face');
  assert.ok(has(face, 'silver hair', 'ponytail', 'red eyes', 'freckles', 'smile', 'glasses', 'hat', 'pale skin'), face);
  assert.ok(hasNone(face, 'large breasts', 'white shirt', 'jacket', 'skirt', 'boots', 'gloves', 'thighs'), face);
  const upper = shot('upper');
  assert.ok(has(upper, 'silver hair', 'red eyes', 'large breasts', 'white shirt', 'gloves', 'glasses', 'hat', 'smile'), upper);
  assert.ok(hasNone(upper, 'skirt', 'pantyhose', 'boots', 'thighs', 'tail'), upper);
  const lower = shot('lower');
  assert.ok(has(lower, 'thick thighs', 'fox tail', 'black skirt', 'pantyhose', 'brown boots', 'pale skin'), lower);
  assert.ok(hasNone(lower, 'silver hair', 'red eyes', 'large breasts', 'white shirt', 'gloves', 'smile', 'glasses'), lower);
  const feet = shot('feet');
  assert.ok(has(feet, 'brown boots', 'pale skin'), feet);
  assert.ok(hasNone(feet, 'skirt', 'pantyhose', 'silver hair', 'white shirt', '24 years old', '165cm', 'thighs'), feet);
  const hands = shot('hands');
  assert.ok(has(hands, 'black gloves', 'pale skin', 'arms crossed'), hands);
  assert.ok(hasNone(hands, 'white shirt', 'silver hair', 'red eyes', 'skirt', '24 years old', '165cm', 'large breasts'), hands);
  // From behind: the hair is there, the face is not.
  const back = shot('upper, back');
  assert.ok(has(back, 'silver hair', 'ponytail', 'large breasts', 'white shirt', 'hat'), back);
  assert.ok(hasNone(back, 'red eyes', 'freckles', 'smile', 'glasses'), back);
  const fullBack = shot('full, back');
  assert.ok(has(fullBack, 'silver hair', 'black skirt', 'brown boots', 'thick thighs'), fullBack);
  assert.ok(hasNone(fullBack, 'red eyes', 'freckles', 'smile'), fullBack);
  // A weapon follows its own switch, whatever the frame.
  assert.ok(has(caption(woman, { frame: 'face', weapon: 'on' }), 'katana'));
  assert.ok(hasNone(caption(woman, { frame: 'full, back' }), 'katana'));
  // A character tag is their whole look: only with the head in frame.
  const miku = { ...woman, original: 'hatsune miku' };
  assert.ok(has(caption(miku, { frame: 'upper' }), 'hatsune miku'));
  assert.ok(hasNone(caption(miku, { frame: 'chest' }), 'hatsune miku'));
});

test('an undress state says only what the frame shows of it', () => {
  const nude = frame => caption(woman, { wear_state: 'nude', frame });
  assert.ok(has(nude('chest'), 'nsfw', 'nipples', 'breasts out'));
  assert.ok(hasNone(nude('chest'), 'pussy'));
  assert.ok(has(nude('lower'), 'nsfw', 'pussy'));
  assert.ok(hasNone(nude('lower'), 'nipples', 'breasts out'));
  for (const frame of ['face', 'hands', 'feet']) assert.ok(hasNone(nude(frame), 'nsfw', 'nipples', 'pussy', 'breasts out', 'nude'), frame);
  assert.ok(hasNone(caption(woman, { wear_state: 'topless', frame: 'lower' }), 'topless', 'nipples'));
  assert.ok(has(caption(woman, { wear_state: 'topless', frame: 'upper' }), 'topless', 'nipples'));
  assert.ok(hasNone(caption(woman, { wear_state: 'bottomless', frame: 'chest' }), 'bottomless', 'pussy'));
  assert.ok(has(caption(man, { wear_state: 'completely', frame: 'lower' }), 'completely nude', 'huge penis'));
  assert.ok(hasNone(caption(man, { wear_state: 'completely', frame: 'chest' }), 'penis'));
  assert.ok(has(caption(man, { wear_state: 'completely', frame: 'chest' }), 'completely nude'));
});

test('someone written as under 18 is framed like anyone, and never exposed', () => {
  const girl = { ...woman, age: '15' };
  for (const frame of ['', 'chest', 'lower', 'upper, back', 'hands, pov']) for (const wear_state of ['topless', 'bottomless', 'nude', 'completely']) {
    const text = caption(girl, { wear_state, frame, action: 'nipples, pussy, penis' });
    assert.doesNotMatch(text, /nipples|pussy|penis|nude|topless|bottomless|nsfw|breasts out/, `${frame} ${wear_state}`);
  }
  assert.ok(hasNone(caption(girl, { frame: 'chest' }), 'silver hair', 'skirt'), 'the frame still filters');
});

test('the viewpoint person by a frame: no head, no height or age, their skin and build added', () => {
  const hands = caption(man, { frame: 'hands, pov', action: 'pov hands, headpat' });
  assert.ok(has(hands, 'boy', 'tan skin', 'muscular', 'wristwatch', 'pov hands', 'headpat'), hands);
  assert.ok(hasNone(hands, 'black hair', 'short hair', 'blue eyes', 'blue shirt', 'jeans', 'sneakers', '30 years old'), hands);
  const lower = caption(man, { frame: 'lower, pov', action: 'pov crotch, penis', wear_state: 'bottomless' });
  assert.ok(has(lower, 'huge penis', 'bottomless'), lower);
  assert.ok(hasNone(lower, 'black hair', 'blue eyes', 'blue shirt'), lower);
  assert.equal(tags(lower).filter(tag => tag.includes('penis')).length, 1, 'the plain word becomes the saved size, once');
  // The older list still works when no frame is written.
  const old = caption(man, { pov: 'attire', action: 'pov hands' });
  assert.ok(has(old, 'blue shirt', 'pov hands'), old);
  assert.ok(hasNone(old, 'black hair', 'jeans'), old);
});

test('POV 손만: what of the viewpoint person goes into the main prompt', () => {
  assert.equal(api.isViewpoint({ frame: 'hands, pov' }), true);
  assert.equal(api.isViewpoint({ pov: 'none' }), true);
  assert.equal(api.isViewpoint({ frame: 'upper' }), false);
  assert.equal(api.isViewpoint({}), false);
  const main = api.viewpointMainTags(man, { name: '준', frame: 'hands, pov', action: 'pov hands, source#headpat', source: 'grab' });
  assert.equal(tags(main).join('|'), 'pov|pov hands|wristwatch|headpat|grab');
  assert.ok(hasNone(main, 'penis', 'blue shirt', 'black hair', 'boy', 'tan skin', 'jeans', '#'), main);
  // Between the legs only when the shot says it is in the picture, at the saved size.
  assert.ok(has(api.viewpointMainTags(man, { name: '준', frame: 'hands, pov', action: 'pov hands, penis' }), 'huge penis'));
  assert.ok(has(api.viewpointMainTags(man, { name: '준', pov: 'penis' }), 'huge penis'));
  assert.ok(has(api.viewpointMainTags(man, { name: '준', frame: 'lower, pov' }), 'huge penis'));
  assert.equal(tags(api.viewpointMainTags(man, { name: '준', frame: 'hands, pov', action: 'penis' })).filter(tag => tag.includes('penis')).length, 1);
  // Under 18: none of it, whatever the shot says.
  const boy = { ...man, age: '16' };
  for (const shot of [{ frame: 'lower, pov', action: 'penis, nude' }, { pov: 'penis', action: 'pov hands' }]) {
    assert.doesNotMatch(api.viewpointMainTags(boy, { name: '준', ...shot }), /penis|nude/);
  }
});

test('POV 손만 in a plan: no caption and no count for the viewpoint person; off, they are a character as before', async () => {
  const initial = api.getConfig();
  const shot = () => ({ kind: 'illustration', location: 'bedroom', camera: 'pov', characters: [
    { name: '하린', action: 'looking at viewer, blush', target: 'headpat', center_x: 0.5, center_y: 0.4 },
    { name: '준', frame: 'hands, pov', action: 'pov hands', source: 'headpat', center_x: 0.5, center_y: 1 },
  ] });
  const roster = [woman, man];
  const card = extra => ({ ...initial.card, pov_mode: true, frame_tags: true, person_tag_mode: 'gender', ...extra });
  try {
    api.setConfig({ ...initial, card: card({ pov_hands_only: true }) });
    const on = await api.buildGenerationForShot({ shot: shot(), roster });
    assert.equal(on.meta.characters.length, 1);
    assert.equal(on.meta.characters[0].name, '하린');
    assert.doesNotMatch(on.meta.person, /boy|girls/, 'one person in the count');
    assert.ok(has(on.main, 'pov hands', 'wristwatch', 'headpat'), on.main);
    assert.ok(hasNone(on.main, '1boy', 'blue shirt', 'black hair'), on.main);
    assert.doesNotMatch(on.meta.characters[0].prompt, /wristwatch|tan skin/);
    // Their hands alone: still a person in the picture.
    const alone = await api.buildGenerationForShot({ shot: { ...shot(), characters: [shot().characters[1]] }, roster });
    assert.equal(alone.meta.characters.length, 0);
    assert.doesNotMatch(alone.main, /no humans/);
    assert.ok(has(alone.main, 'pov hands'));
    // The older `pov` list names them too.
    const old = await api.buildGenerationForShot({ shot: { ...shot(), characters: [shot().characters[0], { name: '준', pov: 'none', action: 'pov hands' }] }, roster });
    assert.equal(old.meta.characters.length, 1);
    // Under 18: the scene tags lose their exposure too.
    const young = await api.buildGenerationForShot({ shot: { ...shot(), action: 'nude, sex', characters: [shot().characters[0], { name: '준', frame: 'lower, pov', action: 'penis' }] },
      roster: [woman, { ...man, age: '16' }] });
    assert.doesNotMatch(young.main, /penis|\bnude\b/);

    api.setConfig({ ...initial, card: card({ pov_hands_only: false }) });
    const off = await api.buildGenerationForShot({ shot: shot(), roster });
    assert.equal(off.meta.characters.length, 2);
    assert.match(off.meta.person, /1boy/);
    assert.ok(has(off.meta.characters[1].prompt, 'boy', 'tan skin', 'wristwatch', 'pov hands'), off.meta.characters[1].prompt);
    assert.ok(hasNone(off.meta.characters[1].prompt, 'black hair', 'blue shirt', 'jeans'), off.meta.characters[1].prompt);
    // POV itself off: the switch does nothing.
    api.setConfig({ ...initial, card: card({ pov_mode: false, pov_hands_only: true }) });
    assert.equal((await api.buildGenerationForShot({ shot: shot(), roster })).meta.characters.length, 2);
  } finally { api.setConfig(initial); }
});

test('a comic cut character carries a frame; a close-up with one keeps what it closes in on', () => {
  const page = api.parseComicPages({ pages: [{ shot_index: 0, cuts: [{ cut_kind: 'closeup', base: '2::close-up::, woman, chest', characters: [{ name: '하린', action: 'close-up', frame: 'chest' }, { name: '준', action: 'close-up' }] }] }] })[0];
  assert.equal(page.slots[0].frame, 'chest');
  assert.equal('frame' in page.slots[1], false);
  const on = { frame_tags: true };
  const framed = api.composeComicSlotCaption(woman, page.slots[0], on);
  assert.ok(has(framed, 'large breasts', 'white shirt', 'close-up'), framed);
  assert.ok(hasNone(framed, 'silver hair', 'red eyes', 'skirt'), framed);
  // Without a frame, or with the switch off: a close-up sends no looks, as before.
  const bare = api.composeComicSlotCaption(man, page.slots[1], on);
  assert.ok(hasNone(bare, 'black hair', 'blue shirt', 'tan skin'), bare);
  assert.equal(api.composeComicSlotCaption(woman, page.slots[0], {}), api.composeComicSlotCaption(woman, { ...page.slots[0], frame: undefined }, {}));
  assert.ok(hasNone(api.composeComicSlotCaption(woman, page.slots[0], {}), 'large breasts', 'white shirt'));
  // A normal cut with a frame is filtered too.
  const normal = api.composeComicSlotCaption(woman, { ...page.slots[0], cut_kind: 'normal', frame: 'upper, back' }, on);
  assert.ok(has(normal, 'silver hair', 'white shirt'), normal);
  assert.ok(hasNone(normal, 'red eyes', 'skirt'), normal);
});

test('the rules reach the tagger only when switched on, and the settings start off', async () => {
  const initial = api.getConfig();
  assert.equal(api.migrateSettings({}).card.frame_tags, false);
  assert.equal(api.migrateSettings({}).card.pov_hands_only, false);
  assert.equal(api.migrateSettings({ card: { frame_tags: true, pov_hands_only: 'yes' } }).card.frame_tags, true);
  assert.equal(api.migrateSettings({ card: { pov_hands_only: 'yes' } }).card.pov_hands_only, false);
  for (const text of [api.frameHowTo(), api.framePovHowTo(), api.povHandsOnlyHowTo(true), api.povHandsOnlyHowTo(false), api.comicFrameHowTo()]) assert.ok(text.length > 40);
  for (const name of ['full', 'upper', 'chest', 'face', 'lower', 'feet', 'hands', 'back']) assert.ok(api.frameHowTo().includes(name), name);
  assert.ok(api.framePovHowTo().includes('"hands, pov"'));
});
