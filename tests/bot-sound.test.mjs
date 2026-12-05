import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

async function load(entry) {
  const built = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm' });
  return import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
}
const track = (key, folder) => ({ key, kind: 'bgm', name: key, tags: [], folder, source: 'url', url: `https://x/${key}.mp3` });

test('이 채팅 노트 › 소리: a bot plays from its folders (and their folders) and tracks, else the whole list', async () => {
  const { bgmForBot } = await load('src/domain/sound/match.ts');
  const list = [track('a', '잔잔'), track('b', '잔잔/비'), track('c', '전투'), track('d', ''), track('e', '잔잔한')];
  const keys = choice => bgmForBot(list, choice).map(item => item.key).join(',');
  assert.equal(keys({ bgmOnly: false, folders: ['전투'], tracks: [] }), 'a,b,c,d,e', '전체 목록 ignores what was picked');
  assert.equal(keys({ bgmOnly: true, folders: ['잔잔'], tracks: ['d'] }), 'a,b,d', 'a folder brings its own folders, not a name that only starts the same');
  assert.equal(keys({ bgmOnly: true, folders: [], tracks: [] }), 'a,b,c,d,e', 'nothing picked: the whole list');
  assert.equal(keys({ bgmOnly: true, folders: ['없는 폴더'], tracks: ['gone'] }), 'a,b,c,d,e', 'picks that match nothing leave the whole list, never silence');
});

test('a bot\'s JEV words follow 소리\'s and reach JEV', async () => {
  const sel = await load('src/providers/tts/selection.ts');
  const sent = [];
  globalThis.risuai = { nativeFetch: async (url, options) => { sent.push(JSON.parse(options.body)); return { ok: true, status: 200, json: async () => ({ answers: { 0: { choice: 1 } } }) }; } };
  try {
    const voice = { key: 'v1', fishId: 'f1', name: 'Calm', gender: 'female', tags: ['calm'] };
    const settings = { jev: { key: 'k', url: 'https://jev', model: 'm' }, jevNote: '전체의 말', llm: {} };
    const character = { id: 'c1', name: '린', gender: 'female', tags: [] };
    await sel.selectTtsVoices([character], [voice], settings, 'jev', undefined, null, { note: '이 봇의 말' }).catch(error => console.log(String(error)));
    const asked = sent[0]?.questions?.['0']?.instructions;
    assert.ok(asked, 'JEV was asked');
    assert.equal(asked.author_note, '전체의 말\n\n이 봇의 말');
  } finally { delete globalThis.risuai; }
});
