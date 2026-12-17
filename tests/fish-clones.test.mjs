import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `
  export * from './src/services/fish-clones';
  export * from './src/services/local-voices';
  export * from './src/storage/tts-store';
  export * from './src/ui2/fish-import';
`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm' });
const source = 'data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + '\n//# sourceURL=fish-clones.mjs').toString('base64');

for (const engine of ['irodori', 'qwen3']) test(engine + ' imports only unchecked Fish rows and registers once at first use', async t => {
  const saved = new Map(), calls = [], remote = new Set(), opens = [];
  let bad = false;
  const ui = { openSheet: name => opens.push(name), toast() {}, redraw() {}, closeLayer() {} };
  t.after(() => { delete globalThis.risuai; });
  globalThis.risuai = {
    pluginStorage: { getItem: async k => saved.get(k), setItem: async (k, v) => saved.set(k, v) },
    nativeFetch: async (url, options) => {
      calls.push(url);
      if (url.startsWith('https://api.fish.audio/model/')) return { ok: true, data: { samples: [{ text: '안녕하세요', audio: bad ? 'https://other.example/audio' : 'https://platform.r2.fish.audio/task/demo.mp3' }] } };
      if (url.endsWith('.mp3')) return { ok: true, data: new Uint8Array(4096).fill(8) };
      assert.ok(url.endsWith('/voices'));
      if (options.method === 'GET') return { ok: true, data: { voices: [...remote].map(id => ({ id })) } };
      assert.equal(options.method, 'POST');
      const id = engine === 'qwen3' ? JSON.parse(options.body).name : new TextDecoder().decode(options.body).split('name="voice_id"\r\n\r\n')[1].split('\r\n')[0];
      if (engine === 'qwen3') assert.equal(JSON.parse(options.body).ref_text, '안녕하세요');
      assert.ok(!remote.has(id));
      remote.add(id);
      return { ok: true, data: { id } };
    },
  };
  const api = await import(source + '#' + engine);
  const data = await api.loadTtsData(), settings = data.settings;
  settings.engine = engine;
  data.voices = ['A','B','C','D'].map((name, i) => ({ name, key: name, fishId: String(i + 1).repeat(32), tags: ['청년'], gender: 'female', folder: '', off: i === 3 }));
  data.voices.push({ ...data.voices[0], key: 'alias', name: 'Alias', folder: 'custom' });
  settings.defaultVoices = { fish: { female: 'A', 'female.young.plain': 'B', 'female.young.cool': 'C' }, [engine]: { female: 'mine' } };
  api.offerFishImport(ui); api.offerFishImport(ui);
  assert.deepEqual(opens, ['fishWelcome']);
  api.prepareFishImport();
  api.fishImportAct(ui, '제외 1');
  assert.match(api.fishImportBody(), /3개 불러오기 · 2개 제외/);
  api.fishImportAct(ui, '목록 불러오기');
  await api.saveTtsData();
  assert.equal(calls.length, 0);
  const [a, c] = api.ttsEngineVoices();
  assert.deepEqual(api.ttsEngineVoices().map(v => v.name), ['A','C','Alias']);
  assert.equal(settings.defaultVoices[engine].female, 'mine');
  assert.equal(settings.defaultVoices[engine]['female.young.cool'], c.key);
  assert.ok(!settings.defaultVoices[engine]['female.young.plain']);
  assert.equal(await api.resolveFishClone(settings, 'native'), 'native');
  assert.equal(calls.length, 0);
  if (engine === 'qwen3') await api.loadLocalVoiceList(engine);
  assert.equal(api.ttsEngineVoices().length, 3);
  assert.deepEqual(await Promise.all([1,2,3].map(() => api.resolveFishClone(settings, a.fishId))), Array(3).fill(a.fishId));
  assert.equal(calls.filter(u => u.endsWith('.mp3')).length, 1);
  assert.equal(remote.size, 1);
  bad = true;
  await assert.rejects(api.resolveFishClone(settings, c.fishId), /샘플/);
  bad = false;
  await api.resolveFishClone(settings, c.fishId);
  assert.equal(remote.size, 2);
  if (engine === 'qwen3') await api.loadLocalVoiceList(engine);
  assert.equal(api.fishImports(engine).length, 2);
  const fresh = await import(source + '#' + engine + '-reload');
  const reloaded = await fresh.loadTtsData();
  assert.ok(reloaded.settings.fishImportAsked[engine]);
  assert.equal(fresh.ttsEngineVoices().length, 3);
  assert.equal(fresh.ttsEngineVoices().find(v => v.name === 'Alias').folder, 'custom');
  calls.length = 0;
  assert.equal(await fresh.resolveFishClone(reloaded.settings, a.fishId), a.fishId);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].endsWith('/voices'));
});
