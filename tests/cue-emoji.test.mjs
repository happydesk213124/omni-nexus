import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: "export * from './src/domain/tts/cue-emoji';export {parseTtsMessage} from './src/domain/tts/segment';export {ttsCuePrompt,TTS_CUE_PROMPT,ttsModule} from './src/domain/tts/module';export {ttsDefaults} from './src/config/tts-defaults';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

test('첫 대사 이모지: age-gender then personality, read into a gender and the sample voices\' own tags', () => {
  assert.deepEqual(api.cueHint('👩🥺'), { gender: 'female', tags: ['청년', '소심한', '부드러운'] });
  assert.deepEqual(api.cueHint('👦😤'), { gender: 'male', tags: ['어린이', '츤데레', '툴툴대는'] });
  // A third emoji, when the writer gives one: the voice itself (its pitch, timbre, pace), after the personality.
  assert.deepEqual(api.cueHint('👩🥺🔔'), { gender: 'female', tags: ['청년', '소심한', '부드러운', '높음', '맑은'] });
  assert.deepEqual(api.cueHint('👨😎🪨'), { gender: 'male', tags: ['청년', '쿨함', '자신감 있는', '낮음', '거친 목소리'] });
  assert.deepEqual(['🎻', '🍯', '🥁'].map(e => api.cueHint(e).tags), [['낮음', '깊은'], ['달콤한', '소프트'], ['빠른 말투', '또박또박']]);
  // The voice library's ages are six: a mature grown-up is 성인 and 성숙한, the elderly 노인.
  assert.deepEqual(api.cueHint('👴'), { gender: 'male', tags: ['노인'] });
  assert.deepEqual(api.cueHint('🧓'), { tags: ['노인'] });
  assert.deepEqual(api.cueHint('👨‍🦰'), { gender: 'male', tags: ['성인', '성숙한'] }, 'red hair on a grown-up: mature');
  assert.deepEqual(api.cueHint('👩‍🦰🍷'), { gender: 'female', tags: ['성인', '성숙한', '우아한'] }, "🍷's 성숙한 once");
  assert.deepEqual(api.cueHint('👵😊'), { gender: 'female', tags: ['노인', '밝은', '친근한'] });
  assert.deepEqual(api.cueHint('🧔🐺'), { gender: 'male', tags: ['성인', '거친 목소리', '쿨함'] });
  // The other way round, a skin tone, a ZWJ sequence: still the same person.
  assert.deepEqual(api.cueHint('🥺👩'), { gender: 'female', tags: ['청년', '소심한', '부드러운'] });
  assert.deepEqual(api.cueHint('👩🏻😎'), { gender: 'female', tags: ['청년', '쿨함', '자신감 있는'] });
  assert.deepEqual(api.cueHint('👩‍🦳'), { gender: 'female', tags: ['노인'] }, 'white hair: elderly');
  assert.deepEqual(api.cueHint('👱‍♂️'), { gender: 'male', tags: ['청년'] }, 'the sign says who');
  // No gender to say: the age alone.
  assert.deepEqual(api.cueHint('🧑🤓'), { tags: ['청년', '지적인'] });
  // Personality alone, or emoji the table does not know.
  assert.deepEqual(api.cueHint('😏'), { tags: ['장난기 있는', '여유로운'] });
  assert.deepEqual(api.cueHint('🧑‍🚀'), { tags: ['청년'] }, 'a person in a ZWJ sequence: their age');
  assert.equal(api.cueHint(''), null);
  // One the table does not know is kept as it is, for the model that picks the voice to read.
  assert.deepEqual(api.cueHint('🚀🛸'), { tags: ['🚀', '🛸'] });
  assert.deepEqual(api.cueHint('👩🫠'), { gender: 'female', tags: ['청년', '나른한', '수줍은'] });
  assert.deepEqual(api.cueHint('👩❄️'), { gender: 'female', tags: ['청년', '차가운', '냉철한'] }, 'a variation selector: the same sign');
  assert.equal(api.cueHint(undefined), null);
});

test('a hint fills a new character outright, and only the gaps of one the reader already has', () => {
  const fresh = { gender: 'unknown', tags: ['차분함'] };
  assert.equal(api.applyCueHint(fresh, { gender: 'female', tags: ['청년', '소심한'] }, true), true);
  assert.deepEqual(fresh, { gender: 'female', tags: ['청년', '소심한', '차분함'] });
  const told = { gender: 'male', tags: [] };
  api.applyCueHint(told, { gender: 'female', tags: ['청년'] }, true);
  assert.equal(told.gender, 'female', 'a new one: the writer said so');
  const kept = { gender: 'male', tags: ['깊은'] };
  assert.equal(api.applyCueHint(kept, { gender: 'female', tags: ['청년'] }, false), false, 'the reader\'s own stays');
  const gaps = { gender: 'unknown', tags: [] };
  api.applyCueHint(gaps, { gender: 'female', tags: ['청년', '소심한'] }, false);
  assert.deepEqual(gaps, { gender: 'female', tags: ['청년', '소심한'] });
});

test('the cue keeps the emoji it opened with; the name is the name', () => {
  const [line] = api.parseTtsMessage('👩🥺 하린 (soft tone): "안녕."');
  assert.equal(line.speaker, '하린');
  assert.equal(line.marks, '👩🥺');
  assert.equal(line.text, '안녕.');
  const [next] = api.parseTtsMessage('👦 Sora:\n“Hello.”');
  assert.equal(next.marks, '👦', 'a cue whose quotation is on the next line too');
  const [worn] = api.parseTtsMessage('👩 하린_2 (calm): "옷 갈아입었어."');
  assert.equal(worn.costume, 2); assert.equal(worn.marks, '👩');
  const [plain] = api.parseTtsMessage('하린 (calm): "그냥."');
  assert.equal('marks' in plain, false, 'none written, none kept');
});

test('the cue prompt asks for the emoji only with the switch on, and stays short', () => {
  // The tag switch (on by default) has a test of its own (voice-tags); here it is off, so the baseline is the delivery entry.
  // TTS 작가의 노트 is the user's own line after the rules (tts-note-and-folders): emptied here, so these are the rules alone.
  const off = api.ttsModule({ ...api.ttsDefaults(), inlineTags: false, cueNote: '' }).lorebook[0].content;
  const on = api.ttsModule({ ...api.ttsDefaults(), inlineTags: false, cueEmoji: true, cueNote: '' }).lorebook[0].content;
  assert.equal(off, api.TTS_CUE_PROMPT);
  assert.doesNotMatch(off, /emoji/);
  assert.match(on, /Each character's first cue in every reply starts with two emoji/);
  assert.match(on, /Later cues in that reply have none/);
  assert.doesNotMatch(on, /in the story/, 'never "first in the story": the model cannot know that');
  assert.match(on, /👧👦 elementary school age or younger only; 👩👨 middle schooler to young adult, students included; 👩‍🦰👨‍🦰 30s-40s; 👵👴 elderly/);
  assert.ok(on.startsWith(off.replace('\n</OmniTTS>', '')), 'the same rules, one line more');
  // It goes with every reply: 1261 characters before it was cut down, 735 after the first cut. A rule added back
  // should earn its words.
  assert.ok(off.length <= 630, `the cue prompt grew to ${off.length} characters`);
});
