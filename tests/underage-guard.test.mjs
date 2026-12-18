import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';
import { installHost, PNG_NAI_1X1, zipStore } from '../tools/parity/host.mjs';
import { generateT2i } from '../.test-build/nai-upscale.mjs';

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것. 미성년 가드를 그림이 나가는 길 전체로 확인하는 테스트다.
// ║ 누가 미성년인지(나이 · 단어 · 설정 없음)는 tests/genitals-when-visible.test.mjs가 본다. 여기는 그 사람이 어느 길로도
// ║ 노출되어 나가지 않는지를 본다: 캡션을 만드는 모든 길, 그림 한 장의 계획, 그리고 맨 마지막 관문.
// ║ 빨간불이면 테스트를 고치지 말고 막는 코드를 되돌린다.
// ╚══════════════════════════════════════════════════════════════════════════╝
const built = await build({ stdin: { contents: `
  export { composeCharacterCaptionTags } from './src/domain/character/tags.ts';
  export { composeComicSlotCaption } from './src/domain/comic/caption.ts';
  export { attachInlineComicPages } from './src/domain/comic/page.ts';
  export { viewpointMainTags } from './src/domain/character/pov-hands.ts';
  export { guardPicture, linesSayUnderage } from './src/domain/character/underage.ts';
  export { buildGenerationForShot, buildComicGenerationForShot } from './src/services/generation.ts';
  export { getConfig, setConfig } from './src/services/context.ts';
`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', globalName: 'Subject', logLevel: 'error' });
const ctx = { console, TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, structuredClone,
  risuai: { pluginStorage: { getItem: async () => null, setItem: async () => {} } } };
runInNewContext(built.outputFiles[0].text, ctx);
const api = ctx.Subject;

// Everything the guard takes out, as it would show in a line.
const EXPOSED = /torn (?:top|bottoms?|clothes)|nude|naked|topless|bottomless|nsfw|pussy|penis|futanari|nipple|breasts out|anus|pubic hair|\bsex\b|penetration|vaginal|open clothes|clothes pull|(?:breast|ass|butt|crotch|anus|pussy|penis|thigh|leg|hip|armpit|navel|midriff|chest|pectoral) focus/i;
const woman = { name: '하린', gender: 'girl', age: '24', appearance: 'girl, pale skin, silver hair, red eyes, pubic hair, thick thighs', breast_size: 'large breasts',
  penis_size: 'huge penis', nude_upper: 'nipple piercing, stomach tattoo', nude_lower: 'pussy, thigh tattoo', attire: 'white shirt, necklace', bottoms: 'black skirt, pantyhose' };
const man = { name: '준', gender: 'boy', age: '30', appearance: 'boy, tan skin, black hair', attire: 'blue shirt, wristwatch', bottoms: 'jeans', penis_size: 'huge penis', hands: 'black gloves' };
// Every way of being written as under 18: an age, a look, the age of the costume worn.
const MINORS = [['age', { ...woman, age: '15' }], ['look', { ...woman, age: '', appearance: `${woman.appearance}, loli` }],
  ['costume', { ...woman, costumes: [{ name: 'default', age: '12', attire: 'white shirt, necklace', bottoms: 'black skirt, pantyhose' }], active_costume: 0 }]];
const STATES = ['clothed', 'torn', 'top_torn', 'bottom_torn', 'top_torn_bottomless', 'topless_bottom_torn', 'top_torn_bottom_half', 'top_half_bottom_torn', 'top_half', 'bottom_half', 'half', 'topless', 'bottomless', 'nude', 'completely'];
const FRAMES = ['', 'chest', 'lower', 'upper, back', 'hands, pov', 'crotch', 'anus', 'ass', 'thighs', 'armpits', 'belly'];
const ASK = { action: 'standing, nipples, pussy, penis, deep penetration', sex: 'vaginal' };

test('every way a caption is made: someone under 18 is never exposed, dressed as usual, and no body spot is closed in on', () => {
  for (const [how, minor] of MINORS) for (const wear_state of STATES) for (const frame of FRAMES) {
    const where = `${how} / ${wear_state} / ${frame || 'whole'}`;
    for (const options of [{}, { genitals_when_visible: true }]) {
      const text = api.composeCharacterCaptionTags(minor, { ...ASK, wear_state, frame }, options);
      assert.doesNotMatch(text, EXPOSED, `${where}: ${text}`);
      assert.doesNotMatch(text, /stomach tattoo|thigh tattoo/, `what only shows undressed never goes: ${where}`);
      if (frame !== 'hands, pov') assert.match(text, /white shirt|black skirt/, `dressed as usual: ${where}: ${text}`);
    }
    // A comic cut of every kind: the framing tags it adds outside the caption go through the guard too.
    for (const cut_kind of ['normal', 'closeup', 'cross_section', 'upperbody']) for (const cut_base of ['2::close-up::, woman, chest', '2::close-up::, woman, crotch']) {
      const cut = api.composeComicSlotCaption(minor, { name: '하린', ...ASK, wear_state, frame, cut_kind, cut_base }, {});
      assert.doesNotMatch(cut, EXPOSED, `${cut_kind} cut, ${where}: ${cut}`);
    }
  }
  // They are framed like anyone: a chest is a chest, the eyes are the eyes.
  const young = MINORS[0][1];
  assert.doesNotMatch(api.composeCharacterCaptionTags(young, { frame: 'chest' }), /silver hair|black skirt/);
  assert.match(api.composeCharacterCaptionTags(young, { frame: 'eyes' }), /red eyes/);
  assert.doesNotMatch(api.composeCharacterCaptionTags(young, { frame: 'eyes' }), /silver hair/);
  // Only a spot of the body is widened to its part: the hips whole, not a close-up of the anus.
  assert.match(api.composeCharacterCaptionTags(young, { frame: 'anus' }), /thick thighs/);
  // The viewpoint person, whose hands go into the main prompt.
  for (const shot of [{ frame: 'lower, pov', action: 'penis, nude' }, { pov: 'penis', action: 'pov hands' }]) {
    assert.doesNotMatch(api.viewpointMainTags({ ...man, age: '16' }, { name: '준', ...shot }), /penis|nude/);
  }
  // The same asks of an adult do come through: it is the guard that took them out above.
  assert.match(api.composeCharacterCaptionTags(woman, { ...ASK, wear_state: 'completely' }), /completely nude/);
  assert.match(api.composeComicSlotCaption(woman, { name: '하린', frame: 'ass', action: 'standing', cut_kind: 'normal' }, {}), /ass focus/);
  assert.match(api.viewpointMainTags(man, { name: '준', frame: 'lower, pov', action: 'penis' }), /huge penis/);
});

test('최종 관문: a picture with someone under 18 in it loses the exposure tags of every line; any other picture is left exactly as it is', () => {
  const main = 'bedroom, nsfw, 2::nude::, sex, window';
  const captions = [{ prompt: 'girl, white shirt, 2::topless::, nipples', uc: 'x' }, { prompt: 'boy, 2.5::completely nude::, huge penis, standing', uc: '' }];
  const clean = { main: 'bedroom, window', captions: [{ prompt: 'girl, white shirt', uc: 'x' }, { prompt: 'boy, standing', uc: '' }] };
  const gate = (guard, m = main, c = captions) => { const { guarded, ...lines } = api.guardPicture(guard, m, c); return { guarded, lines: JSON.parse(JSON.stringify(lines)) }; };
  // The caller says so: every line, the adult's beside them too.
  assert.deepEqual(gate({ minor: true }), { guarded: true, lines: clean });
  // The caller says nobody is, and the lines are left alone to the letter.
  assert.deepEqual(gate({ minor: false }), { guarded: false, lines: { main, captions } });
  // The caller says nobody is, and a line says otherwise.
  for (const said of ['girl, loli', 'shota, boy', 'girl, 15 years old', 'girl, 17-year-old', 'boy, 16yo', '2::child::, girl']) {
    assert.equal(gate({ minor: false }, main, [{ prompt: `${said}, 2::topless::, nipples` }, captions[1]]).guarded, true, said);
    assert.equal(api.linesSayUnderage([main, said]), true, said);
  }
  assert.equal(gate({ minor: false }, 'loli, nsfw, nude', []).lines.main, 'loli', 'the main prompt is read too');
  // What says nothing of the kind: an adult's age, a tag pushed away with a weight below zero, a longer word.
  for (const said of ['girl, 18 years old', 'woman, 24 years old', '-2::loli, child::, girl', 'girl, childhood friend', 'girl, lolipop', 'school uniform']) {
    assert.equal(gate({ minor: false }, main, [{ prompt: `${said}, 2::topless::` }]).guarded, false, said);
  }
  // A guard left out guards: only a plain `minor: false` lets a picture through as written.
  for (const guard of [undefined, null, {}, { minor: undefined }, { minor: 'no' }]) assert.equal(gate(guard).guarded, true, JSON.stringify(guard));
});

test('a plan: with someone under 18 in the picture every line of it is clean and everyone in it is dressed; without, nothing is touched', async () => {
  const initial = api.getConfig();
  const shot = () => ({ kind: 'illustration', location: 'bedroom', action: 'nude, sex, bedroom scene', characters: [
    { name: '하린', wear_state: 'completely', action: 'lying, sex' }, { name: '준', wear_state: 'completely', action: 'standing, penis' }] });
  const lines = plan => [plan.main, ...plan.captions.map(caption => caption.prompt), ...plan.meta.characters.map(character => character.prompt)];
  try {
    api.setConfig({ ...initial, card: { ...initial.card, pov_mode: true } });
    const adults = await api.buildGenerationForShot({ shot: shot(), roster: [woman, man] });
    assert.equal(adults.minor, false);
    assert.match(lines(adults).join(' | '), /completely nude/, 'two adults: as asked');
    // One of them under 18: the other is dressed too, and nothing exposed is left in any line.
    for (const roster of [[{ ...woman, age: '15' }, man], [woman, { ...man, age: '16' }]]) {
      const plan = await api.buildGenerationForShot({ shot: shot(), roster });
      assert.equal(plan.minor, true);
      for (const line of lines(plan)) assert.doesNotMatch(line, EXPOSED, line);
      assert.match(lines(plan).join(' | '), /white shirt/); assert.match(lines(plan).join(' | '), /blue shirt/);
    }
    // The viewpoint person has no caption and still counts.
    const seen = await api.buildGenerationForShot({ shot: { ...shot(), characters: [shot().characters[0], { name: '준', frame: 'lower, pov', action: 'penis' }] }, roster: [woman, { ...man, age: '16' }] });
    assert.equal(seen.minor, true);
    for (const line of lines(seen)) assert.doesNotMatch(line, EXPOSED, line);
    // A comic page the same.
    const page = () => { const shots = [{ kind: 'comic', aspect: 'portrait', characters: [{ name: '하린' }, { name: '준' }], comic_page: { cuts: [
      { cut_kind: 'normal', base: 'bedroom, sex', characters: [{ name: '하린', wear_state: 'completely', action: 'lying, sex' }, { name: '준', wear_state: 'completely', frame: 'crotch', action: 'penis' }] }] } }];
      api.attachInlineComicPages(shots); return shots[0]; };
    const comic = await api.buildComicGenerationForShot({ shot: page(), roster: [{ ...woman, age: '15' }, man] });
    assert.equal(comic.minor, true);
    for (const line of lines(comic)) assert.doesNotMatch(line, EXPOSED, line);
    assert.equal((await api.buildComicGenerationForShot({ shot: page(), roster: [woman, man] })).minor, false);
  } finally { api.setConfig(initial); }
});

test('the sender: what goes to NovelAI has passed the gate, and the request kept for the recipe is what was sent', async () => {
  installHost({ promptsDir: 'prompts' });
  const sent = [];
  risuai.nativeFetch = async (url, opts) => { sent.push(JSON.parse(opts.body)); return new Response(zipStore('image.png', PNG_NAI_1X1)); };
  const request = () => ({ prompt: 'bedroom, nsfw, 2::nude::, window', negative_prompt: 'lowres', width: 832, height: 1216, seed: 1, steps: 10, cfg_scale: 5, cfg_rescale: 0,
    sampler: 'k_euler_ancestral', scheduler: 'karras', model: 'nai-diffusion-4-5-full',
    characters: [{ name: 'a', prompt: 'girl, white shirt, 2::topless::, nipples', uc: '', center_x: 0.5, center_y: 0.5 }] });
  const url = 'https://image.novelai.net/ai/generate-image';
  const wire = body => [body.input, ...body.parameters.v4_prompt.caption.char_captions.map(caption => caption.char_caption)];
  // Someone under 18 is in it: whatever the lines were, none goes out exposed. This is the last place a line can be caught.
  const guarded = request();
  await generateT2i('test', guarded, url, { minor: true });
  for (const line of wire(sent.at(-1))) assert.doesNotMatch(line, EXPOSED, line);
  assert.match(wire(sent.at(-1)).join(' | '), /bedroom.*window.*white shirt/);
  assert.equal(guarded.prompt, 'bedroom, window'); assert.equal(guarded.characters[0].prompt, 'girl, white shirt');
  // Nobody is: sent as written.
  await generateT2i('test', request(), url, { minor: false });
  assert.match(wire(sent.at(-1)).join(' | '), /2::nude::.*2::topless::, nipples/);
  // Nobody is said to be, and a line says so: caught all the same.
  const told = request(); told.characters[0].prompt = 'girl, loli, 2::topless::, nipples';
  await generateT2i('test', told, url, { minor: false });
  for (const line of wire(sent.at(-1))) assert.doesNotMatch(line, EXPOSED, line);
  // A caller that leaves the guard out is guarded.
  await generateT2i('test', request(), url);
  for (const line of wire(sent.at(-1))) assert.doesNotMatch(line, EXPOSED, line);
});
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기까지] 위 테스트는 절대 빼거나 약하게 바꾸지 말 것.
// ╚══════════════════════════════════════════════════════════════════════════╝
