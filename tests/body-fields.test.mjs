import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 부위별 칸 (body-fields.ts): 얼굴 특징, 가슴, 상체 몸, 하체 몸, 손, 신발, 상체·하체 벗었을 때만. Each is sent with its part
// in frame, saved only when filled in, and overridden by a costume like any look slot.
const bundle = await build({ stdin: { contents: `
  export * from './src/domain/character/body-fields';
  export { composeCharacterCaptionTags, fullTags } from './src/domain/character/tags';
  export { wearBody, wearTagsForWearState } from './src/domain/character/wear-state';
  export { normalizeCharacterRecord, foldCharacterUpsert } from './src/domain/character/roster';
  export { prepareCharacterUpsert } from './src/domain/character/save-record';
  export { COSTUME_LOOK_FIELDS, formatCostumeCatalog, resolveCostumeWear } from './src/domain/character/costume';
  export { viewpointMainTags } from './src/domain/character/pov-hands';
  export { mutateCharacterRoster, readCharacterRoster } from './src/storage/character-roster';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const SLOTS = { face: 'freckles, mole under eye', breast_size: 'large breasts', upper_body: 'wings', lower_body: 'thick thighs, fox tail',
  hands: 'black gloves', shoes: 'brown boots', nude_upper: 'stomach tattoo', nude_lower: 'thigh tattoo' };
const woman = { name: '하린', gender: 'girl', age: '24', hair_color: 'silver hair', hair_style: 'long hair', eye_color: 'red eyes', appearance: 'girl, pale skin, small breasts',
  attire: 'white shirt', bottoms: 'black skirt', ...SLOTS };
const man = { name: '준', gender: 'boy', age: '30', appearance: 'boy, tan skin', attire: 'blue shirt', bottoms: 'jeans', penis_size: 'huge penis' };
const tags = caption => caption.split(',').map(tag => tag.trim()).filter(Boolean);
const holds = (text, word) => tags(text).some(tag => (` ${tag.toLowerCase().replace(/[^a-z0-9#]+/g, ' ')} `).includes(` ${word.toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim()} `));
const has = (text, ...words) => words.every(word => holds(text, word));
const hasNone = (text, ...words) => words.every(word => !holds(text, word));
const caption = (who, shot = {}, options) => api.composeCharacterCaptionTags(who, shot, options);

test('the slots, and the six sizes a chest may be', () => {
  assert.deepEqual([...api.BODY_LOOK_FIELDS], ['face', 'breast_size', 'upper_body', 'lower_body', 'hands', 'shoes', 'nude_upper', 'nude_lower']);
  assert.deepEqual([...api.BREAST_SIZES], ['flat chest', 'small breasts', 'medium breasts', 'large breasts', 'huge breasts', 'gigantic breasts']);
  for (const size of api.BREAST_SIZES) assert.equal(api.normalizeBreastSize(size), size);
  for (const [said, size] of [['Large', 'large breasts'], ['flat', 'flat chest'], ['huge_breasts', 'huge breasts'], ['GIGANTIC', 'gigantic breasts']]) assert.equal(api.normalizeBreastSize(said), size);
  for (const value of ['', null, undefined, '[base]', 'big', 'breasts', 3]) assert.equal(api.normalizeBreastSize(value), '');
  assert.equal(api.cleanBodyField('breast_size', '[base]'), '[base]', "a costume's own inherit mark is kept");
  assert.equal(api.cleanBodyField('breast_size', 'enormous'), '');
  assert.equal(api.cleanBodyField('face', '  freckles  '), 'freckles');
  assert.deepEqual(api.bodyFieldsOf({ face: 'freckles', hands: '', shoes: null, breast_size: 'Large', other: 'x' }), { face: 'freckles', breast_size: 'large breasts' });
  assert.deepEqual(api.bodyFieldsOf(null), {});
  assert.equal(api.withoutBreastSizeTags('girl, small breasts, 2::large breasts::, breasts apart, pale skin'), 'girl, breasts apart, pale skin');
  for (const key of api.BODY_LOOK_FIELDS) assert.ok(api.COSTUME_LOOK_FIELDS.includes(key), key + ': a costume may override it');
});

test('direct chest input survives saving, costume inheritance, framing and POV', async () => {
  const typed = '1.5::large breasts::, perky breasts';
  const { saved: row } = api.prepareCharacterUpsert('bot-a', { ...woman, id: 'custom', breast_size: typed,
    costumes: [{name:'default', attire:'shirt'}, {name:'winter', attire:'coat', breast_size:'[base]'},
      {name:'summer', attire:'dress', breast_size:'perky breasts'}] }, [], 1);
  assert.equal(row.breast_size, typed);
  await api.mutateCharacterRoster('bot-a', () => [row]);
  const [saved] = await api.readCharacterRoster('bot-a');
  assert.equal(saved.breast_size, typed);
  assert.ok(api.fullTags(saved).includes(typed));
  const upper = caption(saved, { costume: 'winter', frame: 'upper' });
  assert.ok(upper.includes(typed), upper);
  assert.doesNotMatch(upper, /small breasts|\[base\]/);
  assert.match(caption(saved, { costume: 'summer', frame: 'chest' }), /perky breasts/);
  assert.doesNotMatch(caption(saved, { costume: 'summer' }), /large breasts/);
  assert.doesNotMatch(caption(saved, { frame: 'feet' }), /perky breasts|large breasts/);
  assert.ok(api.viewpointMainTags(saved, {frame:'torso, pov'}).includes(typed));
  const emphasized = '[perky breasts], 1.2::large breasts, round breasts::';
  assert.ok(caption({...woman, breast_size:emphasized}).includes(emphasized));
  assert.doesNotMatch(caption(saved, {}, {beside_minor:true}), /perky breasts/);
});

test('someone with no slot filled in is captioned as before', () => {
  const plain = { name: 'A', gender: 'girl', age: '24', appearance: 'girl, long hair, large breasts', attire: 'dress', bottoms: 'skirt' };
  for (const wear_state of ['clothed', 'torn', 'topless', 'bottomless', 'nude', 'completely']) {
    const before = caption(plain, { wear_state });
    for (const empty of [{}, Object.fromEntries(api.BODY_LOOK_FIELDS.map(key => [key, '']))]) assert.equal(caption({ ...plain, ...empty }, { wear_state }), before, wear_state);
  }
  assert.ok(has(caption(plain, { wear_state: 'nude' }), 'pussy', 'nipples', 'breasts out', 'large breasts'));
  assert.ok(has(caption(man, { wear_state: 'nude' }), 'huge penis'));
  assert.ok(hasNone(caption(man, { wear_state: 'nude' }), 'nipples', 'breasts out', 'futanari', 'pussy'));
});

test('with no frame every slot goes, less what only shows undressed; a frame sends those of what it shows', () => {
  const whole = caption(woman);
  assert.ok(has(whole, 'freckles', 'mole under eye', 'large breasts', 'wings', 'thick thighs', 'fox tail', 'black gloves', 'brown boots'), whole);
  assert.ok(hasNone(whole, 'stomach tattoo', 'thigh tattoo', 'small breasts'), whole);
  const on = { frame_tags: true };
  const chest = caption(woman, { frame: 'chest' }, on);
  assert.ok(has(chest, 'large breasts', 'wings', 'white shirt', 'silver hair', 'long hair'), chest);
  assert.ok(hasNone(chest, 'freckles', 'thick thighs', 'fox tail', 'black gloves', 'brown boots', 'red eyes', 'small breasts'), chest);
  const face = caption(woman, { frame: 'face' });
  assert.ok(has(face, 'freckles', 'mole under eye', 'silver hair', 'red eyes'), face);
  assert.ok(hasNone(face, 'large breasts', 'wings', 'thick thighs', 'black gloves', 'brown boots'), face);
  const lower = caption(woman, { frame: 'lower' });
  assert.ok(has(lower, 'thick thighs', 'fox tail', 'brown boots', 'black skirt'), lower);
  assert.ok(hasNone(lower, 'large breasts', 'wings', 'freckles', 'black gloves'), lower);
  assert.ok(has(caption(woman, { frame: 'hands' }), 'black gloves'));
  assert.ok(hasNone(caption(woman, { frame: 'hands' }), 'brown boots', 'large breasts', 'freckles'));
  assert.ok(has(caption(woman, { frame: 'feet' }), 'brown boots'));
  assert.ok(hasNone(caption(woman, { frame: 'upper, back' }), 'freckles', 'mole under eye'));
  assert.ok(has(caption(woman, { frame: 'upper, back' }), 'large breasts', 'wings', 'black gloves'));
});

test('what only shows undressed goes with that half undressed, and in frame', () => {
  const state = (wear_state, frame) => caption(woman, { wear_state, frame });
  for (const wear_state of ['clothed', 'torn']) assert.ok(hasNone(state(wear_state), 'stomach tattoo', 'thigh tattoo'), wear_state);
  assert.ok(has(state('topless'), 'stomach tattoo')); assert.ok(hasNone(state('topless'), 'thigh tattoo'));
  assert.ok(has(state('bottomless'), 'thigh tattoo')); assert.ok(hasNone(state('bottomless'), 'stomach tattoo'));
  for (const wear_state of ['nude', 'completely']) assert.ok(has(state(wear_state), 'stomach tattoo', 'thigh tattoo'), wear_state);
  assert.ok(has(state('nude', 'chest'), 'stomach tattoo')); assert.ok(hasNone(state('nude', 'chest'), 'thigh tattoo'));
  assert.ok(has(state('nude', 'lower'), 'thigh tattoo')); assert.ok(hasNone(state('nude', 'lower'), 'stomach tattoo'));
  assert.ok(hasNone(state('nude', 'face'), 'stomach tattoo', 'thigh tattoo'));
  // Gloves and boots are clothes: gone when all of them are.
  assert.ok(has(state('nude'), 'black gloves', 'brown boots'));
  assert.ok(hasNone(state('completely'), 'black gloves', 'brown boots'));
});

test('the chest and penis slots are anyone\'s: what an undress state bares follows them', () => {
  // A boy with a chest size.
  const busty = { ...man, breast_size: 'large breasts' };
  assert.ok(has(caption(busty), 'large breasts'));
  assert.ok(has(caption(busty, { wear_state: 'topless' }), 'topless', 'nipples', 'large breasts'));
  assert.ok(has(caption(busty, { wear_state: 'nude' }), 'nipples', 'partially topless', 'huge penis'));
  assert.ok(hasNone(caption(busty, { wear_state: 'nude' }), 'pussy', 'futanari', 'breasts out'));
  // A girl with a penis size: futanari, and no vulva unless she says so herself.
  const futa = { ...woman, penis_size: 'huge penis' };
  const bottomless = caption(futa, { wear_state: 'bottomless' });
  assert.ok(has(bottomless, 'futanari', 'huge penis'), bottomless);
  assert.ok(hasNone(bottomless, 'pussy'), bottomless);
  assert.ok(hasNone(caption(futa), 'futanari', 'penis'), 'dressed, nothing of it');
  assert.ok(hasNone(caption(futa, { wear_state: 'nude', frame: 'chest' }), 'futanari', 'penis'), 'out of frame, nothing of it');
  assert.ok(has(caption({ ...futa, nude_lower: 'pussy' }, { wear_state: 'nude' }), 'futanari', 'huge penis', 'pussy'), 'both, by her own slot');
  // 성기 태그는 보일 때만: none of it from the state or the slots.
  const seen = { genitals_when_visible: true };
  assert.ok(hasNone(caption({ ...futa, nude_lower: 'pussy, thigh tattoo' }, { wear_state: 'nude' }, seen), 'futanari', 'penis', 'pussy'));
  assert.ok(has(caption({ ...futa, nude_lower: 'pussy, thigh tattoo' }, { wear_state: 'nude' }, seen), 'thigh tattoo'));
  // Neither slot: their gender's, as before.
  assert.deepEqual(api.wearBody('f', false, false), { breasts: true, vulva: true, penis: false, futanari: false });
  assert.deepEqual(api.wearBody('m', false, false), { breasts: false, vulva: false, penis: true, futanari: false });
  assert.deepEqual(api.wearBody(null, false, false), { breasts: false, vulva: false, penis: false, futanari: false });
  for (const gender of ['f', 'm', null]) for (const state of ['clothed', 'torn', 'topless', 'bottomless', 'nude', 'completely']) {
    assert.equal(api.wearTagsForWearState('dress', state, gender, 'huge penis', true, { upper: true, lower: true }, api.wearBody(gender, gender === 'm', false)),
      api.wearTagsForWearState('dress', state, gender, 'huge penis'), `${gender} ${state}`);
  }
});

// 성기 칸 · 직접 입력: anything but one of the four sizes was dropped, and a plain `penis` went alone.
test('성기 칸 typed tags go with penis wherever a penis shows; a size alone goes as before; never for someone under 18', () => {
  const typed = 'large penis, veiny penis, foreskin, uncensored';
  const junho = { ...man, penis_size: typed };
  const list = text => tags(text).map(tag => tag.toLowerCase());
  const nude = list(caption(junho, { wear_state: 'nude' }));
  for (const tag of ['penis', 'large penis', 'veiny penis', 'foreskin', 'uncensored']) assert.ok(nude.includes(tag), `${tag}: ${nude.join(', ')}`);
  assert.equal(nude.filter(tag => tag === 'penis').length, 1);
  assert.ok(hasNone(caption(junho), 'penis', 'foreskin', 'uncensored'), 'dressed, nothing of it');
  assert.ok(hasNone(caption(junho, { wear_state: 'nude', frame: 'chest' }), 'penis', 'foreskin'), 'out of frame, nothing of it');
  // Typed with the plain tag in it: said once.
  assert.equal(list(caption({ ...man, penis_size: 'penis, foreskin' }, { wear_state: 'nude' })).filter(tag => tag === 'penis').length, 1);
  // 성기 태그는 보일 때만: the tagger's own `penis` takes them along, and nothing goes without it.
  const seen = { genitals_when_visible: true };
  assert.ok(hasNone(caption(junho, { wear_state: 'nude' }, seen), 'penis', 'foreskin'));
  const acted = list(caption(junho, { wear_state: 'nude', action: 'standing, penis' }, seen));
  for (const tag of ['penis', 'veiny penis', 'foreskin']) assert.ok(acted.includes(tag), `${tag}: ${acted.join(', ')}`);
  // A girl with typed tags is futanari like one with a size.
  assert.ok(has(caption({ ...woman, penis_size: typed }, { wear_state: 'bottomless' }), 'futanari', 'veiny penis'));
  // The viewpoint person's (pov-hands).
  const viewer = list(api.viewpointMainTags(junho, { name: '준', frame: 'lower, pov', action: 'penis' }, {}));
  for (const tag of ['penis', 'veiny penis', 'foreskin']) assert.ok(viewer.includes(tag), `${tag}: ${viewer.join(', ')}`);
  // Saved whole: three tags were cut at 40 letters.
  assert.equal(api.normalizeCharacterRecord({ ...junho }).penis_size, typed);
  // Under 18, or beside someone who is: a typed word the guard's list does not know never reaches the line.
  for (const [who, options] of [[{ ...junho, age: '15' }, seen], [junho, { ...seen, beside_minor: true }], [{ ...junho, age: '15' }, {}]]) {
    const line = caption(who, { wear_state: 'nude', action: 'standing, penis' }, options);
    assert.ok(hasNone(line, 'penis', 'foreskin', 'uncensored', 'veiny'), line);
  }
  assert.ok(hasNone(api.viewpointMainTags({ ...junho, age: '15' }, { name: '준', frame: 'lower, pov', action: 'penis' }, {}), 'penis', 'foreskin', 'uncensored'));
});

test('a costume overrides a slot like any look: [base] takes the default one\'s', () => {
  const dressed = { ...woman, costumes: [{ name: 'default', attire: 'white shirt' }, { name: 'gown', attire: 'evening gown', hands: 'white gloves', shoes: '[base], anklet', face: '[base]' }], active_costume: 0 };
  const gown = caption(dressed, { costume: 'gown' });
  assert.ok(has(gown, 'evening gown', 'white gloves', 'brown boots', 'anklet', 'freckles', 'large breasts'), gown);
  assert.ok(hasNone(gown, 'black gloves'), gown);
  assert.ok(has(caption(dressed, { costume: 'default' }), 'black gloves', 'brown boots'));
  assert.equal(api.resolveCostumeWear(dressed, 'gown').breast_size, 'large breasts');
  // The tagger's costume list carries what is worn, not the body.
  const catalog = api.formatCostumeCatalog(dressed.costumes);
  assert.match(catalog, /evening gown/);
  assert.doesNotMatch(catalog, /white gloves|anklet|face:|hands:|shoes:/);
  // POV 손만 reads the 손 slot.
  assert.match(api.viewpointMainTags({ ...man, hands: 'leather gloves' }, { name: '준', frame: 'hands, pov' }), /leather gloves/);
});

test('a saved slot survives a save that leaves it out, and is emptied by one that sends it empty', () => {
  const base = api.normalizeCharacterRecord({ id: 'harin', ...woman });
  for (const [key, value] of Object.entries(SLOTS)) assert.equal(base[key], value, key);
  const given = Object.fromEntries(api.BODY_LOOK_FIELDS.map(key => [key, false]));
  const none = { appearance: false, attire: false, bottoms: false, accessories: false, original: false, surname: false, given_name: false, attire_locked: false, bottoms_locked: false,
    accessories_locked: false, hair_color: false, hair_style: false, eye_color: false, height: false, age: false, penis_size: false, gender: false, priority: false, ...given };
  const kept = api.foldCharacterUpsert(base, api.normalizeCharacterRecord({ id: 'harin', name: '하린' }), none);
  for (const [key, value] of Object.entries(SLOTS)) assert.equal(kept[key], value, key + ' kept');
  const cleared = api.foldCharacterUpsert(base, api.normalizeCharacterRecord({ id: 'harin', name: '하린', face: '', breast_size: '', hands: 'red nails' }), { ...none, face: true, breast_size: true, hands: true });
  assert.equal(cleared.face || '', ''); assert.equal(cleared.breast_size || '', ''); assert.equal(cleared.hands, 'red nails');
  assert.equal(cleared.shoes, 'brown boots', 'the ones not sent stay');
});

let chars;
beforeEach(() => {
  chars = [{ chaId: 'bot-a', globalLore: [], chats: [{ id: 'one' }] }];
  globalThis.risuai = { getCurrentCharacterIndex: async () => 0, getDatabase: async () => ({ characters: structuredClone(chars) }), getCharacterFromIndex: async i => structuredClone(chars[i]),
    setCharacterToIndex: async (i, c) => { chars[i] = structuredClone(c); }, pluginStorage: { getItem: async () => null, setItem: async () => {} } };
});

test('the slots are stored with the character, on the record and on its costumes', async () => {
  const row = { id: 'harin', name: '하린', appearance: 'girl', attire: 'shirt', ...SLOTS, junk: 'dropped',
    costumes: [{ name: 'default', attire: 'shirt' }, { name: 'gown', attire: 'gown', hands: 'white gloves', junk: 'dropped' }] };
  await api.mutateCharacterRoster('bot-a', () => [row]);
  const [saved] = await api.readCharacterRoster('bot-a');
  for (const [key, value] of Object.entries(SLOTS)) assert.equal(saved[key], value, key);
  assert.equal('junk' in saved, false);
  assert.equal(saved.costumes[1].hands, 'white gloves');
  assert.equal('junk' in saved.costumes[1], false);
});
