import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 부위별 칸 and the LLM: what every path that fills a character is told of the slots, what is done with a reply that
// still wrote a body into 외형, and 명령수정 reading and writing the slots.
const bundle = await build({ stdin: { contents: `
  export * from './src/domain/character/body-llm';
  export { BODY_LOOK_FIELDS, BREAST_SIZES } from './src/domain/character/body-fields';
  export { applyCharacterCommandDeltas, characterCommandSnapshot, formatCommandDeltaLog } from './src/domain/character/command-edit';
  export { characterHasAppearance, fullTags } from './src/domain/character/tags';
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const list = text => String(text || '').split(',').map(tag => tag.trim()).filter(Boolean);

test('the rules name every slot, the six sizes, and what 외형 is left for', () => {
  const rules = api.bodySlotRules(), command = api.commandBodySlotRules();
  for (const key of api.BODY_LOOK_FIELDS) { assert.ok(rules.includes(key), 'rules: ' + key); assert.ok(command.includes(key), 'command: ' + key); }
  for (const size of api.BREAST_SIZES) { assert.ok(rules.includes(size), size); assert.ok(command.includes(size), size); }
  assert.match(rules, /appearance now holds only gender, skin, build and species/);
  assert.match(command, /breast_size is replaced, never a delta/);
  assert.equal(api.BODY_SLOT_NAMES, 'face, breast_size, upper_body, lower_body, hands, shoes, nude_upper, nude_lower');
});

test('a reply that wrote a body into 외형 is put right: each tag to the slot it belongs to', () => {
  const settled = api.settleBodyLooks({ name: '하린', appearance: 'girl, pale skin, slender, elf, large breasts, freckles, 2::mole under eye::, wings, abs, thick thighs, fox tail, pointy ears, something new',
    attire: 'white shirt, black gloves, necklace, hat, ring', bottoms: 'black skirt, pantyhose, brown boots, white socks', accessories: 'katana' });
  assert.deepEqual(list(settled.appearance), ['girl', 'pale skin', 'slender', 'elf', 'pointy ears', 'something new'], 'skin, build, species and what is not known stay');
  assert.equal(settled.breast_size, 'large breasts');
  assert.deepEqual(list(settled.face), ['freckles', '2::mole under eye::']);
  assert.deepEqual(list(settled.upper_body), ['wings', 'abs']);
  assert.deepEqual(list(settled.lower_body), ['thick thighs', 'fox tail']);
  assert.deepEqual(list(settled.hands), ['black gloves', 'ring']);
  assert.deepEqual(list(settled.shoes), ['brown boots', 'white socks']);
  assert.deepEqual(list(settled.attire), ['white shirt', 'necklace', 'hat']);
  assert.deepEqual(list(settled.bottoms), ['black skirt', 'pantyhose']);
  assert.equal(settled.accessories, 'katana');
  assert.equal(settled.name, '하린');
});

test('what a model did put in the slots is kept and added to; a size already chosen stays', () => {
  const settled = api.settleBodyLooks({ appearance: 'girl, small breasts, freckles', face: 'fangs', breast_size: 'huge breasts', hands: 'red nails', attire: 'gloves' });
  assert.equal(settled.breast_size, 'huge breasts', 'the slot says it; the stray size tag in 외형 just goes');
  assert.deepEqual(list(settled.face), ['fangs', 'freckles']);
  assert.deepEqual(list(settled.hands), ['red nails', 'gloves']);
  assert.equal(settled.appearance, 'girl');
  assert.equal(api.settleBodyLooks({ appearance: 'boy', breast_size: '[base]' }).breast_size, '[base]', "a costume's inherit mark");
  assert.equal(api.settleBodyLooks({ breast_size: 'enormous' }).breast_size, '', 'model output still requires a known size');
  // Nothing to move: the record as it was, no empty slots invented.
  const plain = api.settleBodyLooks({ name: 'A', appearance: 'boy, tan skin', attire: 'shirt' });
  assert.deepEqual(plain, { name: 'A', appearance: 'boy, tan skin', attire: 'shirt' });
  assert.deepEqual(api.settleBodyLooks({ name: 'B' }), { name: 'B' });
  // What is shown only exposed has its own rule in the caption, and stays where that rule reads it.
  assert.deepEqual(list(api.settleBodyLooks({ appearance: 'girl, pussy juice, large penis, inverted nipples, pubic hair' }).appearance), ['girl', 'pussy juice', 'large penis', 'inverted nipples', 'pubic hair']);
  // A costume's `[base]` is nothing worn.
  assert.equal(api.settleBodyLooks({ attire: '[base], gloves' }).attire, '[base]');
});

test('a body kept in its slots is a filled look, and is in the character\'s tag line', () => {
  assert.equal(api.characterHasAppearance({ name: 'A', appearance: 'girl' }), false, 'gender alone is not a look');
  assert.equal(api.characterHasAppearance({ name: 'A', appearance: 'girl', breast_size: 'large breasts' }), true);
  assert.equal(api.characterHasAppearance({ name: 'A', appearance: 'girl', face: 'freckles' }), true);
  assert.equal(api.characterHasAppearance({ name: 'A', appearance: 'girl', hands: 'gloves' }), false, 'what is worn is not who they are');
  const tags = api.fullTags({ name: 'A', appearance: 'girl', face: 'freckles', breast_size: 'large', upper_body: 'wings', lower_body: 'tail', hands: 'gloves', shoes: 'boots', nude_upper: 'stomach tattoo', attire: 'shirt' });
  assert.deepEqual(list(tags), ['girl', 'freckles', 'large breasts', 'wings', 'tail', 'gloves', 'boots', 'shirt']);
  assert.equal(api.fullTags({ name: 'A', appearance: 'girl', attire: 'shirt' }), 'girl, shirt', 'no slots: as before');
});

test('명령수정 sees the slots and writes them: deltas for the text ones, a replaced size', () => {
  const rec = { id: 'harin', name: '하린', gender: 'girl', appearance: 'girl, pale skin', face: 'freckles', breast_size: 'small breasts', hands: 'black gloves', attire: 'shirt', bottoms: 'skirt' };
  const snap = api.characterCommandSnapshot(rec);
  for (const key of api.BODY_LOOK_FIELDS) assert.ok(key in snap, key + ' is in the snapshot');
  assert.equal(snap.face, 'freckles'); assert.equal(snap.breast_size, 'small breasts'); assert.equal(snap.shoes, '');
  const next = api.applyCharacterCommandDeltas(rec, { face: { add: ['mole under eye'], remove: ['freckles'] }, breast_size: 'Large', lower_body: { add: 'fox tail' },
    hands: { remove: ['black gloves'], add: ['red nails'] }, shoes: 'brown boots', nude_upper: { add: ['stomach tattoo'] } });
  assert.equal(next.face, 'mole under eye');
  assert.equal(next.breast_size, 'large breasts');
  assert.equal(next.lower_body, 'fox tail');
  assert.equal(next.hands, 'red nails');
  assert.equal(next.shoes, 'brown boots');
  assert.equal(next.nude_upper, 'stomach tattoo');
  assert.equal(next.appearance, 'girl, pale skin', 'what was not named is as it was');
  assert.equal(next.costumes[0].face, 'mole under eye', 'the costume worn carries it too');
  // The size is one of six, or "" to clear; another word changes nothing.
  assert.equal(api.applyCharacterCommandDeltas(rec, { breast_size: '' }).breast_size, '');
  assert.equal(api.applyCharacterCommandDeltas(rec, { breast_size: 'enormous' }).breast_size, 'small breasts');
  assert.equal(api.applyCharacterCommandDeltas(rec, {}).breast_size, 'small breasts');
  // A costume's own slots, by name.
  const dressed = { ...rec, costumes: [{ name: 'default', attire: 'shirt' }, { name: 'gown', attire: 'gown' }] };
  const gown = api.applyCharacterCommandDeltas(dressed, { costumes: [{ name: 'gown', hands: { add: ['white gloves'] }, breast_size: 'huge breasts' }] });
  assert.equal(gown.costumes[1].hands, 'black gloves, white gloves', 'added to what the costume inherits, as with any look field');
  assert.equal(gown.costumes[1].breast_size, 'huge breasts');
  assert.equal(gown.hands, 'black gloves', 'the default costume is untouched');
  // The log names the slots in Korean.
  const log = api.formatCommandDeltaLog({ face: { add: ['mole under eye'], remove: ['freckles'] }, breast_size: 'large breasts', hands: { add: ['red nails'] }, nude_lower: { add: ['thigh tattoo'] } });
  for (const line of ['얼굴 특징  + mole under eye', '얼굴 특징  − freckles', '가슴  → large breasts', '손  + red nails', '하체·벗었을 때만  + thigh tattoo']) assert.ok(log.includes(line), line + '\n' + log);
  assert.ok(api.formatCommandDeltaLog({ breast_size: '' }).includes('가슴  → 지정 안 함'));
});

test('eye colour and eye shape are not face marks: they stay where the 눈 slot reads them', () => {
  const settled = api.settleBodyLooks({ appearance: '1girl, long silver hair, violet eyes, red-eyed, long eyelashes, heart-shaped pupils, tsurime, mole under eye, freckles' });
  assert.deepEqual(list(settled.appearance), ['1girl', 'long silver hair', 'violet eyes', 'red-eyed', 'long eyelashes', 'heart-shaped pupils', 'tsurime']);
  assert.deepEqual(list(settled.face), ['mole under eye', 'freckles']);
  assert.deepEqual(api.settleBodyLooks({ appearance: '1girl, long silver hair, violet eyes' }), { appearance: '1girl, long silver hair, violet eyes' });
});

test('legwear covering the feet stays in both fields on character and costume intake', () => {
  const fields = { bottoms:'skirt, white kneehighs', shoes:'white kneehighs, boots' };
  assert.deepEqual(api.settleBodyLooks(fields), fields);
  for (const rules of [api.bodySlotRules(),api.commandBodySlotRules()]) assert.match(rules,/both fields/);
});
