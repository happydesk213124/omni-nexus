import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

// 구도에 맞는 태그만 (`characters[].frame`): the tagger names how much of a person a shot shows, and only the saved looks
// of what is in frame are sent. Visible POV parts take a slot but do not add a person.
const built = await build({ stdin: { contents: `
  export * from './src/domain/character/frame.ts';
  export { advanceLayer, underwearPrompt, underwearLabel, parseUnderwear } from './src/domain/character/underwear.ts';
  export * from './src/domain/character/frame-rules.ts';
  export { buildV4Prompt } from './src/providers/nai/payload.ts';
  export * from './src/domain/character/pov-hands.ts';
  export { composeCharacterCaptionTags } from './src/domain/character/tags.ts';
  export { composeComicSlotCaption } from './src/domain/comic/caption.ts';
  export { parseComicPages, comicSlotToCharacter, attachInlineComicPages } from './src/domain/comic/page.ts';
  export { migrateSettings } from './src/config/schema.ts';
  export { buildGenerationForShot, buildComicGenerationForShot } from './src/services/generation.ts';
  export { getConfig, setConfig } from './src/services/context.ts';
  export { taggerRules } from './src/services/tagger.ts';
  export { actNeeds } from './src/domain/character/act-tags.ts';
  export { applyTagRules, TAG_RULES_DEFAULT } from './src/domain/tagging/tag-rules.ts';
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
  assert.equal(parts('pov'), '', 'pov alone: no visible body');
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

const upperCue = 'upperbody, 2::close-up, face focus::';
test('cowboy keeps outfit filtering without a default camera tag in illustrations and comics', async () => {
  const before = api.getConfig();
  const slot = { name: woman.name, frame: 'cowboy', action: 'waving' };
  try {
    const card = api.migrateSettings({card:{frame_tags:true, frame_edits:[{name:'cowboy', eyes:false}]}}).card;
    api.setConfig({...before, card});
    const shot = await api.buildGenerationForShot({shot:{kind:'illustration',characters:[slot]}, roster:[woman]});
    for (const text of [shot.captions[0].prompt, api.composeComicSlotCaption(woman,slot,card)]) {
      assert.ok(has(text,'silver hair','white shirt','black skirt','waving'),text);
      assert.ok(hasNone(text,'cowboy shot','boots','red eyes'),text);
    }
    assert.equal(api.framingTags(api.frameOf('cowboy, back')), 'from behind');
    const custom = api.migrateSettings({card:{frame_edits:[{name:'cowboy',tags:'1.2::cowboy shot::'}]}}).card;
    assert.match(api.composeComicSlotCaption(woman,slot,custom), /1\.2::cowboy shot::/);
  } finally { api.setConfig(before); }
});
test('saved frame overrides keep deliberate blanks, filter legacy looks and leave explicit actions alone',async()=>{
  const before=api.getConfig();
  const card=api.migrateSettings({card:{frame_edits:[
    {name:'upper',tags:upperCue,hairColor:false,eyes:false,breast:false,bottomHalf:false,bottomOff:false,male:false,top:true},
    {name:'chest',tags:''},{name:'hands',tags:'close-up, hand focus'}, {name:'bad',tags:'discard'},
  ]}}).card;
  assert.deepEqual(structuredClone(card.frame_edits),[
    {name:'upper',hairColor:false,eyes:false,breast:false,bottomHalf:false,bottomOff:false,male:false},{name:'chest',tags:''},
  ]);
  const legacy={...woman,appearance:'girl, silver hair, red eyes, freckles, large breasts'};
  const text=caption(legacy,{frame:'upperbody',wear_state:'bottom_half'},card);
  assert.ok(has(text,'freckles','long hair','white shirt') && hasNone(text,'silver hair','red eyes','large breasts','partially bottomless'),text);
  const full=caption(legacy,{frame:'full'},{frame_edits:[{name:'full',hairColor:false,breast:false}]});
  assert.ok(has(full,'red eyes','freckles') && hasNone(full,'silver hair','large breasts'),full);
  const off=caption(man,{frame:'upper',wear_state:'bottomless',action:'legs apart'},card);
  assert.ok(has(off,'legs apart') && hasNone(off,'bottomless','penis'),off);
  try{
    api.setConfig({...before,card:{...before.card,frame_tags:false,comic_gen:false,frame_edits:[{name:'full',tags:'custom crop'}]}});
    const gen=await api.buildGenerationForShot({shot:{kind:'illustration',characters:[{name:woman.name,frame:'upper'}]},roster:[woman]});
    assert.doesNotMatch(gen.captions[0].prompt,/custom crop|tight crop-shot|upperbody|face focus/);
  }finally{api.setConfig(before)}
});
test('frame edits customize each caption independently without touching Lite, minors or the stored roster', async () => {
  const before=api.getConfig();
  const roster=[{...woman,breast_size:'medium breasts'}], original=structuredClone(roster);
  const edits=[{name:'upper',tags:'1.7::portrait, close-up::',hairColor:false,eyes:false,breast:false,top:false,lowerBody:true,lowerActs:false},
    {name:'chest',tags:'',hairStyle:false,bottom:true,face:true}];
  const slot={name:woman.name,frame:'upper body',action:'legs apart'};
  const plan=()=>api.buildGenerationForShot({shot:{kind:'illustration',characters:[slot]},roster});
  try {
    api.setConfig({...before,card:{...before.card,frame_edits:edits,frame_tags:true}});
    const shot={kind:'comic',comic_page:{cuts:[{base:'office',characters:[{...slot}]},{base:'outside',characters:[{...slot,frame:'chest'}]}]}};
    api.attachInlineComicPages([shot]);
    const comic=await api.buildComicGenerationForShot({shot,roster});
    for(const text of [(await plan()).captions[0].prompt,comic.captions[0].prompt]){
      assert.ok(text.includes(edits[0].tags),text);
      assert.ok(has(text,'thick thighs','long hair','black skirt'),text);
      assert.ok(hasNone(text,'upperbody','silver hair','red eyes','medium breasts','white shirt','legs apart','boots'),text);
    }
    const chest=comic.captions[1].prompt;
    assert.ok(has(chest,'silver hair','black skirt','freckles') && hasNone(chest,'chest focus','ponytail','red eyes'),chest);
    for(const extra of [{lite_mode:true},{beside_minor:true}]) {
      assert.doesNotMatch(api.composeComicSlotCaption(woman,slot,{frame_edits:edits,...extra}),/1\.7::portrait/);
    }
    const reset=api.composeComicSlotCaption(woman,slot,{frame_edits:[]});
    assert.ok(reset.includes(upperCue) && has(reset,'white shirt','silver hair'),reset);
    assert.deepEqual(roster,original);
  }finally{api.setConfig(before)}
});
test('upper keeps lower clothing state and only male auto tags without widening saved looks', () => {
  for (const who of [woman, man]) {
    for (const wear_state of ['bottomless', 'bottom_half']) {
      const upper = caption(who, { frame: 'upper', wear_state });
      assert.equal(api.framingTags(api.frameOf('upper'), upper), upperCue);
      assert.ok(upper.includes(wear_state === 'bottom_half' ? '1.5::partially bottomless::' : '2::bottomless::'), upper);
      assert.ok(hasNone(upper, 'thighs', 'tail', 'pussy', 'anus', 'boots', 'sneakers'), upper);
      assert.equal(holds(upper, 'huge penis'), who === man, upper);
      assert.equal(holds(upper, who === man ? 'jeans' : 'skirt'), wear_state === 'bottom_half', upper);
      for (const frame of ['only upper', 'face']) {
        const cropped = caption(who, { frame, wear_state });
        assert.ok(hasNone(cropped, 'bottomless', 'skirt', 'jeans', 'nsfw'), cropped);
      }
    }
  }
  assert.ok(hasNone(caption(woman, {frame:'face',wear_state:'topless'}),'topless','nipples'));
});

test('upper preserves explicit tags and lower actions in illustration and comic generation', async () => {
  const characters = [
    { name:woman.name, frame:'upper body', wear_state:'bottom_half', action:'2::pussy::, legs apart', mutual:'sex' },
    { name:man.name, frame:'upperbody', wear_state:'bottomless', action:'kneeling' },
  ];
  const roster = [woman,man];
  const comic = {kind:'comic',comic_page:{cuts:[{base:'office, legs apart',characters:structuredClone(characters)}]}};
  api.attachInlineComicPages([comic]);
  for (const plan of [await api.buildGenerationForShot({shot:{kind:'illustration',characters,action:'legs apart'},roster}),
    await api.buildComicGenerationForShot({shot:comic,roster})]) {
    const [first,second] = plan.captions.map(c=>c.prompt);
    assert.ok(first.includes(upperCue) && second.includes(upperCue), [first,second].join(' / '));
    assert.ok(has(first,'legs apart','mutual#sex','black skirt','partially bottomless'),first);
    assert.ok(first.includes('2::pussy::') && first.match(/pussy/g).length === 1,first);
    assert.ok(has(second,'huge penis','bottomless') && hasNone(second,'jeans'),second);
    assert.ok(holds(plan.meta.setup,'legs apart'),plan.meta.setup);
  }
  assert.ok(hasNone(caption(woman,{frame:'upper',wear_state:'completely'}),'pussy'));
  assert.ok(has(caption(woman,{frame:'cowboy',wear_state:'bottomless'}),'pussy'));
  assert.equal(api.framingTags(api.frameOf('upper, back')).includes('face focus'),false);
});

test('a framing sends the saved looks of what it shows, and nothing of the rest', () => {
  const shot = frame => caption(woman, { action: 'arms crossed', expression: 'smile', frame });
  const chest = shot('chest');
  assert.ok(has(chest, 'girl', 'pale skin', 'slender', 'large breasts', 'white shirt', 'black jacket', 'necklace', 'arms crossed', 'silver hair', 'long hair', 'ponytail'), chest);
  assert.ok(hasNone(chest, 'red eyes', 'freckles', 'smile', 'thighs', 'tail', 'skirt', 'pantyhose', 'boots', 'gloves', 'glasses', 'hat'), chest);
  assert.ok(has(chest, '24yo', '165cm'), 'height and age go with a body');
  // A face sends the top too (its shoulders show: without it they were drawn bare), and of the body nothing more:
  // the tagger's face as face focus does.
  const face = shot('face');
  assert.ok(has(face, 'silver hair', 'ponytail', 'red eyes', 'freckles', 'smile', 'glasses', 'hat', 'pale skin', 'white shirt', 'black jacket'), face);
  assert.ok(hasNone(face, 'large breasts', 'skirt', 'boots', 'gloves', 'thighs'), face);
  const focus = shot('face focus');
  assert.ok(has(focus, 'silver hair', 'red eyes', 'smile', 'glasses', 'white shirt', 'black jacket'), focus);
  assert.ok(hasNone(focus, 'large breasts', 'skirt', 'boots', 'gloves', 'thighs'), focus);
  // A portrait and an upper body shot send what a cowboy shot sends: everything but the feet.
  const upper = shot('upper');
  assert.ok(has(upper, 'silver hair', 'red eyes', 'large breasts', 'white shirt', 'gloves', 'glasses', 'hat', 'smile'), upper);
  assert.ok(has(upper, 'black skirt', 'pantyhose') && hasNone(upper, 'boots', 'thighs', 'tail'), upper);
  const tight = shot('only upper');
  assert.ok(has(tight, 'white shirt', 'red eyes', 'gloves') && hasNone(tight, 'skirt', 'pantyhose', 'boots', 'thighs', 'tail'), tight);
  assert.equal(api.framingTags(api.frameOf('only upper')), '2::upper body of frame::');
  assert.equal(api.framingTags(api.frameOf('upper')), upperCue);
  assert.equal(api.framingTags(api.frameOf('hair')), 'close-up, hair focus');
  for (const wide of ['portrait', 'upper body shot']) {
    const text = shot(wide);
    assert.ok(has(text, 'silver hair', 'red eyes', 'large breasts', 'white shirt', 'gloves', 'glasses', 'hat', 'smile', 'black skirt', 'pantyhose', 'thick thighs', 'fox tail', 'arms crossed'), `${wide}: ${text}`);
    assert.ok(hasNone(text, 'boots'), `${wide}: ${text}`);
  }
  const lower = shot('lower');
  assert.ok(has(lower, 'thick thighs', 'fox tail', 'black skirt', 'pantyhose', 'brown boots', 'pale skin'), lower);
  assert.ok(tags(lower).includes('white shirt'), lower);
  assert.ok(hasNone(lower, 'silver hair', 'red eyes', 'large breasts', 'gloves', 'smile', 'glasses'), lower);
  const feet = shot('feet');
  assert.ok(has(feet, 'brown boots', 'pale skin'), feet);
  assert.ok(hasNone(feet, 'skirt', 'pantyhose', 'silver hair', 'white shirt', '24yo', '165cm', 'thighs'), feet);
  const hands = shot('hands');
  assert.ok(has(hands, 'black gloves', 'pale skin', 'arms crossed'), hands);
  assert.ok(hasNone(hands, 'white shirt', 'silver hair', 'red eyes', 'skirt', '24yo', '165cm', 'large breasts'), hands);
  // From behind: the hair is there, the face is not.
  const back = shot('upper, back');
  assert.ok(has(back, 'silver hair', 'ponytail', 'large breasts', 'white shirt', 'hat'), back);
  assert.ok(hasNone(back, 'red eyes', 'freckles', 'smile', 'glasses'), back);
  const fullBack = shot('full, back');
  assert.ok(has(fullBack, 'silver hair', 'black skirt', 'brown boots', 'thick thighs'), fullBack);
  assert.ok(hasNone(fullBack, 'red eyes', 'freckles', 'smile'), fullBack);
  // Only props selected for the shot are sent.
  assert.ok(has(caption(woman, { frame: 'face', accessories: 'katana' }), 'katana'));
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
  for (const frame of ['hands', 'feet']) assert.ok(hasNone(nude(frame), 'nsfw', 'nipples', 'pussy', 'breasts out', 'nude'), frame);
  assert.ok(hasNone(nude('face'), 'nsfw', 'nipples', 'pussy', 'nude'));
  assert.ok(hasNone(caption(woman, { wear_state: 'topless', frame: 'lower' }), 'topless', 'nipples'));
  assert.ok(has(caption(woman, { wear_state: 'topless', frame: 'upper' }), 'topless', 'nipples'));
  assert.ok(hasNone(caption(woman, { wear_state: 'bottomless', frame: 'chest' }), 'bottomless', 'pussy'));
  assert.ok(has(caption(man, { wear_state: 'completely', frame: 'lower' }), 'completely nude', 'huge penis'));
  assert.ok(hasNone(caption(man, { wear_state: 'completely', frame: 'chest' }), 'penis'));
  assert.ok(has(caption(man, { wear_state: 'completely', frame: 'chest' }), 'completely nude'));
});

// (Someone under 18: tests/underage-guard.test.mjs, every path in one place.)
test('the viewpoint person: what of them goes into the main prompt, read against what the shot shows of them', () => {
  assert.equal(api.isViewpoint({ frame: 'hands, pov' }), true);
  assert.equal(api.isViewpoint({ pov: 'none' }), true);
  assert.equal(api.isViewpoint({ frame: 'upper' }), false);
  assert.equal(api.isViewpoint({}), false);
  const main = api.viewpointMainTags(man, { name: '준', frame: 'hands, pov', action: 'pov hands, source#headpat, smile, standing, looking down', source: 'grab' });
  assert.equal(tags(main).join('|'), 'only boy\'s muscular hands with wristwatch pov|headpat|grab|1.5::disembodied hands::', 'their hands, bound to what is on them, and what the hands do: no face, no posture');
  assert.ok(hasNone(main, 'penis', 'blue shirt', 'black hair', 'tan skin', 'jeans', '#'), main);
  assert.ok(!tags(main).includes('boy'), 'no person of them: boy only says whose hands');
  // Between the legs only when the shot says it is in the picture, at the saved size.
  assert.ok(hasNone(api.viewpointMainTags(man, { name: '준', frame: 'hands, pov', action: 'pov hands, penis' }), 'penis'));
  assert.ok(has(api.viewpointMainTags(man, { name: '준', pov: 'penis' }), 'huge penis'));
  assert.ok(hasNone(api.viewpointMainTags(man, { name: '준', frame: 'lower, pov' }), 'penis'), 'looking down at themselves is not yet an exposed one');
  assert.ok(hasNone(api.viewpointMainTags(man, { name: '준', frame: 'lower, pov' }), 'pov hands'), 'no hands in a frame without them');
  assert.equal(tags(api.viewpointMainTags(man, { name: '준', frame: 'hands, pov', action: 'penis' })).filter(tag => tag.includes('penis')).length, 0);
  // The older list names them too: their hands, and nothing of the clothes it lists (the main prompt is everyone's).
  assert.equal(tags(api.viewpointMainTags(man, { name: '준', pov: 'attire, bottoms', action: 'pov hands' })).join('|'), 'only boy\'s muscular hands with wristwatch pov');
});

test('the viewpoint person\'s hands, legs and feet are each one tag, with what is worn there and whose they are', () => {
  const her = { ...woman, hands: 'red nails' };
  const pov = (who, shot) => tags(api.viewpointMainTags(who, { name: who.name, ...shot }));
  // Said apart, a watch is a tag of the whole picture and the other person wears it: bound into the hands' tag it is theirs.
  assert.deepEqual(pov(her, { frame: 'hands, pov' }), ['only girl\'s slender hands with red nails black gloves pov', '1.5::disembodied hands::']);
  assert.deepEqual(pov({ name: '빈손', gender: 'boy' }, { frame: 'hands, pov' }), ["only boy's hands pov", '1.5::disembodied hands::'], 'known gender even with bare hands');
  assert.deepEqual(pov({ name: '모름' }, { frame: 'hands, pov' }), ['only hands pov', '1.5::disembodied hands::'], 'no gender known');
  assert.deepEqual(pov(her, { frame: 'hands, pov', action: 'pov hands, headpat' }), ['only girl\'s slender hands with red nails black gloves pov', 'headpat', '1.5::disembodied hands::'], 'the tagger\'s own pov hands is said once');
  // Someone at their feet: the feet and what is on them, nothing else of them.
  assert.deepEqual(pov(her, { frame: 'feet, pov' }), ['only girl\'s slender feet in brown boots pov', '1.5::disembodied feet::']);
  assert.deepEqual(pov(her, { frame: 'lower, pov' }), ['girl\'s slender legs in black skirt pantyhose pov', 'girl\'s feet in brown boots pov']);
  assert.deepEqual(pov(her, { frame: 'thighs, pov' }), ['only girl\'s slender thighs in black skirt pantyhose pov']);
  assert.deepEqual(pov(man, { frame: 'hands, feet, pov' }), ['only boy\'s muscular hands with wristwatch and feet in sneakers pov', '1.5::disembodied hands::', '1.5::disembodied feet::']);
  // A costume of another gender is drawn as that gender; the shot's own bottoms win; a weight and underscores come off.
  assert.deepEqual(pov({ ...man, bottoms: '1.2::white_socks::, loafers' }, { frame: 'feet, pov' }), ['only boy\'s muscular feet in white socks loafers pov', '1.5::disembodied feet::']);
  assert.deepEqual(pov(her, { frame: 'feet, pov', bottoms: 'sandals' }), ['only girl\'s slender feet in sandals pov', '1.5::disembodied feet::']);
  // Undressed: a bared half wears nothing, and with nothing on the feet are still hers.
  assert.deepEqual(pov(her, { frame: 'lower, pov', wear_state: 'completely' }), ['girl\'s slender completely nude legs pov', 'girl\'s feet pov']);
  assert.deepEqual(pov(her, { frame: 'lower, pov', wear_state: 'bottomless' }), ['girl\'s slender bottomless legs pov', 'girl\'s feet in brown boots pov']);
  const kisser = { ...her, face: 'red lips, freckles', accessories: 'red lipstick' };
  assert.equal(api.frameOf('pov tongue').names[0], 'tongue');
  assert.equal(api.frameOf('tongue').names[0], 'mouth');
  assert.deepEqual(pov(kisser, { frame: 'tongue, pov' }), ['pov', '2::disembodied tongue::']);
  assert.deepEqual(pov(kisser, { frame: 'mouth, pov', action: 'kiss' }), ['pov', 'kiss', '2::disembodied mouth::']);
  assert.deepEqual(pov(kisser, { frame: 'mouth, pov', source: 'licking' }), ['pov', 'licking', '2::disembodied mouth::']);
  assert.deepEqual(pov(kisser, { frame: 'mouth, pov', action: 'french kiss' }), ['pov', 'french kiss', '2::disembodied mouth::']);
  assert.ok(hasNone(api.viewpointMainTags(kisser, { frame: 'mouth, pov', target: 'licking' }), 'tongue','lips','lipstick'));
  assert.ok(hasNone(api.viewpointMainTags(kisser, { frame: 'hands, pov', action: 'licking' }), 'tongue','lips'));
  // Only a frame written shows the legs: hips added for an act, or a close-up of the crotch, are no legs.
  assert.ok(hasNone(api.viewpointMainTags(man, { name: '준', frame: 'hands, pov', action: 'penis' }), 'legs', 'jeans'));
  assert.equal(api.viewpointMainTags(man, { name: '준', frame: 'crotch, pov' }), 'only muscular boy\'s crotch in jeans pov');
});

test('isolated POV limbs carry the viewer build and gender without inventing missing traits', () => {
  const viewer = { gender:'boy', appearance:'slender, black hair, blue eyes' };
  for (const part of ['hands','legs','feet']) {
    assert.equal(api.viewpointMainTags(viewer,{frame:part+', pov'}), "only boy's slender " + part + " pov, 1.5::disembodied " + part + "::");
  }
  assert.equal(api.viewpointMainTags(viewer,{frame:'torso, pov'}), "boy's slender torso pov");
  assert.equal(api.viewpointMainTags(viewer,{frame:'legs, feet, pov'}), "only boy's slender legs and feet pov, 1.5::disembodied legs::, 1.5::disembodied feet::");
  assert.equal(api.viewpointMainTags(viewer,{frame:'penis, feet, pov'}), "only boy's penis and slender feet pov, 1.5::disembodied feet::, 2::disembodied penis::");
  assert.equal(api.viewpointMainTags({appearance:'slender'},{frame:'hands, pov'}), 'only slender hands pov, 1.5::disembodied hands::');
  assert.equal(api.viewpointMainTags(viewer,{frame:'hands, legs, feet, pov'}), "only boy's slender hands and legs and feet pov, 1.5::disembodied hands::, 1.5::disembodied legs::, 1.5::disembodied feet::");
});

test('visible POV parts share one phrase after a single CHAR-only POV cue in illustration and comic', async () => {
  const initial = api.getConfig();
  const viewer = { ...man, attire:'shirt', bottoms:'jeans', hands:'long fingers', lower_body:'slim legs' };
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,pov_mode:true}});
    for (const [frame, phrase, ...isolated] of [
      ['mouth, pov','pov','mouth'], ['hands, mouth, pov','hands with long fingers pov','hands','mouth'],
      ['pov tongue','pov','tongue'], ['hands, tongue, pov','hands with long fingers pov','hands','tongue'],
      ['penis, tongue, pov','only huge penis pov','penis','tongue'],
      ['pov hands and penis and tongue','hands with long fingers and huge penis pov','hands','penis','tongue'],
      ['hands, legs, pov','hands with long fingers and bare slim legs pov','hands','legs'],
      ['crotch, penis, pov','only huge penis pov'],
      ['only hands pov','only boy\'s muscular hands with long fingers pov','hands'],
      ['hands, penis, pov','only boy\'s muscular hands with long fingers and huge penis pov','hands','penis'],
      ['only penis, pov','only huge penis pov','penis'], ['legs, pov','only boy\'s muscular bare slim legs pov','legs'],
      ['feet, pov','only boy\'s muscular feet pov','feet'], ['pov','pov']
    ]) {
      const characters = [{name:viewer.name,frame,wear_state:'completely'}, {name:woman.name,frame:'face'}];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'office, pov, side light',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      const roster = [viewer,woman];
      for (const plan of [await api.buildGenerationForShot({shot:{camera:'pov, side light',characters},roster}),
        await api.buildComicGenerationForShot({shot:comic,roster})]) {
        assert.equal(plan.captions.length,frame === 'pov' ? 1 : 2);
        assert.doesNotMatch(plan.main,/\bpov\b|disembodied/i);
        assert.match(plan.main,/side light/);
        if(frame === 'pov') continue;
        const caption=plan.captions[1].prompt;
        assert.doesNotMatch(caption,/head out of frame|(?:^|, )boy(?:,|$)/);
        assert.deepEqual(caption.match(/[\d.]+::disembodied \w+::/g) || [],isolated.map(part => (['hands','legs','feet'].includes(part) ? '1.5' : '2')+'::disembodied '+part+'::'),caption);
        assert.match(caption,/^pov, /);
        assert.equal(tags(caption).filter(tag=>tag==='pov').length,1,caption);
        assert.ok(caption.includes(phrase), caption);
        assert.equal(tags(caption).filter(t=>/^2::only .+ pov::$/.test(t)).length,phrase==='pov'?0:1,caption);
        assert.equal((caption.match(/\bhuge penis\b/g) || []).length,frame.includes('penis') ? 1 : 0,caption);
        assert.doesNotMatch(caption,/jeans|nude|shirt|torso/);
      }
    }
  } finally { api.setConfig(initial); }
});

test('POV weight follows the single only…pov tag, not camera, actions or wide POV, across panels', async () => {
  const before=api.getConfig(), roster=[man,woman];
  const actors=frame=>[{name:woman.name,frame:'face'},{name:man.name,frame,action:'waving'}];
  try {
    for (const weight of [1,1.7]) {
      api.setConfig({...before,card:{...before.card,pov_weight:weight,frame_tags:true}});
      const comic={kind:'comic',comic_page:{cuts:['hands, pov','torso, pov'].map(frame=>({base:'park',characters:actors(frame)}))}};
      api.attachInlineComicPages([comic]);
      const still=await api.buildGenerationForShot({shot:{characters:actors('hands, pov')},roster});
      const page=await api.buildComicGenerationForShot({shot:comic,roster});
      const phrase="only boy's muscular hands with wristwatch pov";
      for (const plan of [still,page]) {
        const caption=plan.captions[1].prompt;
        assert.ok(tags(caption).includes(weight===1?phrase:'1.7::'+phrase+'::'),caption);
        assert.ok(tags(caption).includes('pov') && tags(caption).includes('1.5::disembodied hands::'),caption);
        assert.equal(plan.meta.characters[1].prompt,caption);
      }
      assert.match(page.captions[3].prompt,/torso.*pov/);
      assert.doesNotMatch(page.captions[3].prompt,/1\.7::/);
    }
  } finally { api.setConfig(before); }
});

test('POV detail does not trigger bottomless rules until a wider shot of the same person', async () => {
  const before=api.getConfig(), roster=[man,woman];
  try {
    api.setConfig({...before,card:{...before.card,frame_tags:true,pov_mode:true}});
    const actors=frame=>[{name:woman.name,frame:'face'},{name:man.name,frame,wear_state:'bottom_half'}];
    const comic={kind:'comic',comic_page:{cuts:['hands, penis, pov','lower, pov'].map(frame=>({base:'park',characters:actors(frame)}))}};
    api.attachInlineComicPages([comic]);
    const apply=plan=>api.applyTagRules(api.TAG_RULES_DEFAULT,plan.main,plan.captions.map(c=>c.prompt),plan.captions.map(c=>c.ruleContext));
    const still=apply(await api.buildGenerationForShot({shot:{characters:actors('penis, pov')},roster}));
    assert.doesNotMatch(still.main,/bottomless|\bpov\b/);
    assert.match(still.captions[1],/^pov, 2::only huge penis pov::/);
    assert.doesNotMatch(still.captions[1],/bottomless/);
    const page=apply(await api.buildComicGenerationForShot({shot:comic,roster}));
    assert.doesNotMatch(page.captions[1],/bottomless/);
    assert.match(page.captions[3],/partially bottomless/);
    assert.ok(tags(page.captions[3]).includes('bottomless'));
  } finally { api.setConfig(before); }
});

test('POV binds the build to hands and uses the saved size once even with action tags', () => {
  const who = { ...man, attire:'', appearance:'slender', penis_size:'huge penis' };
  const shot = {frame:'hands, penis, pov', action:'penis, huge penis'};
  assert.equal(api.viewpointMainTags(who,shot), "only boy's slender hands and huge penis pov, 1.5::disembodied hands::, 2::disembodied penis::");
  assert.equal(api.viewpointMainTags({...who,penis_size:'long penis, custom detail'},{frame:'penis, pov'}), 'only long penis pov, custom detail, 2::disembodied penis::');
});

test('a torso or pelvis in a POV crop suppresses all isolated-part emphasis', () => {
  for (const crop of ['upper','only upper','torso','body','lower','crotch','groin','hips','ass','belly']) {
    const text = api.viewpointMainTags(man,{frame:crop+', hands, penis, tongue, pov'});
    assert.doesNotMatch(text,/disembodied/,crop);
  }
});

test('paired POV adjusts only the covered layers of this cut, including its conditional tags', async () => {
  const before=api.getConfig();
  const viewer={...man,wear_state:'clothed',underwear_bottom:'gray briefs',underwear:'bottom'};
  const roster=[viewer,woman], original=structuredClone(roster);
  const paired='pov, penis, crotch';
  const draw=(wear_state,underwear,frame=paired,enabled=true)=>api.viewpointMainTags(
    viewer,{frame,wear_state,underwear},{underwear_enabled:enabled});
  const half=draw('bottom_half','bottom_half');
  assert.match(half,/huge penis/);
  assert.match(half,/jeans/);
  assert.match(half,/gray briefs/);
  for(const outer of ['clothed','bottom_half']) for(const inner of ['bottom','bottom_half',undefined]) {
    assert.equal(draw(outer,inner),half);
  }
  assert.equal(draw('clothed','bottom','hands, crotch, penis, pov'),draw('bottom_half','bottom_half','hands, crotch, penis, pov'));
  assert.equal(draw('bottomless','bottom'),draw('bottomless','bottom_half'));
  assert.doesNotMatch(draw('bottomless','bottom'),/jeans/);
  for(const text of [draw('clothed','none'),draw('clothed','bottom',paired,false)]) {
    assert.match(text,/huge penis/);
    assert.match(text,/jeans/);
    assert.doesNotMatch(text,/briefs/);
  }
  assert.doesNotMatch(draw('completely','none'),/jeans|briefs|partially/);
  assert.match(draw('bottom_torn','bottom_torn'),/torn/);
  for(const frame of ['pov, crotch','pov, penis','hands, penis, pov','lower, penis, pov']) {
    assert.doesNotMatch(draw('clothed','bottom',frame),/penis|partially|aside/);
  }
  for(const beside of [true,false]) {
    const text=api.viewpointMainTags(beside?viewer:{...viewer,age:'16'},{frame:paired},{underwear_enabled:true},beside);
    assert.doesNotMatch(text,/penis|partially|aside/);
  }
  try {
    api.setConfig({...before,card:{...before.card,frame_tags:true,pov_mode:true,underwear_enabled:true}});
    const actors=frame=>[{name:woman.name,frame:'face'},{name:viewer.name,frame}];
    const still=await api.buildGenerationForShot({shot:{characters:actors(paired)},roster});
    const comic={kind:'comic',comic_page:{cuts:[paired,'crotch, pov'].map(frame=>({base:'room',characters:actors(frame)}))}};
    api.attachInlineComicPages([comic]);
    const page=await api.buildComicGenerationForShot({shot:comic,roster});
    for(const plan of [still,page]) {
      const first=plan.captions[1];
      assert.match(first.prompt,/huge penis/);
      assert.match(first.prompt,/jeans/);
      assert.match(first.prompt,/gray briefs/);
      assert.equal(first.ruleContext.wear,'bottom_half');
    }
    assert.doesNotMatch(page.captions[3].prompt,/penis|partially|aside/);
    assert.equal(page.captions[3].ruleContext.wear,'clothed');
    assert.deepEqual(roster,original);
  } finally {api.setConfig(before)}
});

test('POV visibility respects clothing and the selected costume', () => {
  const person = {...man, underwear_bottom:'gray briefs', costumes:[
    {name:'default', bottoms:'jeans',penis_size:'huge penis'}, {name:'work',bottoms:'slacks',penis_size:'small penis'}
  ]};
  const draw = (frame,wear_state,underwear) => api.viewpointMainTags(person,
    {frame,wear_state,underwear,costume:'work'}, {underwear_enabled:true});
  assert.match(draw('penis, pov','bottomless','none'), /only small penis pov/);
  assert.doesNotMatch(draw('penis, pov','bottomless','bottom'), /penis/);
  assert.doesNotMatch(draw('hands, penis, pov','bottomless','bottom'), /penis/);
  assert.match(draw('crotch, pov','bottomless','bottom'), /gray briefs/);
  assert.match(draw('crotch, pov','bottom_half','none'), /partially bottomless/);
  for (const frame of ['penis, pov', 'hands, penis, pov', 'upper, penis, pov', 'pov_penis']) {
    assert.doesNotMatch(draw(frame,'bottom_half','none'), /bottomless/, frame);
    assert.doesNotMatch(draw(frame,'bottomless','bottom_half'), /bottomless/, frame);
  }
  assert.match(draw('lower, penis, pov','bottom_half','none'), /partially bottomless/);
  assert.match(draw('crotch, penis, pov','bottom_half','none'), /partially bottomless/);
  assert.match(draw('crotch, pov','bottom_torn','none'), /2::torn bottom::/);
  assert.match(draw('penis, pov','bottomless','bottom_half'), /panties aside/);
  assert.doesNotMatch(draw('penis, pov','clothed','bottom'), /penis/);
  assert.equal(api.viewpointMainTags({...man,penis_size:'custom detail'}, {frame:'only penis pov'}), 'only penis pov, custom detail, 2::disembodied penis::');
  assert.doesNotMatch(api.viewpointMainTags({...man,age:'16'}, {frame:'only penis pov'}), /penis|nude/);
  assert.doesNotMatch(draw('upper, pov','bottom_half','none'), /bottomless|slacks|face focus/);
  assert.doesNotMatch(draw('hands, pov','completely','none'), /nude|penis|legs|slacks/);
  assert.equal(draw('body, pov','completely','none').match(/completely nude/g)?.length,1);
});

test('a cross-section ref contributes only its registered detail to that cut without a slot', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,comic_gen:'on',no_humans_when_no_char:true}});
    const who = {...man, aliases:['Jun'], penis_size:'huge penis, custom detail'};
    const section = {cut_kind:'cross_section',base:'inset, penis',ref:'Jun',characters:[]};
    const build = async (cuts, roster=[who,woman]) => {
      const shot = {kind:'comic',comic_page:{cuts}};
      api.attachInlineComicPages([shot]);
      return api.buildComicGenerationForShot({shot,roster});
    };
    const [page] = api.parseComicPages({pages:[{cuts:[section]}]});
    assert.deepEqual([...page.cuts[0].refs],['Jun']);
    assert.equal(page.slots.length,0);
    for (const characters of [['Jun'], [{name:'Jun'}]]) {
      const cut = {cut_kind:'cross_section', base:'inset', characters};
      const [parsed] = api.parseComicPages({pages:[{cuts:[cut]}]});
      assert.deepEqual([...parsed.cuts[0].refs],['Jun']);
      assert.equal(parsed.slots.length,0);
      const fromName = await build([cut]);
      assert.equal(fromName.captions.length,0);
      assert.match(fromName.meta.setup,/huge penis, custom detail/);
    }
    const [legacy] = api.parseComicPages({pages:[{cuts:[{cut_kind:'cross_section',base:'inset',characters:[{name:'Jun',action:'standing'}]}]}]});
    assert.equal(legacy.slots.length,1);
    assert.equal(legacy.cuts[0].refs,undefined);
    const empty = await build([{cut_kind:'cross_section',base:'inset',characters:[]}]);
    assert.doesNotMatch(empty.meta.setup,/penis|custom detail/);
    const pair = {cut_kind:'cross_section',base:'inset',characters:[{name:woman.name},{name:'Jun'}]};
    const two = await build([pair]);
    assert.equal(two.captions.length,0);
    assert.match(two.meta.setup,/huge penis, custom detail/);
    const ambiguous = await build([pair],[who,{...woman,penis_size:'small penis'}]);
    assert.doesNotMatch(ambiguous.meta.setup,/penis|custom detail/);
    const only = await build([section]);
    assert.equal(only.captions.length,0);
    assert.equal(only.meta.characters.length,0);
    assert.match(only.main,/inset, penis, huge penis, custom detail/);
    assert.doesNotMatch(only.main,/Jun|준|black hair|muscular|blue shirt|no humans/);
    const normal = {cut_kind:'normal',base:'office',characters:[{name:woman.name,frame:'face'}]};
    const full = await build([{cut_kind:'cross_section',base:'inset',characters:[{name:'Jun'}]}, {...normal,characters:Array(6).fill(normal.characters[0])}]);
    assert.equal(full.captions.length,6);
    assert.equal(full.meta.setup.match(/custom detail/g)?.length,1);
    assert.doesNotMatch(full.meta.setup.split('cut 2')[1],/huge penis|custom detail/);
    for (const cut of [{...section,ref:'unknown'},{...section,ref:''},{...normal,ref:'Jun'},{...section,cut_kind:'object'}]) {
      assert.doesNotMatch((await build([cut])).main,/custom detail|huge penis/);
    }
    const minor = await build([pair],[woman,{...who,age:'16'}]);
    assert.equal(minor.minor,true);
    assert.doesNotMatch(minor.main,/penis|custom detail/);
    const changed = await build([{...normal,characters:[{name:man.name,costume:'work',frame:'face'}]},section],
      [{...who,costumes:[{name:'default',penis_size:'huge penis'},{name:'work',penis_size:'small penis'}]}]);
    assert.match(changed.meta.setup,/inset, small penis/);
    assert.doesNotMatch(changed.meta.setup,/huge penis/);
  } finally { api.setConfig(initial); }
});

test('an item or a landscape alone has neither a character caption nor an automatic no humans tag', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({ ...initial, card: { ...initial.card, comic_gen: 'on', no_humans_when_no_char: true } });
    for (const [cut_kind, base] of [['object', 'paper talisman, red ink'], ['background', 'empty street']]) {
      const [page] = api.parseComicPages({pages: [{cuts: [{cut_kind, base, characters: [{name: '하린'}]}]}]});
      const plan = await api.buildComicGenerationForShot({shot: {kind: 'comic', comic_page: page, characters: page.slots}, roster: [woman]});
      assert.equal(plan.meta.characters.length, 0);
      assert.ok(plan.main.includes(base), plan.main);
      assert.doesNotMatch(plan.main, /no humans|silver hair/);
    }
  } finally { api.setConfig(initial); }
});

test('POV clothes and states stay on visible parts, while face-only uses a plain nude hint', () => {
  const pov = (frame, wear_state) => api.viewpointMainTags(man, { name: man.name, frame, wear_state });
  const upper = pov('upper, pov', 'clothed');
  assert.ok(has(upper, 'boy\'s torso in blue shirt pov', 'boy\'s waist in jeans pov', 'boy\'s muscular hands with wristwatch pov'), upper);
  assert.ok(hasNone(upper, 'legs', 'feet', 'hair'));
  assert.ok(hasNone(pov('only upper, pov', 'bottomless'), 'jeans', 'bottomless', 'legs', 'waist'));
  const partial = pov('body, pov', 'half');
  assert.ok(has(partial, 'boy\'s torso in blue shirt pov', 'boy\'s legs in jeans pov'), partial);
  assert.ok(tags(partial).includes('1.5::partially topless::') && tags(partial).includes('1.5::partially bottomless::'), partial);
  assert.doesNotMatch(partial, /breasts out|open clothes|clothes pull/);
  assert.ok(tags(api.viewpointMainTags(woman, {frame:'only upper, pov', wear_state:'half'})).includes('2::breasts out::'));
  assert.doesNotMatch(pov('only upper, pov','half'), /bottomless/);
  assert.equal(pov('thighs, pov', 'bottomless'), 'only boy\'s muscular bare thighs pov');
  assert.ok(hasNone(pov('hands, pov', 'completely'), 'wristwatch', 'nude'));
  assert.equal(pov('pov', 'completely'), 'pov');
  for (const wear_state of ['topless', 'topless_bottom_half', 'completely']) {
    const face = caption(woman, { frame: 'face', wear_state });
    assert.ok(tags(face).includes('nude'), face);
    assert.ok(hasNone(face, 'shirt', 'jacket', 'skirt', 'topless', 'bottomless', 'nipples', 'pussy', 'nsfw'), face);
    assert.ok(hasNone(caption(woman, { frame: 'eyes', wear_state }), 'nude'));
  }
  for (const wear_state of ['clothed', 'top_half', 'bottom_half', 'half', 'bottomless']) {
    const face = caption(woman, { frame: 'face', wear_state });
    assert.ok(has(face, 'white shirt') && hasNone(face, 'nude'), face);
  }
});

test('face crops keep the collar state without adding torso or lower-body tags', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial, card:{...initial.card, frame_tags:true}});
    for (const [wear_state, hint] of [
      ['top_half', '1.5::partially topless::'], ['half', '1.5::partially topless::'], ['top_half_bottom_torn', '1.5::partially topless::'],
      ['top_torn', '2::torn top::'], ['torn', '2::torn top::'], ['top_torn_bottomless', '2::torn top::'],
      ['bottom_torn', ''], ['bottom_half', ''], ['bottomless', ''],
    ]) {
      const characters = [{ name:woman.name, frame:'face', wear_state }];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      const roster = [woman];
      for (const plan of [await api.buildGenerationForShot({shot:{characters},roster}), await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const text = plan.captions[0].prompt;
        assert.equal(plan.captions[0].ruleContext.gender, 'f');
        assert.equal(plan.captions[0].ruleContext.wear, wear_state);
        assert.ok(has(text,'white shirt','black jacket'), text);
        assert.deepEqual(tags(text).filter(t => /face focus|close-up/.test(t)), ['2::face focus::'], text);
        assert.equal(tags(text).includes('2::breasts out::'), hint === '1.5::partially topless::', text);
        assert.deepEqual(tags(text).filter(t => /torn|partially/.test(t)), hint ? [hint] : [], text);
        assert.ok(hasNone(text,'skirt','thighs','large breasts','nipples','pussy','nsfw','nude','bottomless','clothes pull','upper body'),text);
      }
    }
    const male = caption(man, {frame:'face', wear_state:'top_half'});
    assert.ok(tags(male).includes('1.5::partially topless::'));
    assert.doesNotMatch(male, /breasts out|open clothes/);
    for (const frame of ['eyes','mouth','hair']) {
      assert.ok(hasNone(caption(woman,{frame,wear_state:'top_torn'}),'torn','shirt'));
    }
  } finally { api.setConfig(initial); }
});

test('POV torso has its own lower center, respects placement mode and never displaces a subject', async () => {
  const initial=api.getConfig(), roster=[man,woman];
  const actor={name:man.name,frame:'cowboy',action:'waving'};
  const view=frame=>({name:woman.name,frame,wear_state:'completely'});
  const draw=characters=>api.buildGenerationForShot({shot:{camera:'pov',characters},roster});
  try {
    assert.match(api.povHowTo(),/only movements and interactions of visible body parts/);
    api.setConfig({...initial,card:{...initial.card,nai_use_coords:true,character_max:6}});
    for (const frame of ['torso, pov','pov upper','only upper, pov','body, pov','hands, upper, pov']) {
      const plan=await draw([view(frame),actor]);
      assert.equal(plan.captions.length,2,frame);
      assert.equal(plan.use_coords,true);
      const [other,me]=plan.captions;
      assert.deepEqual([me.center_x,me.center_y],[.5,.85]);
      assert.ok(other.center_y<me.center_y);
      assert.doesNotMatch(me.prompt,/head out of frame/);
      assert.doesNotMatch(me.prompt,/silver hair|red eyes|ponytail/);
      assert.match(other.prompt,/waving/);
      assert.doesNotMatch(plan.main,/\bpov\b/);
      assert.doesNotMatch(other.prompt+' '+plan.main,/slender|girl's|large breasts/);
    }
    const styled=await api.buildGenerationForShot({shot:{characters:[view('torso, pov'),actor]},roster,
      route:{preset:{positive:'oil painting, @ch1@'}}});
    assert.match(styled.main,/oil painting.*waving/);
    assert.doesNotMatch(styled.main,/slender|torso/);
    assert.match(styled.captions[0].prompt,/torso/);
    for (const part of ['hands','legs','feet','tongue','mouth','belly','lower']) {
      const plan=await draw([view(part+', pov'),actor]);
      assert.equal(plan.captions.length,2,part);
      assert.doesNotMatch(plan.main,/\bpov\b/);
      assert.match(plan.captions[1].prompt,/\bpov\b/);
    }
    api.setConfig({...initial,card:{...initial.card,nai_use_coords:false}});
    assert.equal((await draw([view('torso, pov'),actor])).use_coords,false);
    api.setConfig({...initial,card:{...initial.card,character_max:1,person_tag_solo:true}});
    const full=await draw([{...view('torso, pov'),target:'grab'},actor]);
    assert.match(full.meta.person,/\bsolo\b/);
    assert.doesNotMatch(full.main,/no hair|hairless/);
    assert.doesNotMatch(full.main,/target#|1girl/);
    assert.equal(full.captions.length,1);
    assert.match(full.captions[0].prompt,/waving/);
    assert.doesNotMatch(full.main,/torso/);
  } finally { api.setConfig(initial); }
});

test('four captions count only ordinary subjects and always place the viewer last',async()=>{
  const initial=api.getConfig(), roster=[man,woman,{...woman,name:'Mina'},{...woman,name:'Rose'}];
  try {
    for(const mode of ['ai','position','missing','stacked']) {
      const positioned=mode==='position';
      api.setConfig({...initial,card:{...initial.card,nai_use_coords:mode!=='ai',comic_coords:'llm',
        person_tag_mode:'gender',auto_person_tags:true,person_tag_weight:1,character_max:6}});
      const characters=roster.map(({name},i)=>i===0?{name,frame:'torso, pov',negative:'viewer UC'}:
        {name,frame:'cowboy',negative:'actor '+i,center_x:mode==='missing' && i===2 ? undefined : mode==='stacked' ? 0.5 : i/4,center_y:.4});
      const comic={kind:'comic',comic_page:{coords:mode==='ai'?'ai_choice':'position',cuts:[{base:'street',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for(const plan of [await api.buildGenerationForShot({shot:{characters},roster}),await api.buildComicGenerationForShot({shot:comic,roster})]){
        const payload=api.buildV4Prompt({prompt:plan.main,characters:plan.captions,use_coords:plan.use_coords});
        assert.equal(payload.v4_prompt.use_coords,positioned,mode);
        assert.equal(plan.meta.person,'3girls');
        assert.match(plan.main,/3girls/);
        assert.doesNotMatch(plan.main,/1boy|\bpov\b/);
        const order=[1,2,3,0];
        if (positioned) assert.deepEqual([plan.captions[3].center_x,plan.captions[3].center_y],[.5,.85]);
        assert.deepEqual(Array.from(plan.meta.characters,c=>c.name),order.map(i=>characters[i].name));
        assert.deepEqual(Array.from(payload.v4_negative_prompt.caption.char_captions,c=>c.char_caption),order.map(i=>characters[i].negative));
        assert.match(payload.v4_prompt.caption.char_captions[3].char_caption,/torso.*pov/);
      }
    }
  } finally { api.setConfig(initial); }
});

test('comic foreground stays in each panel and yields all six slots to regular actors when full',async()=>{
  const initial=api.getConfig(), roster=[man,woman];
  const panel=(y,n)=>({base:'street',characters:[{name:woman.name,frame:'torso, pov'},
    ...Array.from({length:n},(_,i)=>({name:i?'guest'+i:man.name,frame:'cowboy',action:'waving',center_x:.3+i*.2,center_y:y}))]});
  const comic=async n=>{
    const shot={kind:'comic',comic_page:{coords:'position',cuts:[panel(.2,n),panel(.7,n)]}};
    api.attachInlineComicPages([shot]);
    return api.buildComicGenerationForShot({shot,roster});
  };
  try {
    api.setConfig({...initial,card:{...initial.card,comic_coords:'position'}});
    const plan=await comic(1);
    assert.equal(plan.use_coords,true);
    assert.equal(plan.captions.length,4);
    const [,first,,second]=plan.captions;
    assert.ok(first.center_y>.2 && first.center_y<.5);
    assert.ok(second.center_y>.7 && second.center_y<=1);
    assert.doesNotMatch(plan.main,/slender|torso/);
    api.setConfig({...initial,card:{...initial.card,comic_coords:'ai_choice',person_tag_solo:true,person_tag_mode:'gender',person_tag_weight:1}});
    const auto=await comic(1);
    assert.equal(auto.use_coords,false);
    assert.deepEqual(Array.from(auto.meta.characters,c=>c.name),[man.name,woman.name,man.name,woman.name]);
    assert.equal(auto.meta.person,'solo');
    const full=await comic(3);
    assert.equal(full.captions.length,6);
    assert.equal(full.meta.person,'2girls, 1boy');
    for(const row of full.captions) assert.match(row.prompt,/waving/);
    assert.doesNotMatch(full.main,/torso/);
  } finally { api.setConfig(initial); }
});

test('viewer contact coordinates survive, and missing axes never reset other positions', async () => {
  const before=api.getConfig(), roster=[man,woman];
  const me={name:man.name,frame:'hands, pov',center_x:.26};
  const actor={name:woman.name,frame:'upper',center_x:.68,center_y:.24};
  try {
    api.setConfig({...before,card:{...before.card,nai_use_coords:true,comic_coords:'position'}});
    const position = plan => Array.from(plan.captions,c=>[c.center_x,c.center_y]);
    const shot = {camera:'2::pov, sunlight::',characters:[me,actor]};
    const still = await api.buildGenerationForShot({shot,roster});
    assert.equal(still.use_coords,true);
    assert.deepEqual(position(still),[[.68,.24],[.26,.85]]);
    assert.match(still.main,/2::sunlight::/);
    assert.doesNotMatch(still.main,/\bpov\b/);
    const comic={kind:'comic',comic_page:{coords:'position',cuts:[
      {base:'park',characters:[{...me,center_y:.12},actor]},
      {base:'street',characters:[{...me,center_x:undefined,center_y:.78},{...actor,center_y:.6}]},
    ]}};
    api.attachInlineComicPages([comic]);
    const page=await api.buildComicGenerationForShot({shot:comic,roster});
    assert.equal(page.use_coords,true);
    assert.deepEqual(position(page),[[.68,.24],[.26,.12],[.68,.6],[.68,.78]]);
  } finally {api.setConfig(before)}
});

test('Lite sends a single final viewer per panel, without MAIN leakage or duplicate person counts', async () => {
  const before=api.getConfig(), roster=[man,woman];
  const me={name:man.name,tags:"boy, only boy's hands pov, 1.5::disembodied hands::, head out of frame",center_x:.22};
  const actor={name:woman.name,tags:'girl, waving',center_x:.64,center_y:.31};
  try {
    api.setConfig({...before,card:{...before.card,lite_mode:true,nai_use_coords:true,character_max:6}});
    const draw=(kind,characters)=>api.buildGenerationForShot({shot:{lite_direct:true,kind,
      main:"pov, girl's pov, 1girl, 1boy, park",characters},roster});
    const plan=await draw('illustration',[me,actor]);
    assert.equal(plan.use_coords,true);
    assert.match(plan.main,/1girl/);
    assert.doesNotMatch(plan.main,/1boy|pov|hands/);
    assert.equal(plan.captions[1].prompt,"pov, 2::only boy's hands pov::, 1.5::disembodied hands::");
    for (const kind of ['illustration','comic']) {
      const crop = await draw(kind,[actor, {...me, tags:"only boy's hands and huge penis pov, bottomless, 1.5::partially bottomless, waving::, pov"}]);
      assert.equal(crop.captions[1].prompt,"pov, 2::only boy's hands and huge penis pov::, 1.5::waving::");
      const custom=await draw(kind,[actor,{...me,tags:"1.3::only boy's hands pov::, waving, only rain"}]);
      assert.equal(custom.captions[1].prompt,"pov, 1.3::only boy's hands pov::, waving, only rain");
      assert.doesNotMatch(crop.main,/bottomless|\bpov\b/);
    }
    assert.equal(plan.captions[1].center_y,.85);
    const page=await draw('comic',[{...me,panel:1,center_y:.15},{...actor,panel:1},
      {...actor,panel:2,center_y:.67},{...me,panel:2,center_x:undefined}]);
    assert.equal(page.use_coords,true);
    assert.deepEqual(Array.from(page.captions,c=>c.center_x),[.64,.22,.64,.64]);
    assert.equal(page.captions[1].center_y,.15);
    assert.ok(page.captions[3].center_y>.67);
    assert.doesNotMatch(page.main,/pov|1boy|2girls/);
    const unseen=await draw('illustration',[actor,{name:man.name,tags:"boy's pov"}]);
    assert.equal(unseen.captions.length,1);
    assert.doesNotMatch(unseen.main,/pov/);
    const wide=await draw('illustration',[actor,{...me,tags:"only boy's body pov, bottomless"}]);
    assert.equal(wide.captions[1].prompt,"pov, 2::only boy's body pov::, bottomless");
    const split=await draw('illustration',[actor,me,{...me,tags:"boy's torso pov, blue shirt"}]);
    assert.equal(split.captions.length,2);
    assert.match(split.captions[1].prompt,/hands pov.*torso pov, blue shirt/);
    api.setConfig({...before,card:{...before.card,lite_mode:true,nai_use_coords:true,character_max:3}});
    const limited=await draw('comic',[{...actor,panel:1},{name:man.name,panel:1,tags:'pov'},
      {...actor,panel:2,center_y:.7},{...me,panel:2}]);
    assert.equal(limited.captions.length,3);
    assert.match(limited.captions[2].prompt,/hands pov/);
  } finally {api.setConfig(before)}
});

test('a POV viewer and their reflection keep separate frames and actions', async () => {
  const initial=api.getConfig(), roster=[woman,man];
  try {
    api.setConfig({...initial,card:{...initial.card,pov_mode:true,frame_tags:true,nai_use_coords:false,
      comic_coords:'ai_choice',person_tag_mode:'gender',person_tag_weight:1,character_max:3}});
    assert.match(api.povHowTo(),/Mirrors or other reflections/);
    const page={kind:'comic',comic_page:{cuts:[
      {base:'office',characters:[{name:woman.name,frame:'torso, pov'},{name:man.name,frame:'upper'}]},
      {base:'street',characters:[{name:woman.name,frame:'upper'}]},
    ]}};
    api.attachInlineComicPages([page]);
    assert.equal((await api.buildComicGenerationForShot({shot:page,roster})).meta.person,'1girl, 1boy');
    for (const frame of ['torso, pov','pov']) {
      const characters=[{name:woman.name,frame,action:'trembling'}, {name:man.name,frame:'upper'},
        {name:woman.name,frame:'upper',action:'reflection, smiling'}];
      const comic={kind:'comic',comic_page:{cuts:[{base:'mirror',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for (const plan of [await api.buildGenerationForShot({shot:{camera:'pov',characters},roster}),await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const separate=frame!=='pov';
        assert.equal(plan.captions.length,separate?3:2);
        const reflected=plan.captions.find(c=>c.prompt.includes('reflection')).prompt;
        assert.match(reflected,/silver hair/);
        assert.doesNotMatch(reflected,/trembling|head out of frame/);
        if (separate) {
          const viewer=plan.captions.find(c=>c.prompt.includes('pov')).prompt;
          assert.match(viewer,/trembling/);
          assert.doesNotMatch(viewer,/reflection|silver hair/);
        }
        assert.equal(plan.meta.person,'1girl, 1boy');
      }
    }
  } finally { api.setConfig(initial); }
});

test("female viewer cues never leak to MAIN or the other subject", async () => {
  const initial=api.getConfig(), roster=[woman,man];
  try {
    api.setConfig({...initial,card:{...initial.card,pov_mode:true,frame_tags:true}});
    assert.match(api.povHowTo(),/female viewer.*"torso, pov"/);
    assert.doesNotMatch(api.povHowTo(),/girl's pov/);
    for (const frame of ['pov','hands, pov']) {
      const characters=[{name:woman.name,frame},{name:man.name,frame:'upper'}];
      const comic={kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for (const plan of [await api.buildGenerationForShot({shot:{camera:'pov',characters},roster}),await api.buildComicGenerationForShot({shot:comic,roster})]) {
        assert.equal(plan.captions.length,frame === 'pov' ? 1 : 2);
        assert.doesNotMatch(plan.main,/\bpov\b/i);
        if(frame !== 'pov') assert.match(plan.captions[1].prompt,/girl's .*hands/);
        assert.doesNotMatch(plan.captions[0].prompt,/girl's pov/);
      }
    }
  } finally { api.setConfig(initial); }
});

test('POV torso keeps breast tags and paired actions in its own illustration and comic caption', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,pov_mode:true,person_tag_solo:false}});
    for (const [viewer, expected] of [
      [woman,'large breasts'],
      [{...woman,breast_size:'small breasts'},'small breasts'],
      [{...woman,upper_body:'medium breasts'},'medium breasts'],
      [{...woman,appearance:'slender'},'breasts'],
    ]) {
      const roster = [viewer,man];
      const characters = [{name:woman.name,frame:'torso, pov',source:'push',target:'grab',mutual:'hug'},
        {name:man.name,frame:'upper',target:'push',source:'grab',mutual:'hug'}];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for (const plan of [await api.buildGenerationForShot({shot:{camera:'pov',characters},roster}), await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const pov = plan.captions.find(c=>c.prompt.includes('pov')).prompt;
        assert.ok(!tags(pov).includes('girl'),pov);
        assert.doesNotMatch(plan.main,/girl's pov/);
        assert.doesNotMatch(pov,/girl's pov/);
        assert.ok(has(pov,'2::hairless::'),pov);
        assert.doesNotMatch(pov,/head out of frame/);
        assert.doesNotMatch(pov,/no hair/);
        assert.doesNotMatch(plan.main,/no hair|hairless/);
        assert.doesNotMatch(plan.captions.find(c=>c.prompt!==pov).prompt,/no hair|hairless/);
        assert.match(plan.main,/1boy/);
        assert.doesNotMatch(plan.main,/1girl/);
        assert.doesNotMatch(plan.main,/\bsolo\b/);
        assert.deepEqual(tags(pov).filter(t=>t.endsWith('breasts')), [expected], pov);
        assert.ok(has(pov,'source#push','target#grab','mutual#hug'),pov);
        assert.doesNotMatch(plan.main,/breasts|source#|target#|mutual#/);
      }
    }
  } finally { api.setConfig(initial); }
});

test('illustration and comic both bind POV clothing to the viewer and face state to the other adult', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,pov_mode:true,person_tag_solo:false}});
    const characters = [{name:man.name,frame:'body, pov',wear_state:'topless'}, {name:woman.name,frame:'face',wear_state:'completely'}];
    const comic = {kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
    api.attachInlineComicPages([comic]);
    const roster = [man,woman];
    for (const plan of [await api.buildGenerationForShot({shot:{camera:'pov',characters},roster}), await api.buildComicGenerationForShot({shot:comic,roster})]) {
      assert.equal(plan.captions.length,2);
      const [other, viewer] = plan.captions.map(c=>c.prompt);
      assert.ok(!tags(viewer).includes('boy'),viewer);
      assert.doesNotMatch(plan.main,/girl's pov/);
      assert.doesNotMatch(viewer,/no hair|hairless/);
      assert.doesNotMatch(plan.main,/muscular|topless|jeans|blue shirt|wristwatch/);
      assert.match(plan.main,/1girl/);
        assert.doesNotMatch(plan.main,/1boy/);
      assert.doesNotMatch(plan.main,/\bpov\b/);
      assert.equal(viewer.match(/\bmuscular\b/g)?.length,1,viewer);
      assert.match(viewer,/boy's muscular hands with wristwatch pov/);
      assert.match(viewer,/boy's topless torso pov/);
      assert.match(viewer,/boy's legs in jeans pov/);
      assert.doesNotMatch(viewer,/blue shirt/);
      assert.ok(tags(other).includes('nude'),other);
      assert.doesNotMatch(other,/jeans|topless/);
    }
  } finally { api.setConfig(initial); }
});

test('comic POV uses each cut once, carries outfits, and leaves all six caption slots for visible people', async () => {
  const initial = api.getConfig(), roster = [woman,man];
  const build = async (rows, extra={}) => {
    api.setConfig({...initial,card:{...initial.card,pov_mode:true,look_key:true,...extra}});
    const shot={kind:'comic',comic_page:{cuts:rows.map(characters=>({base:'office, side light, side light',characters}))}};
    api.attachInlineComicPages([shot]);
    return api.buildComicGenerationForShot({shot,roster});
  };
  try {
    const mixed=[[{name:man.name,frame:'pov'}],[{name:woman.name,frame:'face'}]];
    assert.doesNotMatch((await build(mixed,{pov_ratio:25})).main,/\bpov\b/);
    assert.doesNotMatch((await build(mixed,{pov_ratio:100})).main,/\bpov\b/);
    const six = await build(Array.from({length:6},(_,i)=>[
      {name:man.name,frame:'hands, pov'}, {name:woman.name,frame:'face',action:'smile',look:man.name}
    ]));
    assert.equal(six.captions.length,6);
    assert.doesNotMatch(six.main,/\bpov\b|muscular|wristwatch/);
    assert.equal(six.main.match(/side light/g)?.length,6);
    for(const c of six.captions) assert.match(c.prompt,/looking at viewer/);
    const carried = await build([[{name:man.name,frame:'pov',wear_state:'bottomless'}],[{name:man.name,frame:'lower, pov'}]]);
    assert.doesNotMatch(carried.main,/hands|jeans/);
    assert.match(carried.captions[0].prompt,/boy\'s muscular bottomless legs pov/);
    const redressed = await build([[{name:man.name,frame:'pov',wear_state:'bottomless'}],
      [{name:man.name,frame:'hands, pov'}],[{name:man.name,frame:'lower, pov'}],
      [{name:man.name,frame:'lower, pov',wear_state:'clothed'}]]);
    const changed = redressed.captions.map(c=>c.prompt).join(', ');
    assert.doesNotMatch(redressed.main,/pov|wristwatch|jeans/);
    assert.equal(changed.match(/boy\'s muscular bottomless legs pov/g)?.length,1);
    assert.equal(changed.match(/boy\'s muscular legs in jeans pov/g)?.length,1);
    assert.equal(changed.match(/only boy\'s muscular hands with wristwatch pov/g)?.length,1);
    const two = await build([[{name:man.name,frame:'pov'}, {name:woman.name,frame:'hands, pov'}]]);
    assert.equal(two.captions.length,1);
    assert.doesNotMatch(two.main,/pov [^,]*hands/);
    const off = await build([[{name:man.name,frame:'pov'}]],{pov_ratio:0});
    assert.equal(off.captions.length,0);
    assert.match(off.main, /cut 1 is scene\. office, side light\./);
  } finally {api.setConfig(initial);}
});

test('illustration keeps the subject at a one-person cap and respects scene targets',async()=>{
  const initial=api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,pov_mode:true,pov_ratio:50,character_max:1}});
    const shot={camera:'pov, side view',characters:[{name:man.name,frame:'hands, pov'},{name:woman.name,frame:'face'}]};
    const build=(ratio,camera=shot.camera)=>{
      api.getConfig().card.pov_ratio=ratio;
      return api.buildGenerationForShot({shot:{...shot,camera},roster:[man,woman]});
    };
    const ordinary={shot:{camera:'side view',characters:[{name:woman.name}]},roster:[woman]};
    assert.doesNotMatch((await api.buildGenerationForShot(ordinary)).main,/\bpov\b/i);
    api.getConfig().card.pov_ratio=100;
    assert.doesNotMatch((await api.buildGenerationForShot(ordinary)).main,/\bpov\b/i);
    const yes=await build(50);
    assert.equal(yes.captions.length,1);
    assert.match(yes.captions[0].prompt,/silver hair/);
    assert.doesNotMatch(yes.main,/\bpov\b|hands|wristwatch/);
    assert.equal((await build(0)).main,yes.main);
    for(const ratio of [0,50,100]){
      const no=await build(ratio,'over-the-shoulder shot, pov');
      assert.doesNotMatch(no.main,/\bpov\b/i);
      assert.equal(no.captions.length,1);
    }
  } finally {api.setConfig(initial);}
});

test('pure viewpoint and over-the-shoulder are distinct',()=>{
  assert.equal(api.viewpointMainTags(man,{frame:'pov'}),'pov');
  assert.equal(api.viewpointMainTags(man,{pov:'none'}),'pov');
  assert.equal(api.isViewpoint({frame:'upper, back, pov'}),false);
});

const illustrationLowerCue = 'lower body, 1.5::lower focus::, 2::close-up, tight crop-shot, hairless, out of frame::';
test('illustration feet uses the lower crop and only adds weighted feet focus', async () => {
  const person = {...woman, upper_body:'abs', shoes:'brown boots'};
  const render = async frame => {
    const plan = await api.buildGenerationForShot({shot:{kind:'illustration',characters:[{name:person.name,frame}]},roster:[person]});
    return plan.captions[0].prompt;
  };
  const lower = await render('lower');
  assert.ok(lower.includes(illustrationLowerCue),lower);
  assert.ok(has(lower,'large breasts','white shirt','black skirt','pantyhose','brown boots','thick thighs'),lower);
  assert.ok(hasNone(lower,'silver hair','red eyes','black gloves','torso','abs','feet focus'),lower);
  const feet = await render('feet');
  assert.equal(feet,lower + ', 2::feet focus::');
  assert.equal(await render('feet, back'),feet+', from behind');
  for (const [frame,action] of [['feet','feet focus'],[undefined,'foot_focus']]) {
    const shot = {kind:'illustration',characters:[{name:person.name,frame,action:'standing, '+action}]};
    const plan = await api.buildGenerationForShot({shot,roster:[person]});
    const text = plan.captions[0].prompt;
    assert.ok(text.includes('1.5::lower focus::') && text.includes('2::feet focus::') && has(text,'white shirt'),text);
    assert.equal(text.match(/(?:feet|foot)[_ ]focus/g)?.length,1);
  }
});

test('illustration lower respects the size slot and custom tags without opening the rest of the torso', async () => {
  const initial=api.getConfig();
  const person={...woman,breast_size:'1.2::medium breasts::',upper_body:'abs, shoulder tattoo'};
  const render=async (frame, who=person) => {
    const shot={kind:'illustration',characters:[{name:who.name,frame}]};
    return (await api.buildGenerationForShot({shot,roster:[who]})).captions[0].prompt;
  };
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,frame_edits:[]}});
    for (const frame of ['lower body','feet']) {
      const text=await render(frame);
      assert.ok(text.includes(illustrationLowerCue) && text.includes('1.2::medium breasts::'),text);
      assert.ok(hasNone(text,'abs','shoulder tattoo','large breasts','silver hair','head out of frame'),text);
      assert.doesNotMatch(await render(frame,man),/breasts|flat chest/);
      const comic=api.composeComicSlotCaption(person,{name:person.name,frame});
      assert.doesNotMatch(comic,/breasts|out of frame/);
    }
    api.getConfig().card.frame_edits=[{name:'lower',tags:'custom framing',breast:false}];
    for(const who of [woman,person]) {
      const custom=await render('lower',who);
      assert.match(custom,/custom framing/);
      assert.doesNotMatch(custom,/out of frame|lower focus|breasts/);
    }
  } finally {api.setConfig(initial)}
});

test('camera feet focus widens only the ordinary actor beside a POV viewer and keeps frame overrides', async () => {
  const before = api.getConfig();
  const subject = {...woman, costumes:[{name:'default',attire:'grey coat'}, {name:'suit',attire:'red bodysuit',shoes:'red boots'}]};
  const shot = {kind:'illustration',camera:'pov, low angle, feet focus',characters:[
    {name:man.name,frame:'feet, pov'}, {name:woman.name,costume:'suit',attire:'[base], white collar'}]};
  const original=structuredClone(shot);
  const render=()=>api.buildGenerationForShot({shot,roster:[man,subject]});
  try {
    api.setConfig({...before,card:{...before.card,frame_tags:true,frame_edits:[],character_max:2}});
    const plan=await render();
    const [actor,viewer]=plan.captions.map(c=>c.prompt);
    assert.ok(has(actor,'red bodysuit','white collar','red boots','lower body','lower focus','close-up','hairless'),actor);
    assert.match(actor,/2::feet focus::/);
    assert.ok(hasNone(actor,'grey coat','silver hair','torso','head out of frame'),actor);
    assert.match(viewer,/feet in sneakers pov/);
    assert.ok(hasNone(viewer,'feet focus','torso','blue shirt','jeans','out of frame','lower focus'),viewer);
    api.getConfig().card.frame_edits=[{name:'feet',tags:'custom focus'}];
    const edited=await render();
    assert.match(edited.captions[0].prompt,/custom focus/);
    assert.doesNotMatch(edited.captions[0].prompt,/feet focus|torso/);
    assert.equal(edited.captions[1].prompt,viewer);
    assert.deepEqual(shot,original);
  } finally { api.setConfig(before); }
});

test('comic lower and feet retain their original crops', () => {
  const char = { name:woman.name, frame:'lower' };
  const text=api.composeComicSlotCaption(woman, char);
  assert.ok(text.includes('lower body, 1.5::lower focus::, 2::close-up, tight crop-shot, hairless::'), text);
  assert.ok(hasNone(text,'silver hair','red eyes','ass focus','torso','large breasts','out of frame'), text);
  const feet=api.composeComicSlotCaption(woman,{...char,frame:'feet'});
  assert.ok(feet.includes('close-up, foot focus') && has(feet,'brown boots'),feet);
  assert.ok(hasNone(feet,'white shirt','black skirt','torso','hairless'),feet);
  assert.equal(api.framingTags(api.frameOf('lower body'), 'close-up, hairless'), 'lower body, 1.5::lower focus::, 2::tight crop-shot::');
  for (const frame of ['feet','thighs','body','cowboy']) assert.doesNotMatch(api.framingTags(api.frameOf(frame)), /lower focus|tight crop-shot|hairless/);
});

test('belly and waist view keep size and both garments in illustrations and comics', async () => {
  for (const [frame, breast_size, expected] of [['belly', '', 'large breasts'], ['belly', 'medium', 'medium breasts'], ['waist view', '1.2::small breasts::', '1.2::small breasts::']]) {
    const person = { ...woman, breast_size, upper_body: 'abs, shoulder tattoo' };
    const char = { name: person.name, frame };
    const plan = await api.buildGenerationForShot({shot:{kind:'illustration',characters:[char]},roster:[person]});
    for (const text of [plan.captions[0].prompt, api.composeComicSlotCaption(person, char)]) {
      assert.ok(text.includes('1.5::midriff focus::, 2::close-up, tight crop-shot, midriff, waist, hips, hairless::'), text);
      assert.ok(text.includes(expected) && has(text, 'white shirt', 'black skirt', 'abs'), text);
      assert.ok(hasNone(text, 'silver hair', 'red eyes', 'shoulder tattoo', 'boots', 'gloves', 'lower focus', 'thick thighs'), text);
      if (breast_size) assert.ok(hasNone(text, 'large breasts'), text);
    }
  }
  assert.ok(hasNone(caption({...woman,breast_size:'large breasts'}, {frame:'lower'}), 'large breasts'));
  assert.equal(api.frameOf('waist_view').names.join(), 'belly');
  assert.ok(hasNone(caption(woman, {frame:'belly', wear_state:'bottomless'}), 'black skirt', 'brown boots'));
});

test('ass crops in illustrations and comics keep only the worn outfit around the waist and tighten the shot', async () => {
  const person = { ...woman, upper_body: 'shoulder tattoo', shoes: 'boots', face: 'dimples' };
  for (const wear_state of ['clothed', 'topless', 'bottomless', 'completely']) {
    const char = { name: person.name, frame: 'ass', wear_state };
    const shot = { kind: 'illustration', characters: [char] };
    const plan = await api.buildGenerationForShot({ shot, roster: [person] });
    for (const text of [plan.captions[0].prompt, api.composeComicSlotCaption(person, { ...char, cut_kind: 'normal' })]) {
      assert.ok(text.includes('2::close-up, tight crop-shot, ass focus, hairless::'), text);
      assert.equal(holds(text, 'white shirt'), ['clothed', 'bottomless'].includes(wear_state), text);
      assert.equal(holds(text, 'black skirt'), ['clothed', 'topless'].includes(wear_state), text);
      assert.ok(hasNone(text, 'hair', 'eyes', 'dimples', 'shoulder tattoo', 'large breasts', 'gloves', 'boots', 'hat', 'glasses'), text);
    }
  }
  for (const frame of ['thighs', 'crotch', 'anus']) {
    const text = api.composeComicSlotCaption(person, { name: person.name, frame });
    assert.ok(hasNone(text, 'white shirt', 'extreme close-up', 'tight crop', 'macro shot', 'hairless'), text);
  }
});

test('a plan: the viewpoint person has a separate caption and no place in the count; the camera frames someone alone; the scene follows', async () => {
  const initial = api.getConfig();
  const shot = () => ({ kind: 'illustration', location: 'bedroom', camera: 'pov', characters: [
    { name: '하린', action: 'looking at viewer, blush', target: 'headpat', center_x: 0.5, center_y: 0.4 },
    { name: '준', frame: 'hands, pov', action: 'pov hands', source: 'headpat', center_x: 0.5, center_y: 1 },
  ] });
  const roster = [woman, man];
  const card = extra => ({ ...initial.card, pov_mode: true, person_tag_mode: 'gender', person_tag_solo: false, ...extra });
  try {
    api.setConfig({ ...initial, card: card({}) });
    for (const [frame_tags, comic_gen, active] of [[true, 'off', true], [false, 'on', true], [false, 'off', false]]) {
      api.setConfig({ ...initial, card: card({ frame_tags, comic_gen }) });
    for (const [frame, tag] of [['upper', 'upperbody'], ['only upper', '2::upper body of frame::'], ['hair', 'hair focus'], ['face', '2::face focus::'], ['chest', '2::chest focus::']]) {
        const char = { name: '하린', frame, action: 'standing' };
        const plan = await api.buildGenerationForShot({ shot: {kind: 'illustration', characters: [char]}, roster });
        const prompt = plan.meta.characters[0].prompt;
        assert.equal(tags(prompt).includes(tag), active, prompt);
        assert.equal(has(prompt, 'black skirt'), !active || frame === 'upper', prompt);
        assert.equal(has(prompt, 'thick thighs'), !active, prompt);
        if (active) assert.ok(tags(api.composeComicSlotCaption(woman, {...char, cut_kind: 'normal'})).includes(tag), tag);
      }
    }
    api.setConfig({ ...initial, card: card({}) });
    const on = await api.buildGenerationForShot({ shot: shot(), roster });
    assert.equal(on.meta.characters.length, 2);
    assert.equal(on.meta.characters[0].name, '하린');
    assert.match(on.meta.person, /1girl/); assert.doesNotMatch(on.meta.person, /boy/);
    const povTags = on.captions[1].prompt;
    assert.ok(tags(povTags).includes("2::only boy's muscular hands with wristwatch pov::") && has(povTags,'source#headpat'), povTags);
    assert.doesNotMatch(on.main,/wristwatch|\bpov\b|headpat/);
    assert.ok(hasNone(on.main, '1boy', 'blue shirt', 'black hair'), on.main);
    assert.doesNotMatch(on.meta.characters[0].prompt, /wristwatch|tan skin/);
    // No switch for it: POV 손만 off or on, the same.
    for (const pov_hands_only of [false, true]) {
      api.setConfig({ ...initial, card: card({ pov_hands_only }) });
      assert.equal((await api.buildGenerationForShot({ shot: shot(), roster })).meta.characters.length, 2);
    }
    api.setConfig({ ...initial, card: card({}) });
    // Their hands alone: still a person in the picture.
    const alone = await api.buildGenerationForShot({ shot: { ...shot(), characters: [shot().characters[1]] }, roster });
    assert.equal(alone.meta.characters.length, 1);
    assert.doesNotMatch(alone.main, /no humans/);
    assert.ok(tags(alone.captions[0].prompt).includes('2::only boy\'s muscular hands with wristwatch pov::'), alone.captions[0].prompt);
    // The older `pov` list names them too.
    const old = await api.buildGenerationForShot({ shot: { ...shot(), characters: [shot().characters[0], { name: '준', pov: 'none', action: 'pov hands' }] }, roster });
    assert.equal(old.meta.characters.length, 1);
    // The camera frames someone who is alone in the picture, and the scene's own tags follow what shows.
    const close = await api.buildGenerationForShot({ shot: { kind: 'illustration', camera: 'close-up, breast focus', action: 'sex, deep penetration, bedroom scene',
      characters: [{ name: '하린', action: 'smile, on back, deep penetration, hand on chest' }] }, roster });
    assert.ok(has(close.meta.characters[0].prompt, 'large breasts', 'white shirt', 'hand on chest'), close.meta.characters[0].prompt);
    assert.ok(has(close.meta.characters[0].prompt, 'silver hair', 'ponytail'), close.meta.characters[0].prompt);
    assert.ok(hasNone(close.meta.characters[0].prompt, 'red eyes', 'black skirt', 'smile', 'deep penetration'), close.meta.characters[0].prompt);
    assert.ok(has(close.meta.characters[0].prompt, 'on back'), 'a posture always goes');
    assert.ok(hasNone(close.meta.setup, 'sex', 'deep penetration'), close.meta.setup); assert.ok(has(close.meta.setup, 'breast focus', 'bedroom scene'));
    // With two in the picture the camera decides for neither: each by their own tags.
    const two = await api.buildGenerationForShot({ shot: { kind: 'illustration', camera: 'close-up, breast focus', characters: [{ name: '하린', action: 'smile' }, { name: '준', frame: 'face', action: 'smile, standing' }] }, roster });
    assert.ok(has(two.meta.characters[0].prompt, 'silver hair', 'black skirt', 'smile'));
    assert.ok(has(two.meta.characters[1].prompt, 'black hair', 'smile')); assert.ok(has(two.meta.characters[1].prompt, 'blue shirt')); assert.ok(hasNone(two.meta.characters[1].prompt, 'jeans')); assert.ok(has(two.meta.characters[1].prompt, 'standing'));
    // With no viewpoint in the output, both people stay visible.
    api.setConfig({ ...initial, card: card({ pov_mode: false }) });
    assert.equal((await api.buildGenerationForShot({ shot: { ...shot(), characters: shot().characters.map(c => ({ ...c, frame: undefined })) }, roster })).meta.characters.length, 2);
  } finally { api.setConfig(initial); }
});

test('the tagger\'s own tags are read against the view: an expression needs the face, a posture a body, an act between the legs the hips', () => {
  const during = frame => caption(woman, { frame, wear_state: 'half', mutual: 'sex', action: 'on back, smile, blush, looking at viewer, deep penetration, 2::sex::, hand on chest' });
  const all = ['on back', 'smile', 'blush', 'looking at viewer', 'deep penetration', 'sex', 'hand on chest'];
  for (const frame of ['', 'cowboy']) assert.ok(has(during(frame), ...all, 'mutual#sex'), `${frame}: ${during(frame)}`);
  assert.ok(has(during('chest'), 'hand on chest', 'on back')); assert.ok(hasNone(during('chest'), 'smile', 'blush', 'looking at viewer', 'deep penetration', 'sex', 'mutual#sex', 'pussy'), during('chest'));
  assert.ok(has(during('upper'), ...all, 'mutual#sex') && hasNone(during('upper'), 'pussy'), during('upper'));
  assert.ok(has(during('face'), 'smile', 'blush', 'looking at viewer', 'on back')); assert.ok(hasNone(during('face'), 'deep penetration', 'sex', 'nipples'), during('face'));
  assert.ok(has(during('lower'), 'on back', 'deep penetration', 'sex', 'mutual#sex')); assert.ok(hasNone(during('lower'), 'smile', 'blush', 'looking at viewer'), during('lower'));
  // A contact verb is held back for the hips alone: a kiss is said by both, whichever of them shows a face.
  assert.ok(has(caption(woman, { frame: 'chest', source: 'kiss', action: 'kiss' }), 'source#kiss'));
  // What is not known needs nothing.
  assert.ok(has(caption(woman, { frame: 'hands', action: 'holding cup, something new' }), 'holding cup', 'something new'));
  assert.equal(api.actNeeds('2::deep penetration::'), 'lower'); assert.equal(api.actNeeds('standing'), null, 'a posture always goes'); assert.equal(api.actNeeds('smile'), 'face'); assert.equal(api.actNeeds('holding cup'), null);
});

test('looking back keeps the rear angle and only the turning actor’s visible face in illustrations and comics', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial, card:{...initial.card, frame_tags:true}});
    const roster = [woman, man];
    const characters = [
      {name:woman.name, frame:'cowboy, back', action:'looking back, looking at viewer, heart-shaped pupils, blush, open mouth'},
      {name:man.name, frame:'cowboy, back', action:'standing, smile'},
    ];
    const comic = {kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
    api.attachInlineComicPages([comic]);
    for (const plan of [await api.buildGenerationForShot({shot:{camera:'from behind',characters},roster}),
      await api.buildComicGenerationForShot({shot:comic,roster})]) {
      const [turning, other] = plan.captions.map(c => c.prompt);
      assert.ok(has(turning,'from behind','looking back','looking at viewer','heart-shaped pupils','blush','open mouth','red eyes'),turning);
      assert.ok(has(other,'from behind') && hasNone(other,'blue eyes','smile'),other);
    }
    assert.ok(api.resolveView({frame:'upper, back',action:'2::looking_back::'}).parts.has('face'));
    for (const frame of ['body, back','hands, back','lower, back','hands, pov']) {
      assert.equal(api.resolveView({frame,action:'looking back'}).parts.has('face'),false,frame);
    }
  } finally { api.setConfig(initial); }
});

test('what shows is decided once, by the first that says: the frame, their own framing tags, then the camera', () => {
  const parts = frame => frame ? [...frame.parts].sort().join(' ') : 'all';
  assert.equal(parts(api.resolveView({ frame: 'chest', action: 'upper body' })), 'upper', 'the frame first');
  assert.equal(parts(api.resolveView({ frame: 'full', action: 'upper body' })), 'all', 'full, said outright, is an answer');
  assert.equal(parts(api.resolveView({ action: 'upper body, smile' }, { camera: 'full body', alone: true })), 'all', 'upper body in action does not narrow the frame');
  assert.equal(parts(api.resolveView({ action: 'smile' }, { camera: 'close-up, breast focus', alone: true })), 'upper', 'then the camera, for someone alone');
  assert.equal(parts(api.resolveView({ action: 'smile' }, { camera: 'close-up, breast focus', alone: false })), 'all');
  assert.equal(parts(api.resolveView({ action: 'smile' }, { upperCut: true })), 'face hair hands upper', 'a comic cut of the kind upperbody');
  assert.equal(parts(api.resolveView({ action: 'smile' })), 'all');
  for (const [said, shown] of [['cowboy shot', 'face hair hands lower upper'], ['lower body', 'feet lower'], ['portrait', 'all'], ['foot focus', 'feet'], ['hand focus', 'hands'],
    ['from behind', 'feet hair hands lower upper'], ['from behind, looking back', 'all'], ['head out of frame', 'feet hands lower upper'], ['upper body, from behind', 'feet hair hands lower upper'], ['full body', 'all'], ['close-up', 'all']]) {
    const got = api.frameFromTags(said);
    assert.equal(parts(got.frame), shown, said);
  }
  assert.equal(api.frameFromTags('close-up').decided, false, 'a close-up of nothing named decides nothing');
  assert.equal(api.frameFromTags('full body').decided, true);
});

test('a comic cut character carries a frame; a close-up with one keeps what it closes in on', () => {
  const page = api.parseComicPages({ pages: [{ shot_index: 0, cuts: [{ cut_kind: 'closeup', base: '2::close-up::, woman, chest', characters: [{ name: '하린', action: 'close-up', frame: 'chest' }, { name: '준', action: 'close-up' }] }] }] })[0];
  assert.equal(page.slots[0].frame, 'chest');
  assert.equal('frame' in page.slots[1], false);
  const on = { frame_tags: true };
  const framed = api.composeComicSlotCaption(woman, page.slots[0], on);
  assert.ok(has(framed, 'large breasts', 'white shirt', 'close-up'), framed);
  assert.ok(has(framed, 'silver hair', 'long hair', 'ponytail'), framed);
  assert.ok(hasNone(framed, 'red eyes', 'skirt'), framed);
  assert.ok(has(framed, 'chest focus'), 'the framing itself is added: the model no longer writes it');
  // Someone in that cut with no frame of their own: the cut's line says what it closes in on (a chest), and they are
  // seen the same way. Such a cut used to send none of their looks or clothes.
  assert.equal(page.slots[1].cut_base, '2::close-up::, woman, chest');
  const other = api.composeComicSlotCaption(man, page.slots[1], on);
  assert.ok(has(other, 'blue shirt', 'chest focus'), other);
  assert.ok(has(other, 'black hair', 'short hair') && hasNone(other, 'blue eyes'), other);
  // A close-up that names no body at all is of a face, and a face sends its top.
  const plain = api.composeComicSlotCaption(man, { name: '준', action: 'close-up', cut_kind: 'closeup' }, on);
  assert.ok(has(plain, 'black hair', 'face focus'), plain);
  assert.ok(has(plain, 'blue shirt'), plain);
  // The cut's own line is asked before their action: `sex` and a posture ride in every action, for continuity.
  const eyes = api.closeupView('2::close-up::, woman, eyes, teary', 'deep penetration, lying');
  assert.equal([...eyes.parts].join(' '), 'face'); assert.deepEqual([...eyes.only.get('face')], ['eyes']);
  assert.equal([...api.closeupView('2::close-up::', 'hand on thigh').parts].sort().join(' '), 'hands lower');
  assert.equal(api.composeComicSlotCaption(woman, page.slots[0], {}), framed);
  // A normal cut with a frame is filtered too.
  const normal = api.composeComicSlotCaption(woman, { ...page.slots[0], cut_kind: 'normal', frame: 'upper, back' }, on);
  assert.ok(has(normal, 'silver hair', 'white shirt'), normal);
  assert.ok(has(normal, 'black skirt') && hasNone(normal, 'red eyes', 'thighs', 'tail'), normal);
});

test('the rules reach the tagger only when switched on, and the settings start off', async () => {
  const initial = api.getConfig();
  const migrated = api.migrateSettings({card: {comic_closeup_character_half: true, comic_closeup_character_weight: 0.1}}).card;
  assert.equal('comic_closeup_character_half' in migrated || 'comic_closeup_character_weight' in migrated, false);
  assert.equal(api.migrateSettings({}).card.frame_tags, true);
  assert.equal(api.migrateSettings({ card: { frame_tags: false } }).card.frame_tags, false);
  assert.equal(api.migrateSettings({}).card.pov_hands_only, false);
  assert.equal(api.migrateSettings({ card: { frame_tags: true, pov_hands_only: 'yes' } }).card.frame_tags, true);
  assert.equal(api.migrateSettings({ card: { pov_hands_only: 'yes' } }).card.pov_hands_only, false);
  for (const text of [api.frameHowTo(), api.povHowTo(), api.comicPovHowTo()]) assert.ok(text.length > 40);
  for (const name of ['full', 'cowboy', 'upper', 'chest', 'face', 'lower', 'feet', 'hands', 'back']) assert.ok(api.frameHowTo().includes(name), name);
  assert.match(api.frameHowTo(), /cowboy: default.*head to thighs.*hips or genitals/);
  assert.match(api.frameHowTo(), /full: head to feet.*omit frame/);
  assert.doesNotMatch(api.frameHowTo(), /If unsure, omit frame|full: .*default/);
  assert.match(api.frameHowTo(), /upper: head to waist, hips outside/);
  assert.match(api.frameHowTo(), /Prefer framing that includes the head, even from behind/);
  assert.match(api.frameHowTo(), /body: shoulders to feet only when a deliberate crop excludes the entire head and neck/);
  assert.match(api.frameHowTo(), /hands: hands alone/);
  assert.match(api.frameHowTo(), /head to waist while holding a cup.*upper/);
  assert.doesNotMatch(api.frameHowTo(), /emphasizing|in focus|widen it/);
  assert.match(api.frameHowTo(), /only upper: tight head-and-chest crop/);
  assert.doesNotMatch(api.frameHowTo(), /bottoms may|upper also keeps bottoms/);
  assert.ok(api.povHowTo().includes('"hands, pov"'));
  // The comic prompt: the cut kinds that were framings give way to `frame`, where the shipped lines still stand.
  const shipped = '- normal: base = place.\n- closeup: base = "2::close-up::, woman|man, <body part>, <state>". Character action includes bare close-up plus details; omit clothes/hair/costume/wear_state.\n- upperbody: base = "upperbody, <place/camera>"; normal characters with bare upperbody in action, upper-body clothing/details only, never bottoms/legs/shoes.\n- name; action = pose/expression and bare cut-kind tag when required, never weighted or clothing/state tags.\n- costume = stored name or current outfit Danbooru tags. Retain now_wearing unless prose changes clothes.';
  const now = api.upgradeComicPrompt(shipped);
  assert.equal(now.includes('- closeup:'), false); assert.equal(now.includes('- upperbody:'), false);
  assert.ok(now.includes('use the shared frame rules')); assert.ok(now.includes('only on change'));
  assert.equal(api.upgradeComicPrompt(now), now, 'once');
  const mine = '- my own cut rules';
  assert.ok(api.upgradeComicPrompt(mine).startsWith(mine)); assert.ok(api.upgradeComicPrompt(mine).includes('shared frame rules'), 'a rewritten prompt keeps its lines and learns the field');
  assert.equal(api.upgradeComicPrompt(''), '');
});

// 세부 부위: a close-up tighter than a part names a spot on it.
const spotted = { name: '하린', gender: 'girl', age: '24', appearance: 'girl, pale skin, silver hair, long hair, red eyes, tsurime, mole under eye, fangs, pubic hair, thick thighs',
  breast_size: 'large breasts', face: 'freckles, mole under mouth', upper_body: 'toned, abs, armpit hair', lower_body: 'wide hips, thick thighs, large ass',
  nude_lower: 'womb tattoo', attire: 'white shirt, glasses, mask, necklace', bottoms: 'black skirt, pantyhose, brown boots' };
const spotActs = { action: 'smile, teary eyes, blush, lying, deep penetration, sex', gaze: 'looking at viewer', eye_expression: 'half-closed eyes', mouth_expression: 'open mouth' };
const spot = (frame, wear_state = 'clothed', who = spotted) => api.composeCharacterCaptionTags(who, { ...spotActs, frame, wear_state });

test('a spot is named like a frame; a part named only by its spots shows only those', () => {
  const only = said => Object.fromEntries([...(api.frameOf(said).only || [])].map(([part, spots]) => [part, [...spots].join(' ')]));
  assert.deepEqual(only('eyes'), { face: 'eyes' });
  assert.deepEqual(only('mouth, hair'), { face: 'mouth' });
  assert.equal([...api.frameOf('mouth, hair').parts].sort().join(' '), 'face hair');
  assert.deepEqual(only('pussy'), { lower: 'genitals' }); assert.deepEqual(only('crotch'), { lower: 'genitals' });
  assert.deepEqual(only('anus, ass'), { lower: 'anus ass' });
  assert.deepEqual(only('armpit'), { upper: 'armpits' }); assert.deepEqual(only('navel'), { upper: 'belly' });
  // A wider name beside it: the whole part shows.
  assert.deepEqual(only('face, mouth'), {}); assert.deepEqual(only('lower, anus'), {}); assert.deepEqual(only('chest, armpits'), {});
  // The framing tags a tagger writes among a person's own tags say the same.
  for (const [tag, part, spots] of [['eye focus', 'face', 'eyes'], ['ass focus', 'lower', 'ass'], ['armpit focus', 'upper', 'armpits'], ['thigh focus', 'lower', 'thighs'], ['navel focus', 'upper', 'belly'], ['crotch focus', 'lower', 'genitals']]) {
    assert.equal([...api.frameFromTags(`close-up, ${tag}`).frame.only.get(part)].join(' '), spots, tag);
  }
  assert.equal(api.frameFromTags('hip focus').frame.only, undefined, 'the hips are the whole part');
});

test('a close-up of the eyes or the mouth sends that spot of the face and nothing of the other', () => {
  const eyes = spot('eyes');
  assert.ok(has(eyes, 'red eyes', 'tsurime', 'mole under eye', 'glasses', 'half-closed eyes', 'looking at viewer', 'teary eyes', 'blush'), eyes);
  assert.ok(hasNone(eyes, 'silver hair', 'long hair', 'fangs', 'freckles', 'mole under mouth', 'mask', 'open mouth', 'smile', 'white shirt', 'sex', '24yo'), eyes);
  assert.ok(has(eyes, 'lying'), 'a posture always goes');
  const mouth = spot('mouth');
  assert.ok(has(mouth, 'fangs', 'mole under mouth', 'mask', 'open mouth', 'smile', 'blush'), mouth);
  assert.ok(hasNone(mouth, 'red eyes', 'tsurime', 'mole under eye', 'glasses', 'half-closed eyes', 'looking at viewer', 'teary eyes', 'silver hair'), mouth);
  // Hair joined to it: the mouth and the hair, still no eyes.
  const both = spot('mouth, hair');
  assert.ok(has(both, 'silver hair', 'long hair', 'fangs') && hasNone(both, 'red eyes', 'glasses', 'looking at viewer'), both);
  assert.equal(api.framingTags(api.frameOf('eyes')), 'close-up, eye focus');
  assert.equal(api.framingTags(api.frameOf('mouth, hair')), 'close-up, mouth focus', 'no portrait: it would bring the eyes back');
  assert.equal(api.framingTags(api.frameOf('face')), '2::face focus::');
});

test('a close-up of a spot below the neck: its own looks, the clothes of its part, and only what is bared there', () => {
  const armpits = spot('armpits', 'completely');
  assert.ok(has(armpits, 'armpit hair', 'completely nude') && hasNone(armpits, 'large breasts', 'abs', 'nipples', 'pussy', 'silver hair'), armpits);
  assert.ok(has(spot('armpits'), 'white shirt', 'necklace') && hasNone(spot('armpits'), 'black skirt', 'glasses'), 'clothes follow the part');
  assert.ok(has(spot('belly', 'topless'), 'abs', 'topless', 'large breasts', 'black skirt') && hasNone(spot('belly', 'topless'), 'nipples', 'white shirt', 'armpit hair'), spot('belly', 'topless'));
  const crotch = spot('crotch', 'completely');
  assert.ok(has(crotch, 'pubic hair', 'womb tattoo', 'pussy', 'deep penetration', 'sex'), crotch);
  assert.ok(hasNone(crotch, 'thick thighs', 'wide hips', 'large ass', 'anus', 'nipples', 'brown boots', 'smile'), crotch);
  assert.ok(has(crotch, 'lying'), 'a posture always goes');
  assert.ok(has(spot('crotch'), 'black skirt', 'pantyhose') && hasNone(spot('crotch'), 'pussy', 'womb tattoo', 'brown boots'), spot('crotch'));
  const anus = spot('anus', 'bottomless');
  assert.ok(has(anus, 'bottomless', 'anus') && hasNone(anus, 'pussy', 'large ass', 'thick thighs', 'pubic hair'), anus);
  assert.ok(hasNone(spot('anus'), 'anus', 'pussy'), 'dressed: nothing is bared');
  const ass = spot('ass', 'bottomless');
  assert.ok(has(ass, 'large ass', 'bottomless') && hasNone(ass, 'pussy', 'anus', 'thick thighs', 'wide hips'), ass);
  // Thighs do not show what goes on between them.
  const thighs = spot('thighs', 'bottomless');
  assert.ok(has(thighs, 'thick thighs', 'bottomless') && hasNone(thighs, 'pussy', 'large ass', 'deep penetration', 'sex'), thighs);
  assert.ok(has(thighs, 'lying'), 'a posture always goes');
  // 성기 태그는 보일 때만: the state adds none of them, the anus included.
  assert.ok(hasNone(api.composeCharacterCaptionTags(spotted, { frame: 'anus', wear_state: 'bottomless' }, { genitals_when_visible: true }), 'anus', 'pussy'));
  for (const [said, tags] of [['armpits', 'close-up, armpit focus'], ['belly', '1.5::midriff focus::, 2::close-up, tight crop-shot, midriff, waist, hips, hairless::'], ['crotch', 'close-up, 2::crotch focus::'], ['anus', 'close-up, anus focus'], ['ass', '2::close-up, tight crop-shot, ass focus, hairless::'], ['thighs', 'close-up, thigh focus'], ['ass, back', '2::close-up, tight crop-shot, ass focus, hairless::, from behind']]) {
    assert.equal(api.framingTags(api.frameOf(said)), tags, said);
  }
  // Hair that is not on a head goes with where it grows.
  assert.equal(api.lookPart('pubic hair'), 'lower'); assert.equal(api.lookPart('armpit hair'), 'upper'); assert.equal(api.lookPart('silver hair'), 'hair');
});

test('the tagger and the comic model are told of the spots', () => {
  for (const name of ['eyes', 'mouth', 'armpits', 'belly', 'crotch', 'anus', 'ass', 'thighs']) {
    assert.ok(api.frameHowTo().includes(name), name);
    assert.ok(!api.upgradeComicPrompt('x').includes(name), 'no duplicate vocabulary');
  }
  assert.match(api.upgradeComicPrompt('x'), /Vary the frames across a page/);
});

test('body is neck down: everything but the head, and the tagger is told lower is the hips and legs alone', () => {
  const parts = value => [...api.frameOf(value).parts].sort().join(' ');
  assert.equal(parts('body'), 'feet hands lower upper');
  for (const said of ['neck down', 'Head out of frame', 'headless', 'below the neck']) assert.equal(api.frameOf(said).names.join(), 'body', said);
  // Its clothes top to toe and the body's looks; no hair color, eyes or face, no expression; a posture still goes.
  const body = caption(woman, { frame: 'body', action: 'standing, smile, blush, arms crossed' });
  assert.ok(has(body, 'white shirt', 'black jacket', 'black skirt', 'pantyhose', 'brown boots', 'black gloves', 'large breasts', 'thick thighs', 'standing', 'arms crossed'), body);
  assert.ok(hasNone(body, 'silver hair', 'red eyes', 'freckles', 'glasses', 'hat', 'smile', 'blush'), body);
  assert.equal(api.framingTags(api.frameOf('body')), 'torso, waist, hips, legs');
  // The viewpoint person's body is not a headless one: their head is never drawn anyway.
  assert.equal(api.framingTags(api.frameOf('full, pov')).includes('head out of frame'), false);
  // The rule names body, and says when lower is not the frame.
  for (const said of ['body: shoulders to feet', 'lower: hips and legs only', 'a posture always goes']) assert.ok(api.frameHowTo().includes(said), said);
  assert.equal(api.frameHowTo().includes('a posture only with a body'), false, 'the old posture rule is gone');
  // A comic prompt carrying the frame line as shipped before gets the new one in its place, once.
  const old = '- frame = how much of them this cut shows: cowboy, upper, chest, face, lower, feet or hands; a tight close-up names the spot: eyes, mouth, hair, armpits, belly, crotch, anus, ass, thighs. Two may be joined ("mouth, hair"); add back when seen from behind. Omit when the whole body shows. A close-up is a frame, not a cut kind.\n'
    + '- Vary the frames across a page: one wide cut that shows where everyone is and what they do, then closer ones: a face for the reaction, a tight close-up on the spot the action is about. Never give every cut the same frame.';
  const now = api.upgradeComicPrompt(`- name; action = pose/expression.\n${old}`);
  assert.ok(now.includes('shared frame rules'), now);
  assert.equal(now.split('- frame = ').length, 1, 'no obsolete frame line');
  assert.equal(now.split('Vary the frames').length, 2, 'one variety line');
  assert.equal(api.upgradeComicPrompt(now), now, 'once');
  assert.ok(api.frameHowTo().includes('body: shoulders to feet'));
});

test('look resolves within the visible cast of each shot and panel, only when enabled', async () => {
  const initial = api.getConfig(), roster = [woman, man];
  const pair = [{name:'준', action:'standing, looking at another', look:'하린', source:'grab'},
    {name:'하린', look:'준', frame:'upper', target:'grab'}];
  const shot = {kind:'illustration', natural:'A narrow band of light.', characters:pair};
  try {
    const setup = look_key => api.setConfig({...initial, card:{...initial.card, frame_tags:true, look_key, natural_base:'off'}});
    setup(false);
    const off = await api.buildGenerationForShot({shot, roster});
    assert.match(off.meta.characters[0].prompt, /looking at another/);
    assert.doesNotMatch(off.main, /narrow band/);
    setup(true);
    const on = await api.buildGenerationForShot({shot, roster});
    for (const {prompt} of on.captions) {
      assert.deepEqual(tags(prompt).filter(t => t.includes('looking at')), ['mutual#looking at another']);
    }
    assert.match(on.meta.characters[0].prompt, /source#grab/);
    assert.match(on.meta.characters[1].prompt, /target#grab/);
    assert.doesNotMatch(on.meta.characters[0].prompt, /silver hair|하린/);
    assert.doesNotMatch(on.main, /#looking/);
    const [page] = api.parseComicPages({pages:[{cuts:['body','upper'].map(frame => ({
      cut_kind:'normal', base:'street', characters:[pair[0], {...pair[1], frame}]
    }))}]});
    const comic = await api.buildComicGenerationForShot({shot:{kind:'comic', comic_page:page, characters:page.slots.map(api.comicSlotToCharacter)}, roster});
    const prompts = comic.meta.characters.map(row => row.prompt);
    assert.match(prompts[0], /source#looking at another/);
    assert.doesNotMatch(prompts[0], /silver hair/);
    assert.match(prompts[1], /target#looking at another/);
    assert.doesNotMatch(prompts[1], /(?:source|mutual)#looking/);
    for (const prompt of prompts.slice(2)) assert.match(prompt, /mutual#looking at another/);
    assert.equal(prompts.length, 4);
    assert.equal(pair[0].action, 'standing, looking at another');
  } finally { api.setConfig(initial); }
});

test('a one-way look marks only the named person and leaves their own activity intact', async () => {
  const initial = api.getConfig(), roster = [woman, man];
  const characters = [
    {name:man.name, look:woman.name, action:'standing, looking at silver hair girl', source:'hug'},
    {name:'린', action:'looking down'},
    {name:woman.name, action:'looking at phone', target:'hug'},
  ];
  const original = structuredClone(characters);
  try {
    api.setConfig({...initial,card:{...initial.card,look_key:true,frame_tags:true,character_max:6}});
    const comic={kind:'comic',comic_page:{cuts:[{base:'street',characters}]}};
    api.attachInlineComicPages([comic]);
    for (const plan of [await api.buildGenerationForShot({shot:{characters},roster}),
        await api.buildComicGenerationForShot({shot:comic,roster})]) {
      const [a,b,c] = plan.captions.map(row=>row.prompt);
      assert.ok(has(a, 'standing', 'source#hug', 'source#looking at another'),a);
      assert.doesNotMatch(a,/silver hair|target#looking|mutual#looking/);
      assert.match(b,/looking down/);
      assert.doesNotMatch(b,/#looking/);
      assert.ok(has(c,'looking at phone','target#hug','target#looking at another'),c);
      assert.doesNotMatch(plan.main,/#looking/);
    }
    assert.deepEqual(characters,original);
    const lite=await api.buildGenerationForShot({shot:{lite_direct:true, main:'street',
      characters:characters.map(c=>({...c,tags:c.action}))},roster});
    assert.deepEqual(Array.from(lite.captions,row=>row.prompt),characters.map(c=>c.action));
  } finally { api.setConfig(initial); }
});

test('a gaze chain keeps both roles and does not pair people across panels', async () => {
  const initial=api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,look_key:true,frame_tags:true,character_max:6}});
    const characters=[{name:'A',look:'B',action:'2::looking at another, smiling::'},
      {name:'B',look:'C'},{name:'C',look:'viewer'}];
    const comic={kind:'comic',comic_page:{cuts:[
      {base:'street',characters},
      {base:'park',characters:[{name:'B',look:'A'}]},
      {base:'mouth',cut_kind:'closeup',characters:[{name:'A',look:'B'},{name:'B'}]},
    ]}};
    api.attachInlineComicPages([comic]);
    const plan=await api.buildComicGenerationForShot({shot:comic,roster:[]});
    const [a,b,c,alone,...detail]=plan.captions.map(row=>row.prompt);
    assert.match(a,/2::smiling::/);
    assert.match(a,/source#looking at another/);
    assert.ok(has(b,'target#looking at another','source#looking at another'),b);
    assert.ok(has(c,'target#looking at another','looking at viewer'),c);
    assert.doesNotMatch(alone,/#looking/);
    assert.equal(detail.length,2);
    for (const prompt of detail) assert.doesNotMatch(prompt,/looking at/);
  } finally {api.setConfig(initial)}
});

test('POV natural anchors camera height and tilt only when descriptions are enabled', async () => {
  const card={...api.getConfig().card,pov_mode:true,pov_ratio:50,comic_gen:'on',comic_gen_ratio:50,
    comic_llm_batch:'with_main',comic_natural_supplement:false};
  const rules=(natural_base,extra={},inline=false)=>api.taggerRules({...card,natural_base,...extra},{imageMin:1,imageMax:1,inline});
  const example='The camera sits well below the standing man, tilted sharply upward.';
  for(const inline of [false,true]){
    const detailed=await rules('detailed',{comic_natural_supplement:true},inline);
    assert.equal(detailed.split(example).length,2);
    assert.match(detailed,/above.*downward/);
    assert.match(detailed,/by position or role/);
    const short=await rules('short',{},inline);
    assert.match(short,/6–20 words/);
    assert.match(short,/camera.*below/i);
    assert.ok(!short.includes(example));
    const mixed=await rules('short',{comic_natural_supplement:true},inline);
    assert.match(mixed,/Short shot example/);
    assert.match(mixed,/Detailed cuts\[\]\.natural example/);
    assert.ok(!(await rules('off',{},inline)).includes(example));
    assert.ok(!(await rules('detailed',{pov_ratio:0},inline)).includes(example));
    assert.ok((await rules('off',{comic_natural_supplement:true},inline)).includes(example));
  }
  assert.ok(api.comicPovHowTo(true).includes(example));
  assert.ok(!api.comicPovHowTo(false).includes(example));
});

test('scene descriptions and gaze instructions follow the selected modes', async () => {
  for (const look_key of [false,true]) {
    const rules = await api.taggerRules({...api.getConfig().card, natural_base:'detailed', look_key}, {imageMin:1,imageMax:1, inline:look_key});
    assert.match(rules, /visible composition/);
    assert.doesNotMatch(rules, /looking at red hair|hair color \+ age band/);
    if (look_key) assert.match(rules, /"look":/);
    else {
      assert.doesNotMatch(rules, /"look":/);
      assert.match(rules, /looking at another/);
    }
  }
});

test('only ask the LLM for counts when automatic person tags are off, including inline replies', async () => {
  ctx.__INLAY_NATIVE_PROMPTS__ = { tagger: readFileSync('prompts/tagger.txt', 'utf8') };
  try {
    for (const inline of [false, true]) {
      for (const mode of ['gender', 'people', 'girls', 'off']) {
        const rules = await api.taggerRules({...api.getConfig().card, person_tag_mode:mode, auto_person_tags:mode !== 'off'}, {imageMin:1,imageMax:1,inline});
        assert.equal(rules.includes('person count/solo'), mode === 'off');
        assert.ok(rules.includes('explicit nsfw, shared activity.'));
      }
    }
  } finally { delete ctx.__INLAY_NATIVE_PROMPTS__; }
});

test('only chest crops keep hair slots among torso crops in illustrations and comics', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true}});
    const roster = [{...woman, hair_style:'silver hair, 1.2::short hair, bob cut::', attire:'shirt, goggles on head, necklace', accessories:'hair ribbon, whistle around neck'}];
    for (const [frame, cue] of [['body','torso, waist, hips, legs'], ['chest','close-up, 2::chest focus::'], ['belly','1.5::midriff focus::, 2::close-up, tight crop-shot, midriff, waist, hips, hairless::']]) {
      const characters = [{name:woman.name,frame,action:'standing, gasping, head out of frame'}];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for (const plan of [await api.buildGenerationForShot({shot:{characters},roster}), await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const text = plan.captions[0].prompt;
        assert.ok(text.includes(cue),text);
        if (frame === 'chest') {
          assert.ok(text.includes('1.2::short hair, bob cut::'), text);
          assert.equal(text.match(/silver hair/g)?.length, 1, text);
          assert.doesNotMatch(text,/upper body|hair focus/);
        } else assert.doesNotMatch(text,/silver hair|short hair|bob cut/);
        assert.match(text,/necklace/);
        assert.doesNotMatch(text,/goggles|hair ribbon|gasping|head out of frame|red eyes/);
      }
    }
    assert.doesNotMatch(caption(woman,{frame:'lower'}),/ponytail|long hair/);
    assert.doesNotMatch(api.frameHowTo(),/head out of frame/);
  } finally { api.setConfig(initial); }
});

test('selected props survive both shot paths and never spill into the next cut', async () => {
  const roster = [{...woman,accessories:'phone, umbrella, bag',accessories_locked:true}];
  const characters = [{name:woman.name,action:'standing',accessories:'phone'}];
  const simple = await api.buildGenerationForShot({shot:{characters},roster});
  const shot = {kind:'comic',comic_page:{cuts:[
    {base:'top',characters}, {base:'middle',characters:[{name:woman.name, accessories:'umbrella'}]},
    {base:'bottom',characters:[{name:woman.name}]}
  ]}};
  api.attachInlineComicPages([shot]);
  const comic = await api.buildComicGenerationForShot({shot,roster});
  for (const text of [simple.captions[0].prompt,comic.captions[0].prompt]) {
    assert.match(text,/phone/);
    assert.doesNotMatch(text,/umbrella|bag/);
  }
  assert.match(comic.captions[1].prompt,/umbrella/);
  assert.doesNotMatch(comic.captions[1].prompt,/phone|bag/);
  assert.doesNotMatch(comic.captions[2].prompt,/phone|umbrella|bag/);
  assert.equal(roster[0].accessories,'phone, umbrella, bag');
  assert.match(api.viewpointMainTags(roster[0],{name:woman.name,frame:'hands, pov',accessories:'phone'}),/phone/);
});

test('both tagging paths explain visible props and clothing changes', async () => {
  ctx.__INLAY_NATIVE_PROMPTS__ = Object.fromEntries(['tagger','format','appearance_inject'].map(k=>[k,readFileSync('prompts/'+k+'.txt','utf8')]));
  try {
    for (const inline of [false,true]) {
      const rules = await api.taggerRules({...api.getConfig().card,costume:true},{imageMin:1,imageMax:1,inline});
      assert.doesNotMatch(rules,/weapon:|wear_state, weapon|wear\/weapon|attire\/bottoms\/accessories/);
      assert.match(rules,/accessories:.*visible props/);
      assert.match(rules,/Same scene: inherit.*New scene\/time skip:.*"clothed".*first appearance.*even if redressing is unstated.*unless current context indicates otherwise/);
      assert.match(rules,/FIRST shot or cut.*Otherwise omit wear_state/);
      assert.match(rules,/shirt rips.*"top_torn, bottom_half".*fully dressed again.*"clothed"/);
    }
  } finally { delete ctx.__INLAY_NATIVE_PROMPTS__; }
});

test('POV prompts keep an invisible viewer in the local cast even at a one-person cap', async () => {
  ctx.__INLAY_NATIVE_PROMPTS__ = Object.fromEntries(['tagger','format','appearance_inject','comic'].map(k=>[k,readFileSync('prompts/'+k+'.txt','utf8')]));
  try {
    const card = {...api.getConfig().card, character_max:1, pov_mode:true, pov_ratio:50,
      comic_gen:'on', comic_gen_ratio:50, comic_llm_batch:'with_main'};
    const options = {imageMin:1,imageMax:1};
    for (const inline of [false,true]) {
      const rules = await api.taggerRules(card,{...options,inline});
      assert.match(rules,/Illustrations: draw up to 1 person per image\. Story cast and dialogue are unrestricted/);
      const note = rules.split("# Priority: POV author's note\n")[1]?.split('\n\n')[0];
      assert.match(note,/CRITICAL: Every POV illustration and every normal POV comic cut MUST include the viewpoint character in its own characters\[0\].*even when completely unseen\. POV rendering requires this character entry\.$/);
      assert.match(rules,/exact registered name/);
      assert.equal(rules.match(/characters\[0\]/g)?.length,1);
      assert.match(rules,/Then compose camera.*base.*natural from these entries/);
      assert.match(rules,/Viewer behind someone.*2::back view::.*only if.*2::looking back::/);
      assert.match(rules,/"name":"A","frame":"pov"/);
      assert.match(rules,/- camera: angle, distance and framing\./);
      assert.doesNotMatch(rules,/viewer (?:does not count|uses no|stays in)|exclude the POV viewer|CHARACTER CAP|only with "pov"|framing\/viewpoint/);
      assert.match(rules,/6 character slots.*page.*2 \+ 3.*1 left/);
      assert.match(rules,/cross_section.*MUST.*"characters":\[\{"name":.*exact registered name.*may be omitted.*slot.*Otherwise.*\[\]/);
      assert.match(rules,/normal, background, object or cross_section.*people.*shared frame rules.*background.*object.*characters.*\[\]/);
      const example = rules.split('\n').find(l=>l.startsWith('{"comic_page":'));
      const [cut] = JSON.parse(example).comic_page.cuts;
      assert.equal(cut.characters[0].frame,'hands, pov');
      assert.equal(cut.characters[1].name,'B');
      assert.match(rules.slice(0,rules.indexOf('## POV')),/"characters":\[\{"name":"A","frame":"hands, pov".*"name":"B"/);
    }
    assert.match(api.comicPovHowTo(), /viewer uses their mouth or tongue.*even off-frame.*"tongue, pov".*tongue#licking ice cream/);
    for (const instructions of [api.povHowTo(), api.comicPovHowTo()]) {
      assert.match(instructions,/own breasts are visible or directly involved.*"breasts, pov" for a chest close-up.*"torso, pov" for a wider view/);
      assert.match(instructions, /"mouth, pov".*mouth#sucking candy/);
      assert.match(instructions, /"tongue, pov".*tongue#licking ice cream/);
      assert.match(instructions, /separate.*hand/i);
      assert.match(instructions, /mouth or tongue.*even off-frame/);
      assert.match(instructions, /distance.*tilt.*crop/);
      assert.match(instructions, /eye contact.*looking down at viewer.*looking up at viewer/);
      assert.match(instructions, /each action to its performer/);
      assert.match(instructions, /viewer’s unseen head.*face.*other character.*toward the camera.*foreground.*POV is optional.*third-person framing/);
      assert.match(instructions, /Viewer behind someone.*their frame.*their action/);
    }
    assert.doesNotMatch(api.comicPovHowTo(),/characters\[0\]|CRITICAL/);
    const mandatory = card.pov_author_note.split('\n').at(-1);
    for (const custom of ['', 'custom', 'custom\n'+mandatory]) {
      const result = await api.taggerRules({...card,pov_author_note:custom},options);
      assert.equal(result.split(mandatory).length,2);
      assert.equal(result.split("# Priority: POV author's note\n")[1].split('\n\n')[0],custom ? 'custom\n'+mandatory : mandatory);
    }
    const raw = ctx.__INLAY_NATIVE_PROMPTS__.comic;
    const comic = api.upgradeComicPrompt(raw,true);
    assert.match(comic,/"pages":.*"frame":"hands, pov"/);
    assert.match(comic,/cross_section.*MUST.*"characters":\[\{"name":.*exact registered name.*may be omitted.*slot.*Otherwise.*\[\]/);
    assert.equal(api.upgradeComicPrompt(comic,true),comic);
    assert.match(comic,/6 character slots.*page/);
    assert.doesNotMatch(comic,/exclude the POV viewer|uses no caption/);
    assert.match(api.upgradeComicPrompt(raw.replace('cafe','my cafe'),true),/my cafe/);
    const gaze = await api.taggerRules({...card,look_key:true},options);
    assert.match(gaze,/"name":"B","frame":"cowboy".*"look":"A"/);
    const off = await api.taggerRules({...card,pov_ratio:0},options);
    assert.doesNotMatch(off,/Viewer behind someone|## POV|"frame":"hands, pov"|POV viewer/);
    assert.match(off,/"frame":"upper, back"/);
    const oldPov = "[POV]\nUse the first-person narrator's eyes, otherwise the user persona's. Keep that viewpoint until the story changes it. Frame the subject at the viewer's eye level and follow their gaze. In POV illustrations and normal POV cuts, always list the viewer in characters[0]. The scene determines which parts are visible. For contact, source is whoever acts and target whoever receives it.";
    const recentPov = "[POV]\nUse the first-person narrator's eyes, otherwise the user persona's. Keep that viewpoint until the story changes it. Frame the subject at the viewer's eye level and follow their gaze. Start each POV illustration or normal POV cut with the viewer in characters[0], even when unseen. Set their frame from visible parts, then add the other actors. For contact, source is whoever acts and target whoever receives it.";
    const previousDefault = "[POV]\nUse the first-person narrator's eyes, otherwise the user persona's. Keep that viewpoint until the story changes it. Frame the subject at the viewer's eye level and follow their gaze. For contact, source is whoever acts and target whoever receives it.";
    const eyeLevelDefault = "[POV]\nUse the first-person narrator's eyes, otherwise the user persona's. Keep that viewpoint until the story changes it. Frame the subject at the viewer's eye level and follow their gaze. For contact, source is whoever acts and target whoever receives it.\nCRITICAL: Every POV illustration and every normal POV comic cut MUST include the viewpoint character in its own characters[0], even when completely unseen. POV rendering requires this character entry.";
    assert.equal(api.migrateSettings({card:{pov_author_note:eyeLevelDefault+" edited"}}).card.pov_author_note, eyeLevelDefault+" edited");
    for (const note of [oldPov,recentPov,previousDefault,eyeLevelDefault]) {
      const upgraded = api.migrateSettings({card:{pov_author_note:note}}).card.pov_author_note;
      assert.equal(upgraded,api.getConfig().card.pov_author_note);
      assert.match(upgraded,/first-person narrator/);
      assert.match(upgraded,/eye position.*tilt/);
    }
    assert.doesNotMatch(off,/characters\[0\]|POV rendering requires/);
    assert.doesNotMatch(await api.taggerRules({...card,pov_mode:false},options),/Viewer behind someone|characters\[0\]|POV rendering requires/);
    assert.equal(api.migrateSettings({card:{pov_author_note:'custom'}}).card.pov_author_note,'custom');
    assert.match(api.getConfig().card.pov_author_note,/characters\[0\]/);
  } finally { delete ctx.__INLAY_NATIVE_PROMPTS__; }
});

test('registered underwear replaces removed garments across illustrations, comics and POV only when enabled', () => {
  const person = { ...woman, underwear_top: 'red bra', underwear_bottom: 'white panties' };
  const on = { underwear_enabled: true };
  const shot = { wear_state: 'bottomless', frame: 'full' };
  for (const render of [caption, api.composeComicSlotCaption, api.viewpointMainTags]) {
    const actor = render === api.viewpointMainTags ? { ...shot, frame: 'lower, pov' } : shot;
    const text = render(person, actor, on);
    assert.match(text, /white panties/);
    assert.doesNotMatch(text, /bottomless|black skirt|red bra|pussy/);
    assert.doesNotMatch(render(person, { ...actor, wear_state: 'clothed', underwear: 'both', action: 'red bra', accessories: '2::white panties::' }, on), /white panties|red bra/);
    assert.match(render(person, { ...actor, underwear: 'top' }, on), /bottomless/);
    assert.equal(render(person, actor, {}), render(woman, actor, on));
  }
  assert.doesNotMatch(caption(person, { ...shot, frame: 'face' }, on), /white panties/);
  const both = caption(person, { wear_state: 'completely' }, on);
  assert.match(both, /red bra/);
  assert.match(both, /white panties/);
  assert.doesNotMatch(both, /nude|bottomless|topless|nipples|pussy|white shirt|black skirt/);
});

test('underwear preserves explicit garment and action details in illustration, comic and POV', () => {
  const person = {...woman, underwear_top:'red bra'};
  for (const render of [caption, api.composeComicSlotCaption, api.viewpointMainTags]) {
    const frame = render === api.viewpointMainTags ? 'upper, pov' : 'upper';
    for (const wear_state of ['clothed','top_half']) {
      for (const cue of ['covered nipples','1.5::covered_nipples::']) {
        const text = render({...person, attire:'white shirt, '+cue+', covered areola, nipples, areola, 2::breasts out::'},
          {frame, wear_state, underwear:'top', action:'areola slip, prominent nipples'}, {underwear_enabled:true}).replaceAll('_',' ');
        assert.match(text, /covered nipples/);
        assert.match(text, /covered areola/);
        assert.match(text, /areola slip/);
        assert.match(text, /prominent nipples/);
        const rest = text.replace('covered nipples','').replace('covered areola','').replace('areola slip','').replace('prominent nipples','');
        assert.match(rest, /nipples/);
        assert.match(rest, /areola/);
        assert.doesNotMatch(text, /breasts out/);
      }
    }
    const draw = (wear_state, underwear) => render({...person, attire:'white shirt, covered nipples'},
      {frame, wear_state, underwear}, {underwear_enabled:true});
    assert.match(draw('top_half','top_half'), /covered nipples/);
    assert.doesNotMatch(draw('topless','top'), /covered nipples/);
  }
});

test('design cues use only the worn layer on the visible side in illustrations, comics and POV', () => {
  const person = { ...woman, attire:'blouse, bra strap, visible through clothes', bottoms:'skirt, visible through clothes',
    underwear_top:'red lace bra', underwear_bottom:'blue briefs' };
  const on = { underwear_enabled:true };
  for (const render of [caption, api.composeComicSlotCaption, api.viewpointMainTags]) {
    const at = (frame, underwear, options = on) => render(person, {
      frame:frame + (render === api.viewpointMainTags ? ', pov' : ''), underwear, wear_state:'clothed'
    }, options);
    const top = at('upper','both');
    assert.match(top, /red lace bra strap/);
    assert.match(top, /visible through clothes/);
    if (render !== api.viewpointMainTags) assert.ok(tags(top).includes('red lace bra'), top);
    assert.doesNotMatch(top,/blue briefs/);
    const bottom = at('lower','both');
    assert.match(bottom,/blue briefs/);
    assert.doesNotMatch(bottom,/bra strap|red lace bra/);
    assert.doesNotMatch(at('upper','bottom'), /bra|visible through clothes/);
    assert.doesNotMatch(at('lower','top'), /briefs|visible through clothes/);
    assert.doesNotMatch(at('hands','both'), /bra|briefs|visible through clothes/);
    assert.doesNotMatch(at('upper','both',{}), /red lace bra/);
    const changed = render({...person, costumes:[
      {name:'default', attire:person.attire, underwear_top:'red lace bra'},
      {name:'summer', attire:'tank top, bra strap', underwear_top:'navy sports bra'}
    ]}, {costume:'summer', frame:render === api.viewpointMainTags ? 'upper, pov' : 'upper'}, on);
    assert.match(changed, /navy sports bra strap/);
    assert.doesNotMatch(changed, /red lace bra/);
    assert.match(at('lower','bottom_half'), /panties aside/);
  }
  const strap = caption({...person, attire:'blouse, bra_strap'}, {frame:'upper'}, on);
  assert.ok(tags(strap).includes('red lace bra strap') && !tags(strap).includes('red lace bra'), strap);
  assert.doesNotMatch(caption(person,{frame:'upper',wear_state:'topless'},on), /strap|visible through clothes/);
  assert.doesNotMatch(caption(person,{frame:'upper'},{...on,beside_minor:true}),/strap|visible through clothes|red lace bra/);
});

test('underwear instructions stay private until registered and dressing restores only the changed half', () => {
  const person = { ...woman, underwear_top:'red bra', underwear_bottom:'white panties' };
  assert.equal(api.underwearPrompt([person], false), '');
  assert.equal(api.underwearPrompt([woman], true), '');
  const bare = api.advanceLayer(person, undefined, 'completely', 'none');
  const pants = api.advanceLayer(person, bare, 'topless', undefined);
  assert.equal(pants.underwear, 'bottom');
  const next = api.advanceLayer(person, pants, 'completely', undefined);
  assert.equal(next.underwear, 'bottom');
  assert.equal(api.underwearLabel(person, false), '');
  assert.equal(api.underwearLabel(woman, true), '');
  assert.equal(api.underwearLabel(person, true), 'UW:both');
  assert.equal(api.underwearLabel({...person, underwear:next.underwear}, true), 'UW:both/bottom');
  assert.equal(api.underwearLabel({...person, underwear_top:'', underwear:'none'}, true), 'UW:bottom/none');
  assert.equal(api.underwearLabel({...person, underwear_bottom:''}, true), 'UW:top');
  const rule = api.underwearPrompt([person], true);
  assert.match(rule, /characters\[\]\.underwear/);
  assert.doesNotMatch(rule, /red bra|white panties|하린/);
  assert.equal(api.advanceLayer(person, bare, 'clothed', 'none').underwear, 'none');
  assert.equal(api.advanceLayer(person, bare, 'clothed', undefined).underwear, 'both');
});

test('all 16 underwear states round-trip independently of visibility and dressing', () => {
  const person = { ...woman, underwear_top:'red bra', underwear_bottom:'white panties' };
  const states = ['none','top','bottom','both','top_half','bottom_half','both_half',
    'top_torn','bottom_torn','both_torn','top,bottom_half','top,bottom_torn',
    'top_half,bottom','top_torn,bottom','top_half,bottom_torn','top_torn,bottom_half'];
  for (const value of states) {
    const prior = api.advanceLayer(person, undefined, 'completely', value);
    assert.equal(prior.underwear, value);
    assert.equal(api.advanceLayer(person, prior, 'completely').underwear, value);
    assert.equal(api.advanceLayer(person, prior, 'clothed').underwear, 'both');
  }
  assert.equal(api.parseUnderwear('bottom_half, top_torn'), 'top_torn,bottom_half');
  assert.equal(api.parseUnderwear('top_half,bottom_half'), 'both_half');
  const prior = { wear:'completely', underwear:'top_torn,bottom_half' };
  assert.equal(api.advanceLayer(person, prior, 'bottomless').underwear, 'top,bottom_half');
  assert.equal(api.advanceLayer(person, prior, 'completely', 'wrong').underwear, prior.underwear);
  assert.equal(api.advanceLayer({...person,underwear_top:''}, prior, 'completely', 'both_torn').underwear, 'bottom_torn');
});

test('layered clothing respects visible outer pieces, coverage and crops across all renderers', () => {
  const person = { ...woman, underwear_top:'red bra', underwear_bottom:'white panties' };
  for (const render of [caption, api.composeComicSlotCaption, api.viewpointMainTags]) {
    const frame = render === api.viewpointMainTags ? 'body, pov' : 'body';
    const draw = (wear_state, underwear) => render(person, {frame, wear_state, underwear}, {underwear_enabled:true});
    for (const state of ['half','torn']) {
      const covered = draw(state, 'both');
      for (const tag of ['red bra','white panties','white shirt','black skirt']) assert.ok(covered.includes(tag), covered);
      assert.doesNotMatch(covered, /topless|bottomless|nipples|breasts out|pussy|nude/);
      if (state === 'torn') assert.match(covered,/torn top/);
    }
    assert.doesNotMatch(draw('clothed','both_torn'), /torn|red bra|white panties/);
    const stray = render(person, {frame, wear_state:'clothed', underwear:'both_torn',
      action:'torn underwear, 1.5::partially bottomless::, breasts out'}, {underwear_enabled:true});
    assert.doesNotMatch(stray, /underwear|bottomless|breasts out/);
    const mixed = draw('completely','top_torn, bottom_half');
    assert.match(mixed,/torn top/);
    assert.match(mixed,/torn underwear/);
    assert.match(mixed,/partially bottomless/);
    assert.match(mixed,/panties aside/);
    assert.match(draw('bottomless','both_half'), /panties aside/);
    assert.doesNotMatch(draw('clothed','bottom_half'), /panties aside/);
    assert.doesNotMatch(draw('bottom_half','both'), /panties aside/);
    assert.doesNotMatch(draw('bottomless','both_torn'), /panties aside/);
    assert.doesNotMatch(mixed,/white shirt|black skirt/);
    assert.match(draw('bottomless','both_torn'), /torn bottom/);
    assert.doesNotMatch(draw('half','both'), /torn underwear/);
    assert.doesNotMatch(draw('bottomless','both_torn'), /red bra|torn top/);
  }
});

test('prefix POV and suffix POV identify the same viewer and crop', () => {
  for (const part of ['hands','legs','feet','torso','penis','hands and feet','only upper']) {
    for (const prefix of ['pov ', 'first person ', 'pov_']) {
      assert.deepEqual(api.frameOf(prefix+part),api.frameOf(part+', pov'),prefix+part);
    }
  }
  assert.equal(api.isViewpoint({frame:'pov hands, back'}),false);
  assert.equal(api.viewpointMainTags(man,{frame:'pov_penis'}),api.viewpointMainTags(man,{frame:'penis, pov'}));
  assert.equal(api.viewpointMainTags(man,{frame:'pov only hands'}),"only boy's muscular hands with wristwatch pov, 1.5::disembodied hands::");
  for (const [wear_state, description] of [['bottom_half','legs in partially lowered jeans'],['bottom_torn','legs in torn jeans'],['bottomless','bare legs']]) {
    assert.equal(api.viewpointMainTags(man,{frame:'pov_legs',wear_state}),"only boy's muscular "+description+" pov, 1.5::disembodied legs::");
  }
});

test('comic actor input survives through panel captions; wide POV keeps face crop local', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,pov_mode:true}});
    const roster = [man,{...woman,attire_locked:false,bottoms_locked:false}];
    const actor = {name:woman.name, frame:'cowboy', pose:'standing', left_hand:'holding cup',
      action:'2::waving::',attire:'green jacket',bottoms:'red skirt',negative:'yellow hat'};
    const shot = {kind:'comic',comic_page:{cuts:[{base:'park',characters:[actor]},
      {base:'street',characters:[{name:man.name,frame:'pov torso'},{name:woman.name,frame:'face'}]}]}};
    api.attachInlineComicPages([shot]);
    const page = await api.buildComicGenerationForShot({shot, roster});
    const single = await api.buildGenerationForShot({shot:{characters:[actor]}, roster});
    assert.equal(page.captions.length,3);
    assert.equal(page.captions[0].prompt,single.captions[0].prompt);
    assert.equal(page.captions[0].uc,'yellow hat');
    assert.ok(has(page.captions[0].prompt,'green jacket','red skirt','holding cup','standing'),page.captions[0].prompt);
    assert.match(page.captions[0].prompt,/2::waving::/);
    assert.match(page.main,/cut 2 is scene\. street/);
    assert.doesNotMatch(page.main,/\bpov\b/);
    assert.equal(page.use_coords,false);
    assert.match(page.captions[2].prompt,/boy's muscular torso in blue shirt pov/);
    assert.doesNotMatch(page.main,/close-up/);
  } finally { api.setConfig(initial); }
});

test('camera lower body uses illustration defaults only outside comics and an explicit face still wins', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true}});
    const roster = [woman];
    const camera = 'lower body';
    const actors = [{name:woman.name},{name:woman.name,frame:'face'}];
    const shot = {kind:'comic',comic_page:{cuts:actors.map(actor=>({place:'park',camera,characters:actor}))}};
    api.attachInlineComicPages([shot]);
    const page = await api.buildComicGenerationForShot({shot,roster});
    assert.match(page.main,/cut 1 is scene\. park, lower body/);
    for (const [i,actor] of actors.entries()) {
      const single = await api.buildGenerationForShot({shot:{characters:[actor],camera},roster});
      const panel = page.captions[i].prompt, illustration = single.captions[0].prompt;
      if (actor.frame) {
        assert.equal(panel,illustration);
        assert.ok(has(illustration,'silver hair','red eyes') && hasNone(illustration,'lower focus','brown boots','out of frame'),illustration);
      } else {
        assert.ok(has(panel,'black skirt','brown boots') && hasNone(panel,'large breasts','lower focus','silver hair','out of frame'),panel);
        assert.ok(illustration.includes(illustrationLowerCue) && has(illustration,'black skirt','brown boots','large breasts'),illustration);
        assert.ok(hasNone(illustration,'silver hair','black gloves','torso'),illustration);
      }
    }
  } finally { api.setConfig(initial); }
});

test('shared legwear follows each visible part once per character in illustrations and comics', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,pov_mode:true}});
    const roster = [{...woman,bottoms:'black skirt, black pantyhose, white kneehighs',shoes:'black pantyhose, white kneehighs, brown boots'},man];
    for (const [crop,wear_state,skirt,shared,boots] of [
      ['legs','clothed',1,1,0], ['feet','clothed',0,1,1], ['lower','clothed',1,1,1],
      ['lower','bottomless',0,1,1], ['legs','bottomless',0,0,0], ['lower','completely',0,0,0],
    ]) for (const pov of [false,true]) {
      const frame = pov ? crop + ', pov' : crop;
      const characters = [{name:woman.name,frame,wear_state},{name:man.name,frame:'face'}];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      const illustration = await api.buildGenerationForShot({shot:{characters},roster});
      for (const plan of [illustration,await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const text = plan.captions[pov?1:0].prompt;
        const expectedSkirt = plan === illustration && !pov && crop === 'feet' && wear_state === 'clothed' ? 1 : skirt;
        for (const [word,n] of [['black skirt',expectedSkirt],['black pantyhose',shared],['white kneehighs',shared],['brown boots',boots]]) {
          assert.equal(text.split(word).length-1,n,[frame,wear_state,word,text].join(' / '));
        }
      }
    }
  } finally { api.setConfig(initial); }
});

test('footwear cues stay with their own person and cut, including a later cut in the same costume', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true}});
    const roster = [{...woman, shoes:'brown boots, white socks, pantyhose, anklet'}, man];
    const before = structuredClone(roster);
    const characters = [{name:woman.name, action:'standing, no shoes'}, {name:man.name,frame:'full',action:'walking'}];
    const shot = {kind:'comic',comic_page:{cuts:[
      {base:'hall',characters:structuredClone(characters)},
      {base:'room',characters:[{name:woman.name,frame:'lower',action:'barefoot'}]},
      {base:'street',characters:[{name:woman.name,frame:'body',action:'standing'}]},
    ]}};
    api.attachInlineComicPages([shot]);
    const comic = await api.buildComicGenerationForShot({shot,roster});
    for (const plan of [comic,await api.buildGenerationForShot({shot:{characters},roster})]) {
      const [first,second] = plan.captions.map(c => c.prompt);
      assert.ok(has(first,'standing','white socks','pantyhose','anklet','black skirt'),first);
      assert.ok(hasNone(first,'boots','no shoes','barefoot'),first);
      assert.ok(has(second,'sneakers'),second);
      assert.ok(hasNone(plan.main,'no shoes','barefoot'),plan.main);
    }
    const [, ,bare,again] = comic.captions.map(c => c.prompt);
    assert.ok(has(bare,'barefoot','black skirt','anklet') && hasNone(bare,'socks','boots','pantyhose'),bare);
    assert.ok(has(again,'brown boots','white socks','pantyhose') && hasNone(again,'barefoot'),again);
    assert.deepEqual(roster,before);
  } finally { api.setConfig(initial); }
});

test('footwear cues handle weighted groups and POV without stripping unrelated tags', () => {
  const stored = {...man, shoes:'1.2::white_socks, black_loafers, anklet::',bottoms:'jeans, black stockings'};
  for (const render of [action => caption(stored,{frame:'feet',action}),
    action => api.viewpointMainTags(stored,{frame:'lower, pov',action})]) {
    const socks = render('no_shoes');
    assert.ok(has(socks,'white socks','anklet') && hasNone(socks,'no shoes','loafers','barefoot'),socks);
    const bare = render('barefoot');
    assert.ok(has(bare,'barefoot','anklet') && hasNone(bare,'socks','loafers','stockings'),bare);
  }
  assert.ok(hasNone(caption(stored,{frame:'upper',action:'barefoot'}),'barefoot'));
  assert.ok(api.frameHowTo().includes('add "barefoot" or "no shoes" to action'));
});

test('POV mouth and tongue bind only the viewer’s oral action, keeping simultaneous hand actions', async () => {
  const initial = api.getConfig();
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,pov_mode:true}});
    const roster = [man,woman];
    for (const [frame, fields, part, phrase] of [
      ['hands, mouth, pov',{action:'groping breasts with both hands, mouth#sucking nipple'},'mouth','sucking nipple'],
      ['pov tongue and hands',{action:'tongue#licking ice cream, holding cone with both hands'},'tongue','licking ice cream'],
      ['mouth, pov',{action:'mouth#biting apple'},'mouth','biting apple'],
      ['tongue, pov',{action:'2::licking candy with disembodied tongue::'},'tongue','licking candy'],
      ['mouth, pov',{action:'1.5::mouth#sucking candy::'},'mouth','sucking candy'],
    ]) {
      const characters = [{name:man.name,frame,...fields},{name:woman.name,frame:'face'}];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'cafe',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for (const plan of [await api.buildGenerationForShot({shot:{characters},roster}),await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const caption = plan.captions[1].prompt;
        assert.doesNotMatch(plan.main, /\bpov\b|disembodied|(?:mouth|tongue)#/i);
        assert.doesNotMatch(caption, /(?:mouth|tongue)#/i);
        assert.ok(caption.includes('2::'+phrase+' with disembodied '+part+'::'),caption);
        assert.equal(caption.split('disembodied '+part).length,2,caption);
        assert.equal(caption.split(phrase).length,2,caption);
        if (frame.includes('hands')) {
          assert.ok(caption.includes(fields.action.split(', ').find(s=>s.includes('both hands'))),caption);
          assert.ok(caption.includes('1.5::disembodied hands::'),caption);
        }
      }
    }
    assert.equal(api.viewpointMainTags(man,{frame:'mouth, pov',action:'biting apple'}),'pov, biting apple, 2::disembodied mouth::');
    assert.equal(api.viewpointMainTags(man,{frame:'tongue, pov',action:'licking ice cream'}),'pov, licking ice cream, 2::disembodied tongue::');
    assert.equal(api.viewpointMainTags(man,{frame:'mouth, tongue, pov',action:'mouth#biting apple, tongue#licking candy'}),
      'pov, 2::biting apple with disembodied mouth::, 2::licking candy with disembodied tongue::');
    assert.doesNotMatch(api.viewpointMainTags(man,{frame:'mouth, pov',target:'biting apple'}),/with disembodied/);
    assert.doesNotMatch(api.viewpointMainTags(man,{frame:'hands, pov',action:'biting apple'}),/with disembodied/);
    assert.doesNotMatch(api.viewpointMainTags(man,{frame:'torso, mouth, pov',action:'mouth#biting apple'}),/mouth#|disembodied mouth/);
  } finally { api.setConfig(initial); }
});

test('female POV redirects cutaway tags only when her pelvis is outside the illustration or panel', async () => {
  const initial = api.getConfig(), roster = [woman, man];
  try {
    api.setConfig({...initial,card:{...initial.card,pov_mode:true,frame_tags:true}});
    for (const frame of ['pov','hands, pov','breasts, pov','legs, pov','body, pov','lower, pov']) {
      const visible = frame.startsWith('body') || frame.startsWith('lower');
      const characters = [{name:woman.name,frame,action:'2::x-ray::'}, {name:man.name,frame:'upper'}];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'office, 2::x-ray::',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      const single = await api.buildGenerationForShot({shot:{camera:'pov',situation:'2::x-ray::',characters},roster});
      const page = await api.buildComicGenerationForShot({shot:comic,roster});
      for (const plan of [single,page]) {
        const text = [plan.main,...plan.captions.map(c=>c.prompt)].join(', ');
        assert.ok(text.includes(visible ? '2::x-ray::' : '2::cross-section::'), frame+' '+text);
        if (!visible) assert.doesNotMatch(text,/x-ray/);
        if (frame === 'lower, pov') {
          const viewer = plan.captions.find(c => c.prompt.includes('pov'));
          assert.doesNotMatch(viewer.prompt,/out of frame|lower focus|large breasts/);
        }
        if (frame === 'breasts, pov') {
          const viewer = plan.captions.find(c => c.prompt.includes('pov'));
          assert.match(viewer.prompt,/breasts(?: in [^,]+)? pov/);
          assert.doesNotMatch(viewer.prompt,/jeans|skirt|lower body/);
        }
      }
    }
    assert.match(api.viewpointMainTags(woman,{frame:'hands, pov',action:'2::x-ray::'}),/2::cross-section::/);
    assert.match(api.viewpointMainTags(man,{frame:'hands, pov',action:'2::x-ray::'}),/2::x-ray::/);
  } finally { api.setConfig(initial); }
});

test('POV hands markers become hand actions in illustration and comic prompts', async () => {
  const initial = api.getConfig(), roster = [woman, man];
  try {
    api.setConfig({...initial,card:{...initial.card,frame_tags:true,pov_mode:true}});
    for (const frame of ['hands, mouth, pov', 'hands, torso, pov']) {
      const action = 'hands#grabbing thighs, 1.5::hands#holding ribbon::, hands#waving with both hands, mouth#biting apple';
      const characters = [{name:woman.name,frame,action},{name:man.name,frame:'upper'}];
      const comic = {kind:'comic',comic_page:{cuts:[{base:'office',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for (const plan of [await api.buildGenerationForShot({shot:{characters},roster}), await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const text = [plan.main, ...plan.captions.map(c => c.prompt)].join(', ');
        assert.doesNotMatch(text,/hands#|with both hands with hands/);
        assert.match(text,/grabbing thighs with hands/);
        assert.match(text,/1.5::holding ribbon with hands::/);
        assert.match(text,/waving with both hands/);
        if (frame.includes('mouth')) assert.match(text,/biting apple with disembodied mouth/);
      }
    }
  } finally { api.setConfig(initial); }
});

test('POV thighs and hips share a lower foreground slot without torso or isolated leg tags', async () => {
  const initial=api.getConfig(), roster=[woman,man];
  try {
    api.setConfig({...initial,card:{...initial.card,pov_mode:true,frame_tags:true,nai_use_coords:true,comic_coords:'position',character_max:6}});
    const panel=(frame,y=.35)=>({base:'park',characters:[{name:woman.name,frame},{name:man.name,frame:'upper',center_x:.5,center_y:y}]});
    const comic=async cuts=>{
      const shot={kind:'comic',comic_page:{coords:'position',cuts}};
      api.attachInlineComicPages([shot]);
      return api.buildComicGenerationForShot({shot,roster});
    };
    for (const frame of ['thigh, pov','thighs, pov','ass, pov','ass, thighs, pov']) {
      const shot=panel(frame);
      for (const plan of [await api.buildGenerationForShot({shot,roster}),await comic([panel(frame)])]) {
        assert.equal(plan.captions.length,2,frame);
        const [other,viewer]=plan.captions;
        assert.deepEqual([viewer.center_x,viewer.center_y],[.5,.85]);
        if (frame.includes('thigh')) assert.match(viewer.prompt,/thighs/);
        if (frame.includes('ass')) assert.match(viewer.prompt,/hips/);
        assert.match(viewer.prompt,/black skirt/);
        assert.doesNotMatch(viewer.prompt,/breasts|white shirt|torso|disembodied legs/);
        assert.doesNotMatch(plan.main+' '+other.prompt,/black skirt/);
      }
    }
    const page=await comic([panel('thighs, pov',.2),panel('ass, pov',.7)]);
    assert.equal(page.captions.length,4);
    assert.ok(page.captions[1].center_y>.2 && page.captions[1].center_y<.5);
    assert.ok(page.captions[3].center_y>.7 && page.captions[3].center_y<=1);
    assert.match(api.povHowTo(),/thighs, pov.*ass, pov/);
  } finally { api.setConfig(initial); }
});

test('POV eye contact preserves vertical gaze when look resolves to the viewer', async () => {
  const initial = api.getConfig(), roster = [woman,man];
  try {
    api.setConfig({...initial,card:{...initial.card,pov_mode:true,look_key:true,frame_tags:true}});
    for (const [look, action, expected] of [
      [woman.name,'looking down at viewer','looking down at viewer'],
      ['viewer','looking up at viewer','looking up at viewer'],
      [woman.name,'looking up','looking up at viewer'],
      [woman.name,'looking away','looking at viewer'],
      [woman.name,'2::looking down at viewer::','2::looking down at viewer::'],
    ]) {
      const characters=[{name:woman.name,frame:'pov'},{name:man.name,frame:'upper',action:'standing, '+action,look}];
      const comic={kind:'comic',comic_page:{cuts:[{base:'street',characters:structuredClone(characters)}]}};
      api.attachInlineComicPages([comic]);
      for (const plan of [await api.buildGenerationForShot({shot:{characters},roster}),await api.buildComicGenerationForShot({shot:comic,roster})]) {
        const prompt = plan.captions[0].prompt;
        assert.ok(tags(prompt).includes(expected),prompt);
        assert.equal(prompt.match(/\blooking\b/g)?.length,1,prompt);
        assert.match(prompt,/standing/);
      }
    }
  } finally { api.setConfig(initial); }
});
