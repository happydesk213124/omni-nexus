import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Qwen3-TTS and VOICEVOX as TTS engines: the user's own servers (the one-click packs), plain http allowed, a voice
// list read from the server, a card keeping one voice per engine.
const built = await build({ stdin: { contents: "export * from './src/providers/tts/qwen3';export * from './src/providers/tts/voicevox';export {normalizeTtsSettings} from './src/storage/tts-store';export {ttsDefaults} from './src/config/tts-defaults';export {synthesisSignature} from './src/domain/tts/segment';export {boundVoiceKey,bindVoice,ownVoiceEngine,ownVoices} from './src/domain/tts/engine-voice';export {synthesizeSpeech,speechReady} from './src/providers/tts/speech';export {TtsHttpError} from './src/providers/tts/http';export {exportableTtsSettings} from './src/tts-ui/settings-transfer';export {voiceTagsOn} from './src/domain/tts/voice-tags';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
const wav = new Uint8Array(200).buffer;

/** Risu's nativeFetch, answering each call by `reply(url, init)` and keeping what was asked. */
function host(reply) {
  const calls = [];
  globalThis.risuai = { nativeFetch: async (url, init) => {
    calls.push({ url, method: init.method, body: typeof init.body === 'string' ? JSON.parse(init.body) : null });
    const r = await reply(url, init, calls.length);
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.json, ...(r.bytes ? { arrayBuffer: async () => r.bytes } : {}) };
  } };
  return calls;
}
const qwen = (over = {}) => ({ ...api.ttsDefaults(), engine: 'qwen3', qwen3: { ...api.ttsDefaults().qwen3, ...over } });
const vv = (over = {}) => ({ ...api.ttsDefaults(), engine: 'voicevox', voicevox: { ...api.ttsDefaults().voicevox, ...over } });

test('settings: the packs\' own addresses by default; an older save filled in; the address out of a shared file', () => {
  assert.deepEqual(api.ttsDefaults().qwen3, { url: 'http://127.0.0.1:8089', model: '1.7b', voice: '', concurrency: 1 });
  assert.deepEqual(api.ttsDefaults().voicevox, { url: 'http://127.0.0.1:50021', voice: '', concurrency: 1 });
  const migrated = api.normalizeTtsSettings({ qwen3: { voice: 'Sohee' } });
  assert.equal(migrated.qwen3.voice, '');
  migrated.qwen3.voice = 'Sohee';
  assert.equal(api.normalizeTtsSettings(migrated).qwen3.voice, 'Sohee');
  assert.equal(api.normalizeTtsSettings({ qwen3: { voice: 'my-clone' } }).qwen3.voice, 'my-clone');
  const old = api.normalizeTtsSettings({ engine: 'voicevox' });
  assert.equal(old.engine, 'voicevox'); assert.deepEqual(old.qwen3, api.ttsDefaults().qwen3);
  assert.equal(api.normalizeTtsSettings({ qwen3: { model: '7b' } }).qwen3.model, '1.7b', 'only the two sizes there are');
  assert.equal(api.normalizeTtsSettings({ qwen3: { model: '0.6b', concurrency: 99 } }).qwen3.concurrency, 5);
  const shared = api.exportableTtsSettings(qwen()).settings;
  assert.equal(shared.qwen3.url, ''); assert.equal(shared.voicevox.url, '', "this PC's servers are no part of a shared file");
  assert.equal(api.speechReady(qwen()), true); assert.equal(api.speechReady(qwen({ url: ' ' })), false);
});

test('a card keeps a voice per engine, the two new ones included', () => {
  const card = { voiceKey: 'fish', fishId: 'f'.repeat(32) };
  api.bindVoice(card, { key: 'qwen3:Sohee', fishId: 'Sohee' }, 'qwen3');
  api.bindVoice(card, { key: 'voicevox:3', fishId: '3' }, 'voicevox');
  assert.equal(api.boundVoiceKey(card, 'qwen3'), 'qwen3:Sohee'); assert.equal(api.boundVoiceKey(card, 'voicevox'), 'voicevox:3'); assert.equal(api.boundVoiceKey(card, 'fish'), 'fish');
  assert.deepEqual(api.ownVoices({}, 'qwen3'), [], 'an older save has no list yet');
  assert.equal(api.voiceTagsOn({ inlineTags: true, engine: 'qwen3' }), false, 'it would read a bracket aloud');
  assert.equal(api.voiceTagsOn({ inlineTags: true, engine: 'voicevox' }), false);
});

test('Qwen3-TTS: the speech route of this PC (http), the model, the voice, the delivery as the instruction on 1.7B only', async () => {
  let calls = host(() => ({ bytes: wav }));
  await api.synthesizeSpeech('[sad] 괜찮아', 'soft tone', 'Sohee', qwen());
  assert.equal(calls[0].url, 'http://127.0.0.1:8089/v1/audio/speech');
  assert.deepEqual(calls[0].body, { model: '1.7b', input: '괜찮아', voice: 'Sohee', instructions: 'soft tone', response_format: 'wav' }, 'the tag out of the words, the delivery as the instruction');
  calls = host(() => ({ bytes: wav }));
  await assert.rejects(api.synthesizeSpeech('안녕', '', ' ', qwen({ model: '0.6b' })), /목소리/);
  assert.equal(calls.length, 0);
  await api.synthesizeSpeech('안녕', 'soft tone', '', qwen({ model: '0.6b', voice: 'my-clone', url: 'http://192.168.0.10:8089/v1/audio/speech' }));
  assert.equal(calls[0].url, 'http://192.168.0.10:8089/v1/audio/speech', 'however the address was typed');
  assert.deepEqual(calls[0].body, { model: '0.6b', input: '안녕', voice: 'my-clone', response_format: 'wav' }, '0.6B uses the configured clone without instructions');
  assert.notEqual(api.synthesisSignature('안녕', 'sad', 'Sohee', qwen()), api.synthesisSignature('안녕', 'happy', 'Sohee', qwen()));
  assert.equal(api.synthesisSignature('안녕', 'sad', 'Sohee', qwen({ model: '0.6b' })), api.synthesisSignature('안녕', 'happy', 'Sohee', qwen({ model: '0.6b' })), '0.6B makes the same audio whatever the delivery');
});

test('Qwen3-TTS: a server that is off says so; the list is the presets with what they are, then the clones', async () => {
  globalThis.risuai = { nativeFetch: async () => { throw new Error('connect ECONNREFUSED'); } };
  await assert.rejects(api.synthesizeSpeech('안녕', '', 'Sohee', qwen()), /start-qwen3-tts\.bat/);
  host(() => ({ json: { voices: [{ id: 'Sohee', kind: 'preset' }, { id: 'Uncle_Fu', kind: 'preset' }, { id: 'minji', kind: 'clone' }] } }));
  const voices = await api.listQwen3Voices(qwen());
  assert.deepEqual(voices.map(v => [v.key, v.name, v.gender, v.languages?.[0] ?? '']), [['qwen3:Sohee', 'Sohee', 'female', 'ko'], ['qwen3:Uncle_Fu', 'Uncle Fu', 'male', 'zh'], ['qwen3:minji', 'minji', 'unknown', '']]);
  const calls = host(() => ({ json: { id: 'minji-2' } }));
  assert.equal(await api.uploadQwen3Voice(qwen(), 'minji', new Uint8Array([1, 2, 3]).buffer, ' 안녕하세요 '), 'minji-2');
  assert.deepEqual(calls[0].body, { name: 'minji', audio_b64: 'AQID', ref_text: '안녕하세요' });
});

test('VOICEVOX: the accent query, then the speech of that query, in the style chosen; the speakers as styles', async () => {
  const query = { accent_phrases: [], speedScale: 1 };
  const calls = host((url) => (url.includes('/audio_query') ? { json: query } : { bytes: wav }));
  await api.synthesizeSpeech('[ため息] こんにちは', 'sad', '3', vv());
  assert.equal(calls[0].url, `http://127.0.0.1:50021/audio_query?text=${encodeURIComponent('こんにちは')}&speaker=3`);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[1].url, 'http://127.0.0.1:50021/synthesis?speaker=3'); assert.deepEqual(calls[1].body, query);
  await assert.rejects(api.synthesizeSpeech('こんにちは', '', '', vv()), /VOICEVOX 목소리를 먼저/);
  const voices = api.voicevoxVoicesOf([{ name: 'ずんだもん', styles: [{ name: 'ノーマル', id: 3, type: 'talk' }, { name: 'あまあま', id: 1, type: 'talk' }, { name: 'ハミング', id: 9, type: 'frame_decode' }] }]);
  assert.deepEqual(voices.map(v => [v.key, v.name, v.fishId]), [['voicevox:3', 'ずんだもん', '3'], ['voicevox:1', 'ずんだもん · あまあま', '1']], 'speaking styles only, the plain one by the name alone');
  host(() => ({ status: 403, json: { detail: 'Origin not allowed' } }));
  await assert.rejects(api.synthesizeSpeech('こんにちは', '', '3', vv()), /cors_policy_mode all/);
});

test("Qwen3-TTS's starter set: Irodori's people, each with an English description by gender, age and manner", async () => {
  const built2 = await build({ stdin: { contents: "export * from './src/domain/tts/qwen3-starter';export {IRODORI_STARTERS} from './src/domain/tts/irodori-starter';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
  const set = await import('data:text/javascript;base64,' + Buffer.from(built2.outputFiles[0].text).toString('base64'));
  assert.equal(set.QWEN3_STARTERS.length, set.IRODORI_STARTERS.length);
  assert.deepEqual(set.QWEN3_STARTERS.map(s => s.id), set.IRODORI_STARTERS.map(s => s.id), 'the same voices, so the same server ids');
  assert.equal(set.qwen3StarterCaption({ id: 'omni-f-child-bright', gender: 'female' }).startsWith('A young girl, around ten years old, bright'), true);
  assert.match(set.qwen3StarterCaption({ id: 'omni-m-adult-low', gender: 'male' }), /^An adult man around thirty, low, deep/);
  assert.match(set.qwen3StarterCaption({ id: 'omni-f-elder', gender: 'female' }), /^An elderly woman around seventy, slightly hoarse/);
  for (const s of set.QWEN3_STARTERS) assert.doesNotMatch(s.caption, /undefined|\{who\}|[぀-ヿ]/, s.id);
  assert.deepEqual(set.missingQwen3Starters([{ fishId: 'omni-f-child-bright' }]).length, set.QWEN3_STARTERS.length - 1);
});
