import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 기본 목소리 48칸 · 기본 목소리만 쓰기 (domain/tts/default-slots.ts): who reads a line no voice was chosen for.
const built = await build({ stdin: { contents: "export * from './src/domain/tts/default-slots';export {cueEmojiWords,cueHint,cueHintAt} from './src/domain/tts/cue-emoji';export {parseCueLine,parseTtsMessage} from './src/domain/tts/segment';export {ttsWithNarration} from './src/domain/tts/identity';export {ttsCuePrompt,ttsModule} from './src/domain/tts/module';export {normalizeTtsSettings} from './src/storage/tts-store';export {presetVoiceRows,isPresetVoice} from './src/domain/tts/voice-words';export {ttsDefaults} from './src/config/tts-defaults';export {buildScenes} from './src/domain/viewer/scenes';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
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

test('목소리를 정한 캐릭터도: a named speaker\'s card is passed by, and the emoji decide the kind line by line', () => {
  const on = { defaultOnly: true, defaultOverCard: true }, line = { card: true, role: false, named: false, audition: false };
  assert.equal(api.cardVoiceAside(on, line), true);
  assert.equal(api.cardVoiceAside({ defaultOnly: true }, line), false, 'off: the card speaks, as it always did');
  assert.equal(api.cardVoiceAside({ defaultOverCard: true }, line), false, 'a switch under 기본 목소리만 쓰기: nothing without it');
  assert.equal(api.cardVoiceAside(on, { ...line, card: false }), false);
  assert.equal(api.cardVoiceAside(on, { ...line, role: true }), false, 'the narrator and a monologue keep their cards');
  assert.equal(api.cardVoiceAside(on, { ...line, named: true }), false, 'a voice named outright is that voice');
  assert.equal(api.cardVoiceAside(on, { ...line, audition: true }), false);
  assert.equal(api.normalizeTtsSettings({ defaultOverCard: true }).defaultOverCard, true);
  assert.equal(api.normalizeTtsSettings({ defaultOverCard: 'yes' }).defaultOverCard, false);
  assert.equal(api.ttsDefaults().defaultOverCard, false);
  const kind = (card, marks, aside) => { const from = api.kindSource(card, api.cueHint(marks), aside); return api.voiceSlots(from.gender, from.tags, true)[0]; };
  // Passed by: the emoji decide, whatever the card says of its kind.
  assert.equal(kind({ gender: 'female', tags: ['청년', '밝은'] }, '👴😠', true), 'male.elder.rough');
  assert.equal(kind({ gender: 'unknown', tags: [] }, '👴😠', true), 'male.elder.rough');
  assert.equal(kind({ gender: 'male', tags: [] }, '👵😏', true), 'female.elder.sly');
  assert.equal(kind({ gender: 'unknown', tags: ['중년'] }, '👦😄', true), 'male.child.bright');
  // 🙂 is 보통: the card's manner does not come back while there are emoji.
  assert.equal(kind({ gender: 'female', tags: ['청년', '쿨함'] }, '👩🙂', true), 'female.young.plain');
  // What the emoji leave unsaid is the card's: no person among them, so its gender and its age; no emoji at all, all of it.
  assert.equal(kind({ gender: 'male', tags: ['노인', '쿨함'] }, '🥺', true), 'male.elder.timid');
  assert.equal(kind({ gender: 'male', tags: ['노인', '쿨함'] }, undefined, true), 'male.elder.cool');
  // A line with no emoji goes by the nearest line before it by the same speaker; another speaker's are passed over.
  const lines = [{ speaker: '하린', marks: '👩🥺' }, { speaker: '민수', marks: '👨😠' }, { speaker: '하린' }, { speaker: '하린', marks: '👩😠' }, { speaker: '민수' }, { speaker: '유나' }];
  const at = index => api.cueHintAt(lines, index, name => name)?.tags.join();
  assert.deepEqual([0, 2, 3, 4, 5].map(at), ['청년,소심한,부드러운', '청년,소심한,부드러운', '청년,거친 목소리,툴툴대는', '청년,거친 목소리,툴툴대는', undefined]);
  // Not passed by: the card alone, as before (no gender is a woman's).
  assert.equal(kind({ gender: 'unknown', tags: [] }, '👴😠', false), 'female.young.plain');
  // No card: the emoji.
  assert.equal(kind(null, '👴😠', false), 'male.elder.rough');
});

test('each kind has two emoji that lead back to it (an empty tile shows them, the prompt names the six manners)', () => {
  for (const slot of api.KIND_SLOTS) { const hint = api.cueHint(api.slotEmoji(slot)); assert.equal(api.voiceSlots(hint?.gender, hint?.tags, true)[0], slot, slot); }
  const prompt = api.ttsCuePrompt(false, 'fish', false, '', true);
  for (const mood of api.SLOT_MOODS) assert.ok(prompt.includes(`${api.SLOT_MOOD_EMOJI[mood]} ${mood}`), mood);
  assert.doesNotMatch(prompt, /a third/, 'no third emoji: a kind has no pitch to choose');
});

test('빈 칸 채우기: each empty kind takes the nearest voice, a held one keeps its own, and what nothing is near is left', () => {
  const v = (key, gender, ...tags) => ({ key, gender, tags });
  const list = [v('girl', 'female', '어린이', '명랑한'), v('shy', 'female', '청년', '차분함', '소심한'), v('cold', 'female', '성인', '냉철한'), v('calm', 'female', '청년', '차분함'), v('gruff', 'male', '중년', '거친 목소리')];
  const { filled, left } = api.fillKindSlots(list, { 'female.young.cool': 'mine' });
  assert.equal(filled['female.child.bright'], 'girl', 'an exact fit');
  assert.equal(filled['female.young.timid'], 'shy', 'the manner is the first one that is not 보통');
  assert.equal(filled['female.child.timid'], 'shy', 'none of that age: the age next to it, the same voice again when no other will do');
  assert.equal(filled['female.young.plain'], 'calm', 'a plain kind takes a plain voice only');
  assert.equal(filled['female.child.plain'], 'calm');
  assert.equal(filled['female.young.cool'], undefined, 'a kind that holds a voice is left as it is');
  assert.equal(filled['female.middle.cool'], 'cold');
  assert.equal(filled['female.elder.cool'], 'cold', 'one age off is near enough');
  assert.equal(filled['female.child.cool'], undefined, 'two ages off is not');
  assert.equal(filled['male.elder.rough'], 'gruff');
  assert.equal(filled['male.young.rough'], 'gruff');
  assert.equal(filled['female.middle.rough'], undefined, "never the other gender's");
  assert.ok(left.includes('female.child.cool') && left.includes('male.child.rough') && !left.includes('female.young.cool'));
  assert.equal(Object.keys(filled).length + left.length, 47, 'every kind but the held one is filled or left');
  // A voice goes to one kind while another will do.
  const two = api.fillKindSlots([v('a', 'male', '청년', '쿨함'), v('b', 'male', '성인', '쿨함')]).filled;
  assert.deepEqual([two['male.young.cool'], two['male.middle.cool'], two['male.child.cool'], two['male.elder.cool']], ['a', 'b', 'a', 'b']);
  // The sample voices the plugin comes with: every kind has one near enough, and the old women their own.
  const samples = api.presetVoiceRows().map(row => { const tags = row.tag.split(',').map(tag => tag.trim()); return { key: row.id, gender: tags.includes('남성') ? 'male' : 'female', tags }; });
  assert.ok(samples.every(row => api.isPresetVoice(row.key.toUpperCase())) && !api.isPresetVoice('nobody'));
  const all = api.fillKindSlots(samples), elder = id => api.voiceKind(samples.find(row => row.key === id));
  assert.deepEqual(all.left, []);
  for (const mood of ['plain', 'bright', 'timid', 'cool', 'sly', 'rough']) assert.equal(elder(all.filled[`female.elder.${mood}`]), `female.elder.${mood}`, mood);
  assert.equal(elder(all.filled['male.elder.timid']), 'male.elder.timid');
  // 기본 프리셋: all 51 slots, each a sample voice (lower case, as an id is compared), of the slot's own gender.
  const table = api.PRESET_SLOTS, slots = [...api.KIND_SLOTS, 'female', 'male', 'narration'];
  assert.deepEqual(Object.keys(table).sort(), [...slots].sort());
  for (const slot of slots) assert.ok(api.isPresetVoice(table[slot]) && table[slot] === table[slot].toLowerCase(), slot);
  for (const slot of slots.filter(slot => slot !== 'narration')) assert.equal(samples.find(row => row.key === table[slot]).gender, api.slotGender(slot), slot);
  // Sample voices that join a filled list later: the kind each is, where it is empty or a stand-in sits.
  const old = v('old', 'female', '노인', '화난'), aunt = v('aunt', 'female', '중년', '화난'), own = v('own', 'female', '노인', '화난');
  assert.deepEqual(api.seatNewVoices({ 'female.elder.rough': 'aunt', female: 'aunt' }, [old], [aunt]), { 'female.elder.rough': 'old', female: 'aunt' }, 'a stand-in gives way');
  assert.equal(api.seatNewVoices({ 'female.elder.rough': 'mine' }, [old], [aunt])['female.elder.rough'], 'mine', "the reader's own voice stays");
  assert.equal(api.seatNewVoices({ 'female.elder.rough': 'own' }, [old], [own])['female.elder.rough'], 'own', 'one of that very kind stays');
  assert.equal(api.seatNewVoices({ 'male.young.cool': 'x' }, [old], [])['female.elder.rough'], 'old', 'an empty kind is taken');
  assert.deepEqual(api.seatNewVoices({ female: 'aunt' }, [old], [aunt]), { female: 'aunt' }, 'no kind filled: nobody is seated');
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
