import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

/**
 * 디버그 → 백업: one file with every setting and its API keys (unlike every
 * shared export), restored whole on another device.
 */
const built = await build({ stdin: { contents: `
  export { exportFullBackup, importFullBackup, FULL_BACKUP_TYPE } from './src/services/full-backup';
  export { openDb } from './src/storage/stores';
  export { loadSettingsFromStorage, saveSettingsToStorage } from './src/storage/settings-store';
  export { resetSettings } from './src/services/settings';
  export { seedPrompts, exportSettingsJson, getPrompt, setPrompt } from './src/services/settings';
  export { getConfig, setConfig } from './src/services/context';
  export { loadTtsData, ttsData, updateTtsSettings } from './src/storage/tts-store';
  export { loadSoundData, soundData, updateSoundSettings } from './src/storage/sound-store';
  export { listCommandPresets, saveCommandPresets } from './src/services/char-command-presets';
  export { listAuthorNotePresets, saveAuthorNotePresets } from './src/services/author-note-presets';`, resolveDir: process.cwd() },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.txt': 'text' } });
const code = built.outputFiles[0].text;
let n = 0;
const fresh = async (restart = false) => {
  if (!restart) installHost({ promptsDir: 'prompts' });
  const api = await import('data:text/javascript;base64,' + Buffer.from(code + `\n//${++n}`).toString('base64'));
  api.setConfig(await api.loadSettingsFromStorage());
  await api.openDb(); await api.seedPrompts(); await api.loadTtsData(); await api.loadSoundData();
  return api;
};

test('only first install and full reset use the new illustration settings and light echo', async () => {
  const initial = {
    person_tag_weight: 1, location_tag_weight: 0.6, speech_bubble_weight: 1.5, speech_text_weight: true,
    llm_reverse_bar: 'off', llm_tag_cal: true, inline_chat_scale_pct: 149, image_done_sound: true,
    image_press_inspect: 'off', preset_from_image_filter: false, image_webp_metadata: false, upscale_button_mode: 'upscale',
  };
  const previous = {
    person_tag_weight: 2, location_tag_weight: 1, speech_bubble_weight: 1, speech_text_weight: false,
    llm_reverse_bar: 'authority', llm_tag_cal: false, inline_chat_scale_pct: 100, image_done_sound: false,
    image_press_inspect: 'hold', preset_from_image_filter: true, image_webp_metadata: true, upscale_button_mode: 'original',
  };
  function check(api, values, echo) {
    const {card} = api.getConfig();
    for (const [key, value] of Object.entries(values)) assert.equal(card[key], value, key);
    assert.equal(card.nai_auto_upscale, false);
    assert.equal(card.floating_tag_bar, false);
    assert.equal(api.ttsData().settings.thoughtEcho, echo);
  }
  const first = await fresh();
  check(first, initial, 'light');
  await first.saveSettingsToStorage(first.getConfig());
  const saved = await fresh(true);
  check(saved, initial, 'light');
  const cfg = structuredClone(saved.getConfig());
  Object.assign(cfg.card, previous);
  await saved.saveSettingsToStorage(cfg);
  await saved.updateTtsSettings({thoughtEcho:'off', volume:0.42});
  const existing = await fresh(true);
  check(existing, previous, 'off');
  const voices = structuredClone(existing.ttsData().voices);
  await existing.resetSettings();
  check(existing, initial, 'light');
  const reset = await fresh(true);
  check(reset, initial, 'light');
  assert.equal(reset.ttsData().settings.volume, 0.42);
  assert.deepEqual(reset.ttsData().voices, voices);
  await globalThis.risuai.pluginStorage.removeItem('omnitts.data');
  assert.equal((await fresh(true)).ttsData().settings.thoughtEcho, 'off', 'older install without a TTS record');
});

test('모든 설정 내보내기 carries every key; 불러오기 restores all of it on another device', { timeout: 60000 }, async () => {
  const a = await fresh();
  const config = a.getConfig();
  config.llm = { ...config.llm, api_key: 'llm-secret-123456' };
  config.nai = { ...config.nai, api_key: 'nai-secret-123456', width: 1024 };
  config.card.image_max = 4;
  a.setConfig(config);
  await a.updateTtsSettings({ fish: { ...a.ttsData().settings.fish, key: 'fish-secret-123456' }, speed: 1.5 });
  await a.updateSoundSettings({ elevenKey: 'eleven-secret-123', bgmVolume: 0.3 });
  await a.saveCommandPresets([{ id: 'p1', name: '교복', cmd: '교복으로', cmd_post: '' }]);
  await a.saveAuthorNotePresets({ items: [{ id: 'n1', name: '내 노트', text: 'saved preset' }], custom: 'my own writing', selected: 'n1' });
  const text = await a.exportFullBackup();
  const doc = JSON.parse(text);
  assert.equal(doc.type, a.FULL_BACKUP_TYPE); assert.match(doc.warning, /공유하지 마세요/);
  for (const secret of ['llm-secret-123456', 'nai-secret-123456', 'fish-secret-123456', 'eleven-secret-123']) assert.ok(text.includes(secret), `${secret} is in the backup`);
  assert.ok(doc.prompts && Object.keys(doc.prompts).length > 3, 'prompts ride along');
  // The ordinary settings export still strips every key.
  const shared = await a.exportSettingsJson();
  assert.ok(!shared.includes('llm-secret-123456') && !shared.includes('nai-secret-123456'));

  // Another device: nothing set, then the file.
  const b = await fresh();
  assert.notEqual(b.getConfig().llm.api_key, 'llm-secret-123456');
  const result = await b.importFullBackup(text);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.restored, ['삽화 설정', '프롬프트', '작가의 노트 프리셋', '명령 프리셋', 'TTS', 'BGM·효과음']);
  const notes = await b.listAuthorNotePresets();
  assert.equal(notes.custom, 'my own writing', '직접 입력 moves with the backup');assert.equal(notes.selected, 'n1');
  assert.deepEqual(notes.items.filter(row => !row.builtin).map(row => row.name), ['내 노트']);
  assert.equal(b.getConfig().llm.api_key, 'llm-secret-123456'); assert.equal(b.getConfig().nai.api_key, 'nai-secret-123456');
  assert.equal(b.getConfig().nai.width, 1024); assert.equal(b.getConfig().card.image_max, 4);
  assert.equal(b.ttsData().settings.fish.key, 'fish-secret-123456'); assert.equal(b.ttsData().settings.speed, 1.5);
  assert.equal(b.soundData().settings.elevenKey, 'eleven-secret-123'); assert.equal(b.soundData().settings.bgmVolume, 0.3);
  assert.deepEqual((await b.listCommandPresets()).items.map(p => p.name), ['교복']);
  // Not a backup: refused, nothing touched.
  const refused = await b.importFullBackup(JSON.stringify({ type: 'omnitts-settings', settings: {} }));
  assert.equal(refused.ok, false); assert.equal(b.getConfig().llm.api_key, 'llm-secret-123456');
});

test('모든 설정 내보내기 · 키 제외: every part, no key anywhere (TTS·sound keys by their plain names too); 불러오기 keeps the keys the device has', { timeout: 60000 }, async () => {
  const a = await fresh();
  const config = a.getConfig();
  config.llm = { ...config.llm, api_key: 'llm-secret-123456' };
  config.nai = { ...config.nai, api_key: 'nai-secret-123456', width: 1024 };
  config.card.image_max = 4;
  a.setConfig(config);
  const tts = a.ttsData().settings;
  await a.updateTtsSettings({ fish: { ...tts.fish, key: 'fish-secret-123456', routerKey: 'router-secret-123456' }, jev: { ...tts.jev, key: 'jev-secret-123456' },
    translation: { ...tts.translation, deeplKey: 'deepl-secret-123456' }, speed: 1.5 });
  await a.updateSoundSettings({ elevenKey: 'eleven-secret-123', embed: { ...a.soundData().settings.embed, key: 'embed-secret-123456' }, bgmVolume: 0.3 });
  // A key pasted into a prompt by mistake goes too.
  await a.setPrompt('author_note', 'pov, fish-secret-123456');
  const text = await a.exportFullBackup({ keys: false });
  const doc = JSON.parse(text);
  assert.equal(doc.type, a.FULL_BACKUP_TYPE); assert.equal(doc.keys, false); assert.match(doc.warning, /빠져 있습니다/);
  for (const secret of ['llm-secret', 'nai-secret', 'fish-secret', 'router-secret', 'jev-secret', 'deepl-secret', 'eleven-secret', 'embed-secret']) assert.ok(!text.includes(secret), `${secret} is not in it`);
  assert.equal(doc.settings.nai.width, 1024); assert.equal(doc.settings.card.image_max, 4);
  assert.equal(doc.tts.speed, 1.5); assert.equal(doc.tts.fish.model, tts.fish.model, 'the rest of a group that held a key stays');
  assert.equal(doc.sound.bgmVolume, 0.3);
  assert.ok(doc.prompts && Object.keys(doc.prompts).length > 3, 'prompts ride along');
  // With keys it is as it was: no mark, every key.
  const full = await a.exportFullBackup();
  assert.equal(JSON.parse(full).keys, undefined); assert.ok(full.includes('router-secret-123456') && full.includes('embed-secret-123456'));

  // A device with keys of its own: the file's settings, and its own keys still.
  const b = await fresh();
  const own = b.getConfig();
  own.llm = { ...own.llm, api_key: 'b-llm-key-123456' }; own.nai = { ...own.nai, api_key: 'b-nai-key-123456' };
  b.setConfig(own);
  await b.updateTtsSettings({ fish: { ...b.ttsData().settings.fish, key: 'b-fish-key-123456' } });
  await b.updateSoundSettings({ elevenKey: 'b-eleven-key-123' });
  const result = await b.importFullBackup(text);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(b.getConfig().nai.width, 1024); assert.equal(b.getConfig().card.image_max, 4);
  assert.equal(b.getConfig().llm.api_key, 'b-llm-key-123456'); assert.equal(b.getConfig().nai.api_key, 'b-nai-key-123456');
  assert.equal(b.ttsData().settings.speed, 1.5); assert.equal(b.ttsData().settings.fish.key, 'b-fish-key-123456');
  assert.equal(b.soundData().settings.bgmVolume, 0.3); assert.equal(b.soundData().settings.elevenKey, 'b-eleven-key-123');
});
