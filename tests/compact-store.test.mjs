import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/storage/compact-store';
    export * from './src/storage/emotion-store';
    export * from './src/storage/roster-store';
    export * from './src/storage/tts-store';`, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
let run = 0;
async function fixture() {
  installHost({ promptsDir: 'prompts' });
  const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64') + '#' + ++run);
  return { api, kv: risuai.pluginStorage };
}

test('legacy 2,101 faces across bots survive migration, edits, and a cold reopen', async () => {
  const { api, kv } = await fixture(), root = api.EMOTION_DATA_KEY;
  const made = Array.from({ length: 2101 }, (_, i) => ({
    bot: 'bot' + i % 3, person: 'p' + i, face: 'happy', name: 'omni.png', path: 'inlay:' + i,
    costume: 1, registered: false, at: i, from: 'old-' + i,
  }));
  await kv.setItem(root, { made, seen: { p1: ['happy'] }, checked: ['old'] });
  assert.deepEqual((await api.loadEmotionData()).made, made);
  const stats = await api.optimizeEmotionStore();
  assert.ok(stats.before > stats.after);
  assert.equal((await api.optimizeEmotionStore()).count, 0);
  const refs = () => kv.getItem(root).then(r => Object.fromEntries(r.refs));
  const before = await refs();
  api.emotionData().made[0].path = 'inlay:updated';
  await api.saveEmotionData();
  const after = await refs();
  assert.equal(before['bot:bot1'], after['bot:bot1']);
  assert.notEqual(before['bot:bot0'], after['bot:bot0']);
  assert.equal(await kv.getItem(before['bot:bot0']), null);
  api.resetEmotionStore();
  const reloaded = await api.loadEmotionData();
  assert.deepEqual(reloaded.made, [{ ...made[0], path: 'inlay:updated' }, ...made.slice(1)]);
  assert.deepEqual(reloaded.seen, { p1: ['happy'] });
  assert.deepEqual(reloaded.checked, ['old']);
});

test('a damaged staging write never replaces the original or leaves staged keys', async () => {
  const { api, kv } = await fixture(), root = api.EMOTION_DATA_KEY;
  const old = { made: [], seen: {}, settings: { enabled: false } };
  await kv.setItem(root, old);
  const set = kv.setItem.bind(kv), staged = [];
  kv.setItem = async (key, value) => {
    if (key !== root) staged.push(key);
    return set(key, key === root ? value : 'j{}');
  };
  await assert.rejects(api.optimizeEmotionStore());
  assert.ok(staged.length);
  assert.deepEqual(await kv.getItem(root), old);
  for (const key of staged) assert.equal(await kv.getItem(key), null);
  kv.setItem = set;
  await api.optimizeEmotionStore();
  const { refs } = await kv.getItem(root);
  await kv.removeItem(refs[0][1]);
  api.resetEmotionStore();
  await assert.rejects(api.loadEmotionData());
});

test('TTS keeps voice lists unchanged on a settings edit and compressed roster retains its backup', async () => {
  const { api, kv } = await fixture();
  await api.loadTtsData();
  await api.saveTtsData();
  const root = api.TTS_DATA_KEY;
  const legacy = await kv.getItem(root);
  await api.optimizeTtsStore();
  const before = Object.fromEntries((await kv.getItem(root)).refs);
  api.ttsData().settings.volume = 0.3;
  await api.saveTtsData();
  const after = Object.fromEntries((await kv.getItem(root)).refs);
  assert.ok(after['field:voices']);
  assert.equal(before['field:voices'], after['field:voices']);
  assert.notEqual(before['field:settings'], after['field:settings']);
  const read = await api.compactStore(root, 'tts').load();
  assert.deepEqual(read.voices, legacy.voices);
  assert.equal(read.settings.volume, 0.3);
  const rows = Array.from({ length: 100 }, (_, i) => ({ id: String(i), name: '봇 인물 ' + i }));
  const roster = { rows, whole: true, old: rows, gone: ['previous'] };
  await api.saveStoredRoster('b', roster);
  assert.equal((await api.optimizeRosters()).count, 1);
  api.resetRosterStoreCache();
  assert.deepEqual(await api.storedRoster('b'), roster);
  assert.equal((await api.storedRoster('b', false)).old, undefined);
  await api.saveStoredRoster('b', null);
  assert.equal(await kv.getItem(api.rosterStoreKey('b')), null);
});

test('a rejected root update restores the legacy root and can be tried again', async () => {
  const { api, kv } = await fixture(), root = api.EMOTION_DATA_KEY;
  const old = { made: [], seen: {}, checked: ['path'] };
  await kv.setItem(root, old);
  const save = kv.setItem.bind(kv);
  let fail = true;
  kv.setItem = async (key, value) => {
    await save(key, value);
    if (key === root && fail) { fail = false; throw new Error('host interrupted'); }
  };
  await assert.rejects(api.optimizeEmotionStore(), /host interrupted/);
  assert.deepEqual(await kv.getItem(root), old);
  assert.equal((await api.optimizeEmotionStore()).count, 1);
  api.resetEmotionStore();
  assert.deepEqual((await api.loadEmotionData()).checked, ['path']);
});
