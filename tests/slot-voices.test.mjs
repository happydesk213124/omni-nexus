import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `
  export * from './src/services/slot-voices';
  export * from './src/storage/tts-store';
  export * from './src/domain/tts/default-slots';
  export * from './src/domain/tts/slot-starters';
`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm' });
const source = 'data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text + '\n//# sourceURL=slot-voices.mjs').toString('base64');

for (const engine of ['irodori', 'qwen3']) test(engine + ' fills, resumes, persists and rerolls only the selected kind', async t => {
  const api = await import(source + '#' + engine);
  const starters = api.KIND_SLOTS.map(slot => api.slotStarter(slot, engine));
  assert.equal(new Set(starters.map(v => v.caption)).size, 48);
  assert.deepEqual(starters.map(api.voiceKind), api.KIND_SLOTS);
  const saved = new Map(), remote = new Set(['omni-f-young-bright']), made = [];
  const ui = { toast() {}, redraw() {} };
  let onCreate = () => {};
  t.after(() => { delete globalThis.risuai; });
  globalThis.risuai = {
    pluginStorage: { getItem: async k => saved.get(k), setItem: async (k, v) => saved.set(k, v) },
    nativeFetch: async (url, options) => {
      if (url.endsWith('/health')) return { ok: true, json: async () => ({ model: { hf_checkpoint: 'example/v5-Small' } }) };
      if (options.method === 'GET') return { ok: true, json: async () => ({ voices: [...remote].map(id => ({ id })) }) };
      if (url.endsWith('/speech')) {
        assert.match(JSON.parse(options.body).irodori.voice_caption, /声/);
        return { ok: true, data: new Uint8Array(64) };
      }
      assert.equal(options.method, 'POST');
      const id = engine === 'qwen3' ? JSON.parse(options.body).name : new TextDecoder().decode(options.body).split('name="voice_id"\r\n\r\n')[1].split('\r\n')[0];
      assert.ok(id && !remote.has(id));
      remote.add(id); made.push(id); onCreate();
      return { ok: true, json: async () => ({ id }) };
    },
  };
  const data = await api.loadTtsData();
  data.settings.irodori.version = 'v5';
  const manual = 'male.elder.cool', single = 'female.child.plain';
  Object.assign(data.settings, { engine, defaultOnly: true, defaultVoices: { [engine]: { [manual]: 'mine', female: 'base' } } });
  const list = api.ttsEngineVoices();
  list.push({ key: 'older', fishId: 'omni-f-young-bright', name: 'old', tags: ['청년', '밝은'], gender: 'female', folder: '' });
  const slots = () => data.settings.defaultVoices[engine];
  await api.makeSlotVoices(ui, () => made.length === 2);
  assert.equal(made.length, 2);
  const first = slots()[single];
  assert.ok(first);
  await api.makeSlotVoices(ui, () => false);
  assert.equal(made.length, 46);
  assert.equal(slots()[manual], 'mine');
  assert.equal(slots().female, 'base');
  assert.equal(slots()['female.young.bright'], 'older');
  assert.equal(slots()[single], first);
  assert.equal(new Set(api.KIND_SLOTS.map(s => slots()[s]).filter(Boolean)).size, 48);
  await api.makeSlotVoices(ui, () => false);
  assert.equal(made.length, 46);
  const before = { ...slots() };
  await api.makeSlotVoices(ui, () => false, single);
  assert.notEqual(slots()[single], first);
  assert.deepEqual({ ...slots(), [single]: first }, before);
  assert.ok(list.some(v => v.key === first));
  const fresh = await import(source + '#' + engine + '-reload');
  const reload = await fresh.loadTtsData();
  assert.equal(reload.settings.defaultVoices[engine][single], slots()[single]);
  assert.ok(fresh.ttsEngineVoices().some(v => v.key === slots()[single]));
  onCreate = () => { slots()[single] = 'manual-change'; };
  await api.makeSlotVoices(ui, () => false, single);
  assert.equal(slots()[single], 'manual-change');
});
