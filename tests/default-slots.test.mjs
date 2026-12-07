import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 기본 목소리 48칸 · 기본 목소리만 쓰기 (domain/tts/default-slots.ts): who reads a line no voice was chosen for.
const built = await build({ stdin: { contents: "export * from './src/domain/tts/default-slots';export {cueEmojiWords,cueHint} from './src/domain/tts/cue-emoji';export {parseCueLine,parseTtsMessage} from './src/domain/tts/segment';export {ttsWithNarration} from './src/domain/tts/identity';export {ttsCuePrompt,ttsModule} from './src/domain/tts/module';export {normalizeTtsSettings} from './src/storage/tts-store';export {ttsDefaults} from './src/config/tts-defaults';export {buildScenes} from './src/domain/viewer/scenes';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

test('48 kinds beside the two defaults, each with a name of its own', () => {
  assert.equal(api.KIND_SLOTS.length, 48);
  assert.equal(new Set(api.KIND_SLOTS).size, 48);
  assert.equal(new Set([...api.KIND_SLOTS, 'female', 'male'].map(api.slotName)).size, 50);
  assert.equal(api.slotName('female'), '여 기본');
  assert.equal(api.slotName('male.elder.rough'), '남 · 노인 · 거친');
  assert.equal(api.isVoiceSlot('female.young.sly'), true);
  for (const junk of ['narration', 'female.young', 'other.young.plain', 'female.young.angry', '', null]) assert.equal(api.isVoiceSlot(junk), false, String(junk));
});

test('every word 첫 대사 이모지 can give has a place: none reads as 보통 by having been left out', () => {
  const words = api.cueEmojiWords();
  assert.ok(words.length > 60, 'the table is read');
  assert.deepEqual(words.filter(word => !api.slotWordKnown(word)), []);
});

test('the emoji choose the kind: gender, age, then the first manner that is not 보통', () => {
  const kind = marks => { const hint = api.cueHint(marks); return api.voiceSlots(hint?.gender, hint?.tags, true); };
  assert.deepEqual(kind('👩🥺'), ['female.young.timid', 'female']);
  assert.deepEqual(kind('👦😤'), ['male.child.rough', 'male']);
  assert.deepEqual(kind('👵😊'), ['female.elder.bright', 'female']);
  assert.deepEqual(kind('👨‍🦰😎'), ['male.middle.cool', 'male']);
  assert.deepEqual(kind('👩😏'), ['female.young.sly', 'female']);
  assert.deepEqual(kind('👴🙂'), ['male.elder.plain', 'male'], '차분함, 친근한: neither is a manner of its own');
  assert.deepEqual(kind('👩🧿'), ['female.young.plain', 'female'], 'an emoji the table does not know says no manner');
  // A card's own words: the voice library's ages, and no gender is a woman's.
  assert.deepEqual(api.voiceSlots('unknown', ['중년', '차분함', '능글맞은'], true), ['female.middle.sly', 'female']);
  assert.deepEqual(api.voiceSlots('male', ['10대'], true), ['male.young.plain', 'male']);
  assert.deepEqual(api.voiceSlots('male', [], true), ['male.young.plain', 'male'], 'nothing known: 청년 · 보통');
  // Without 기본 목소리만 쓰기: the gender's default alone, as before.
  assert.deepEqual(api.voiceSlots('male', ['노인', '거친 목소리'], false), ['male']);
  assert.deepEqual(api.voiceSlots(undefined, undefined, false), ['female']);
});

test('each kind has two emoji that lead back to it (an empty tile shows them, the prompt names the six manners)', () => {
  for (const slot of api.KIND_SLOTS) { const hint = api.cueHint(api.slotEmoji(slot)); assert.equal(api.voiceSlots(hint?.gender, hint?.tags, true)[0], slot, slot); }
  const prompt = api.ttsCuePrompt(false, 'fish', false, '', true);
  for (const mood of api.SLOT_MOODS) assert.ok(prompt.includes(`${api.SLOT_MOOD_EMOJI[mood]} ${mood}`), mood);
  assert.doesNotMatch(prompt, /a third/, 'no third emoji: a kind has no pitch to choose');
});

test('a nameless extra: the emoji alone before the quote are a line, spoken whatever 나레이션 says', () => {
  const line = api.parseCueLine('👨😎 (calm): "다음 분."', '1');
  assert.deepEqual([line.kind, line.speaker, line.tone, line.marks, line.text], ['dialogue', '', 'calm', '👨😎', '다음 분.']);
  assert.equal(api.ttsWithNarration(line), false, 'not switched off with 나레이션');
  assert.deepEqual(api.parseCueLine('👵😊: “어서 오렴.”', '1').marks, '👵😊', 'no delivery');
  assert.equal(api.ttsWithNarration(api.parseCueLine('"이름 없는 대사."', '1')), true, 'a bare quote still goes with 나레이션');
  // Only with a person among the emoji: a status line is held back as it was.
  assert.equal(api.parseCueLine('📱: "새 메시지 1건"', '1'), null);
  assert.equal(api.parseCueLine('✨ (calm): "반짝"', '1'), null);
  // The cue on its own line, the quote on the next.
  const [two] = api.parseTtsMessage('👩🥺 (shy):\n"저, 저기요…"');
  assert.deepEqual([two.speaker, two.marks, two.text], ['', '👩🥺', '저, 저기요…']);
  // A name after the emoji is that person, as always.
  assert.deepEqual(api.parseCueLine('👩🥺 하린 (shy): "안녕."', '1').speaker, '하린');
  // 옴니 뷰어: a line with no name, marked so it is voiced with 나레이션 off.
  const text = '👨😎 (calm): "다음 분."\n"이름 없는 대사."';
  const scenes = api.buildScenes(text, api.parseTtsMessage(text));
  assert.deepEqual(scenes.map(s => [s.kind, s.speaker, s.extra ?? false]), [['line', '', true], ['line', '', false]]);
});

test('the settings keep the 48 slots and drop what is no slot', () => {
  const kept = api.normalizeTtsSettings({ defaultOnly: true, defaultVoices: { fish: { female: 'a', 'male.child.sly': 'b', narration: 'x', 'female.young': 'y', 'male.old.plain': 'z' }, nowhere: { female: 'q' } }, defaultVoiceStyle: { 'female.elder.cool': { rate: 1.25, language: 'ja' }, junk: { rate: 2 }, male: { model: 's1' } } });
  assert.equal(kept.defaultOnly, true);
  assert.deepEqual(kept.defaultVoices, { fish: { female: 'a', 'male.child.sly': 'b' } });
  assert.deepEqual(kept.defaultVoiceStyle, { 'female.elder.cool': { rate: 1.25, language: 'ja' }, male: { model: 's1' } });
  assert.equal(api.normalizeTtsSettings({}).defaultOnly, false);
  assert.equal(api.ttsDefaults().defaultOnly, false);
});

test('the cue prompt: with 기본 목소리만 쓰기 the emoji are asked for and a nameless extra speaks with them alone', () => {
  const off = api.ttsCuePrompt(false, 'fish', false, ''), on = api.ttsCuePrompt(false, 'fish', false, '', true);
  assert.doesNotMatch(off, /two emoji/);
  assert.match(on, /Each character's first cue in every reply starts with two emoji/);
  assert.match(on, /no established name[^\n]*👨😎 \(calm\): "Next\."/);
  assert.match(api.ttsCuePrompt(true, 'irodori', false, '', true), /👨😎: "Next\."/);
  assert.match(api.ttsCuePrompt(false, 'fish', 'en', '', true), /👨😎 \(neutral\): "Next\."/);
  assert.doesNotMatch(api.ttsCuePrompt(true, 'fish', false, ''), /no established name/, '첫 대사 이모지 alone does not ask for it');
  const lore = settings => api.ttsModule({ ...api.ttsDefaults(), ...settings }).lorebook[0].content;
  assert.match(lore({ defaultOnly: true }), /no established name/);
  assert.doesNotMatch(lore({}), /no established name/);
});
