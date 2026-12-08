import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';

// Sample voices added after a list was made (storage/tts-store.ts, loadTtsData): they join it once, and take the
// kinds a stand-in was holding for them.
const built = await build({ stdin: { contents: "export {loadTtsData,TTS_DATA_KEY,updateTtsSettings} from './src/storage/tts-store';export {KIND_SLOTS,PRESET_SLOTS} from './src/domain/tts/default-slots';export {PRESET_SEED,presetVoiceRows} from './src/domain/tts/voice-words';export {ttsDefaults} from './src/config/tts-defaults';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const presets = JSON.parse(fs.readFileSync('src/config/tts-presets.json', 'utf8'));
let turn = 0;
/** The store is one list per module: each load here is a fresh copy of it over what `saved` holds. */
async function load(saved) {
  const api = await import('data:text/javascript;base64,' + Buffer.from(`${built.outputFiles[0].text}\n//${turn++}`).toString('base64'));
  const kv = new Map(saved === undefined ? [] : [[api.TTS_DATA_KEY, saved]]);
  globalThis.risuai = { pluginStorage: { getItem: async k => kv.get(k), setItem: async (k, v) => { kv.set(k, v); } } };
  return { api, data: await api.loadTtsData() };
}
const row = (key, id, ...tags) => ({ key, name: key, fishId: id, tags, gender: tags.includes('남성') ? 'male' : 'female', folder: '' });
const ANGRY = 'fc5db4dc2ea141429f2f2cbfe4822bbb', TOUKO = presets.find(p => !p.seed && p.fine.includes('여성')).id;

test('a new install has every sample voice once, and is marked with the newest batch', async () => {
  const { api, data } = await load();
  assert.equal(data.voices.length, presets.length);
  assert.equal(api.ttsDefaults().presetSeed, api.PRESET_SEED, 'the default is the newest batch: a new list is not seeded again');
  assert.ok(api.PRESET_SEED >= 1 && api.presetVoiceRows(0).length >= 7 && api.presetVoiceRows(api.PRESET_SEED).length === 0);
});

test('a list from before the elders takes them once: not twice, and not back after one is deleted', async () => {
  const old = { version: 1, settings: { enabled: true }, voices: [row('mine', 'a'.repeat(32), '여성', '청년')], folders: [], characters: [] };
  const { api, data } = await load(JSON.parse(JSON.stringify(old)));
  const later = api.presetVoiceRows(0);
  assert.deepEqual(data.voices.map(v => v.fishId), ['a'.repeat(32), ...later.map(p => p.id)], 'after what the list had');
  assert.deepEqual(data.voices.find(v => v.fishId === 'efa13abdb19a42f99513b2a5c4fddf54').tags.slice(0, 3), ['남성', '노인', '소심한']);
  assert.equal(data.settings.presetSeed, api.PRESET_SEED);
  assert.equal(data.settings.defaultVoices?.fish, undefined, 'no kind filled: nothing is put in a kind');
  // Saved, one deleted, loaded again: the mark keeps it out.
  const kept = JSON.parse(JSON.stringify({ ...data, voices: data.voices.filter(v => v.fishId !== ANGRY) }));
  const again = (await load(kept)).data;
  assert.equal(again.voices.length, later.length, 'one fewer, and it stays so');
  // One of them already in the list (brought by hand) is not doubled.
  const had = (await load({ ...old, voices: [row('hand', ANGRY.toUpperCase(), '여성')] })).data;
  assert.equal(had.voices.filter(v => v.fishId.toLowerCase() === ANGRY).length, 1);
  assert.equal(had.voices.length, later.length);
});

test('kinds already filled: the elder takes its kind from a stand-in sample voice, and leaves the reader\'s own voice alone', async () => {
  const voices = [row('aunt', TOUKO, '여성', '중년', '화난'), row('mine', 'b'.repeat(32), '여성', '노인')];
  const held = { 'female.elder.rough': 'aunt', 'female.elder.cool': 'mine', 'female.middle.rough': 'aunt', female: 'aunt' };
  const { data } = await load({ version: 1, settings: { enabled: true, defaultOnly: true, defaultVoices: { fish: held } }, voices, folders: [], characters: [] });
  const fish = data.settings.defaultVoices.fish, key = id => data.voices.find(v => v.fishId === id).key;
  assert.equal(fish['female.elder.rough'], key(ANGRY), 'the stand-in gives way');
  assert.equal(fish['female.elder.cool'], 'mine');
  assert.equal(fish['female.middle.rough'], 'aunt', 'a kind the new voices are not');
  assert.equal(fish.female, 'aunt');
  assert.equal(fish['male.elder.timid'], key('efa13abdb19a42f99513b2a5c4fddf54'), 'an empty kind is taken');
});

test('기본 목소리만 쓰기, switched on the first time: the 48 fill themselves; after that the kinds are the reader\'s', async () => {
  const { api, data } = await load();
  const kinds = () => api.KIND_SLOTS.filter(slot => data.settings.defaultVoices?.fish?.[slot]);
  assert.equal(kinds().length, 0, 'nothing filled while it is off');
  await api.updateTtsSettings({ narration: false });
  assert.equal(kinds().length, 0, 'another setting fills nothing');
  await api.updateTtsSettings({ defaultOnly: true });
  const first = kinds().length;
  assert.ok(first >= 40, `switched on: the kinds are filled by themselves (${first} of 48)`);
  assert.ok(kinds().every(slot => data.voices.some(voice => voice.key === data.settings.defaultVoices.fish[slot])), 'each with a voice of the list');
  // 기본 프리셋: each slot's own voice, not merely the nearest one; the woman's and the man's with them, the narration not.
  const at = slot => data.voices.find(voice => voice.key === data.settings.defaultVoices.fish[slot])?.fishId;
  assert.equal(first, 48);
  for (const slot of [...api.KIND_SLOTS, 'female', 'male']) assert.equal(at(slot), api.PRESET_SLOTS[slot], slot);
  assert.equal(data.settings.narrationVoice, '', 'the narration is not chosen by a switch about speakers');
  // Off and on again with one kind emptied by hand: it stays empty.
  const fish = { ...data.settings.defaultVoices.fish }, emptied = kinds()[0];
  delete fish[emptied];
  await api.updateTtsSettings({ defaultVoices: { fish } });
  await api.updateTtsSettings({ defaultOnly: false });
  await api.updateTtsSettings({ defaultOnly: true });
  assert.equal(kinds().length, first - 1);
  assert.equal(data.settings.defaultVoices.fish[emptied], undefined, 'an emptied kind is not filled behind the reader\'s back');
});

test('기본 프리셋 with voices gone: a default chosen by hand stays, and a kind whose voice left the list takes the nearest', async () => {
  const { api, data } = await load();
  const gone = api.PRESET_SLOTS['female.young.bright'], mine = data.voices.find(voice => voice.fishId === api.PRESET_SLOTS.narration).key;
  data.voices = data.voices.filter(voice => voice.fishId !== gone);
  data.settings.defaultVoices = { fish: { female: mine } };
  await api.updateTtsSettings({ defaultOnly: true });
  const fish = data.settings.defaultVoices.fish, held = data.voices.find(voice => voice.key === fish['female.young.bright']);
  assert.equal(fish.female, mine, 'a default chosen by hand is not replaced');
  assert.ok(held && held.fishId !== gone && held.gender === 'female', 'a stand-in of the same gender');
  assert.equal(data.voices.find(voice => voice.key === fish['male.elder.rough']).fishId, api.PRESET_SLOTS['male.elder.rough']);
});

test('switched on with no sample voice in the list, or with settings brought in whole: nothing is filled', async () => {
  const mine = { version: 1, settings: { enabled: true, presetSeed: 99 }, voices: [row('mine', 'c'.repeat(32), '여성', '청년')], folders: [], characters: [] };
  const bare = await load(JSON.parse(JSON.stringify(mine)));
  await bare.api.updateTtsSettings({ defaultOnly: true });
  assert.equal(bare.data.settings.defaultVoices?.fish, undefined, "the reader's own voices are never placed for them");
  // A backup that was made with every kind empty is restored as it was.
  const whole = await load();
  await whole.api.updateTtsSettings({ defaultOnly: true, defaultVoices: {} });
  assert.equal(whole.data.settings.defaultVoices?.fish, undefined);
});
