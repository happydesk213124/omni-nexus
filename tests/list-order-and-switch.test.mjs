import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// The lists' drag (several tiles set down on one), 선택 모드's 삭제 with folders ticked, and 활성화 (a sound or a voice
// switched off is left out of what is picked by itself).
const built = await build({ stdin: { contents: "export {placed,deleteAsk} from './src/ui2/lists';export {loadTtsData,ttsCandidateVoices} from './src/storage/tts-store';export {normalizeSoundData} from './src/storage/sound-store';export {irodoriPresetRows} from './src/domain/tts/irodori-presets';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'browser' });
const api = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

test('tiles dragged onto another take its place together, in the order they had', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id })), ids = list => list && list.map(row => row.id).join('');
  const move = (moving, onto) => ids(api.placed(rows, row => row.id, moving, onto));
  assert.equal(move(['a'], 'c'), 'bcade', 'dragged down the list: after the one it is set down on');
  assert.equal(move(['d'], 'b'), 'adbce', 'dragged up: before it');
  assert.equal(move(['d', 'b'], 'e'), 'acebd', 'several: together, in the order they stood in (not the order ticked)');
  assert.equal(move(['c', 'e'], 'a'), 'ceabd');
  assert.equal(move(['a', 'e'], 'c'), 'bcaed', 'from both sides: the first of them says which side');
  assert.equal(move(['b'], 'b'), null, 'onto itself: nothing moves');
  assert.equal(move(['a', 'c'], 'c'), null, 'onto one of the ones dragged');
  assert.equal(move(['a'], 'nobody'), null);
  assert.equal(move(['nobody'], 'a'), null);
  assert.equal(rows.map(row => row.id).join(''), 'abcde', 'the list handed in is not changed');
});

test('선택 모드 › 삭제 says what goes: the items ticked, and a folder without what is in it', () => {
  assert.equal(api.deleteAsk('목소리', 3, 0), '고른 목소리 3개 지우기');
  assert.equal(api.deleteAsk('캐릭터', 2, 0, '명'), '고른 캐릭터 2명 지우기');
  assert.match(api.deleteAsk('음악', 0, 2), /^폴더 2개 지우기 \(안의 것은 지우지 않고 밖으로 나와요\)$/);
  assert.match(api.deleteAsk('음악', 4, 1), /^고른 음악 4개와 폴더 1개 지우기 \(폴더 안의 것은 지우지 않고 밖으로 나와요\)$/);
});

test('활성화 꺼짐 is kept with a sound and a voice, and a voice switched off is no candidate', async () => {
  const sound = (key, extra) => ({ key, name: key, tags: [], folder: '', source: 'url', url: `https://example.com/${key}.mp3`, ...extra });
  const read = api.normalizeSoundData({ bgm: [sound('a', { off: true }), sound('b', {}), sound('c', { off: 'yes' })] }).bgm;
  assert.deepEqual(read.map(item => [item.key, item.off]), [['a', true], ['b', undefined], ['c', undefined]], 'only a true switch is read');
  assert.equal('off' in read[1], false, 'one in use carries no field');
  const preset = (key, extra) => ({ key, name: key, fishId: key, tags: [], gender: 'female', ...extra });
  assert.deepEqual(api.irodoriPresetRows([preset('p', { off: true }), preset('q', {})]).map(row => row.off), [true, undefined], "an engine's own presets keep it too");

  const saved = new Map();
  globalThis.risuai = { pluginStorage: { getItem: async k => saved.get(k), setItem: async (k, v) => { saved.set(k, v); } } };
  try {
    const data = await api.loadTtsData();
    const voice = (key, folder, off) => ({ key, name: key, fishId: key.padEnd(32, '0'), tags: [], gender: 'female', folder, ...(off ? { off: true } : {}) });
    data.voices.splice(0, data.voices.length, voice('a', '어른'), voice('b', '어른', true), voice('c', ''), voice('d', '', true));
    data.settings.engine = 'fish'; data.settings.characterFolder = '*';
    const keys = () => api.ttsCandidateVoices().map(v => v.key).join('');
    assert.equal(keys(), 'ac');
    data.settings.characterFolder = '어른';
    assert.equal(keys(), 'a', 'in the folder chosen too');
    delete data.voices[1].off;
    assert.equal(keys(), 'ab', 'switched back on');
  } finally { delete globalThis.risuai; }
});
